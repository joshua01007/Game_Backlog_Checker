import { useState, type FormEvent } from 'react';
import type { Category, GameStatus } from '../types/backlog';

const COLOR_PRESETS = [
  '#34d399',
  '#a1a1aa',
  '#38bdf8',
  '#f59e0b',
  '#f472b6',
  '#a78bfa',
];

interface CategorySidebarProps {
  categories: Category[];
  totalGamesCount: number;
  selectedCategoryId: number | null;
  selectedStatus: GameStatus | 'all';
  onSelectCategory: (id: number | null) => void;
  onSelectStatus: (status: GameStatus | 'all') => void;
  onCreateCategory: (name: string, color: string) => Promise<void>;
  onRenameCategory: (id: number, name: string) => Promise<void>;
  onDeleteCategory: (id: number) => Promise<void>;
}

export function CategorySidebar({
  categories,
  totalGamesCount,
  selectedCategoryId,
  selectedStatus,
  onSelectCategory,
  onSelectStatus,
  onCreateCategory,
  onRenameCategory,
  onDeleteCategory,
}: CategorySidebarProps) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(COLOR_PRESETS[0]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState('');

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    await onCreateCategory(trimmed, newColor);
    setNewName('');
    setComposerOpen(false);
  }

  async function handleSaveRename(id: number) {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    await onRenameCategory(id, trimmed);
    setEditingId(null);
  }

  return (
    <aside className="flex flex-col gap-7 rounded-2xl border border-zinc-800/80 bg-[#111114] p-5">
      <div>
        <h2
          className="mb-3 text-[11px] font-semibold tracking-[0.18em] text-zinc-500 uppercase"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Status
        </h2>
        <div className="grid grid-cols-2 gap-2.5">
          {(['all', 'backlog', 'playing', 'completed'] as const).map((st) => {
            const active = selectedStatus === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => onSelectStatus(st)}
                className={`ui-btn rounded-xl border px-3 py-2 text-left text-xs font-medium capitalize ${
                  active
                    ? 'ui-btn-active border-zinc-600 bg-zinc-800 text-white'
                    : 'border-zinc-800/80 bg-[#16161a] text-zinc-400 hover:border-zinc-700 hover:text-zinc-100'
                }`}
              >
                {st === 'all' ? 'All' : st}
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-zinc-800/80 pt-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2
            className="text-[11px] font-semibold tracking-[0.18em] text-zinc-500 uppercase"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Collections
          </h2>
          <button
            type="button"
            onClick={() => setComposerOpen((prev) => !prev)}
            className="ui-btn rounded-lg border border-zinc-800 bg-[#16161a] px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-zinc-700 hover:text-white"
          >
            {composerOpen ? 'Cancel' : '+ New'}
          </button>
        </div>

        <ul className="space-y-1.5">
          <li>
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className={`ui-btn flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                selectedCategoryId === null
                  ? 'ui-btn-active border-zinc-600 bg-zinc-800/90 font-medium text-white'
                  : 'border-transparent bg-transparent text-zinc-400 hover:border-zinc-800 hover:bg-[#17171b] hover:text-zinc-100'
              }`}
            >
              <span>All Titles</span>
              <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 font-mono text-xs tabular-nums text-zinc-300">
                {totalGamesCount}
              </span>
            </button>
          </li>

          {categories.map((cat) => (
            <li key={cat.id} className="group">
              {editingId === cat.id ? (
                <div className="flex items-center gap-2 rounded-xl border border-zinc-700 bg-[#16161a] p-2">
                  <input
                    type="text"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleSaveRename(cat.id);
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    aria-label={`Rename ${cat.name}`}
                    autoFocus
                    className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-[#0d0d10] px-2.5 py-1 text-xs text-white focus:border-zinc-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveRename(cat.id)}
                    className="ui-btn-primary rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-500"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <div
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm transition ${
                    selectedCategoryId === cat.id
                      ? 'border-zinc-600 bg-zinc-800/90 text-white'
                      : 'border-transparent text-zinc-400 hover:border-zinc-800 hover:bg-[#17171b] hover:text-zinc-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectCategory(cat.id)}
                    className="ui-btn flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{cat.name}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(cat.id);
                        setEditingName(cat.name);
                      }}
                      title="Rename collection"
                      aria-label={`Rename collection ${cat.name}`}
                      className="ui-btn rounded-md px-1.5 py-0.5 text-[11px] text-zinc-400 opacity-0 transition group-hover:opacity-75 focus:opacity-100 hover:bg-zinc-700 hover:text-white"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteCategory(cat.id)}
                      title="Delete collection"
                      aria-label={`Delete collection ${cat.name}`}
                      className="ui-btn rounded-md px-1.5 py-0.5 text-[11px] text-rose-400 opacity-0 transition group-hover:opacity-75 focus:opacity-100 hover:bg-rose-950/70 hover:text-rose-200"
                    >
                      ×
                    </button>
                    <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 font-mono text-xs tabular-nums text-zinc-400">
                      {cat.game_count}
                    </span>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>

        {composerOpen && (
          <form onSubmit={handleCreate} className="mt-4 space-y-3 rounded-xl border border-zinc-800 bg-[#151519] p-3.5">
            <label htmlFor="new-category-name" className="block text-xs font-medium text-zinc-400">
              Collection Name
            </label>
            <div className="flex gap-2">
              <input
                id="new-category-name"
                type="text"
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. RPGs, Co-op..."
                className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-[#0c0c0e] px-3 py-1.5 text-xs text-white placeholder-zinc-600 focus:border-zinc-500 focus:outline-none"
              />
              <button
                type="submit"
                className="ui-btn-primary rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
              >
                Create
              </button>
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              {COLOR_PRESETS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setNewColor(color)}
                  aria-label={`Select color ${color}`}
                  className={`ui-chip h-4 w-4 rounded-full ${
                    newColor === color ? 'opacity-100 ring-2 ring-zinc-200 ring-offset-2 ring-offset-[#151519]' : ''
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </form>
        )}
      </div>
    </aside>
  );
}
