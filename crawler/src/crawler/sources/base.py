"""Common interface for job sources."""

from __future__ import annotations

from collections.abc import Callable, Iterator
from dataclasses import dataclass
from typing import Protocol

from crawler.http import PoliteClient
from crawler.models import Posting


@dataclass
class ListedJob:
    """A posting seen on a source's listing page (before fetching details)."""

    url: str
    external_id: str | None
    title: str
    company_name: str | None
    meta: dict


# Returns True if this URL's details should be fetched (e.g. not fetched recently).
ShouldFetch = Callable[[str], bool]


class Source(Protocol):
    name: str

    def iter_postings(
        self,
        client: PoliteClient,
        *,
        max_pages: int | None = None,
        should_fetch: ShouldFetch = lambda url: True,
        on_seen: Callable[[str], None] = lambda url: None,
    ) -> Iterator[Posting]:
        """Yield postings with full text. Calls on_seen for postings whose details are not refetched."""
        ...
