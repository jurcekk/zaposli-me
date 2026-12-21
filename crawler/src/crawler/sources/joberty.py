"""Joberty (IT job platform for Serbia and the region).

The site is an SPA that reads its data from a public JSON API:
  listing: https://backend.joberty.com/api/v1/jobs?page=N&pageSize=50
  details: https://backend.joberty.com/api/v1/jobs/<id>  (the "text" field is the posting HTML)
The listing also returns logos as base64, so don't load it more often than needed.
"""

from __future__ import annotations

import logging
from collections.abc import Callable, Iterator
from datetime import UTC, datetime

from crawler.http import PoliteClient
from crawler.models import Posting
from crawler.sources.base import PAGE_CAP, ListingError, OnPage, ShouldFetch
from crawler.text import html_to_markdown, html_to_text, slugify

log = logging.getLogger(__name__)

API = "https://backend.joberty.com/api/v1/jobs"
PAGE_SIZE = 50


def public_url(item: dict) -> str:
    company = item.get("companyUrlName") or slugify(item.get("companyName") or "company")
    return f"https://www.joberty.com/sr/job/{company}/{slugify(item.get('jobTitle') or 'job')}/{item['id']}"


def _city_names(cities: list[str] | None) -> list[str]:
    # "Belgrade (Serbia)" -> "Belgrade"; cities in Serbia only
    out = []
    for c in cities or []:
        if "(Serbia)" in c or "(Srbija)" in c:
            out.append(c.split("(")[0].strip())
        elif "remote" in c.lower():
            out.append("Remote")
    return out


def _expiration(ms: int | None) -> str | None:
    if not ms:
        return None
    return datetime.fromtimestamp(ms / 1000, tz=UTC).isoformat()


def is_serbian_job(item: dict) -> bool:
    cities = item.get("cities") or []
    return not cities or any("Serbia" in c or "Srbija" in c or "emote" in c for c in cities)


def detail_to_posting(item: dict, detail: dict) -> Posting:
    cities = _city_names(detail.get("cities") or item.get("cities"))
    text = html_to_text(detail.get("text") or "") if detail.get("text") else ""
    return Posting(
        source="joberty",
        url=public_url(item),
        external_id=str(item["id"]),
        title=(detail.get("jobTitle") or item.get("jobTitle") or "").strip(),
        company_name=detail.get("companyName") or item.get("companyName"),
        meta={
            "location_text": ", ".join(cities) or None,
            "localities": [c for c in cities if c != "Remote"],
            "tags": detail.get("technologies") or item.get("technologies") or [],
            "seniority_source": detail.get("seniority") or item.get("seniority"),
            "domains": detail.get("domains") or [],
            "valid_through": _expiration(detail.get("expirationDate") or item.get("expirationDate")),
            "apply_url": detail.get("applyUrl"),
            "company_website": detail.get("website") or item.get("website"),
        },
        content_text=text,
        content_markdown=html_to_markdown(detail.get("text") or ""),
    )


class JobertySource:
    name = "joberty"

    def iter_postings(
        self,
        client: PoliteClient,
        *,
        max_pages: int | None = None,
        should_fetch: ShouldFetch = lambda url, title: True,
        on_seen: Callable[[str], None] = lambda url: None,
        on_page: OnPage = lambda page, pages: None,
    ) -> Iterator[Posting]:
        page = 0  # the API counts pages from 0
        limit = max_pages or PAGE_CAP
        while page < limit:
            url = f"{API}?page={page}&pageSize={PAGE_SIZE}"
            resp = client.get(url)
            if resp.status_code != 200:
                raise ListingError(f"HTTP {resp.status_code}: {url}")
            data = resp.json()
            items = data.get("items") or []
            total_pages = data.get("totalPage") or 1
            on_page(page + 1, total_pages)
            for item in items:
                if not item.get("id") or not is_serbian_job(item):
                    continue
                url = public_url(item)
                if not should_fetch(url, item.get("jobTitle") or ""):
                    on_seen(url)
                    continue
                detail_resp = client.get(f"{API}/{item['id']}")
                if detail_resp.status_code != 200:
                    log.warning("Joberty posting %s: HTTP %d", item["id"], detail_resp.status_code)
                    continue
                yield detail_to_posting(item, detail_resp.json())
            page += 1
            if page >= total_pages or not items:
                break
