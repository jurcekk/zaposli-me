"""Crawler settings from environment variables.

The OpenAI key and models are shared with the web app, so they're read from apps/web/.env.local (one place
to change them). crawler/.env is optional, for crawler-only settings such as a Jooble API key. Variables
already set in the environment win over both files (the app passes its own when it starts the crawler).
The database is the app's SQLite file, data/zaposli-me.db (ZAPOSLI_ME_DATA_DIR moves the data folder;
REZIME_DATA_DIR, its name from when the app was called rezime, still works).
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

CRAWLER_DIR = Path(__file__).resolve().parents[2]
ROOT_DIR = CRAWLER_DIR.parent
load_dotenv(ROOT_DIR / "apps" / "web" / ".env.local")
load_dotenv(CRAWLER_DIR / ".env")

# Schema changes, shared with the web app and applied by whichever opens the database first
MIGRATIONS_DIR = ROOT_DIR / "db" / "migrations"


@dataclass(frozen=True)
class Settings:
    database_path: Path
    openai_api_key: str | None
    # Smaller model for job extraction and classification; configurable without code changes.
    model_fast: str
    embedding_model: str
    jooble_api_key: str | None
    user_agent: str
    # Delay range between two requests to the same domain (seconds).
    min_delay: float
    max_delay: float


def load_settings() -> Settings:
    contact = os.getenv("CRAWLER_CONTACT_URL", "https://github.com/jurcekk/zaposli-me")
    data_dir = Path(os.getenv("ZAPOSLI_ME_DATA_DIR") or os.getenv("REZIME_DATA_DIR") or ROOT_DIR / "data").resolve()
    return Settings(
        database_path=data_dir / "zaposli-me.db",
        openai_api_key=os.getenv("OPENAI_API_KEY"),
        # GPT-6 Luna: OpenAI's cheapest model, used for reading postings and careers pages
        model_fast=os.getenv("OPENAI_MODEL_FAST") or "gpt-6-luna",
        embedding_model=os.getenv("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small"),
        jooble_api_key=os.getenv("JOOBLE_API_KEY"),
        user_agent=os.getenv(
            "CRAWLER_USER_AGENT", f"Mozilla/5.0 (compatible; ZaposliMeBot/0.1; +{contact})"
        ),
        min_delay=float(os.getenv("CRAWLER_MIN_DELAY", "2")),
        max_delay=float(os.getenv("CRAWLER_MAX_DELAY", "5")),
    )


settings = load_settings()
