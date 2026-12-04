import sqlite3
from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import get_db, init_db
from app.routers.categories import router as categories_router
from app.routers.games import router as games_router
from app.routers.prices import router as prices_router
from app.routers.search import router as search_router
from app.schemas import HealthResponse, StatsResponse, StorefrontOut


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="ZeBacklog Local API",
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(games_router)
app.include_router(categories_router)
app.include_router(prices_router)
app.include_router(search_router)


@app.get("/api/health", response_model=HealthResponse, tags=["system"])
def health_check(db: sqlite3.Connection = Depends(get_db)) -> HealthResponse:
    row = db.execute("SELECT COUNT(*) AS cnt FROM storefronts").fetchone()
    return HealthResponse(
        status="ok",
        database=settings.resolved_db_path.name,
        storefront_count=row["cnt"],
        rawg_configured=bool(settings.rawg_api_key.strip()),
    )


@app.get("/api/stats", response_model=StatsResponse, tags=["system"])
def get_stats(db: sqlite3.Connection = Depends(get_db)) -> StatsResponse:
    row = db.execute(
        """
        SELECT
            COUNT(*) AS total_games,
            COALESCE(SUM(CASE WHEN status = 'backlog' THEN 1 ELSE 0 END), 0) AS backlog_games,
            COALESCE(SUM(CASE WHEN status = 'playing' THEN 1 ELSE 0 END), 0) AS playing_games,
            COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_games
        FROM games
        """
    ).fetchone()
    total = row["total_games"]
    completed = row["completed_games"]
    percent = round((completed / total) * 100, 1) if total > 0 else 0.0
    return StatsResponse(
        total_games=total,
        backlog_games=row["backlog_games"],
        playing_games=row["playing_games"],
        completed_games=completed,
        completion_percent=percent,
    )


@app.get("/api/storefronts", response_model=list[StorefrontOut], tags=["storefronts"])
def list_storefronts(db: sqlite3.Connection = Depends(get_db)) -> list[StorefrontOut]:
    rows = db.execute(
        """
        SELECT id, code, display_name, platform_family, fetcher_type
        FROM storefronts
        ORDER BY id ASC
        """
    ).fetchall()
    return [
        StorefrontOut(
            id=r["id"],
            code=r["code"],
            display_name=r["display_name"],
            platform_family=r["platform_family"],
            fetcher_type=r["fetcher_type"],
        )
        for r in rows
    ]
