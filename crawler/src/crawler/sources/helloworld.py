"""HelloWorld.rs (the Infostud group's IT job site).

Listing: https://www.helloworld.rs/oglasi-za-posao?page=N (30 postings per page).
Details: /posao/<title>/<company>/<id>; the JSON-LD JobPosting holds dates and location, the posting text is in the HTML.
"""

from __future__ import annotations

import logging
import re
from typing import Callable, Iterator
from urllib.parse import urljoin, urlsplit

from selectolax.lexbor import LexborHTMLParser as HTMLParser, LexborNode as Node

from crawler.http import PoliteClient, RobotsDisallowed
from crawler.models import Posting
from crawler.sources.base import ListedJob, ShouldFetch
from crawler.text import html_to_text, job_posting_ld

log = logging.getLogger(__name__)

BASE = "https://www.helloworld.rs"
LIST_URL = BASE + "/oglasi-za-posao?page={page}"
_DATE = re.compile(r"^\d{1,2}\.\d{1,2}\.\d{4}\.?$")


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


def parse_detail(html: str, url: str) -> tuple[dict, str]:
    """Return (metadata from JSON-LD, clean posting text)."""
    meta: dict = {}
    ld = job_posting_ld(html)
    if ld:
        meta["date_posted"] = ld.get("datePosted")
        meta["valid_through"] = ld.get("validThrough")
        meta["employment_type"] = ld.get("employmentType") or None
        org = ld.get("hiringOrganization") or {}
        if isinstance(org, dict):
            meta["company_ld"] = org.get("name")
        localities = []
        locs = ld.get("jobLocation") or []
        for loc in locs if isinstance(locs, list) else [locs]:
            addr = (loc or {}).get("address") or {}
            if isinstance(addr, dict) and addr.get("addressLocality"):
                localities.append(addr["addressLocality"])
        meta["localities"] = localities
    return meta, html_to_text(html, url=url)


class HelloWorldSource:
    name = "helloworld"

    def iter_postings(
        self,
        client: PoliteClient,
        *,
        max_pages: int | None = None,
        should_fetch: ShouldFetch = lambda url: True,
        on_seen: Callable[[str], None] = lambda url: None,
    ) -> Iterator[Posting]:
        seen: set[str] = set()
        page = 1
        limit = max_pages or 60
        while page <= limit:
            resp = client.get(LIST_URL.format(page=page))
            if resp.status_code != 200:
                log.warning("HelloWorld listing page %d: HTTP %d", page, resp.status_code)
                break
            listed = [j for j in parse_list(resp.text) if j.url not in seen]
            if not listed:
                break  # end of listing (or the page repeats the same postings)
            for job in listed:
                seen.add(job.url)
                if not should_fetch(job.url):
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
                )
            page += 1
