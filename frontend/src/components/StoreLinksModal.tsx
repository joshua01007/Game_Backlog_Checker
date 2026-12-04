import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { Game, Storefront } from '../types/backlog';

interface StoreLinksModalProps {
  game: Game | null;
  storefronts: Storefront[];
  onClose: () => void;
  onSaveLinks: (
    gameId: number,
    links: Record<string, string | null>,
    scrapeAfterSave: boolean
  ) => Promise<void>;
}

export function StoreLinksModal({
  game,
  storefronts,
  onClose,
  onSaveLinks,
}: StoreLinksModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const consoleStorefronts = storefronts.filter((sf) => sf.platform_family === 'console');

  const [urls, setUrls] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (game) {
      const initial: Record<string, string> = {};
      for (const sf of consoleStorefronts) {
        initial[sf.code] = game.prices[sf.code]?.store_url ?? '';
      }
      setUrls(initial);
    }
  }, [game]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (game && !dialog.open) {
      dialog.showModal();
    } else if (!game && dialog.open) {
      dialog.close();
    }
  }, [game]);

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

  async function handleSubmit(e: FormEvent, scrapeAfterSave: boolean) {
    e.preventDefault();
    if (!game) return;
    setSaving(true);
    try {
      const payload: Record<string, string | null> = {};
      for (const sf of consoleStorefronts) {
        const val = (urls[sf.code] ?? '').trim();
        payload[sf.code] = val || null;
      }
      await onSaveLinks(game.id, payload, scrapeAfterSave);
      onClose();
    } finally {
      setSaving(false);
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
      className="m-auto w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-900 p-0 text-slate-100 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
        <div>
          <h1 id={titleId} className="text-base font-semibold text-white">
            Console Store URLs {game ? `— ${game.title}` : ''}
          </h1>
          <p className="text-xs text-slate-400">
            Optional direct product URLs for Playwright scrapers (leave blank to auto-search by title)
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          className="rounded-lg px-2.5 py-1 text-sm text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          Close
        </button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e, false)} className="space-y-4 p-6">
        {consoleStorefronts.map((sf) => (
          <div key={sf.id} className="space-y-1">
            <label htmlFor={`url-${sf.code}`} className="block text-xs font-medium text-slate-300">
              {sf.display_name}
            </label>
            <input
              id={`url-${sf.code}`}
              type="url"
              value={urls[sf.code] ?? ''}
              onChange={(e) => setUrls((prev) => ({ ...prev, [sf.code]: e.target.value }))}
              placeholder={`https://... (${sf.display_name} product URL)`}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        ))}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
          >
            Save Links
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={(e) => void handleSubmit(e, true)}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {saving ? 'Scraping Console Stores...' : 'Save & Scrape Console Prices'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
