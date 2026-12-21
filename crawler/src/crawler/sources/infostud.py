"""Poslovi Infostud, IT category (https://poslovi.infostud.com/oglasi-za-posao-it?page=N).

Infostud and HelloWorld share one posting database (same IDs), so postings we already have from
HelloWorld aren't fetched again. The "IT" category also contains non-IT postings (promoted ads, call centers...),
so details are fetched only for titles that look like IT roles; AI normalization makes the final call.
"""

from __future__ import annotations

import logging
import re
from collections.abc import Callable, Iterator
from urllib.parse import urlsplit

from selectolax.lexbor import LexborHTMLParser as HTMLParser

from crawler.http import PoliteClient, RobotsDisallowed
from crawler.models import Posting
from crawler.sources.base import ListedJob, OnPage, ShouldFetch, listed_jobs, page_count
from crawler.sources.helloworld import parse_detail
from crawler.text import html_to_markdown, strip_accents

log = logging.getLogger(__name__)

LIST_URL = "https://poslovi.infostud.com/oglasi-za-posao-it"
PAGE_SIZE = 30
_TOTAL = re.compile(r'"totalPrimaryItems":(\d+)')

_IT_TITLE = re.compile(
    r"\b(develop\w*|programer\w*|programm\w*|engineer\w*|inzenjer\w*|software|softver\w*|it|ict|qa|"
    r"test\w*|devops|sre|cloud|data|podatak|podataka|analiti\w*|analyst|admin\w*|sistem\w*|system\w*|"
    r"network\w*|mrez\w*|security|bezbednost\w*|cyber|web|frontend|front end|backend|back end|"
    r"full ?stack|java\w*|python|\.net|c#|c\+\+|php|golang|node|react|angular|sql|ux|ui|"
    r"product owner|product manager|scrum|erp|sap|salesforce|crm|bi|ai|ml|machine learning|"
    r"embedded|firmware|android|ios|mobile|architect\w*|arhitekt\w*|tech\w*|tehni\w*|digital\w*)\b"
)


def looks_like_it(title: str) -> bool:
    return bool(_IT_TITLE.search(strip_accents(title.lower())))


def canonical_url(href: str) -> str:
    parts = urlsplit(href)
    return f"https://poslovi.infostud.com{parts.path}"


def parse_list(html: str) -> list[ListedJob]:
    tree = HTMLParser(html)
    jobs: dict[str, ListedJob] = {}
    for card in tree.css("div[data-job-id]"):
        job_id = card.attributes.get("data-job-id")
        link = card.css_first('a[href*="/posao/"]')
        title_node = card.css_first("h2")
        if not job_id or link is None or title_node is None:
            continue
        spans = [p.css_first("span") for p in card.css("p")]
        texts = [s.text(strip=True) for s in spans if s is not None]
        jobs.setdefault(
            job_id,
            ListedJob(
                url=canonical_url(link.attributes.get("href") or ""),
                external_id=job_id,
                title=title_node.text(strip=True),
                company_name=texts[0] if texts else None,
                meta={"location_text": texts[1] if len(texts) > 1 else None},
            ),
        )
    return list(jobs.values())


def list_url(page: int) -> str:
    return LIST_URL if page == 1 else f"{LIST_URL}?page={page}"


def parse_page_count(html: str) -> int | None:
    """How many listing pages there are: the highest number in the page links (they always include the last
    page), else from the number of postings in the page's data."""
    links = HTMLParser(html).css('nav[aria-label="pagination"] li')
    numbers = [int(text) for text in (link.text(strip=True) for link in links) if text.isdigit()]
    if numbers:
        return max(numbers)
    total = _TOTAL.search(html)
    return page_count(int(total.group(1)), PAGE_SIZE) if total else None


class InfostudSource:
    name = "infostud"

    def __init__(self, known: dict[str, str] | None = None):
        # Postings we have from HelloWorld (same posting database): ID -> their URL there
        self.known = known or {}

    def iter_postings(
        self,
        client: PoliteClient,
        *,
        max_pages: int | None = None,
        should_fetch: ShouldFetch = lambda url, title: True,
        on_seen: Callable[[str], None] = lambda url: None,
        on_page: OnPage = lambda page, pages: None,
    ) -> Iterator[Posting]:
        for job in listed_jobs(client, list_url, parse_list, parse_page_count, max_pages=max_pages, on_page=on_page):
            same = self.known.get(job.external_id or "")
            if same:
                on_seen(same)  # still open: that's what this listing tells us
                continue
            if not looks_like_it(job.title):
                continue
            if not should_fetch(job.url, job.title):
                on_seen(job.url)
                continue
            try:
                detail = client.get(job.url)
            except RobotsDisallowed:
                log.info("robots.txt disallows %s", job.url)
                continue
            if detail.status_code != 200:
                log.warning("Infostud posting %s: HTTP %d", job.url, detail.status_code)
                continue
            meta, text = parse_detail(detail.text, job.url)
            yield Posting(
                source=self.name,
                url=job.url,
                external_id=job.external_id,
                title=job.title,
                company_name=job.company_name or meta.get("company_ld"),
                meta={**job.meta, **meta},
                content_text=text,
                content_markdown=html_to_markdown(detail.text, job.url),
            )
