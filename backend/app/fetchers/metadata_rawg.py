import httpx

from app.config import settings
from app.fetchers.cheapshark import DEFAULT_HEADERS, search_cheapshark_games

RAWG_SEARCH_URL = "https://api.rawg.io/api/games"


async def search_game_metadata(query: str, limit: int = 8) -> tuple[str, list[dict]]:
    """
    Search games via RAWG when RAWG_API_KEY is configured, otherwise fall back
    to CheapShark's keyless search endpoint so local search always works.
    """
    api_key = settings.rawg_api_key.strip()
    if not api_key:
        results = await search_cheapshark_games(query, limit=limit)
        return "cheapshark", results

    async with httpx.AsyncClient(headers=DEFAULT_HEADERS, timeout=10.0) as client:
        resp = await client.get(
            RAWG_SEARCH_URL,
            params={"key": api_key, "search": query, "page_size": limit},
        )
        resp.raise_for_status()
        data = resp.json()

    results: list[dict] = []
    for item in data.get("results", []):
        released = item.get("released") or ""
        release_year = int(released[:4]) if len(released) >= 4 and released[:4].isdigit() else None
        results.append(
            {
                "title": str(item.get("name", "")).strip(),
                "external_id": str(item.get("id", "")),
                "metadata_source": "rawg",
                "cover_url": item.get("background_image") or None,
                "release_year": release_year,
            }
        )
    return "rawg", results
