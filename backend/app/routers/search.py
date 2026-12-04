import httpx
from fastapi import APIRouter, HTTPException, Query

from app.fetchers.metadata_rawg import search_game_metadata
from app.schemas import SearchResponse, SearchResultOut

router = APIRouter(prefix="/api/search", tags=["search"])


@router.get("", response_model=SearchResponse)
async def search_games(q: str = Query(..., min_length=1, max_length=120)) -> SearchResponse:
    try:
        source, items = await search_game_metadata(q.strip(), limit=8)
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Metadata search failed: {exc}",
        ) from exc

    return SearchResponse(
        source=source,
        results=[SearchResultOut(**item) for item in items],
    )
