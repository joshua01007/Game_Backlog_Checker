import sqlite3
from collections.abc import Generator
from pathlib import Path

from app.config import settings

SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"


def get_connection() -> sqlite3.Connection:
    """Open a SQLite connection with foreign keys and WAL mode enabled."""
    db_path = settings.resolved_db_path
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


def init_db() -> None:
    """Create tables and seed default storefronts if they do not exist."""
    schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
    conn = get_connection()
    try:
        conn.executescript(schema_sql)
        cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(game_prices)").fetchall()
        }
        if "is_custom_url" not in cols:
            conn.execute(
                "ALTER TABLE game_prices ADD COLUMN is_custom_url INTEGER NOT NULL DEFAULT 0"
            )
        conn.commit()
    finally:
        conn.close()


def get_db() -> Generator[sqlite3.Connection, None, None]:
    """FastAPI dependency yielding a per-request SQLite connection."""
    conn = get_connection()
    try:
        yield conn
    finally:
        conn.close()
