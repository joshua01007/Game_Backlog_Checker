import { useCallback, useEffect, useState } from 'react';
import { api } from './api/client';
import { AddGameModal } from './components/AddGameModal';
import { BacklogTable } from './components/BacklogTable';
import { BrandLogo } from './components/BrandLogo';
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
          `Updated ${result.updated_quotes} storefront slots.`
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
        `Synced ${result.refreshed_games} ${
          result.refreshed_games === 1 ? 'title' : 'titles'
        }${useConsole ? ' (PC + Console)' : ' (PC)'}.`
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
    <div className="min-h-screen w-full bg-[#09090b] text-zinc-100">
      <div className="flex min-h-screen w-full flex-col gap-6 px-6 py-6 lg:px-10 xl:px-12">
        <header className="flex flex-wrap items-center justify-between gap-6 border-b border-zinc-800/80 pb-6">
          <BrandLogo />

          <div className="flex flex-wrap items-center gap-6">
            <div className="hidden sm:flex items-center gap-2.5 rounded-full border border-zinc-800/80 bg-[#111114] px-3.5 py-1.5 text-xs text-zinc-400">
              <span
                className={`h-2 w-2 rounded-full ${health ? 'bg-emerald-400' : 'bg-amber-400'}`}
                aria-hidden="true"
              />
              <span>
                {health
                  ? `${health.database}${health.rawg_configured ? ' • RAWG' : ''}`
                  : 'Connecting...'}
              </span>
            </div>

            <button
              type="button"
              aria-pressed={includeConsole}
              onClick={() => setIncludeConsole((prev) => !prev)}
              title="Include PlayStation, Xbox, and Nintendo eShop Playwright scrapers when refreshing"
              className={`ui-btn rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                includeConsole
                  ? 'ui-btn-active border-emerald-500/45 bg-emerald-500/12 text-emerald-300'
                  : 'border-zinc-800 bg-[#121216] text-zinc-400 hover:border-zinc-700 hover:text-zinc-100'
              }`}
            >
              Console Scrapers: {includeConsole ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              disabled={refreshingAll || stats.total_games === 0}
              onClick={() => void handleRefreshPrices()}
              className="ui-btn rounded-xl border border-zinc-700/80 bg-[#141418] px-4 py-2.5 text-sm font-medium text-zinc-200 hover:border-zinc-500 hover:text-white"
            >
              {refreshingAll ? 'Refreshing...' : 'Refresh Prices'}
            </button>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="ui-btn-primary rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
            >
              + Add Game
            </button>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-950/35 px-4 py-3 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="rounded-xl border border-emerald-500/35 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-300"
          >
            {notice}
          </div>
        )}

        <CompletionBar stats={stats} />

        <main className="grid flex-1 grid-cols-1 items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[252px_minmax(0,1fr)]">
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
        </main>
      </div>

      <AddGameModal
        open={modalOpen}
        categories={categories}
        rawgConfigured={health?.rawg_configured ?? false}
        onClose={() => setModalOpen(false)}
        onAddGame={handleAddGame}
      />

      <StoreLinksModal
        key={linksModalGame?.id ?? 'closed'}
        game={linksModalGame}
        storefronts={storefronts}
        onClose={() => setLinksModalGame(null)}
        onSaveLinks={handleSaveStoreLinks}
      />
    </div>
  );
}

export default App;
