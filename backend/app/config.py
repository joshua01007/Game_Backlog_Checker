from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Local application settings loaded from backend/.env if present."""

    database_path: str = "backlog.db"
    rawg_api_key: str = ""

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def resolved_db_path(self) -> Path:
        db_path = Path(self.database_path)
        if db_path.is_absolute():
            return db_path
        return BASE_DIR / db_path


settings = Settings()
