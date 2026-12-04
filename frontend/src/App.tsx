import { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import { AddGameModal } from './components/AddGameModal';
import { BacklogTable } from './components/BacklogTable';
import { CategorySidebar } from './components/CategorySidebar';
import { CompletionBar } from './components/CompletionBar';
import { StoreLinksModal } from './components/StoreLinksModal';
import type {
  Category,
  Game,
  GameCreatePayload,
  GameStatus,
  HealthResponse,
  StatsResponse,
  Storefront,
} from './types/backlog';

const INITIAL_STATS: StatsResponse = {
  total_games: 0,
  backlog_games: 0,
  playing_games: 0,
  completed_games: 0,
  completion_percent: 0,
};

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [stats, setStats] = useState<StatsResponse>(INITIAL_STATS);
  const [storefronts, setStorefronts] = useState<Storefront[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<GameStatus | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [linksModalGame, setLinksModalGame] = useState<Game | null>(null);
  const [includeConsole, setIncludeConsole] = useState(false);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async (categoryId: number | null, status: GameStatus | 'all') => {
    try {
      const [h, s, sf, cats, g] = await Promise.all([
        api.getHealth(),
        api.getStats(),
        api.getStorefronts(),
        api.getCategories(),
        api.getGames({ categoryId, status }),
      ]);
      setError(null);
      setHealth(h);
      setStats(s);
      setStorefronts(sf);
      setCategories(cats);
      setGames(g);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to local backend');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(selectedCategoryId, selectedStatus);
  }, [loadData, selectedCategoryId, selectedStatus]);

  async function refreshView() {
    await loadData(selectedCategoryId, selectedStatus);
  }

  async function handleAddGame(payload: GameCreatePayload) {
    setError(null);
    await api.createGame(payload);
    await refreshView();
  }

  async function handleStatusChange(gameId: number, status: GameStatus) {
    try {
      setError(null);
      await api.updateGameStatus(gameId, status);
      await refreshView();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update game status');
    }
  }

  async function handleCategoriesChange(gameId: number, categoryIds: number[]) {
    try {
      setError(null);
      await api.setGameCategories(gameId, categoryIds);
      await refreshView();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update categories');
    }
  }

  async function handleSaveStoreLinks(
    gameId: number,
    links: Record<string, string | null>,
    scrapeAfterSave: boolean
  ) {
    try {
      setError(null);
      await api.setGameStoreLinks(gameId, links);
      if (scrapeAfterSave) {
        const result = await api.refreshPrices(gameId, true);
        setNotice(
          `Scraped console + PC prices (${result.updated_quotes} storefront slots updated).`
        );
        if (result.errors.length > 0) {
          setError(result.errors.join(' | '));
        }
      }
      await refreshView();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save store links');
    }
  }

  async function handleDeleteGame(gameId: number) {
    try {
      setError(null);
      await api.deleteGame(gameId);
      await refreshView();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete game');
    }
  }

  async function handleCreateCategory(name: string, color: string) {
    try {
      setError(null);
      await api.createCategory({ name, color });
      await refreshView();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create category');
    }
  }

  async function handleRenameCategory(id: number, name: string) {
    try {
      setError(null);
      await api.updateCategory(id, { name });
      await refreshView();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rename category');
    }
  }

  async function handleDeleteCategory(id: number) {
    try {
      setError(null);
      await api.deleteCategory(id);
      if (selectedCategoryId === id) {
        setSelectedCategoryId(null);
      } else {
        await refreshView();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete category');
    }
  }

  async function handleRefreshPrices(gameId?: number, forceConsole?: boolean) {
    const useConsole = forceConsole ?? includeConsole;
    setRefreshingAll(gameId == null);
    setNotice(null);
    setError(null);
    try {
      const result = await api.refreshPrices(gameId, useConsole);
      await refreshView();
      setNotice(
        `Refreshed ${result.refreshed_games} ${
          result.refreshed_games === 1 ? 'game' : 'games'
        } (${result.updated_quotes} storefront slots updated${
          useConsole ? ', including Playwright console scrapers' : ''
        }).`
      );
      if (result.errors.length > 0) {
        setError(result.errors.join(' | '));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh prices');
    } finally {
      setRefreshingAll(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              ZeBacklog <span className="text-sm font-normal text-indigo-400">Local v0.3</span>
            </h1>
            <p className="text-sm text-slate-400">
              Local PC game backlog tracker & multi-storefront price comparator
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs">
              <span
                className={`h-2 w-2 rounded-full ${health ? 'bg-emerald-400' : 'bg-amber-400'}`}
                aria-hidden="true"
              />
              <span className="text-slate-300">
                {health
                  ? `SQLite: ${health.database}${health.rawg_configured ? ' • RAWG Ready' : ''}`
                  : 'Connecting...'}
              </span>
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-300 select-none">
              <input
                type="checkbox"
                checked={includeConsole}
                onChange={(e) => setIncludeConsole(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-indigo-500"
              />
              <span>Include Console (Playwright)</span>
            </label>

            <button
              type="button"
              disabled={refreshingAll || stats.total_games === 0}
              onClick={() => void handleRefreshPrices()}
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-indigo-500 hover:text-white disabled:opacity-50"
            >
              {refreshingAll ? 'Refreshing Prices...' : 'Refresh Prices'}
            </button>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500"
            >
              + Add Game
            </button>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-200"
          >
            {notice}
          </div>
        )}

        <CompletionBar stats={stats} />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <CategorySidebar
            categories={categories}
            totalGamesCount={stats.total_games}
            selectedCategoryId={selectedCategoryId}
            selectedStatus={selectedStatus}
            onSelectCategory={setSelectedCategoryId}
            onSelectStatus={setSelectedStatus}
            onCreateCategory={handleCreateCategory}
            onRenameCategory={handleRenameCategory}
            onDeleteCategory={handleDeleteCategory}
          />

          <BacklogTable
            games={games}
            storefronts={storefronts}
            allCategories={categories}
            loading={loading}
            onStatusChange={handleStatusChange}
            onCategoriesChange={handleCategoriesChange}
            onOpenStoreLinks={(game) => setLinksModalGame(game)}
            onRefreshSingleGame={(id) => handleRefreshPrices(id)}
            onDeleteGame={handleDeleteGame}
          />
        </div>
      </div>

      <AddGameModal
        open={modalOpen}
        categories={categories}
        rawgConfigured={health?.rawg_configured ?? false}
        onClose={() => setModalOpen(false)}
        onAddGame={handleAddGame}
      />

      <StoreLinksModal
        game={linksModalGame}
        storefronts={storefronts}
        onClose={() => setLinksModalGame(null)}
        onSaveLinks={handleSaveStoreLinks}
      />
    </div>
  );
}

export default App;
