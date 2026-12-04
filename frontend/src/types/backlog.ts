export type GameStatus = 'backlog' | 'playing' | 'completed';

export interface HealthResponse {
  status: string;
  database: string;
  storefront_count: number;
  rawg_configured: boolean;
}

export interface StatsResponse {
  total_games: number;
  backlog_games: number;
  playing_games: number;
  completed_games: number;
  completion_percent: number;
}

export interface Storefront {
  id: number;
  code: string;
  display_name: string;
  platform_family: 'pc' | 'console';
  fetcher_type: string;
}

export interface Category {
  id: number;
  name: string;
  color: string;
  sort_order: number;
  game_count: number;
}

export interface CategoryCreatePayload {
  name: string;
  color?: string;
}

export interface CategoryUpdatePayload {
  name?: string;
  color?: string;
}

export interface GamePrice {
  storefront_code: string;
  current_price_cents: number | null;
  regular_price_cents: number | null;
  currency: string;
  discount_percent: number;
  store_url: string | null;
  last_fetched_at: string | null;
  fetch_error: string | null;
}

export interface Game {
  id: number;
  title: string;
  status: GameStatus;
  release_year: number | null;
  cover_url: string | null;
  external_id: string | null;
  metadata_source: string | null;
  notes: string | null;
  created_at: string;
  completed_at: string | null;
  categories: Category[];
  prices: Record<string, GamePrice>;
  lowest_price_cents: number | null;
  lowest_storefront_code: string | null;
}

export interface GameCreatePayload {
  title: string;
  status?: GameStatus;
  release_year?: number | null;
  cover_url?: string | null;
  external_id?: string | null;
  metadata_source?: string | null;
  category_ids?: number[];
  fetch_prices_on_add?: boolean;
}

export interface SearchResult {
  title: string;
  external_id: string;
  metadata_source: 'rawg' | 'cheapshark';
  cover_url: string | null;
  release_year: number | null;
}

export interface SearchResponse {
  source: 'rawg' | 'cheapshark';
  results: SearchResult[];
}

export interface PriceRefreshResponse {
  refreshed_games: number;
  updated_quotes: number;
  errors: string[];
}
