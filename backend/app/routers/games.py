import sqlite3
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.database import get_db
from app.routers.categories import sync_category_counts
from app.schemas import (
    CategoryOut,
    GameCategoriesUpdate,
    GameCreate,
    GameOut,
    GamePriceOut,
    GameStatus,
    GameUpdate,
    StoreLinksUpdate,
)
from app.services.price_sync import price_sync_service

router = APIRouter(prefix="/api/games", tags=["games"])


def _fetch_enriched_games(
    db: sqlite3.Connection,
    game_ids: list[int] | None = None,
    category_id: int | None = None,
    game_status: GameStatus | None = None,
) -> list[GameOut]:
    where_clauses: list[str] = []
    params: list[object] = []

    if game_ids is not None:
        if not game_ids:
            return []
        placeholders = ",".join("?" for _ in game_ids)
        where_clauses.append(f"g.id IN ({placeholders})")
        params.extend(game_ids)

    if category_id is not None:
        where_clauses.append(
            "EXISTS (SELECT 1 FROM game_categories gc WHERE gc.game_id = g.id AND gc.category_id = ?)"
        )
        params.append(category_id)

    if game_status is not None:
        where_clauses.append("g.status = ?")
        params.append(game_status)

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""
    game_rows = db.execute(
        f"""
        SELECT g.id, g.title, g.status, g.release_year, g.cover_url,
               g.external_id, g.metadata_source, g.notes, g.created_at, g.completed_at
        FROM games g
        {where_sql}
        ORDER BY g.created_at DESC, g.id DESC
        """,
        params,
    ).fetchall()

    if not game_rows:
        return []

    ids = [r["id"] for r in game_rows]
    id_placeholders = ",".join("?" for _ in ids)

    cat_rows = db.execute(
        f"""
        SELECT gc.game_id, c.id, c.name, c.color, c.sort_order, c.game_count
        FROM game_categories gc
        JOIN categories c ON c.id = gc.category_id
        WHERE gc.game_id IN ({id_placeholders})
        ORDER BY c.sort_order ASC, c.name COLLATE NOCASE ASC
        """,
        ids,
    ).fetchall()

    cats_by_game: dict[int, list[CategoryOut]] = {}
    for cr in cat_rows:
        cats_by_game.setdefault(cr["game_id"], []).append(
            CategoryOut(
                id=cr["id"],
                name=cr["name"],
                color=cr["color"],
                sort_order=cr["sort_order"],
                game_count=cr["game_count"],
            )
        )

    price_rows = db.execute(
        f"""
        SELECT gp.game_id, s.code AS storefront_code, gp.current_price_cents,
               gp.regular_price_cents, gp.currency, gp.discount_percent,
               gp.store_url, gp.last_fetched_at, gp.fetch_error
        FROM game_prices gp
        JOIN storefronts s ON s.id = gp.storefront_id
        WHERE gp.game_id IN ({id_placeholders})
        """,
        ids,
    ).fetchall()

    prices_by_game: dict[int, dict[str, GamePriceOut]] = {}
    for pr in price_rows:
        prices_by_game.setdefault(pr["game_id"], {})[pr["storefront_code"]] = GamePriceOut(
            storefront_code=pr["storefront_code"],
            current_price_cents=pr["current_price_cents"],
            regular_price_cents=pr["regular_price_cents"],
            currency=pr["currency"],
            discount_percent=pr["discount_percent"],
            store_url=pr["store_url"],
            last_fetched_at=pr["last_fetched_at"],
            fetch_error=pr["fetch_error"],
        )

    output: list[GameOut] = []
    for row in game_rows:
        gid = row["id"]
        game_prices = prices_by_game.get(gid, {})
        lowest_cents: int | None = None
        lowest_code: str | None = None
        for code, p in game_prices.items():
            if p.current_price_cents is not None and (
                lowest_cents is None or p.current_price_cents < lowest_cents
            ):
                lowest_cents = p.current_price_cents
                lowest_code = code

        output.append(
            GameOut(
                id=gid,
                title=row["title"],
                status=row["status"],
                release_year=row["release_year"],
                cover_url=row["cover_url"],
                external_id=row["external_id"],
                metadata_source=row["metadata_source"],
                notes=row["notes"],
                created_at=row["created_at"],
                completed_at=row["completed_at"],
                categories=cats_by_game.get(gid, []),
                prices=game_prices,
                lowest_price_cents=lowest_cents,
                lowest_storefront_code=lowest_code,
            )
        )
    return output


def _assign_categories(db: sqlite3.Connection, game_id: int, category_ids: list[int]) -> None:
    unique_ids = list(dict.fromkeys(category_ids))
    if unique_ids:
        placeholders = ",".join("?" for _ in unique_ids)
        found = db.execute(
            f"SELECT id FROM categories WHERE id IN ({placeholders})",
            unique_ids,
        ).fetchall()
        if len(found) != len(unique_ids):
            raise HTTPException(status_code=400, detail="One or more category IDs do not exist")

    db.execute("DELETE FROM game_categories WHERE game_id = ?", (game_id,))
    for cid in unique_ids:
        db.execute(
            "INSERT INTO game_categories (game_id, category_id) VALUES (?, ?)",
            (game_id, cid),
        )
    sync_category_counts(db)


