import { useId, useMemo, useState } from 'react';
import type { Category, Game, GameStatus, Storefront } from '../types/backlog';

type SortDirection = 'ascending' | 'descending';
type SortKey = 'title' | 'lowest' | `store:${string}`;

interface SortState {
  key: SortKey;
  direction: SortDirection;
}

interface BacklogTableProps {
  games: Game[];
  storefronts: Storefront[];
  allCategories: Category[];
  loading: boolean;
  onStatusChange: (gameId: number, status: GameStatus) => Promise<void>;
  onCategoriesChange: (gameId: number, categoryIds: number[]) => Promise<void>;
  onOpenStoreLinks: (game: Game) => void;
  onRefreshSingleGame: (gameId: number) => Promise<void>;
  onDeleteGame: (gameId: number) => Promise<void>;
}

const titleCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function formatPrice(cents: number | null | undefined): string {
  if (cents == null) return '—';
  return `$${(cents / 100).toFixed(2)}`;
}

function SortIndicator({ active, direction }: { active: boolean; direction: SortDirection }) {
  if (!active) {
    return (
      <span aria-hidden="true" className="ml-1 text-[10px] text-slate-600">
        ↕
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="ml-1 text-[10px] text-indigo-400">
      {direction === 'ascending' ? '▲' : '▼'}
    </span>
  );
}

export function BacklogTable({
  games,
  storefronts,
  allCategories,
  loading,
  onStatusChange,
  onCategoriesChange,
  onOpenStoreLinks,
  onRefreshSingleGame,
  onDeleteGame,
}: BacklogTableProps) {
  const captionId = useId();
  const [sort, setSort] = useState<SortState>({ key: 'title', direction: 'ascending' });
  const [sortAnnouncement, setSortAnnouncement] = useState('');
  const [editingCategoriesGameId, setEditingCategoriesGameId] = useState<number | null>(null);
  const [refreshingGameId, setRefreshingGameId] = useState<number | null>(null);

  function toggleSort(key: SortKey, label: string) {
    setSort((prev) => {
      const nextDirection: SortDirection =
        prev.key === key && prev.direction === 'ascending' ? 'descending' : 'ascending';
      setSortAnnouncement(`Sorted by ${label}, ${nextDirection}, ${games.length} games`);
      return { key, direction: nextDirection };
    });
  }

  const sortedGames = useMemo(() => {
    const list = [...games];
    const factor = sort.direction === 'ascending' ? 1 : -1;

    list.sort((a, b) => {
      if (sort.key === 'title') {
        return factor * titleCollator.compare(a.title, b.title);
      }

      const priceA =
        sort.key === 'lowest'
          ? a.lowest_price_cents
          : (a.prices[sort.key.slice(6)]?.current_price_cents ?? null);
      const priceB =
        sort.key === 'lowest'
          ? b.lowest_price_cents
          : (b.prices[sort.key.slice(6)]?.current_price_cents ?? null);

      if (priceA == null && priceB == null) return 0;
      if (priceA == null) return 1;
      if (priceB == null) return -1;
      return factor * (priceA - priceB);
    });

    return list;
  }, [games, sort]);

  async function handleToggleGameCategory(game: Game, categoryId: number) {
    const currentIds = game.categories.map((c) => c.id);
    const nextIds = currentIds.includes(categoryId)
      ? currentIds.filter((id) => id !== categoryId)
      : [...currentIds, categoryId];
    await onCategoriesChange(game.id, nextIds);
  }

  async function handleRefreshOne(gameId: number) {
    setRefreshingGameId(gameId);
    try {
      await onRefreshSingleGame(gameId);
    } finally {
      setRefreshingGameId(null);
    }
  }

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/70">
      <div role="status" className="sr-only-status">
        {sortAnnouncement}
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="table-wrapper rounded-xl"
      >
        <table className="min-w-[880px] w-full border-separate border-spacing-0 text-left text-sm">
          <caption
            id={captionId}
            className="border-b border-slate-800 px-4 py-3 text-left text-sm font-semibold text-slate-200"
          >
            Backlog & Multi-Storefront Price Comparison ({games.length}{' '}
            {games.length === 1 ? 'game' : 'games'})
          </caption>

          <thead className="bg-slate-900/95 text-xs uppercase tracking-wider text-slate-400">
            <tr>
              <th
                scope="col"
                aria-sort={sort.key === 'title' ? sort.direction : undefined}
                className="border-b border-slate-800 font-medium"
              >
                <button
                  type="button"
                  aria-description="Sortable"
                  onClick={() => toggleSort('title', 'Game')}
                  className="sort-header-btn flex w-full items-center px-4 py-3 text-left transition hover:text-white focus-visible:outline-2 focus-visible:outline-indigo-400"
                >
                  Game
                  <SortIndicator active={sort.key === 'title'} direction={sort.direction} />
                </button>
              </th>

              <th scope="col" className="border-b border-slate-800 px-3 py-3 font-medium">
                Status
              </th>

              <th scope="col" className="border-b border-slate-800 px-3 py-3 font-medium">
                Categories
              </th>

              <th
                scope="col"
                aria-sort={sort.key === 'lowest' ? sort.direction : undefined}
                className="border-b border-slate-800 font-medium"
              >
                <button
                  type="button"
                  aria-description="Sortable"
                  onClick={() => toggleSort('lowest', 'Best Price')}
                  className="sort-header-btn flex w-full items-center px-3 py-3 text-left whitespace-nowrap transition hover:text-white focus-visible:outline-2 focus-visible:outline-indigo-400"
                >
                  Best Price
                  <SortIndicator active={sort.key === 'lowest'} direction={sort.direction} />
                </button>
              </th>

              {storefronts.map((sf) => {
                const colKey: SortKey = `store:${sf.code}`;
                return (
                  <th
                    key={sf.id}
                    scope="col"
                    aria-sort={sort.key === colKey ? sort.direction : undefined}
                    className="border-b border-slate-800 font-medium"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => toggleSort(colKey, sf.display_name)}
                      className="sort-header-btn flex w-full items-center px-3 py-3 text-left whitespace-nowrap transition hover:text-white focus-visible:outline-2 focus-visible:outline-indigo-400"
                    >
                      {sf.display_name}
                      <SortIndicator active={sort.key === colKey} direction={sort.direction} />
                    </button>
                  </th>
                );
              })}

              <th scope="col" className="border-b border-slate-800 px-4 py-3 text-right font-medium">
                Actions
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-800/80">
            {loading ? (
              <tr>
                <td colSpan={storefronts.length + 5} className="px-4 py-10 text-center text-slate-400">
                  Loading local backlog...
                </td>
              </tr>
            ) : sortedGames.length === 0 ? (
              <tr>
                <td colSpan={storefronts.length + 5} className="px-4 py-10 text-center text-slate-400">
                  No games match the current filter. Click <strong>+ Add Game</strong> to search and add one.
                </td>
              </tr>
            ) : (
              sortedGames.map((game) => {
                const isEditingCats = editingCategoriesGameId === game.id;
                return (
                  <tr key={game.id} className="align-middle hover:bg-slate-800/35">
                    <th scope="row" className="px-4 py-3 font-medium text-white">
                      <div className="flex items-center gap-3">
                        {game.cover_url ? (
                          <img
                            src={game.cover_url}
                            alt=""
                            className="h-10 w-16 shrink-0 rounded object-cover bg-slate-800"
                          />
                        ) : (
                          <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded bg-slate-800 text-[10px] text-slate-500">
                            No art
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="truncate max-w-52">{game.title}</div>
                          {game.release_year && (
                            <div className="text-xs font-normal text-slate-400">
                              {game.release_year}
                            </div>
                          )}
                        </div>
                      </div>
                    </th>

                    <td className="px-3 py-3">
                      <select
                        aria-label={`Status for ${game.title}`}
                        value={game.status}
                        onChange={(e) =>
                          void onStatusChange(game.id, e.target.value as GameStatus)
                        }
                        className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="backlog">Backlog</option>
                        <option value="playing">Playing</option>
                        <option value="completed">Completed</option>
                      </select>
                    </td>

                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1 max-w-48">
                        {game.categories.map((cat) => (
                          <span
                            key={cat.id}
                            className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-200"
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: cat.color }}
                              aria-hidden="true"
                            />
                            {cat.name}
                          </span>
                        ))}

                        {allCategories.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingCategoriesGameId(isEditingCats ? null : game.id)
                            }
                            className="rounded-full border border-dashed border-slate-700 px-2 py-0.5 text-[11px] text-slate-400 hover:border-indigo-400 hover:text-indigo-300"
                          >
                            {isEditingCats ? 'Done' : '+ Tag'}
                          </button>
                        )}
                      </div>

                      {isEditingCats && (
                        <div className="mt-2 flex flex-wrap gap-1 rounded-lg border border-slate-700 bg-slate-950 p-2">
                          {allCategories.map((cat) => {
                            const assigned = game.categories.some((c) => c.id === cat.id);
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => void handleToggleGameCategory(game, cat.id)}
                                className={`rounded-full px-2 py-0.5 text-[11px] transition ${
                                  assigned
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                }`}
                              >
                                {assigned ? '✓ ' : ''}
                                {cat.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </td>

                    <td
                      data-value={game.lowest_price_cents ?? ''}
                      className="px-3 py-3 tabular-nums whitespace-nowrap"
                    >
                      {game.lowest_price_cents != null ? (
                        <span className="inline-flex items-center rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/35">
                          {formatPrice(game.lowest_price_cents)}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                    </td>

                    {storefronts.map((sf) => {
                      const price = game.prices[sf.code];
                      const cents = price?.current_price_cents ?? null;
                      const isLowest =
                        cents != null &&
                        game.lowest_price_cents != null &&
                        cents === game.lowest_price_cents;

                      return (
                        <td
                          key={sf.id}
                          data-value={cents ?? ''}
                          className="px-3 py-3 text-xs tabular-nums whitespace-nowrap"
                        >
                          {cents != null ? (
                            <div
                              className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 ${
                                isLowest
                                  ? 'bg-emerald-500/15 font-semibold text-emerald-300 ring-1 ring-emerald-500/40'
                                  : 'text-slate-200'
                              }`}
                            >
                              {price?.store_url ? (
                                <a
                                  href={price.store_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="hover:underline"
                                >
                                  {formatPrice(cents)}
                                </a>
                              ) : (
                                <span>{formatPrice(cents)}</span>
                              )}
                              {price && price.discount_percent > 0 && (
                                <span className="rounded bg-indigo-500/25 px-1 text-[10px] text-indigo-200">
                                  -{price.discount_percent}%
                                </span>
                              )}
                            </div>
                          ) : (
                            <span
                              title={
                                price?.fetch_error ??
                                (sf.platform_family === 'console'
                                  ? 'Not scraped yet — enable Console Scrapers or click Links'
                                  : 'No listing found')
                              }
                              className={price?.fetch_error ? 'text-amber-400/80' : 'text-slate-600'}
                            >
                              {price?.store_url ? (
                                <a
                                  href={price.store_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline decoration-dotted hover:text-slate-400"
                                >
                                  {price.fetch_error ? '!' : '—'}
                                </a>
                              ) : price?.fetch_error ? (
                                '!'
                              ) : (
                                '—'
                              )}
                            </span>
                          )}
                        </td>
                      );
                    })}

                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenStoreLinks(game)}
                          title="Set direct console store URLs"
                          className="rounded px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
                        >
                          Links
                        </button>
                        <button
                          type="button"
                          disabled={refreshingGameId === game.id}
                          onClick={() => void handleRefreshOne(game.id)}
                          title="Refresh prices for this game"
                          className="rounded px-2 py-1 text-xs text-indigo-300 hover:bg-indigo-950/60 hover:text-indigo-200 disabled:opacity-50"
                        >
                          {refreshingGameId === game.id ? '...' : 'Sync'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteGame(game.id)}
                          className="rounded px-2 py-1 text-xs text-rose-400 hover:bg-rose-950/60 hover:text-rose-300"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
