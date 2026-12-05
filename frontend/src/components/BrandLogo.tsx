export function BrandLogo() {
  return (
    <div className="flex items-center gap-4 select-none">
      <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-gradient-to-br from-zinc-900 via-[#121216] to-black shadow-inner">
        <svg
          viewBox="0 0 40 40"
          fill="none"
          aria-hidden="true"
          className="h-8 w-8"
        >
          <defs>
            <linearGradient id="zb-metal" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fafafa" />
              <stop offset="55%" stopColor="#a1a1aa" />
              <stop offset="100%" stopColor="#52525b" />
            </linearGradient>
            <linearGradient id="zb-pulse" x1="10" y1="28" x2="32" y2="12" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#6ee7b7" />
            </linearGradient>
          </defs>
          {/* Minimalist stacked backlog layers */}
          <rect
            x="6"
            y="8"
            width="28"
            height="6"
            rx="2"
            stroke="url(#zb-metal)"
            strokeWidth="1.6"
            opacity="0.45"
          />
          <rect
            x="6"
            y="17"
            width="28"
            height="6"
            rx="2"
            stroke="url(#zb-metal)"
            strokeWidth="1.6"
            opacity="0.72"
          />
          <rect
            x="6"
            y="26"
            width="20"
            height="6"
            rx="2"
            stroke="url(#zb-metal)"
            strokeWidth="1.6"
          />
          {/* Radar / completion checkmark accent */}
          <path
            d="M27.5 29.2L30 31.6L35 25.8"
            stroke="url(#zb-pulse)"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <div className="flex flex-col">
        <h1
          className="text-2xl font-bold tracking-[0.06em] text-zinc-100 uppercase leading-none"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          <span className="bg-gradient-to-r from-white via-zinc-200 to-zinc-400 bg-clip-text text-transparent">
            ZE
          </span>
          <span className="text-emerald-400">BACKLOG</span>
        </h1>
        <span className="mt-1.5 text-[11px] font-medium tracking-[0.22em] text-zinc-500 uppercase">
          Local Library &amp; Store Radar
        </span>
      </div>
    </div>
  );
}
