# ZeBacklog

A local-first PC video game backlog tracker and multi-storefront price comparator built with **FastAPI**, **SQLite**, and **React + Tailwind CSS (Vite)**. All user data, custom categories, and cached storefront prices stay locally on your machine in `backend/backlog.db`.

## Features

- **Multi-Storefront Price Comparison:**
  - **PC Storefronts (via CheapShark):** Steam, Epic Games Store, and GOG.
  - **Console Storefronts (via Playwright):** PlayStation Store, Xbox Store, and Nintendo eShop (auto-matched by title or linked manually via direct product URLs).
  - Normalized integer-cent pricing with sortable storefront columns, discount badges, lowest-price highlighting, and on-demand **Refresh Prices**.
- **Custom Categories & Persistent Counts:**
  - Create, rename, color-code, and delete custom categories, assign multiple categories per game, and persist exact game counts in SQLite.
- **Backlog Tracker & Dynamic Completion Bar:**
  - Track `Backlog`, `Playing`, and `Completed` statuses with an animated top completion progress bar calculating `(Completed Games / Total Games) * 100`.
- **Game Search & Cover Art:**
  - Powered by the **RAWG API** when `RAWG_API_KEY` is configured in `backend/.env` (with automatic keyless fallback to CheapShark search).

## Project Structure

```text
ZeBacklogapp/
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   └── app/
│       ├── main.py                  # FastAPI app & system endpoints
│       ├── config.py                # Local settings (.env)
│       ├── database.py              # SQLite WAL + schema init
│       ├── schema.sql               # Tables & storefront seed data
│       ├── schemas.py               # Pydantic models
│       ├── routers/                 # games, categories, prices, search
│       ├── services/                # price_sync orchestrator
│       └── fetchers/                # CheapShark, RAWG, title matcher, Playwright scrapers
└── frontend/                        # React + TypeScript + Tailwind CSS (Vite)
```

## Local Setup

### 1. Backend (Python / FastAPI / SQLite)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
playwright install chromium
```

*(Optional)* Copy `backend/.env.example` to `backend/.env` and add your `RAWG_API_KEY`:

```env
RAWG_API_KEY=your_rawg_api_key_here
DATABASE_PATH=backlog.db
```

Start the backend server:

```powershell
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React / Vite / Tailwind CSS)

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.
