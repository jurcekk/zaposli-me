"""Jooble official REST API (https://jooble.org/api/about).

POST https://<host>/api/<key> with {"keywords", "location", "page"}; response {"totalCount", "jobs": [...]}.
Jooble returns only a short snippet and a link to the original; enough for the AI summary and matching.
"""

from __future__ import annotations

import logging
import os
from collections.abc import Callable, Iterator

from crawler.config import settings
from crawler.http import PoliteClient
from crawler.models import Posting
from crawler.sources.base import OnPage, ShouldFetch
from crawler.text import clean_text

log = logging.getLogger(__name__)

# Queries covering IT roles; results are merged by Jooble id.
KEYWORDS = [
    "software developer", "programer", "software engineer", "frontend", "backend",
    "full stack", "devops", "QA tester", "data engineer", "data scientist",
    "machine learning", "mobile developer", "UX UI designer", "product manager IT",
    "security engineer", "embedded",
]


def to_posting(item: dict) -> Posting | None:
    link = item.get("link")
    title = (item.get("title") or "").strip()
    if not link or not title:
        return None
    snippet = clean_text((item.get("snippet") or "").replace("&nbsp;", " "))
    return Posting(
        source="jooble",
        url=link,
        external_id=str(item.get("id")) if item.get("id") is not None else None,
        title=title,
        company_name=(item.get("company") or None),
        meta={
            "location_text": item.get("location"),
            "salary_text": item.get("salary") or None,
            "employment_type": item.get("type") or None,
            "date_posted": item.get("updated"),
            "original_source": item.get("source"),
        },
        content_text=f"{title}\n{item.get('company') or ''}\n{item.get('location') or ''}\n\n{snippet}".strip(),
    )


class JoobleSource:
    name = "jooble"

    def __init__(self, api_key: str | None = None, host: str | None = None, location: str = "Serbia"):
        self.api_key = api_key or settings.jooble_api_key
        self.host = host or os.getenv("JOOBLE_API_HOST", "jooble.org")
        self.location = location

    def iter_postings(
        self,
        client: PoliteClient,
        *,
        max_pages: int | None = None,
        should_fetch: ShouldFetch = lambda url, title: True,
        on_seen: Callable[[str], None] = lambda url: None,
        on_page: OnPage = lambda page, pages: None,
    ) -> Iterator[Posting]:
        if not self.api_key:
            raise RuntimeError("JOOBLE_API_KEY is not set (request one at https://jooble.org/api/about)")
        endpoint = f"https://{self.host}/api/{self.api_key}"
        seen: set[str] = set()
        pages = max_pages or 5
        for keyword in KEYWORDS:
            received = 0
            for page in range(1, pages + 1):
                resp = client.post(
                    endpoint,
                    json={"keywords": keyword, "location": self.location, "page": str(page)},
                    check_robots=False,  # official API, key-based access
                )
                if resp.status_code == 403:
                    raise RuntimeError("Jooble rejected the API key (403)")
                if resp.status_code != 200:
                    log.warning("Jooble '%s' page %d: HTTP %d", keyword, page, resp.status_code)
                    break
                data = resp.json()
                items = data.get("jobs") or []
                if not items:
                    break
                for item in items:
                    posting = to_posting(item)
                    if posting is None or posting.url in seen:
                        continue
                    seen.add(posting.url)
                    # Jooble returns the data directly (no separate detail page)
                    yield posting
                received += len(items)
                if received >= (data.get("totalCount") or 0):
                    break  # that was the last page
