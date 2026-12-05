import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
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
  const consoleStorefronts = useMemo(
    () => storefronts.filter((sf) => sf.platform_family === 'console'),
    [storefronts]
  );

  const [urls, setUrls] = useState<Record<string, string>>(() => {
    if (!game) return {};
    const initial: Record<string, string> = {};
    for (const sf of consoleStorefronts) {
      initial[sf.code] = game.prices[sf.code]?.store_url ?? '';
    }
    return initial;
  });
  const [saving, setSaving] = useState(false);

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
      className="m-auto w-full max-w-xl rounded-2xl border border-zinc-800 bg-[#121215] p-0 text-zinc-100 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
        <div>
          <h1
            id={titleId}
            className="text-base font-semibold text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Store URLs {game ? `— ${game.title}` : ''}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Optional direct console product URLs (leave blank to auto-search by title)
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          className="ui-btn rounded-lg border border-zinc-800 bg-[#18181c] px-3 py-1.5 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white"
        >
          Close
        </button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e, false)} className="space-y-4 p-6">
        {consoleStorefronts.map((sf) => (
          <div key={sf.id} className="space-y-1.5">
            <label htmlFor={`url-${sf.code}`} className="block text-xs font-medium text-zinc-400">
              {sf.display_name}
            </label>
            <input
              id={`url-${sf.code}`}
              type="url"
              value={urls[sf.code] ?? ''}
              onChange={(e) => setUrls((prev) => ({ ...prev, [sf.code]: e.target.value }))}
              placeholder={`https://... (${sf.display_name})`}
              className="w-full rounded-xl border border-zinc-800 bg-[#0b0b0d] px-3.5 py-2.5 text-xs text-white placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
            />
          </div>
        ))}

        <div className="flex flex-wrap justify-end gap-3 pt-3">
          <button
            type="submit"
            disabled={saving}
            className="ui-btn rounded-xl border border-zinc-700 bg-[#18181c] px-4 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-600 hover:text-white"
          >
            Save Links
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={(e) => void handleSubmit(e, true)}
            className="ui-btn-primary rounded-xl bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500"
          >
            {saving ? 'Scraping...' : 'Save & Fetch Console'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
