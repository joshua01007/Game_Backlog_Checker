# Changelog

All notable updates and improvements to **ZeBacklog** are documented below.

---

## v0.4.0 — Single-Command Launch & Unified Local Server

**What Changed**
- Configured FastAPI ([`backend/app/main.py`](./backend/app/main.py)) to serve the built React SPA (`frontend/dist`) and static assets directly on `http://127.0.0.1:8000` while keeping all `/api/*` endpoints isolated.
- Added [`start.ps1`](./start.ps1) and double-clickable [`start.bat`](./start.bat) launchers with automatic frontend rebuild detection, browser auto-launch once `/api/health` is ready, and an optional `-Dev` mode for hot-reload development.

**What It Improved**
- **One-step startup:** Replaced the two-terminal workflow (`uvicorn` + `npm run dev`) with a single command (`.\start.bat` or `.\start.ps1`) or Explorer double-click.
- **Zero stale builds:** Editing frontend source automatically triggers `npm run build` on the next launch.
- **Clean shutdown:** Pressing `Ctrl+C` or closing the window exits cleanly without leaving orphaned background processes.

---

## v0.3.1 — PlayStation Store Card Scraping & Rate-Limit Resilience

**What Changed**
- Updated [`PlayStationScraper`](./backend/app/fetchers/scrapers/playstation.py) to extract verified product titles, direct store URLs, and current/regular prices directly from PlayStation Store search result cards (`<li>`) rather than opening a second product page for every game.
- Added a `1.2s` pacing interval between sequential PlayStation Store lookups during bulk refreshes in [`PriceSyncService`](./backend/app/services/price_sync.py).

**What It Improved**
- **50% fewer requests to PlayStation Store:** Eliminated unnecessary double navigations that previously triggered Sony's rate-limiting / verification gates mid-refresh.
- **Complete library coverage:** Bulk price refreshes across multi-platform and exclusive titles now pull accurate PS Store prices and direct product links cleanly, showing `N/A` on PC/Xbox-only titles.

---

## v0.3.0 — Obsidian 1080p UI Redesign, Live Typeahead & `N/A` Semantics

**What Changed**
- Redesigned the frontend ([`App.tsx`](./frontend/src/App.tsx), [`index.css`](./frontend/src/index.css), [`index.html`](./frontend/index.html)) around a full-viewport (`1920×1080`) obsidian black and dark charcoal palette with `Space Grotesk`, `DM Sans`, and `JetBrains Mono` typography.
- Created a custom layered SVG emblem and typographic wordmark in [`BrandLogo.tsx`](./frontend/src/components/BrandLogo.tsx).
- Added unified interactive button states (`.ui-btn`, `.ui-btn-primary`, `.ui-chip`) dimmed at rest, lifted on hover, and tactilely scaled on click with `prefers-reduced-motion` support.
- Upgraded [`AddGameModal.tsx`](./frontend/src/components/AddGameModal.tsx) and [`metadata_rawg.py`](./backend/app/fetchers/metadata_rawg.py) with `220ms` debounced live typeahead search, `AbortController` request cancellation, HTTP keep-alive connection pooling, and a 5-minute in-memory query cache.
- Separated unavailable storefront states (`N/A`) from genuine scraping errors (`!`) across [`BacklogTable.tsx`](./frontend/src/components/BacklogTable.tsx) and all store fetchers.

**What It Improved**
- **Full-screen desktop ergonomics:** Uses the full monitor width with zero horizontal clipping across all 11 table columns and action buttons.
- **Instant keystroke feedback:** Adding or deleting characters in **Add Game** dynamically refreshes matches, with cached backspaces returning instantaneously.
- **Clearer error signal:** Unavailable games on a given platform now calmly show `N/A`, reserving `!` strictly for real errors (timeouts, gates, or parse failures).

---

## v0.2.1 — Strict Title Verification & Console Scraper Optimization

**What Changed**
- Built [`title_matcher.py`](./backend/app/fetchers/title_matcher.py) (`normalize_title`, `score_title_match`, `pick_best_title_match`) and integrated it into CheapShark, PlayStation, Xbox, and Nintendo fetchers.
- Added `is_custom_url` tracking on `game_prices` ([`schema.sql`](./backend/app/schema.sql), [`database.py`](./backend/app/database.py), [`price_sync.py`](./backend/app/services/price_sync.py)) so auto-discovered URLs are never reused when a game fails verification, while user-pinned URLs remain preserved.
- Fixed `looks_like_challenge` in [`base_playwright.py`](./backend/app/fetchers/scrapers/base_playwright.py) to inspect only page titles and visible `<body>` text instead of raw `<head>` tags.
- Parallelized Playwright console scraping into one dedicated headless Chromium session per storefront domain.

**What It Improved**
- **Eliminated wrong-game links:** Stopped blind first-result fallbacks (e.g., matching *Marvel's Wolverine* to unrelated Switch titles or *Civilization IV* to *Civilization VII*) by rejecting mismatched sequel numbers, add-ons, upgrades, and demos.
- **Unblocked Xbox Store lookups:** Fixed false-positive challenge detection triggered by CDN strings in page headers.
- **Faster console refreshes:** Running one browser session per storefront concurrently cut console scraping overhead significantly.

---

## v0.2.0 — Multi-Storefront Price Sync, RAWG Search & Custom Collections

**What Changed**
- Implemented PC storefront pricing via CheapShark (`Steam`, `Epic Games Store`, `GOG`) and initial Playwright scrapers for `PlayStation Store`, `Xbox Store`, and `Nintendo eShop`.
- Added `GET /api/search` (RAWG API with automatic keyless CheapShark fallback), `POST /api/prices/refresh`, and `PUT /api/games/{id}/store-links`.
- Added full custom category CRUD ([`categories.py`](./backend/app/routers/categories.py)) with transactionally synced `game_count` persistence in SQLite.
- Built [`CategorySidebar.tsx`](./frontend/src/components/CategorySidebar.tsx), [`AddGameModal.tsx`](./frontend/src/components/AddGameModal.tsx), [`StoreLinksModal.tsx`](./frontend/src/components/StoreLinksModal.tsx), and sortable multi-storefront columns in [`BacklogTable.tsx`](./frontend/src/components/BacklogTable.tsx).

**What It Improved**
- **All-in-one price comparison:** Normalized integer-cent storage enables exact sorting across every storefront and automatic lowest-price highlighting.
- **Persistent organization:** Custom tags and counts persist reliably in SQLite across game additions, edits, and deletions.

---

## v0.1.0 — Local SQLite Foundation & Animated Completion Bar

**What Changed**
- Designed the 5-table SQLite schema (`games`, `storefronts`, `game_prices`, `categories`, `game_categories`) in WAL mode with foreign keys enabled.
- Created the FastAPI core endpoints (`/api/health`, `/api/stats`, `/api/storefronts`, `/api/games`) and Vite + React + Tailwind CSS frontend shell with the semantic `<progress>` [`CompletionBar`](./frontend/src/components/CompletionBar.tsx).

**What It Improved**
- **Local-first persistence:** Established a zero-cloud, single-file `backlog.db` architecture with live `(Completed / Total) * 100` completion tracking.
