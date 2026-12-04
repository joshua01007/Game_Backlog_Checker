from urllib.parse import quote
from playwright.sync_api import Page

from app.fetchers.base import PriceQuote
from app.fetchers.scrapers.base_playwright import (
    BasePlaywrightScraper,
    clean_search_query,
    compute_discount,
    extract_json_ld_offer,
    extract_meta_price,
    extract_prices_from_card_text,
    looks_like_challenge,
    parse_usd_cents,
)
from app.fetchers.title_matcher import pick_best_title_match, score_title_match


class NintendoScraper(BasePlaywrightScraper):
    """Playwright scraper for Nintendo eShop (US) with strict title matching."""

    storefront_code = "nintendo"

    def _search_card(self, page: Page, title: str) -> tuple[str, str] | None:
        search_url = (
            f"https://www.nintendo.com/us/search/#q={quote(clean_search_query(title))}"
            "&p=1&cat=gme&sort=df"
        )
        # Navigate cleanly off any prior /us/search/# hash URL so Algolia re-runs fresh
        page.goto(search_url, wait_until="domcontentloaded", timeout=18000)
        try:
            page.wait_for_selector('a[href*="/store/products/"]', timeout=9000)
        except Exception:
            pass

        if looks_like_challenge(page):
            raise RuntimeError("Nintendo eShop presented a verification gate")

        raw_items = page.eval_on_selector_all(
            'a[href*="/store/products/"]',
            """els => els.slice(0, 20).map(e => ({
                href: e.getAttribute("href") || "",
                text: (e.innerText || "").trim(),
                aria: e.getAttribute("aria-label") || ""
            }))""",
        )
        candidates: list[tuple[str, tuple[str, str]]] = []
        for item in raw_items:
            href = item["href"]
            card_title = item["aria"].strip() if item["aria"] else ""
            if not card_title and item["text"]:
                card_title = item["text"].splitlines()[0].strip()
            if not href or not card_title:
                continue
            full_url = href if href.startswith("http") else f"https://www.nintendo.com{href}"
            candidates.append((card_title, (full_url, item["text"])))

        matched = pick_best_title_match(title, candidates)
        return matched.item if matched else None

    def scrape_page(self, page: Page, title: str, store_url: str | None) -> PriceQuote:
        is_custom = bool(store_url)
        target_url = store_url

        if not is_custom:
            card = self._search_card(page, title)
            if not card:
                return PriceQuote(
                    storefront_code=self.storefront_code,
                    current_price_cents=None,
                    store_url=None,
                    error="No matching Nintendo eShop product found",
                )
            target_url, card_text = card
            card_current, card_regular = extract_prices_from_card_text(card_text)
            if card_current is not None:
                return PriceQuote(
                    storefront_code=self.storefront_code,
                    current_price_cents=card_current,
                    regular_price_cents=card_regular or card_current,
                    currency="USD",
                    discount_percent=compute_discount(card_current, card_regular),
                    store_url=target_url,
                )

        assert target_url is not None
        page.goto(target_url, wait_until="domcontentloaded", timeout=18000)
        try:
            page.wait_for_selector(
                'h1, [data-testid="price"], span[class*="Price"], script[type="application/ld+json"]',
                timeout=8000,
            )
        except Exception:
            pass

        if looks_like_challenge(page):
            return PriceQuote(
                storefront_code=self.storefront_code,
                current_price_cents=None,
                store_url=target_url if is_custom else None,
                error="Nintendo eShop presented a verification gate",
            )

        if not is_custom and page.locator("h1").count() > 0:
            h1_title = page.locator("h1").first.inner_text().strip()
            if h1_title and score_title_match(title, h1_title) is None:
                return PriceQuote(
                    storefront_code=self.storefront_code,
                    current_price_cents=None,
                    store_url=None,
                    error="No matching Nintendo eShop product found",
                )

        current_cents, regular_cents, currency = extract_json_ld_offer(page)
        if current_cents is None:
            current_cents = extract_meta_price(page)

        if current_cents is None:
            for selector in (
                '[data-testid="price"]',
                'span[class*="Price"]',
                'div[class*="price"]',
            ):
                loc = page.locator(selector).first
                if loc.count() > 0:
                    current_cents = parse_usd_cents(loc.inner_text())
                    if current_cents is not None:
                        break

        return PriceQuote(
            storefront_code=self.storefront_code,
            current_price_cents=current_cents,
            regular_price_cents=regular_cents or current_cents,
            currency=currency,
            discount_percent=compute_discount(current_cents, regular_cents),
            store_url=target_url,
            error=None if current_cents is not None else "Price element not detected on page",
        )
