from typing import Literal
from pydantic import BaseModel, Field


GameStatus = Literal["backlog", "playing", "completed"]


class HealthResponse(BaseModel):
    status: str
    database: str
    storefront_count: int
    rawg_configured: bool


class StatsResponse(BaseModel):
    total_games: int
    backlog_games: int
    playing_games: int
    completed_games: int
    completion_percent: float


class StorefrontOut(BaseModel):
    id: int
    code: str
    display_name: str
    platform_family: Literal["pc", "console"]
    fetcher_type: str


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=60)
    color: str = Field(default="#6366f1", pattern=r"^#[0-9a-fA-F]{6}$")


class CategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=60)
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    sort_order: int | None = None


class CategoryOut(BaseModel):
    id: int
    name: str
    color: str
    sort_order: int
    game_count: int


class GamePriceOut(BaseModel):
    storefront_code: str
    current_price_cents: int | None
    regular_price_cents: int | None
    currency: str
    discount_percent: int
    store_url: str | None
    last_fetched_at: str | None
    fetch_error: str | None


class GameCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    status: GameStatus = "backlog"
    release_year: int | None = Field(default=None, ge=1970, le=2100)
    cover_url: str | None = None
    external_id: str | None = None
    metadata_source: str | None = None
    notes: str | None = None
    category_ids: list[int] = Field(default_factory=list)
    fetch_prices_on_add: bool = True


class GameUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    status: GameStatus | None = None
    notes: str | None = None


class GameCategoriesUpdate(BaseModel):
    category_ids: list[int] = Field(default_factory=list)


class GameOut(BaseModel):
    id: int
    title: str
    status: GameStatus
    release_year: int | None
    cover_url: str | None
    external_id: str | None
    metadata_source: str | None
    notes: str | None
    created_at: str
    completed_at: str | None
    categories: list[CategoryOut] = Field(default_factory=list)
    prices: dict[str, GamePriceOut] = Field(default_factory=dict)
    lowest_price_cents: int | None = None
    lowest_storefront_code: str | None = None


class SearchResultOut(BaseModel):
    title: str
    external_id: str
    metadata_source: Literal["rawg", "cheapshark"]
    cover_url: str | None = None
    release_year: int | None = None


class SearchResponse(BaseModel):
    source: Literal["rawg", "cheapshark"]
    results: list[SearchResultOut]


class PriceRefreshRequest(BaseModel):
    game_id: int | None = None
    include_console: bool = False


class StoreLinksUpdate(BaseModel):
    links: dict[str, str | None] = Field(default_factory=dict)


class PriceRefreshResponse(BaseModel):
    refreshed_games: int
    updated_quotes: int
    errors: list[str]
