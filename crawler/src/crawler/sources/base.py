"""Common interface for job sources, and reading a site's listing page by page."""

from __future__ import annotations

import math
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from typing import Protocol

from crawler.http import PoliteClient
from crawler.models import Posting

# Safety net for a listing whose page count can't be read (or is nonsense)
PAGE_CAP = 200


@dataclass
class ListedJob:
    """A posting seen on a source's listing page (before fetching details)."""

    url: str
    external_id: str | None
    title: str
    company_name: str | None
    meta: dict


# (url, title) -> True if this posting's details should be fetched (e.g. not fetched recently and it fits
# the desired position).
ShouldFetch = Callable[[str, str], bool]
# (page, pages): a listing page was read, out of how many (None: the source doesn't say)
OnPage = Callable[[int, int | None], None]


class ListingError(Exception):
    """A listing page couldn't be read, so we don't know everything the source has."""


class Source(Protocol):
    name: str

    def iter_postings(
        self,
        client: PoliteClient,
        *,
        max_pages: int | None = None,
        should_fetch: ShouldFetch = lambda url, title: True,
        on_seen: Callable[[str], None] = lambda url: None,
        on_page: OnPage = lambda page, pages: None,
    ) -> Iterator[Posting]:
        """Yield postings with full text. Calls on_seen for postings whose details are not refetched.
        Raises ListingError when the listing can't be read to its end."""
        ...


def page_count(total: int, page_size: int) -> int:
    """How many pages a listing of `total` postings has (an empty one still has its first page)."""
    return max(1, math.ceil(total / page_size))


def listed_jobs(
    client: PoliteClient,
    page_url: Callable[[int], str],
    parse_list: Callable[[str], list[ListedJob]],
    parse_page_count: Callable[[str], int | None],
    *,
    max_pages: int | None = None,
    on_page: OnPage = lambda page, pages: None,
) -> Iterator[ListedJob]:
    """Every posting of a site's listing, once, reading the pages from the first to the last one.

    The site says how many pages there are, and that is read again on every page (postings come and go
    meanwhile), so a page that doesn't exist is never requested. When a site doesn't say, the first page
    without new postings is the end."""
    seen: set[str] = set()
    pages: int | None = None
    page = 1
    while page <= min(max_pages or PAGE_CAP, pages or PAGE_CAP):
        url = page_url(page)
        resp = client.get(url)
        if resp.status_code == 404 and page > 1:
            return  # the last page emptied while we were reading
        if resp.status_code != 200:
            raise ListingError(f"HTTP {resp.status_code}: {url}")
        counted = parse_page_count(resp.text)
        pages = max(counted, page) if counted else pages
        new = [job for job in parse_list(resp.text) if job.url not in seen]
        if not new and page == 1:
            raise ListingError(f"No postings found on {url}")  # the site changed, or shows us something else
        if not new:
            return
        on_page(page, pages)
        for job in new:
            if job.url not in seen:
                seen.add(job.url)
                yield job
        page += 1
