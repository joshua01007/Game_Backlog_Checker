<div align="center">

# ZEBACKLOG

**Local-First Video Game Backlog Tracker & Multi-Storefront Price Comparator**

[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![SQLite](https://img.shields.io/badge/Database-SQLite%20(WAL)-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Tailwind-18181B?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Playwright](https://img.shields.io/badge/Console%20Sync-Playwright-2EAD33?style=flat-square)](https://playwright.dev/python/)
[![Local Only](https://img.shields.io/badge/Hosting-100%25%20Local%20PC-10B981?style=flat-square)](#privacy--local-storage)

*Track your backlog, organize custom collections, and compare verified prices across PC and console storefronts—running entirely on your PC with zero cloud accounts.*

[Quick Launch](#-quick-launch) • [Features](#-core-features) • [Updates & Improvements](#-update-history) • [Architecture](#-tech-stack--architecture) • [Changelog](./CHANGELOG.md)

</div>

---

## Overview

**ZeBacklog** combines a personal game completion tracker with a live multi-storefront price radar in a single local desktop web application. All backlog entries, custom categories, and cached prices live inside a single local `backend/backlog.db` SQLite file.

### Core Features

- **Multi-Storefront Price Comparison**
  - **PC Storefronts (CheapShark API):** Fetches deals across **Steam**, **Epic Games Store**, and **GOG** with discount badges and direct links.
  - **Console Storefronts (Playwright):** Scrapes **PlayStation Store**, **Xbox Store**, and **Nintendo eShop** using modular Playwright scrapers, with optional per-game direct store URL overrides.
  - **Strict Title Verification:** Matches sequel numerals, apostrophes, and edition suffixes precisely—preventing unrelated games, DLC packs, or upgrades from attaching to your backlog entries.
  - **Normalized Pricing & Clear States:** Prices are stored in integer cents for exact column sorting, highlight the lowest price in emerald, show `N/A` where a game isn't sold, and reserve `!` for genuine fetch errors.
- **Custom Collections & Persistent Counts**
  - Create, rename, color-code, and delete custom collections, assign multiple tags per game, and keep exact game counts persisted inside SQLite across restarts.
- **Dynamic Completion Tracker**
  - Switch titles across `Backlog`, `Playing`, and `Completed` with an animated top progress bar tracking `(Completed / Total) * 100`.
- **Live Typeahead Search & Cover Art**
  - Instant debounced search as you type or delete characters, powered by **RAWG** (with automatic keyless CheapShark fallback) and a 5-minute in-memory query cache.
- **Full-Screen Obsidian Dark UI**
  - Minimalist dark charcoal interface built for `1920×1080` displays with `Space Grotesk` / `DM Sans` / `JetBrains Mono` typography and subtle dimmed-at-rest button animations.

---

## Update History

Every release focused on making data accuracy, responsiveness, and day-to-day usability stronger. See [`CHANGELOG.md`](./CHANGELOG.md) for full technical release notes.

| Version | Update | Key Improvements |
| :--- | :--- | :--- |
| **v0.4.0** | **Single-Command Boot & Unified Server** | FastAPI serves the built React app on port `8000`; added [`start.bat`](./start.bat) and [`start.ps1`](./start.ps1) with auto-build detection and browser auto-open. |
| **v0.3.1** | **PlayStation Store Reliability Fix** | Reads verified pricing directly from PS Store search cards (`50%` fewer requests) with `1.2s` pacing to avoid rate-limit blocks. |
| **v0.3.0** | **Obsidian 1080p Redesign & Live Search** | Full-width black/dark-grey UI, custom `ZEBACKLOG` vector logo, animated buttons, `220ms` live typeahead search with cache, and clean `N/A` vs `!` indicators. |
| **v0.2.1** | **Strict Title Matcher & Xbox Fix** | Added sequel/edition-aware [`title_matcher.py`](./backend/app/fetchers/title_matcher.py) to eliminate wrong-game matches, cleared stale URLs, fixed Xbox false-positive blocks, and parallelized console browsers per store. |
| **v0.2.0** | **Store Sync, RAWG & Collections** | Added CheapShark PC sync, Playwright console scraper pipeline, RAWG search modal, custom categories with persisted counts, and sortable price columns. |
| **v0.1.0** | **SQLite Core & Completion Bar** | Initialized local `backlog.db` (WAL mode), core FastAPI REST endpoints, and animated completion progress bar. |

---

## Tech Stack & Architecture

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Backend** | Python + FastAPI + Uvicorn | REST API, async price sync orchestration, static SPA serving |
| **Database** | SQLite (`backlog.db`, WAL mode) | Local persistence for games, cached prices, and category counts |
| **Frontend** | React 19 + TypeScript + Tailwind CSS (Vite) | Full-width minimalist UI, live search modal, sortable comparison grid |
| **Price & Metadata** | CheapShark API, RAWG API, Playwright (Chromium) | PC deals, cover art/metadata, and modular console store scrapers |

<details>
<summary><strong>Project Folder Structure</strong></summary>

```text
ZeBacklogapp/
├── start.bat                        # Double-click Windows launcher
├── start.ps1                        # Single-command launcher (supports -Dev, -Rebuild, -NoBrowser)
├── CHANGELOG.md                     # Detailed version-by-version release notes
├── backend/
│   ├── .env.example                 # Template for RAWG_API_KEY & DATABASE_PATH
│   ├── requirements.txt
│   └── app/
│       ├── main.py                  # FastAPI entrypoint, API routes, & SPA static hosting
│       ├── config.py                # Local settings loader
│       ├── database.py              # SQLite WAL connection & safe schema migrations
│       ├── schema.sql               # Tables & storefront seed data
│       ├── schemas.py               # Pydantic models
│       ├── routers/                 # games.py, categories.py, prices.py, search.py
│       ├── services/
│       │   └── price_sync.py        # Concurrent PC + per-store console sync orchestrator
│       └── fetchers/
│           ├── base.py              # BasePriceFetcher & PriceQuote contract
│           ├── title_matcher.py     # Strict title/sequel/edition matching engine
│           ├── cheapshark.py        # Steam, Epic, GOG fetcher
│           ├── metadata_rawg.py     # Cached RAWG search (with CheapShark fallback)
│           └── scrapers/            # base_playwright.py, playstation.py, xbox.py, nintendo.py
└── frontend/
    ├── index.html
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── index.css                # Obsidian theme tokens, animated buttons, <progress> styling
        ├── api/client.ts            # Typed fetch wrapper with AbortSignal support
        └── components/              # BrandLogo, CompletionBar, CategorySidebar, BacklogTable, AddGameModal, StoreLinksModal
```

</details>

---

## Quick Launch

Once initial setup is complete, start the entire app with **one command** or by double-clicking [`start.bat`](./start.bat):

```powershell
.\start.bat
```

Or in PowerShell:

```powershell
.\start.ps1
```

This automatically rebuilds `frontend/dist/` when source files change, starts the unified server at `http://127.0.0.1:8000`, and opens your browser. Press `Ctrl+C` to stop cleanly.

- **Hot-reload dev mode (single terminal):** `.\start.ps1 -Dev`
- **Force frontend rebuild:** `.\start.ps1 -Rebuild`

---

## First-Time Setup

### 1. Backend Environment

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
playwright install chromium
```

*(Optional)* Copy [`backend/.env.example`](./backend/.env.example) to `backend/.env` and add your free [RAWG API key](https://rawg.io/apidocs) for higher-resolution cover art and release years (works without a key via CheapShark fallback):

```env
RAWG_API_KEY=your_rawg_api_key_here
DATABASE_PATH=backlog.db
```

### 2. Frontend Dependencies & Build

```powershell
cd frontend
npm install
npm run build
```

Then return to the repository root and launch with `.\start.bat` or `.\start.ps1`.

---

## Privacy & Local Storage

- **No accounts, telemetry, or cloud hosting:** Everything runs on `127.0.0.1`.
- Your personal library (`backend/backlog.db`) and API keys (`backend/.env`) are gitignored and never uploaded.
