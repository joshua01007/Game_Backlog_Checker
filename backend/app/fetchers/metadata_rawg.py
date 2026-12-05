import time
import httpx

from app.config import settings
from app.fetchers.cheapshark import DEFAULT_HEADERS, search_cheapshark_games

RAWG_SEARCH_URL = "https://api.rawg.io/api/games"
_CACHE_TTL_SECONDS = 300.0
_MAX_CACHE_ENTRIES = 128

_http_client: httpx.AsyncClient | None = None
_search_cache: dict[str, tuple[float, tuple[str, list[dict]]]] = {}


def _get_client() -> httpx.AsyncClient:
    global _http_client
    if _http_client is None or _http_client.is_closed:
        _http_client = httpx.AsyncClient(headers=DEFAULT_HEADERS, timeout=10.0)
    return _http_client


async def search_game_metadata(query: str, limit: int = 8) -> tuple[str, list[dict]]:
    """
    Search games via RAWG when RAWG_API_KEY is configured, otherwise fall back
    to CheapShark's keyless search endpoint so local search always works.
    Uses a shared keep-alive client and short-lived cache for snappy typeahead.
    """
    api_key = settings.rawg_api_key.strip()
    cache_key = f"{'rawg' if api_key else 'cs'}:{limit}:{query.strip().lower()}"
    now = time.monotonic()

    cached = _search_cache.get(cache_key)
    if cached is not None and (now - cached[0]) < _CACHE_TTL_SECONDS:
        return cached[1]

    if not api_key:
        results = await search_cheapshark_games(query, limit=limit)
        payload = ("cheapshark", results)
    else:
        client = _get_client()
        resp = await client.get(
            RAWG_SEARCH_URL,
            params={"key": api_key, "search": query, "page_size": limit},
        )
        resp.raise_for_status()
        data = resp.json()

        results = []
        for item in data.get("results", []):
            released = item.get("released") or ""
            release_year = (
                int(released[:4]) if len(released) >= 4 and released[:4].isdigit() else None
            )
            results.append(
                {
                    "title": str(item.get("name", "")).strip(),
                    "external_id": str(item.get("id", "")),
                    "metadata_source": "rawg",
                    "cover_url": item.get("background_image") or None,
                    "release_year": release_year,
                }
            )
        payload = ("rawg", results)

    if len(_search_cache) >= _MAX_CACHE_ENTRIES:
        oldest_key = min(_search_cache, key=lambda k: _search_cache[k][0])
        _search_cache.pop(oldest_key, None)
    _search_cache[cache_key] = (now, payload)
    return payload
