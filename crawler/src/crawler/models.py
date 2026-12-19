"""Shared crawler data models."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass, field
from typing import Any


@dataclass
class Posting:
    """A single posting as seen on its source, before AI processing."""

    source: str
    url: str
    title: str
    company_name: str | None = None
    external_id: str | None = None
    # Data from the listing page or JSON-LD: location, dates, salary if stated...
    meta: dict[str, Any] = field(default_factory=dict)
    # Cleaned posting text, read by the AI (its hash decides whether the posting needs processing again)
    content_text: str | None = None
    # The posting as published, in Markdown (headings, lists, bold), shown in the app.
    # "" means there is no formatted version and the app shows content_text.
    content_markdown: str | None = None

    @property
    def content_hash(self) -> str | None:
        if not self.content_text:
            return None
        return hashlib.sha256(self.content_text.encode("utf-8")).hexdigest()
