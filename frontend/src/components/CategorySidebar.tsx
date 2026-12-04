import { useState, type FormEvent } from 'react';
import type { Category, GameStatus } from '../types/backlog';

const COLOR_PRESETS = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#8b5cf6',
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
    <aside className="space-y-5 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
      <div>
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Status Filter
        </h2>
        <div className="grid grid-cols-2 gap-1.5">
          {(['all', 'backlog', 'playing', 'completed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onSelectStatus(st)}
              className={`rounded-lg px-2.5 py-1.5 text-left text-xs font-medium capitalize transition ${
                selectedStatus === st
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-950/70 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {st === 'all' ? 'All Statuses' : st}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-slate-800 pt-4">
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Categories
        </h2>

        <ul className="space-y-1">
          <li>
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition ${
                selectedCategoryId === null
                  ? 'bg-indigo-600/20 font-medium text-indigo-300 ring-1 ring-indigo-500/40'
                  : 'text-slate-300 hover:bg-slate-800/70'
              }`}
            >
              <span>All Games</span>
              <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs tabular-nums text-slate-300">
                {totalGamesCount}
              </span>
            </button>
          </li>

          {categories.map((cat) => (
            <li key={cat.id} className="group">
              {editingId === cat.id ? (
                <div className="flex items-center gap-1.5 rounded-lg bg-slate-950 p-1.5">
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
                    className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveRename(cat.id)}
                    className="rounded bg-indigo-600 px-2 py-1 text-xs text-white hover:bg-indigo-500"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <div
                  className={`flex items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 text-sm transition ${
                    selectedCategoryId === cat.id
                      ? 'bg-indigo-600/20 text-indigo-200 ring-1 ring-indigo-500/40'
                      : 'text-slate-300 hover:bg-slate-800/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectCategory(cat.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{cat.name}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(cat.id);
                        setEditingName(cat.name);
                      }}
                      title="Rename category"
                      aria-label={`Rename category ${cat.name}`}
                      className="rounded px-1.5 py-0.5 text-[11px] text-slate-400 opacity-0 transition group-hover:opacity-100 focus:opacity-100 hover:bg-slate-700 hover:text-white"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteCategory(cat.id)}
                      title="Delete category"
                      aria-label={`Delete category ${cat.name}`}
                      className="rounded px-1.5 py-0.5 text-[11px] text-rose-400 opacity-0 transition group-hover:opacity-100 focus:opacity-100 hover:bg-rose-950/70 hover:text-rose-200"
                    >
                      ×
                    </button>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs tabular-nums text-slate-300">
                      {cat.game_count}
                    </span>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>

        <form onSubmit={handleCreate} className="mt-4 space-y-2 border-t border-slate-800 pt-3">
          <label htmlFor="new-category-name" className="block text-xs font-medium text-slate-400">
            New Category
          </label>
          <div className="flex gap-1.5">
            <input
              id="new-category-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. RPGs, Co-op..."
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-indigo-600 hover:text-white"
            >
              Add
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            {COLOR_PRESETS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setNewColor(color)}
                aria-label={`Select color ${color}`}
                className={`h-4 w-4 rounded-full transition ${
                  newColor === color ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </form>
      </div>
    </aside>
  );
}
