import asyncio
import json
import re
from abc import abstractmethod
from decimal import Decimal, InvalidOperation
from typing import Any
from playwright.sync_api import BrowserContext, Page, TimeoutError as PlaywrightTimeoutError, sync_playwright

from app.fetchers.base import BasePriceFetcher, PriceQuote

PRICE_PATTERN = re.compile(r"\$\s*(\d{1,4}(?:,\d{3})*(?:\.\d{2})?)")


def clean_search_query(title: str) -> str:
    """Normalize curly quotes and trademark symbols before putting a title into a search URL."""
    return (
        title.replace("\u2019", "'")
        .replace("\u2018", "'")
        .replace("\u201c", '"')
        .replace("\u201d", '"')
        .replace("™", "")
        .replace("®", "")
        .strip()
    )


def parse_usd_cents(text: str | None) -> int | None:
    if not text:
        return None
    cleaned = text.strip()
    if re.search(r"\bfree\b", cleaned, re.IGNORECASE):
        return 0
    match = PRICE_PATTERN.search(cleaned)
    raw = match.group(1).replace(",", "") if match else cleaned.replace(",", "")
    try:
        value = Decimal(raw)
        if value < 0 or value > Decimal("5000"):
            return None
        return int((value * 100).quantize(Decimal("1")))
    except (InvalidOperation, ValueError):
        return None


def extract_prices_from_card_text(text: str) -> tuple[int | None, int | None]:
    """
    Extract (current_price_cents, regular_price_cents) from a store search card text.
    Handles single prices ('$14.99') and sale pairs ('$29.99 $5.99' or 'Current Price: $10.99 Regular Price: $19.99').
    """
    matches = PRICE_PATTERN.findall(text)
    cents_list: list[int] = []
    for m in matches:
        parsed = parse_usd_cents(f"${m}")
        if parsed is not None:
            cents_list.append(parsed)

    if not cents_list:
        if re.search(r"\bfree\b", text, re.IGNORECASE):
            return 0, 0
        return None, None

    if len(cents_list) == 1:
        return cents_list[0], cents_list[0]

    # When multiple prices appear on one card (regular + sale), lower is current, higher is regular
    return min(cents_list), max(cents_list)


def looks_like_challenge(page: Page) -> bool:
    """
    Check page title and visible body text (never raw <head> scripts/CSP headers)
    so normal CDNs mentioning 'cloudflare' in meta tags do not false-trigger.
    """
    try:
        title = page.title().lower()
    except Exception:
        title = ""

    try:
        body_text = page.locator("body").inner_text(timeout=2000)[:2500].lower()
    except Exception:
        body_text = ""

    combined = f"{title}\n{body_text}"
    markers = (
        "verify you are human",
        "are you a robot",
        "access denied",
        "attention required! | cloudflare",
        "just a moment...",
        "enable javascript and cookies to continue",
        "pardon our interruption",
    )
    return any(m in combined for m in markers)


def extract_json_ld_offer(page: Page) -> tuple[int | None, int | None, str]:
    """Inspect application/ld+json blocks for Product/Offer pricing."""
    scripts = page.locator('script[type="application/ld+json"]')
    count = scripts.count()
    for idx in range(count):
        try:
            raw = scripts.nth(idx).inner_text(timeout=1000)
            data = json.loads(raw)
        except Exception:
            continue

        stack: list[Any] = data if isinstance(data, list) else [data]
        while stack:
            node = stack.pop(0)
            if not isinstance(node, dict):
                continue
            if "@graph" in node and isinstance(node["@graph"], list):
                stack.extend(node["@graph"])
            offers = node.get("offers")
            if offers:
                offer = offers[0] if isinstance(offers, list) else offers
                if isinstance(offer, dict):
                    currency = str(offer.get("priceCurrency") or "USD")
                    current = parse_usd_cents(
                        str(offer.get("price") or offer.get("lowPrice") or "")
                    )
                    regular = parse_usd_cents(str(offer.get("highPrice") or ""))
                    if current is not None:
                        return current, regular, currency
    return None, None, "USD"


def extract_meta_price(page: Page) -> int | None:
    for selector in (
        'meta[property="product:price:amount"]',
        'meta[property="og:price:amount"]',
        'meta[itemprop="price"]',
    ):
        loc = page.locator(selector).first
        if loc.count() > 0:
            content = loc.get_attribute("content")
            parsed = parse_usd_cents(content)
            if parsed is not None:
                return parsed
    return None


def compute_discount(current_cents: int | None, regular_cents: int | None) -> int:
    if (
        current_cents is None
        or regular_cents is None
        or regular_cents <= 0
        or current_cents >= regular_cents
    ):
        return 0
    return max(0, min(100, round(((regular_cents - current_cents) / regular_cents) * 100)))


class BasePlaywrightScraper(BasePriceFetcher):
    """
    Shared Playwright scraper runner executing sync_playwright inside a worker
    thread so FastAPI/uvicorn on Windows avoids SelectorEventLoop subprocess errors.
    """

    storefront_code: str = ""
    locale: str = "en-US"

    def run_with_context(
        self, context: BrowserContext, title: str, store_url: str | None
    ) -> PriceQuote:
        page = context.new_page()
        page.set_default_timeout(18000)
        try:
            return self.scrape_page(page, title=title, store_url=store_url)
        except PlaywrightTimeoutError:
            return PriceQuote(
                storefront_code=self.storefront_code,
                current_price_cents=None,
                store_url=store_url,
                error="Store page timed out",
            )
        except Exception as exc:
            err_msg = str(exc).strip() or type(exc).__name__
            return PriceQuote(
                storefront_code=self.storefront_code,
                current_price_cents=None,
                store_url=store_url,
                error=err_msg[:220],
            )
        finally:
            page.close()

    def _run_sync(self, title: str, store_url: str | None) -> list[PriceQuote]:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context: BrowserContext = browser.new_context(
                locale=self.locale,
                viewport={"width": 1280, "height": 800},
                user_agent=(
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/134.0.0.0 Safari/537.36"
                ),
            )
            try:
                return [self.run_with_context(context, title=title, store_url=store_url)]
            finally:
                context.close()
                browser.close()

    async def fetch_prices(
        self, title: str, external_key: str | None = None
    ) -> list[PriceQuote]:
        return await asyncio.to_thread(self._run_sync, title, external_key)

    @abstractmethod
    def scrape_page(self, page: Page, title: str, store_url: str | None) -> PriceQuote:
        raise NotImplementedError
