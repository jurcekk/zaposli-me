"""Crawler settings from environment variables.

The OpenAI key and models are shared with the web app, so they're read from apps/web/.env.local (one place
to change them). crawler/.env is optional, for crawler-only settings such as a Jooble API key. Variables
already set in the environment win over both files (the app passes its own when it starts the crawler).
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

CRAWLER_DIR = Path(__file__).resolve().parents[2]
load_dotenv(CRAWLER_DIR.parent / "apps" / "web" / ".env.local")
load_dotenv(CRAWLER_DIR / ".env")

# The database of a local Supabase (`npm run db:start`)
LOCAL_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"


@dataclass(frozen=True)
class Settings:
    database_url: str | None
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
    return Settings(
        database_url=os.getenv("DATABASE_URL") or LOCAL_DATABASE_URL,
        openai_api_key=os.getenv("OPENAI_API_KEY"),
        # GPT-6 Luna: OpenAI's cheapest model, used for reading postings and careers pages
        model_fast=os.getenv("OPENAI_MODEL_FAST") or "gpt-6-luna",
        embedding_model=os.getenv("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small"),
        jooble_api_key=os.getenv("JOOBLE_API_KEY"),
        user_agent=os.getenv(
            "CRAWLER_USER_AGENT", f"Mozilla/5.0 (compatible; RezimeBot/0.1; +{contact})"
        ),
        min_delay=float(os.getenv("CRAWLER_MIN_DELAY", "2")),
        max_delay=float(os.getenv("CRAWLER_MAX_DELAY", "5")),
    )


settings = load_settings()
