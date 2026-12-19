"""Poslovi Infostud, IT category (https://poslovi.infostud.com/oglasi-za-posao-it?page=N).

Infostud and HelloWorld share one posting database (same IDs), so postings we already have from
HelloWorld are skipped. The "IT" category also contains non-IT postings (promoted ads, call centers...),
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
from crawler.sources.base import ListedJob, ShouldFetch
from crawler.sources.helloworld import parse_detail
from crawler.text import html_to_markdown, strip_accents

log = logging.getLogger(__name__)

LIST_URL = "https://poslovi.infostud.com/oglasi-za-posao-it?page={page}"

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


class InfostudSource:
    name = "infostud"

    def __init__(self, skip_external_ids: set[str] | None = None):
        # IDs already fetched from HelloWorld (same posting database)
        self.skip_external_ids = skip_external_ids or set()

    def iter_postings(
        self,
        client: PoliteClient,
        *,
        max_pages: int | None = None,
        should_fetch: ShouldFetch = lambda url, title: True,
        on_seen: Callable[[str], None] = lambda url: None,
    ) -> Iterator[Posting]:
        seen: set[str] = set()
        limit = max_pages or 100
        for page in range(1, limit + 1):
            resp = client.get(LIST_URL.format(page=page))
            if resp.status_code != 200:
                log.warning("Infostud listing page %d: HTTP %d", page, resp.status_code)
                break
            listed = [j for j in parse_list(resp.text) if j.url not in seen]
            if not listed:
                break
            for job in listed:
                seen.add(job.url)
                if job.external_id in self.skip_external_ids or not looks_like_it(job.title):
                    continue
                if not should_fetch(job.url, job.title):
                    on_seen(job.url)
                    continue
                try:
                    detail = client.get(job.url)
                except RobotsDisallowed:
                    continue
                if detail.status_code != 200:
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
