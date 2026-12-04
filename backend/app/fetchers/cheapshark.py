from decimal import Decimal, InvalidOperation
import httpx

from app.fetchers.base import BasePriceFetcher, PriceQuote
from app.fetchers.title_matcher import pick_best_title_match, score_title_match

CHEAPSHARK_BASE_URL = "https://www.cheapshark.com/api/1.0"
DEFAULT_HEADERS = {"User-Agent": "ZeBacklogLocal/0.2 (local-pc-app)"}

# Maps CheapShark storeName (lowercased) to our local storefronts.code
STORE_NAME_TO_CODE = {
    "steam": "steam",
    "gog": "gog",
    "epic games store": "epic",
}

# Known active CheapShark store IDs used as fallback if /stores lookup fails
FALLBACK_STORE_ID_TO_CODE = {
    "1": "steam",
    "7": "gog",
    "25": "epic",
}


def _to_cents(raw_price: str | float | int | None) -> int | None:
    if raw_price is None:
        return None
    try:
        return int((Decimal(str(raw_price)) * 100).quantize(Decimal("1")))
    except (InvalidOperation, ValueError):
        return None


def _to_discount_percent(raw_savings: str | float | None) -> int:
    if raw_savings is None:
        return 0
    try:
        return max(0, min(100, int(round(float(raw_savings)))))
    except (TypeError, ValueError):
        return 0


class CheapSharkFetcher(BasePriceFetcher):
    """Fetches normalized PC storefront prices (Steam, Epic, GOG) from CheapShark."""

    def __init__(self) -> None:
        self._store_map: dict[str, str] | None = None

    async def _get_store_map(self, client: httpx.AsyncClient) -> dict[str, str]:
        if self._store_map is not None:
            return self._store_map

        try:
            resp = await client.get(f"{CHEAPSHARK_BASE_URL}/stores")
            resp.raise_for_status()
            mapping: dict[str, str] = {}
            for store in resp.json():
                if not store.get("isActive"):
                    continue
                name = str(store.get("storeName", "")).strip().lower()
                code = STORE_NAME_TO_CODE.get(name)
                if code:
                    mapping[str(store["storeID"])] = code
            self._store_map = mapping or dict(FALLBACK_STORE_ID_TO_CODE)
        except httpx.HTTPError:
            self._store_map = dict(FALLBACK_STORE_ID_TO_CODE)

        return self._store_map

    async def _fetch_verified_game_payload(
        self, client: httpx.AsyncClient, title: str, external_key: str | None
    ) -> tuple[str | None, dict | None]:
        # If we have a cached CheapShark gameID, verify its title still strictly matches
        if external_key:
            resp = await client.get(f"{CHEAPSHARK_BASE_URL}/games", params={"id": external_key})
            if resp.status_code == 200:
                payload = resp.json()
                info_title = str((payload.get("info") or {}).get("title") or "")
                if info_title and score_title_match(title, info_title) is not None:
                    return external_key, payload

        # Search CheapShark and strictly pick only a matching title (never guess candidates[0])
        resp = await client.get(
            f"{CHEAPSHARK_BASE_URL}/games",
            params={"title": title, "limit": 15},
        )
        resp.raise_for_status()
        candidates = resp.json()
        if not candidates:
            return None, None

        match = pick_best_title_match(
            title,
            [(str(c.get("external", "")), str(c["gameID"])) for c in candidates if c.get("gameID")],
        )
        if match is None:
            return None, None

        detail_resp = await client.get(f"{CHEAPSHARK_BASE_URL}/games", params={"id": match.item})
        detail_resp.raise_for_status()
        return match.item, detail_resp.json()

    async def fetch_prices(
        self, title: str, external_key: str | None = None
    ) -> list[PriceQuote]:
        last_exc: Exception | None = None
        for attempt in range(2):
            try:
                async with httpx.AsyncClient(headers=DEFAULT_HEADERS, timeout=20.0) as client:
                    store_map = await self._get_store_map(client)
                    game_id, payload = await self._fetch_verified_game_payload(
                        client, title, external_key
                    )
                break
            except httpx.TimeoutException as exc:
                last_exc = exc
                if attempt == 0:
                    continue
                raise RuntimeError("CheapShark request timed out") from last_exc
        if not game_id or not payload:
            return [
                PriceQuote(
                    storefront_code=code,
                    current_price_cents=None,
                    store_url=None,
                    external_game_key=None,
                    error="No matching title found on CheapShark",
                )
                for code in ("steam", "epic", "gog")
            ]

        deals_by_code: dict[str, dict] = {}
        for deal in payload.get("deals", []):
            code = store_map.get(str(deal.get("storeID")))
            if not code:
                continue
            current_cents = _to_cents(deal.get("price"))
            existing = deals_by_code.get(code)
            if existing is None or (
                current_cents is not None
                and (existing["cents"] is None or current_cents < existing["cents"])
            ):
                deals_by_code[code] = {"deal": deal, "cents": current_cents}

        quotes: list[PriceQuote] = []
        for code in ("steam", "epic", "gog"):
            entry = deals_by_code.get(code)
            if entry is None:
                quotes.append(
                    PriceQuote(
                        storefront_code=code,
                        current_price_cents=None,
                        store_url=None,
                        external_game_key=game_id,
                    )
                )
                continue

            deal = entry["deal"]
            deal_id = deal.get("dealID")
            quotes.append(
                PriceQuote(
                    storefront_code=code,
                    current_price_cents=entry["cents"],
                    regular_price_cents=_to_cents(deal.get("retailPrice")),
                    currency="USD",
                    discount_percent=_to_discount_percent(deal.get("savings")),
                    store_url=(
                        f"https://www.cheapshark.com/redirect?dealID={deal_id}"
                        if deal_id
                        else None
                    ),
                    external_game_key=game_id,
                )
            )
        return quotes


async def search_cheapshark_games(query: str, limit: int = 8) -> list[dict]:
    """Fallback title/cover search using CheapShark when RAWG_API_KEY is unset."""
    async with httpx.AsyncClient(headers=DEFAULT_HEADERS, timeout=10.0) as client:
        resp = await client.get(
            f"{CHEAPSHARK_BASE_URL}/games",
            params={"title": query, "limit": limit},
        )
        resp.raise_for_status()
        items = resp.json()

    results: list[dict] = []
    for item in items:
        results.append(
            {
                "title": str(item.get("external", "")).strip(),
                "external_id": str(item.get("gameID", "")),
                "metadata_source": "cheapshark",
                "cover_url": item.get("thumb") or None,
                "release_year": None,
            }
        )
    return results
