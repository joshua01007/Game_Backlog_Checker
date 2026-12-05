import type {
  Category,
  CategoryCreatePayload,
  CategoryUpdatePayload,
  Game,
  GameCreatePayload,
  GameStatus,
  HealthResponse,
  PriceRefreshResponse,
  SearchResponse,
  StatsResponse,
  Storefront,
} from '../types/backlog';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body && typeof body.detail === 'string') {
        message = body.detail;
      }
    } catch {
      const text = await res.text();
      if (text) message = text;
    }
    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => request<HealthResponse>('/api/health'),
  getStats: () => request<StatsResponse>('/api/stats'),
  getStorefronts: () => request<Storefront[]>('/api/storefronts'),

  getGames: (filters?: { categoryId?: number | null; status?: GameStatus | 'all' }) => {
    const params = new URLSearchParams();
    if (filters?.categoryId != null) {
      params.set('category_id', String(filters.categoryId));
    }
    if (filters?.status && filters.status !== 'all') {
      params.set('status', filters.status);
    }
    const qs = params.toString();
    return request<Game[]>(qs ? `/api/games?${qs}` : '/api/games');
  },
  createGame: (payload: GameCreatePayload) =>
    request<Game>('/api/games', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateGameStatus: (id: number, status: GameStatus) =>
    request<Game>(`/api/games/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  setGameCategories: (id: number, categoryIds: number[]) =>
    request<Game>(`/api/games/${id}/categories`, {
      method: 'PUT',
      body: JSON.stringify({ category_ids: categoryIds }),
    }),
  setGameStoreLinks: (id: number, links: Record<string, string | null>) =>
    request<Game>(`/api/games/${id}/store-links`, {
      method: 'PUT',
      body: JSON.stringify({ links }),
    }),
  deleteGame: (id: number) =>
    request<void>(`/api/games/${id}`, {
      method: 'DELETE',
    }),

  getCategories: () => request<Category[]>('/api/categories'),
  createCategory: (payload: CategoryCreatePayload) =>
    request<Category>('/api/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCategory: (id: number, payload: CategoryUpdatePayload) =>
    request<Category>(`/api/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteCategory: (id: number) =>
    request<void>(`/api/categories/${id}`, {
      method: 'DELETE',
    }),

  searchGames: (query: string, signal?: AbortSignal) =>
    request<SearchResponse>(`/api/search?q=${encodeURIComponent(query)}`, { signal }),

  refreshPrices: (gameId?: number, includeConsole = false) =>
    request<PriceRefreshResponse>('/api/prices/refresh', {
      method: 'POST',
      body: JSON.stringify({
        ...(gameId != null ? { game_id: gameId } : {}),
        include_console: includeConsole,
      }),
    }),
};
