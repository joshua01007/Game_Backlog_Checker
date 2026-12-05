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

const SHORT_STORE_LABELS: Record<string, string> = {
  steam: 'Steam',
  epic: 'Epic',
  gog: 'GOG',
  playstation: 'PS Store',
  xbox: 'Xbox',
  nintendo: 'eShop',
};

function formatPrice(cents: number | null | undefined): string {
  if (cents == null) return 'N/A';
  if (cents === 0) return 'Free';
  return `$${(cents / 100).toFixed(2)}`;
}

function getGenuineError(fetchError: string | null | undefined): string | null {
  if (!fetchError) return null;
  if (fetchError.startsWith('No matching ')) return null;
  return fetchError;
}

function SortIndicator({ active, direction }: { active: boolean; direction: SortDirection }) {
  if (!active) {
    return (
      <span aria-hidden="true" className="ml-1.5 text-[10px] text-zinc-600">
        ↕
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="ml-1.5 text-[10px] text-emerald-400">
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
      setSortAnnouncement(`Sorted by ${label}, ${nextDirection}, ${games.length} titles`);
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
    <section className="rounded-2xl border border-zinc-800/80 bg-[#111114]">
      <div role="status" className="sr-only-status">
        {sortAnnouncement}
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="table-wrapper rounded-2xl"
      >
        <table className="w-full min-w-[920px] border-separate border-spacing-0 text-left text-sm">
          <caption
            id={captionId}
            className="border-b border-zinc-800/80 px-5 py-4 text-left"
          >
            <div className="flex items-center justify-between gap-4">
              <span
                className="text-xs font-semibold tracking-[0.18em] text-zinc-400 uppercase"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Library &amp; Store Prices
              </span>
              <span className="font-mono text-xs text-zinc-500">
                {games.length} {games.length === 1 ? 'title' : 'titles'}
              </span>
            </div>
          </caption>

          <thead className="bg-[#141418] text-[11px] font-semibold tracking-[0.12em] text-zinc-400 uppercase">
            <tr>
              <th
                scope="col"
                aria-sort={sort.key === 'title' ? sort.direction : undefined}
                className="border-b border-zinc-800/80"
              >
                <button
                  type="button"
                  aria-description="Sortable"
                  onClick={() => toggleSort('title', 'Title')}
                  className="ui-btn sort-header-btn flex w-full items-center px-5 py-3.5 text-left hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
                >
                  Title
                  <SortIndicator active={sort.key === 'title'} direction={sort.direction} />
                </button>
              </th>

              <th scope="col" className="border-b border-zinc-800/80 px-3 py-3.5">
                Status
              </th>

              <th scope="col" className="border-b border-zinc-800/80 px-3 py-3.5">
                Tags
              </th>

              <th
                scope="col"
                aria-sort={sort.key === 'lowest' ? sort.direction : undefined}
                className="border-b border-zinc-800/80"
              >
                <button
                  type="button"
                  aria-description="Sortable"
                  onClick={() => toggleSort('lowest', 'Best Price')}
                  className="ui-btn sort-header-btn flex w-full items-center px-3 py-3.5 text-left whitespace-nowrap hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
                >
                  Best
                  <SortIndicator active={sort.key === 'lowest'} direction={sort.direction} />
                </button>
              </th>

              {storefronts.map((sf) => {
                const colKey: SortKey = `store:${sf.code}`;
                const label = SHORT_STORE_LABELS[sf.code] ?? sf.display_name;
                return (
                  <th
                    key={sf.id}
                    scope="col"
                    title={sf.display_name}
                    aria-sort={sort.key === colKey ? sort.direction : undefined}
                    className="border-b border-zinc-800/80"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => toggleSort(colKey, sf.display_name)}
                      className="ui-btn sort-header-btn flex w-full items-center px-2.5 py-3.5 text-left whitespace-nowrap hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
                    >
                      {label}
                      <SortIndicator active={sort.key === colKey} direction={sort.direction} />
                    </button>
                  </th>
                );
              })}

              <th scope="col" className="border-b border-zinc-800/80 px-5 py-3.5 text-right">
                Actions
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-zinc-800/60">
            {loading ? (
              <tr>
                <td colSpan={storefronts.length + 5} className="px-6 py-14 text-center text-sm text-zinc-500">
                  Loading library...
                </td>
              </tr>
            ) : sortedGames.length === 0 ? (
              <tr>
                <td colSpan={storefronts.length + 5} className="px-6 py-16 text-center text-sm text-zinc-500">
                  Your library view is empty. Use <span className="text-zinc-300">+ Add Game</span> in the top bar to get started.
                </td>
              </tr>
            ) : (
              sortedGames.map((game) => {
                const isEditingCats = editingCategoriesGameId === game.id;
                return (
                  <tr key={game.id} className="align-middle transition-colors hover:bg-[#17171b]">
                    <th scope="row" className="px-5 py-3.5 font-medium text-zinc-100">
                      <div className="flex items-center gap-3">
                        {game.cover_url ? (
                          <img
                            src={game.cover_url}
                            alt=""
                            className="h-10 w-16 shrink-0 rounded-lg bg-zinc-900 object-cover ring-1 ring-zinc-800"
                          />
                        ) : (
                          <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded-lg bg-zinc-900 font-mono text-[10px] text-zinc-600 ring-1 ring-zinc-800">
                            N/A
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="max-w-[215px] truncate text-sm font-medium text-zinc-100" title={game.title}>
                            {game.title}
                          </div>
                          {game.release_year && (
                            <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
                              {game.release_year}
                            </div>
                          )}
                        </div>
                      </div>
                    </th>

                    <td className="px-3 py-3.5">
                      <select
                        aria-label={`Status for ${game.title}`}
                        value={game.status}
                        onChange={(e) =>
                          void onStatusChange(game.id, e.target.value as GameStatus)
                        }
                        className="cursor-pointer rounded-lg border border-zinc-800 bg-[#18181d] px-2.5 py-1.5 text-xs text-zinc-200 transition hover:border-zinc-700 focus:border-zinc-500 focus:outline-none"
                      >
                        <option value="backlog">Backlog</option>
                        <option value="playing">Playing</option>
                        <option value="completed">Completed</option>
                      </select>
                    </td>

                    <td className="px-3 py-3.5">
                      <div className="flex max-w-44 flex-wrap items-center gap-1.5">
                        {game.categories.map((cat) => (
                          <span
                            key={cat.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-[#17171c] px-2.5 py-0.5 text-[11px] text-zinc-300"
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
                            className="ui-chip rounded-full border border-dashed border-zinc-700 px-2.5 py-0.5 text-[11px] text-zinc-400 hover:border-zinc-500 hover:text-white"
                          >
                            {isEditingCats ? 'Done' : '+ Tag'}
                          </button>
                        )}
                      </div>

                      {isEditingCats && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5 rounded-xl border border-zinc-800 bg-[#0d0d10] p-2.5">
                          {allCategories.map((cat) => {
                            const assigned = game.categories.some((c) => c.id === cat.id);
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => void handleToggleGameCategory(game, cat.id)}
                                className={`ui-chip rounded-full px-2.5 py-0.5 text-[11px] ${
                                  assigned
                                    ? 'ui-btn-active bg-emerald-600 text-white'
                                    : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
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
                      className="px-3 py-3.5 font-mono text-xs tabular-nums whitespace-nowrap"
                    >
                      {game.lowest_price_cents != null ? (
                        <span className="inline-flex items-center rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 font-semibold text-emerald-300">
                          {formatPrice(game.lowest_price_cents)}
                        </span>
                      ) : (
                        <span className="text-zinc-600">N/A</span>
                      )}
                    </td>

                    {storefronts.map((sf) => {
                      const price = game.prices[sf.code];
                      const cents = price?.current_price_cents ?? null;
                      const genuineError = getGenuineError(price?.fetch_error);
                      const isLowest =
                        cents != null &&
                        game.lowest_price_cents != null &&
                        cents === game.lowest_price_cents;

                      return (
                        <td
                          key={sf.id}
                          data-value={cents ?? ''}
                          className="px-2.5 py-3.5 font-mono text-xs tabular-nums whitespace-nowrap"
                        >
                          {cents != null ? (
                            <div
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 ${
                                isLowest
                                  ? 'border border-emerald-500/35 bg-emerald-500/10 font-semibold text-emerald-300'
                                  : 'text-zinc-300'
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
                                <span className="rounded bg-zinc-800 px-1 py-0.5 text-[10px] text-emerald-300">
                                  -{price.discount_percent}%
                                </span>
                              )}
                            </div>
                          ) : genuineError ? (
                            <span
                              title={genuineError}
                              aria-label={`${sf.display_name} error: ${genuineError}`}
                              className="inline-flex items-center justify-center rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-300"
                            >
                              {price?.store_url ? (
                                <a
                                  href={price.store_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="hover:underline"
                                >
                                  !
                                </a>
                              ) : (
                                '!'
                              )}
                            </span>
                          ) : price?.store_url ? (
                            <a
                              href={price.store_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Store link set — price not fetched yet"
                              className="text-zinc-500 underline decoration-dotted hover:text-zinc-300"
                            >
                              N/A
                            </a>
                          ) : (
                            <span className="text-zinc-600">N/A</span>
                          )}
                        </td>
                      );
                    })}

                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenStoreLinks(game)}
                          title="Set direct console store URLs"
                          className="ui-btn rounded-lg border border-zinc-800 bg-[#17171c] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white"
                        >
                          Links
                        </button>
                        <button
                          type="button"
                          disabled={refreshingGameId === game.id}
                          onClick={() => void handleRefreshOne(game.id)}
                          title="Refresh prices for this title"
                          className="ui-btn rounded-lg border border-zinc-800 bg-[#17171c] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300"
                        >
                          {refreshingGameId === game.id ? '...' : 'Sync'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteGame(game.id)}
                          title="Remove title from backlog"
                          className="ui-btn rounded-lg border border-zinc-800 bg-[#17171c] px-2.5 py-1.5 text-xs text-rose-400 hover:border-rose-500/40 hover:bg-rose-950/35 hover:text-rose-200"
                        >
                          Remove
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
