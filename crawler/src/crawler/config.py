"""Crawler settings from environment variables (.env in the crawler/ folder)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[2] / ".env")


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
        database_url=os.getenv("DATABASE_URL"),
        openai_api_key=os.getenv("OPENAI_API_KEY"),
        model_fast=os.getenv("OPENAI_MODEL_FAST", "gpt-5.4-mini"),
        embedding_model=os.getenv("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small"),
        jooble_api_key=os.getenv("JOOBLE_API_KEY"),
        user_agent=os.getenv(
            "CRAWLER_USER_AGENT", f"Mozilla/5.0 (compatible; RezimeBot/0.1; +{contact})"
        ),
        min_delay=float(os.getenv("CRAWLER_MIN_DELAY", "2")),
        max_delay=float(os.getenv("CRAWLER_MAX_DELAY", "5")),
    )


settings = load_settings()
