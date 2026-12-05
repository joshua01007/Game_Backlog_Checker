import asyncio
import sqlite3
import time
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright

from app.fetchers.base import PriceQuote
from app.fetchers.cheapshark import CheapSharkFetcher
from app.fetchers.scrapers.base_playwright import BasePlaywrightScraper
from app.fetchers.scrapers.nintendo import NintendoScraper
from app.fetchers.scrapers.playstation import PlayStationScraper
from app.fetchers.scrapers.xbox import XboxScraper


class PriceSyncService:
    """Coordinates PC API fetchers and Playwright console scrapers into SQLite."""

    def __init__(self) -> None:
        self._cheapshark = CheapSharkFetcher()
        self._console_scrapers: dict[str, BasePlaywrightScraper] = {
            "playstation": PlayStationScraper(),
            "xbox": XboxScraper(),
            "nintendo": NintendoScraper(),
        }

    async def _fetch_pc_quotes(
        self,
        semaphore: asyncio.Semaphore,
        title: str,
        cheapshark_key: str | None,
    ) -> tuple[list[PriceQuote], list[str]]:
        async with semaphore:
            try:
                return await self._cheapshark.fetch_prices(
                    title=title, external_key=cheapshark_key
                ), []
            except Exception as exc:
                detail = str(exc).strip() or type(exc).__name__
                return [], [f"{title} (CheapShark): {detail}"]

    def _scrape_single_storefront_sync(
        self,
        code: str,
        jobs: list[tuple[int, str, str | None]],
    ) -> dict[int, PriceQuote]:
        """Run one dedicated headless Chromium session for a single console storefront."""
        scraper = self._console_scrapers[code]
        quotes_by_game: dict[int, PriceQuote] = {}
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                locale="en-US",
                viewport={"width": 1280, "height": 800},
                user_agent=(
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/134.0.0.0 Safari/537.36"
                ),
            )
            try:
                for idx, (gid, title, custom_url) in enumerate(jobs):
                    quotes_by_game[gid] = scraper.run_with_context(
                        context, title=title, store_url=custom_url
                    )
                    if idx + 1 < len(jobs):
                        # Reset hash SPA state cleanly (especially Nintendo #q=...) & pace PS Store requests
                        if code == "nintendo":
                            page = context.new_page()
                            try:
                                page.goto("about:blank")
                            finally:
                                page.close()
                        time.sleep(1.2 if code == "playstation" else 0.35)
            finally:
                context.close()
                browser.close()
        return quotes_by_game

    async def refresh_prices(
        self,
        db: sqlite3.Connection,
        game_id: int | None = None,
        include_console: bool = False,
    ) -> tuple[int, int, list[str]]:
        storefront_rows = db.execute("SELECT id, code FROM storefronts").fetchall()
        storefront_id_by_code = {row["code"]: row["id"] for row in storefront_rows}

        if game_id is not None:
            game_rows = db.execute(
                "SELECT id, title, external_id, metadata_source FROM games WHERE id = ?",
                (game_id,),
            ).fetchall()
        else:
            game_rows = db.execute(
                "SELECT id, title, external_id, metadata_source FROM games ORDER BY id ASC"
            ).fetchall()

        if not game_rows:
            return 0, 0, []

        existing_keys: dict[int, str] = {}
        custom_console_urls_by_game: dict[int, dict[str, str]] = {}

        price_meta_rows = db.execute(
            """
            SELECT gp.game_id, s.code, s.fetcher_type, gp.external_game_key,
                   gp.store_url, gp.is_custom_url
            FROM game_prices gp
            JOIN storefronts s ON s.id = gp.storefront_id
            """
        ).fetchall()
        for row in price_meta_rows:
            if row["fetcher_type"] == "cheapshark" and row["external_game_key"]:
                existing_keys[row["game_id"]] = row["external_game_key"]
            if (
                row["fetcher_type"] != "cheapshark"
                and row["is_custom_url"]
                and row["store_url"]
            ):
                custom_console_urls_by_game.setdefault(row["game_id"], {})[row["code"]] = row[
                    "store_url"
                ]

        semaphore = asyncio.Semaphore(3)
        pc_tasks = []
        for g in game_rows:
            cs_key = existing_keys.get(g["id"])
            if not cs_key and g["metadata_source"] == "cheapshark":
                cs_key = g["external_id"]
            pc_tasks.append(self._fetch_pc_quotes(semaphore, g["title"], cs_key))

        if include_console:
            store_tasks = [
                asyncio.to_thread(
                    self._scrape_single_storefront_sync,
                    code,
                    [
                        (
                            g["id"],
                            g["title"],
                            custom_console_urls_by_game.get(g["id"], {}).get(code),
                        )
                        for g in game_rows
                    ],
                )
                for code in self._console_scrapers
            ]
            pc_results, store_results = await asyncio.gather(
                asyncio.gather(*pc_tasks),
                asyncio.gather(*store_tasks),
            )
            console_quotes_by_game: dict[int, list[PriceQuote]] = {
                g["id"]: [] for g in game_rows
            }
            for per_store_dict in store_results:
                for gid, quote in per_store_dict.items():
                    console_quotes_by_game[gid].append(quote)
        else:
            pc_results = await asyncio.gather(*pc_tasks)
            console_quotes_by_game = {}

        now_iso = datetime.now(timezone.utc).isoformat()
        updated_quotes = 0
        all_errors: list[str] = []

        for game_row, (pc_quotes, pc_errors) in zip(game_rows, pc_results, strict=True):
            all_errors.extend(pc_errors)
            combined_quotes = list(pc_quotes) + console_quotes_by_game.get(game_row["id"], [])
            for quote in combined_quotes:
                sf_id = storefront_id_by_code.get(quote.storefront_code)
                if sf_id is None:
                    continue
                db.execute(
                    """
                    INSERT INTO game_prices (
                        game_id,
                        storefront_id,
                        external_game_key,
                        store_url,
                        is_custom_url,
                        current_price_cents,
                        regular_price_cents,
                        currency,
                        discount_percent,
                        last_fetched_at,
                        fetch_error
                    )
                    VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(game_id, storefront_id) DO UPDATE SET
                        external_game_key = excluded.external_game_key,
                        store_url = CASE
                            WHEN game_prices.is_custom_url = 1
                                THEN COALESCE(excluded.store_url, game_prices.store_url)
                            ELSE excluded.store_url
                        END,
                        current_price_cents = excluded.current_price_cents,
                        regular_price_cents = excluded.regular_price_cents,
                        currency = excluded.currency,
                        discount_percent = excluded.discount_percent,
                        last_fetched_at = excluded.last_fetched_at,
                        fetch_error = excluded.fetch_error
                    """,
                    (
                        game_row["id"],
                        sf_id,
                        quote.external_game_key,
                        quote.store_url,
                        quote.current_price_cents,
                        quote.regular_price_cents,
                        quote.currency,
                        quote.discount_percent,
                        now_iso,
                        quote.error,
                    ),
                )
                updated_quotes += 1

        db.commit()
        return len(game_rows), updated_quotes, all_errors


price_sync_service = PriceSyncService()
