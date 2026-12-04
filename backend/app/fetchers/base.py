from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass(slots=True)
class PriceQuote:
    """Normalized price payload returned by any storefront fetcher or scraper."""

    storefront_code: str
    current_price_cents: int | None
    regular_price_cents: int | None = None
    currency: str = "USD"
    discount_percent: int = 0
    store_url: str | None = None
    external_game_key: str | None = None
    error: str | None = None


class BasePriceFetcher(ABC):
    """Contract implemented by API fetchers (CheapShark) and Playwright scrapers."""

    @abstractmethod
    async def fetch_prices(self, title: str, external_key: str | None = None) -> list[PriceQuote]:
        """Fetch normalized prices for a game across one or more storefronts."""
        raise NotImplementedError
