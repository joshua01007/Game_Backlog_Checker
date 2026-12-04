PRAGMA foreign_keys = ON;

-- 1. Core backlog games table
CREATE TABLE IF NOT EXISTS games (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    title               TEXT NOT NULL,
    slug                TEXT,
    external_id         TEXT,
    metadata_source     TEXT,
    cover_url           TEXT,
    release_year        INTEGER,
    status              TEXT NOT NULL DEFAULT 'backlog'
                        CHECK (status IN ('backlog', 'playing', 'completed')),
    notes               TEXT,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at        DATETIME
);

CREATE INDEX IF NOT EXISTS idx_games_status ON games(status);

-- 2. Supported storefronts (seeded once at DB init)
CREATE TABLE IF NOT EXISTS storefronts (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    code                TEXT NOT NULL UNIQUE,
    display_name        TEXT NOT NULL,
    platform_family     TEXT NOT NULL CHECK (platform_family IN ('pc', 'console')),
    fetcher_type        TEXT NOT NULL,
    external_store_key  TEXT
);

-- 3. Cached prices & store links (1 row per game per storefront)
CREATE TABLE IF NOT EXISTS game_prices (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id             INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    storefront_id       INTEGER NOT NULL REFERENCES storefronts(id) ON DELETE CASCADE,
    external_game_key   TEXT,
    store_url           TEXT,
    is_custom_url       INTEGER NOT NULL DEFAULT 0,
    current_price_cents INTEGER,
    regular_price_cents INTEGER,
    currency            TEXT NOT NULL DEFAULT 'USD',
    discount_percent    INTEGER NOT NULL DEFAULT 0,
    last_fetched_at     DATETIME,
    fetch_error         TEXT,
    UNIQUE (game_id, storefront_id)
);

CREATE INDEX IF NOT EXISTS idx_game_prices_game ON game_prices(game_id);
CREATE INDEX IF NOT EXISTS idx_game_prices_sort ON game_prices(storefront_id, current_price_cents);

-- 4. Custom user categories with persisted game counts
CREATE TABLE IF NOT EXISTS categories (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    name                TEXT NOT NULL UNIQUE COLLATE NOCASE,
    color               TEXT NOT NULL DEFAULT '#6366f1',
    sort_order          INTEGER NOT NULL DEFAULT 0,
    game_count          INTEGER NOT NULL DEFAULT 0,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. Many-to-many join between games and categories
CREATE TABLE IF NOT EXISTS game_categories (
    game_id             INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    category_id         INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    assigned_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (game_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_game_categories_category ON game_categories(category_id);

-- Initial storefront seed
INSERT OR IGNORE INTO storefronts (code, display_name, platform_family, fetcher_type) VALUES
    ('steam',       'Steam',             'pc',      'cheapshark'),
    ('epic',        'Epic Games Store',  'pc',      'cheapshark'),
    ('gog',         'GOG',               'pc',      'cheapshark'),
    ('playstation', 'PlayStation Store', 'console', 'playwright_ps'),
    ('xbox',        'Xbox Store',        'console', 'playwright_xbox'),
    ('nintendo',    'Nintendo eShop',    'console', 'playwright_nintendo');
