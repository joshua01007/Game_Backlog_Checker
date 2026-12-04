import sqlite3
from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db
from app.schemas import PriceRefreshRequest, PriceRefreshResponse
from app.services.price_sync import price_sync_service

router = APIRouter(prefix="/api/prices", tags=["prices"])


@router.post("/refresh", response_model=PriceRefreshResponse)
async def refresh_prices(
    payload: PriceRefreshRequest | None = None,
    db: sqlite3.Connection = Depends(get_db),
) -> PriceRefreshResponse:
    target_game_id = payload.game_id if payload else None
    include_console = payload.include_console if payload else False

    if target_game_id is not None:
        exists = db.execute("SELECT 1 FROM games WHERE id = ?", (target_game_id,)).fetchone()
        if exists is None:
            raise HTTPException(status_code=404, detail="Game not found")

    refreshed_games, updated_quotes, errors = await price_sync_service.refresh_prices(
        db, game_id=target_game_id, include_console=include_console
    )
    return PriceRefreshResponse(
        refreshed_games=refreshed_games,
        updated_quotes=updated_quotes,
        errors=errors,
    )