@router.get("", response_model=list[GameOut])
def list_games(
    category_id: int | None = Query(default=None),
    status_filter: GameStatus | None = Query(default=None, alias="status"),
    db: sqlite3.Connection = Depends(get_db),
) -> list[GameOut]:
    return _fetch_enriched_games(db, category_id=category_id, game_status=status_filter)


@router.post("", response_model=GameOut, status_code=status.HTTP_201_CREATED)
async def create_game(
    payload: GameCreate, db: sqlite3.Connection = Depends(get_db)
) -> GameOut:
    completed_at = (
        datetime.now(timezone.utc).isoformat() if payload.status == "completed" else None
    )
    cursor = db.execute(
        """
        INSERT INTO games (
            title, external_id, metadata_source, status, release_year, cover_url, notes, completed_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            payload.title.strip(),
            payload.external_id,
            payload.metadata_source or "manual",
            payload.status,
            payload.release_year,
            payload.cover_url,
            payload.notes,
            completed_at,
        ),
    )
    game_id = int(cursor.lastrowid)

    if payload.category_ids:
        _assign_categories(db, game_id, payload.category_ids)

    db.commit()

    if payload.fetch_prices_on_add:
        try:
            await price_sync_service.refresh_prices(db, game_id=game_id)
        except Exception:
            pass

    return _fetch_enriched_games(db, game_ids=[game_id])[0]


@router.patch("/{game_id}", response_model=GameOut)
def update_game(
    game_id: int, payload: GameUpdate, db: sqlite3.Connection = Depends(get_db)
) -> GameOut:
    existing = db.execute(
        "SELECT id, title, status, notes, completed_at FROM games WHERE id = ?",
        (game_id,),
    ).fetchone()
    if existing is None:
        raise HTTPException(status_code=404, detail="Game not found")

    new_title = payload.title.strip() if payload.title is not None else existing["title"]
    new_status = payload.status if payload.status is not None else existing["status"]
    new_notes = payload.notes if payload.notes is not None else existing["notes"]

    if new_status == "completed" and existing["status"] != "completed":
        completed_at = datetime.now(timezone.utc).isoformat()
    elif new_status != "completed":
        completed_at = None
    else:
        completed_at = existing["completed_at"]

    db.execute(
        """
        UPDATE games
        SET title = ?, status = ?, notes = ?, completed_at = ?
        WHERE id = ?
        """,
        (new_title, new_status, new_notes, completed_at, game_id),
    )
    db.commit()
    return _fetch_enriched_games(db, game_ids=[game_id])[0]


@router.put("/{game_id}/categories", response_model=GameOut)
def set_game_categories(
    game_id: int,
    payload: GameCategoriesUpdate,
    db: sqlite3.Connection = Depends(get_db),
) -> GameOut:
    existing = db.execute("SELECT id FROM games WHERE id = ?", (game_id,)).fetchone()
    if existing is None:
        raise HTTPException(status_code=404, detail="Game not found")

    _assign_categories(db, game_id, payload.category_ids)
    db.commit()
    return _fetch_enriched_games(db, game_ids=[game_id])[0]


@router.put("/{game_id}/store-links", response_model=GameOut)
def set_game_store_links(
    game_id: int,
    payload: StoreLinksUpdate,
    db: sqlite3.Connection = Depends(get_db),
) -> GameOut:
    existing = db.execute("SELECT id FROM games WHERE id = ?", (game_id,)).fetchone()
    if existing is None:
        raise HTTPException(status_code=404, detail="Game not found")

    sf_rows = db.execute("SELECT id, code FROM storefronts").fetchall()
    sf_by_code = {r["code"]: r["id"] for r in sf_rows}

    for code, raw_url in payload.links.items():
        sf_id = sf_by_code.get(code)
        if sf_id is None:
            continue
        cleaned_url = raw_url.strip() if raw_url else None
        if cleaned_url == "":
            cleaned_url = None
        is_custom = 1 if cleaned_url is not None else 0
        db.execute(
            """
            INSERT INTO game_prices (game_id, storefront_id, store_url, is_custom_url)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(game_id, storefront_id) DO UPDATE SET
                store_url = excluded.store_url,
                is_custom_url = excluded.is_custom_url
            """,
            (game_id, sf_id, cleaned_url, is_custom),
        )

    db.commit()
    return _fetch_enriched_games(db, game_ids=[game_id])[0]


@router.delete("/{game_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_game(game_id: int, db: sqlite3.Connection = Depends(get_db)) -> None:
    cursor = db.execute("DELETE FROM games WHERE id = ?", (game_id,))
    if cursor.rowcount == 0:
        db.rollback()
        raise HTTPException(status_code=404, detail="Game not found")
    sync_category_counts(db)
    db.commit()
