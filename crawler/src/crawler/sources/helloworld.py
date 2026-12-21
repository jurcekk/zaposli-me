"""HelloWorld.rs (the Infostud group's IT job site).

Listing: https://www.helloworld.rs/oglasi-za-posao, then /oglasi-za-posao/stranica/30, /60... (the number of
postings to skip, 30 per page). The heading says how many postings there are in all.
Details: /posao/<title>/<company>/<id>; the JSON-LD JobPosting holds dates and location, the posting text is in the HTML.
"""

from __future__ import annotations

import logging
import re
from collections.abc import Callable, Iterator
from urllib.parse import urljoin, urlsplit

from selectolax.lexbor import LexborHTMLParser as HTMLParser
from selectolax.lexbor import LexborNode as Node

from crawler.http import PoliteClient, RobotsDisallowed
from crawler.models import Posting
from crawler.sources.base import ListedJob, OnPage, ShouldFetch, listed_jobs, page_count
from crawler.text import html_to_markdown, parse_job_page

log = logging.getLogger(__name__)

BASE = "https://www.helloworld.rs"
LIST_URL = BASE + "/oglasi-za-posao"
PAGE_SIZE = 30
_DATE = re.compile(r"^\d{1,2}\.\d{1,2}\.\d{4}\.?$")
_TOTAL = re.compile(r"\(([\d.\s]+)oglas")  # "(167 oglasa)"
_OFFSET = re.compile(r"/stranica/(\d+)")


def list_url(page: int) -> str:
    return LIST_URL if page == 1 else f"{LIST_URL}/stranica/{(page - 1) * PAGE_SIZE}"


def parse_page_count(html: str) -> int | None:
    """How many listing pages there are: from the number of postings in the heading, else from the links
    to other pages, which include the last one."""
    tree = HTMLParser(html)
    heading = tree.css_first(".__search-title-and-sort h2")
    total = _TOTAL.search(heading.text()) if heading else None
    if total:
        return page_count(int(re.sub(r"\D", "", total.group(1))), PAGE_SIZE)
    links = (_OFFSET.search(a.attributes.get("href") or "") for a in tree.css('a[href*="/stranica/"]'))
    offsets = [int(match.group(1)) for match in links if match]
    return max(offsets) // PAGE_SIZE + 1 if offsets else None


def _card_root(node: Node) -> Node | None:
    current = node.parent
    while current is not None:
        cls = current.attributes.get("class") or ""
        if "rounded-lg" in cls and "shadow-md" in cls:
            return current
        current = current.parent
    return None


def canonical_job_url(href: str) -> str:
    """Drop query parameters (click tracking) so each posting has a single URL."""
    parts = urlsplit(urljoin(BASE, href))
    return f"{parts.scheme}://{parts.netloc}{parts.path}"


def parse_list(html: str) -> list[ListedJob]:
    tree = HTMLParser(html)
    jobs: dict[str, ListedJob] = {}
    for a in tree.css("h3 > a[data-job-id]"):
        job_id = a.attributes.get("data-job-id")
        href = a.attributes.get("href")
        if not job_id or not href or "/posao/" not in href:
            continue
        card = _card_root(a)
        company = None
        location = None
        deadline = None
        tags: list[str] = []
        if card is not None:
            comp = card.css_first("a.__ga4_job_company")
            company = comp.text(strip=True) if comp else None
            for p in card.css("p.text-sm.font-semibold"):
                text = p.text(strip=True)
                if _DATE.match(text):
                    deadline = text
                elif location is None:
                    location = text
            tags = [t.text(strip=True) for t in card.css("a.__ga4_job_tech_tag") if t.text(strip=True)]
        jobs[job_id] = ListedJob(
            url=canonical_job_url(href),
            external_id=job_id,
            title=a.text(strip=True),
            company_name=company,
            meta={"location_text": location, "deadline": deadline, "tags": tags},
        )
    return list(jobs.values())


_PROFILE_PATH = re.compile(r"^/kompanija/[^/?#]+/\d+$")


def parse_detail(html: str, url: str) -> tuple[dict, str]:
    """Return (metadata from JSON-LD plus the company profile URL, clean posting text)."""
    meta, text = parse_job_page(html, url)
    for a in HTMLParser(html).css('a[href*="/kompanija/"]'):
        path = urlsplit(urljoin(BASE, a.attributes.get("href") or "")).path
        if _PROFILE_PATH.match(path):
            meta["company_profile_url"] = BASE + path
            break
    return meta, text


class HelloWorldSource:
    name = "helloworld"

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
            if not should_fetch(job.url, job.title):
                on_seen(job.url)
                continue
            try:
                detail = client.get(job.url)
            except RobotsDisallowed:
                log.info("robots.txt disallows %s", job.url)
                continue
            if detail.status_code != 200:
                log.warning("HelloWorld posting %s: HTTP %d", job.url, detail.status_code)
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
