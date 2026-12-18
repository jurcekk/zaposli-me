"""Find a company's careers page from its website: link heuristics first, common paths next, AI last."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from urllib.parse import urlsplit

import httpx

from crawler.careers.ai import CareersAI
from crawler.careers.browser import Browser, PageLink
from crawler.careers.links import (
    CAREERS_WORDS,
    best_careers_link,
    clean_links,
    html_links,
)
from crawler.http import PoliteClient, RobotsDisallowed

log = logging.getLogger(__name__)

COMMON_PATHS = ("/careers", "/karijera", "/jobs")
MIN_STATIC_LINKS = 8  # fewer links in the raw HTML usually means a JavaScript-rendered site


@dataclass
class CareersHit:
    url: str
    source: str  # heuristic | ai


def homepage_links(client: PoliteClient, browser: Browser, website: str) -> tuple[str, list[PageLink]]:
    """(final homepage URL, its links); renders with the browser when the HTML has too few links."""
    try:
        resp = client.get(website)
        if resp.status_code < 400 and "html" in resp.headers.get("content-type", ""):
            links = html_links(resp.text, str(resp.url))
            if len(clean_links(links)) >= MIN_STATIC_LINKS:
                return str(resp.url), links
    except httpx.HTTPError as exc:
        log.info("Homepage %s via HTTP failed (%s), trying the browser", website, exc)
    page = browser.render(website)
    return page.url, page.links


def probe_common_paths(client: PoliteClient, homepage: str) -> str | None:
    parts = urlsplit(homepage)
    for path in COMMON_PATHS:
        url = f"{parts.scheme}://{parts.netloc}{path}"
        try:
            resp = client.get(url)
        except (httpx.HTTPError, RobotsDisallowed):
            continue
        final_path = urlsplit(str(resp.url)).path
        if resp.status_code == 200 and CAREERS_WORDS.search(final_path):
            return str(resp.url)
    return None


def find_careers_url(
    client: PoliteClient, browser: Browser, ai: CareersAI | None, company: str, website: str
) -> CareersHit | None:
    parts = urlsplit(website)
    if CAREERS_WORDS.search(parts.path) or CAREERS_WORDS.search((parts.hostname or "").split(".")[0]):
        return CareersHit(website, "heuristic")  # the listed website already is a careers page
    homepage, links = homepage_links(client, browser, website)
    best = best_careers_link(links, homepage)
    if best:
        return CareersHit(best.href, "heuristic")
    probed = probe_common_paths(client, homepage)
    if probed:
        return CareersHit(probed, "heuristic")
    if ai is not None:
        candidates = clean_links(links, limit=200)
        index = ai.pick_careers_link(company, candidates) if candidates else None
        if index is not None and 0 <= index < len(candidates):
            return CareersHit(candidates[index].href, "ai")
    return None
