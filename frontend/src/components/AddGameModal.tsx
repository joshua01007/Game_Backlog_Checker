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

  function handleQueryChange(nextValue: string) {
    setQuery(nextValue);
    const trimmed = nextValue.trim();
    if (!trimmed) {
      setResults([]);
      setSearchSource(null);
      setSearchError(null);
      setSearching(false);
    } else {
      setSearching(true);
      setSearchError(null);
    }
  }

  // Live debounced search for every character or word added/removed
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const data = await api.searchGames(trimmed, controller.signal);
        if (!controller.signal.aborted) {
          setResults(data.results);
          setSearchSource(data.source);
          setSearching(false);
        }
      } catch (err) {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setSearchError(err instanceof Error ? err.message : 'Search failed');
        setSearching(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  async function handleFormSubmit(e: FormEvent) {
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
      className="m-auto w-full max-w-2xl rounded-2xl border border-zinc-800 bg-[#121215] p-0 text-zinc-100 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
        <div>
          <h1
            id={titleId}
            className="text-lg font-semibold text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Add Title
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Live {rawgConfigured ? 'RAWG' : 'CheapShark'} lookup — results update automatically as you type
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close modal"
          className="ui-btn rounded-lg border border-zinc-800 bg-[#18181c] px-3 py-1.5 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white"
        >
          Close
        </button>
      </div>

      <div className="space-y-4 p-6">
        <form onSubmit={handleFormSubmit} className="relative flex items-center gap-3">
          <label htmlFor="game-search-input" className="sr-only">
            Search game title
          </label>
          <div className="relative flex-1">
            <input
              id="game-search-input"
              type="search"
              autoFocus
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) {
                  e.preventDefault();
                }
              }}
              placeholder="Start typing a title (e.g. Elden Ring, Hades, Wolverine)..."
              className="w-full rounded-xl border border-zinc-800 bg-[#0b0b0d] px-4 py-2.5 pr-20 text-sm text-white placeholder-zinc-600 transition focus:border-zinc-600 focus:outline-none"
            />
            {searching && (
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 font-mono text-[11px] text-emerald-400">
                Searching...
              </span>
            )}
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-zinc-800/80 bg-[#0e0e11] px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5">
            <label htmlFor="modal-initial-status" className="text-zinc-500">
              Status
            </label>
            <select
              id="modal-initial-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as GameStatus)}
              className="rounded-lg border border-zinc-800 bg-[#16161a] px-2.5 py-1 text-zinc-200 focus:border-zinc-600 focus:outline-none"
            >
              <option value="backlog">Backlog</option>
              <option value="playing">Playing</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          {categories.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-zinc-500">Collections</span>
              {categories.map((cat) => {
                const active = selectedCategories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className={`ui-chip rounded-full border px-3 py-1 text-xs ${
                      active
                        ? 'ui-btn-active border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                        : 'border-zinc-800 bg-[#16161a] text-zinc-400 hover:border-zinc-700 hover:text-zinc-100'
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
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200"
          >
            {searchError}
          </div>
        )}

        <div
          className={`max-h-80 space-y-2.5 overflow-y-auto pr-1 transition-opacity duration-150 ${
            searching && results.length > 0 ? 'opacity-55' : 'opacity-100'
          }`}
        >
          {!query.trim() && (
            <p className="py-6 text-center text-xs text-zinc-600">
              Type any letter or title above to view matching games in real time.
            </p>
          )}

          {results.map((item) => (
            <div
              key={`${item.metadata_source}-${item.external_id}`}
              className="flex items-center justify-between gap-4 rounded-xl border border-zinc-800/80 bg-[#0d0d10] p-3 transition hover:border-zinc-700"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                {item.cover_url ? (
                  <img
                    src={item.cover_url}
                    alt=""
                    className="h-12 w-20 shrink-0 rounded-lg bg-zinc-900 object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded-lg bg-zinc-900 font-mono text-[10px] text-zinc-600">
                    N/A
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-100">{item.title}</p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {item.release_year ? `${item.release_year} • ` : ''}
                    {searchSource === 'rawg' ? 'RAWG' : 'CheapShark'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={addingKey !== null}
                onClick={() => void handlePickResult(item)}
                className="ui-btn-primary shrink-0 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500"
              >
                {addingKey === item.external_id ? 'Adding...' : 'Add'}
              </button>
            </div>
          ))}

          {!searching && query.trim() && results.length === 0 && !searchError && (
            <p className="py-3 text-center text-xs text-zinc-500">
              No search matches found for &ldquo;{query.trim()}&rdquo;.
            </p>
          )}

          {query.trim() && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-zinc-800 px-4 py-3 text-xs text-zinc-500">
              <span className="truncate">Add &ldquo;{query.trim()}&rdquo; as a custom title</span>
              <button
                type="button"
                disabled={addingKey !== null}
                onClick={() => void handleManualAdd()}
                className="ui-btn shrink-0 rounded-lg border border-zinc-700 bg-[#18181c] px-3 py-1.5 text-zinc-200 hover:border-zinc-600 hover:text-white"
              >
                {addingKey === 'manual' ? 'Adding...' : 'Add Custom'}
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
