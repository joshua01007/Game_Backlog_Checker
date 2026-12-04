import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Category, GameCreatePayload, GameStatus, SearchResult } from '../types/backlog';

interface AddGameModalProps {
  open: boolean;
  categories: Category[];
  rawgConfigured: boolean;
  onClose: () => void;
  onAddGame: (payload: GameCreatePayload) => Promise<void>;
}

export function AddGameModal({
  open,
  categories,
  rawgConfigured,
  onClose,
  onAddGame,
}: AddGameModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searchSource, setSearchSource] = useState<'rawg' | 'cheapshark' | null>(null);
  const [searching, setSearching] = useState(false);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [status, setStatus] = useState<GameStatus>('backlog');
  const [selectedCategories, setSelectedCategories] = useState<number[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback for browsers without <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    function onClick(event: MouseEvent) {
      if (!dialog || event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) {
        dialog.close();
      }
    }

    dialog.addEventListener('click', onClick);
    return () => dialog.removeEventListener('click', onClick);
  }, []);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    setSearching(true);
    setSearchError(null);
    try {
      const data = await api.searchGames(trimmed);
      setResults(data.results);
      setSearchSource(data.source);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setSearching(false);
    }
  }

  function toggleCategory(catId: number) {
    setSelectedCategories((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  }

  async function handlePickResult(item: SearchResult) {
    setAddingKey(item.external_id);
    try {
      await onAddGame({
        title: item.title,
        status,
        release_year: item.release_year,
        cover_url: item.cover_url,
        external_id: item.external_id,
        metadata_source: item.metadata_source,
        category_ids: selectedCategories,
        fetch_prices_on_add: true,
      });
      setQuery('');
      setResults([]);
      setSelectedCategories([]);
      onClose();
    } finally {
      setAddingKey(null);
    }
  }

  async function handleManualAdd() {
    const trimmed = query.trim();
    if (!trimmed) return;
    setAddingKey('manual');
    try {
      await onAddGame({
        title: trimmed,
        status,
        metadata_source: 'manual',
        category_ids: selectedCategories,
        fetch_prices_on_add: true,
      });
      setQuery('');
      setResults([]);
      setSelectedCategories([]);
      onClose();
    } finally {
      setAddingKey(null);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="m-auto w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 p-0 text-slate-100 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
        <div>
          <h1 id={titleId} className="text-lg font-semibold text-white">
            Add Game to Backlog
          </h1>
          <p className="text-xs text-slate-400">
            Search {rawgConfigured ? 'RAWG' : 'CheapShark (add RAWG_API_KEY in backend/.env for higher-res cover art)'} and auto-fetch PC storefront prices
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close modal"
          className="rounded-lg px-2.5 py-1 text-sm text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          Close
        </button>
      </div>

      <div className="space-y-4 p-6">
        <form onSubmit={handleSearch} className="flex gap-2">
          <label htmlFor="game-search-input" className="sr-only">
            Search game title
          </label>
          <input
            id="game-search-input"
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title (e.g. Elden Ring, Hollow Knight, Hades)..."
            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={searching}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {searching ? 'Searching...' : 'Search'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <label htmlFor="modal-initial-status" className="text-slate-400">
              Initial Status:
            </label>
            <select
              id="modal-initial-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as GameStatus)}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="backlog">Backlog</option>
              <option value="playing">Playing</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          {categories.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-400">Categories:</span>
              {categories.map((cat) => {
                const active = selectedCategories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className={`rounded-full px-2.5 py-0.5 text-xs transition ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {searchError && (
          <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
            {searchError}
          </div>
        )}

        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {results.map((item) => (
            <div
              key={`${item.metadata_source}-${item.external_id}`}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                {item.cover_url ? (
                  <img
                    src={item.cover_url}
                    alt=""
                    className="h-12 w-20 shrink-0 rounded object-cover bg-slate-800"
                  />
                ) : (
                  <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded bg-slate-800 text-[10px] text-slate-500">
                    No cover
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">{item.title}</p>
                  <p className="text-xs text-slate-400">
                    {item.release_year ? `${item.release_year} • ` : ''}
                    Source: {searchSource === 'rawg' ? 'RAWG' : 'CheapShark'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={addingKey !== null}
                onClick={() => void handlePickResult(item)}
                className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-500 disabled:opacity-50"
              >
                {addingKey === item.external_id ? 'Adding...' : 'Add & Fetch Prices'}
              </button>
            </div>
          ))}

          {!searching && query.trim() && (
            <div className="flex items-center justify-between rounded-lg border border-dashed border-slate-700 px-3 py-2.5 text-xs text-slate-400">
              <span>Want to add &ldquo;{query.trim()}&rdquo; manually without selecting a search match?</span>
              <button
                type="button"
                disabled={addingKey !== null}
                onClick={() => void handleManualAdd()}
                className="rounded-md border border-slate-600 px-2.5 py-1 text-slate-200 hover:bg-slate-800"
              >
                {addingKey === 'manual' ? 'Adding...' : 'Add Manually'}
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
