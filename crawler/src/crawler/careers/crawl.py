"""Company discovery and careers page crawling.

discover_directory: add companies from the HelloWorld directory (status "suggested").
enrich_companies:   read websites from job-site profiles, then find each website's careers page.
crawl_careers:      read approved companies' careers pages into raw_postings (source "careers"); the
                    usual processing then normalizes them and merges duplicates with job-board postings.
A careers page whose text hasn't changed since the last visit costs no AI call.
"""

from __future__ import annotations

import hashlib
import logging
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from typing import Any

import httpx

from crawler import db
from crawler.db import Connection
from crawler.careers.ai import CareersAI
from crawler.careers.browser import Browser, PageLoadError
from crawler.careers.directory import (
    directory_url,
    is_helloworld_profile,
    parse_directory,
    parse_profile_website,
)
from crawler.careers.finder import find_careers_url
from crawler.careers.links import clean_links, strip_tracking
from crawler.errors import short_error
from crawler.http import PoliteClient, RobotsDisallowed
from crawler.models import Posting
from crawler.target import Target
from crawler.text import company_slug, html_to_markdown, parse_job_page, slugify

log = logging.getLogger(__name__)

SOURCE = "careers"
MIN_DETAIL_CHARS = 400
FETCH_ERRORS = (RobotsDisallowed, PageLoadError, httpx.HTTPError)


def now() -> datetime:
    return datetime.now(UTC)


def page_hash(text: str, target: Target | None = None) -> str:
    """The page text plus the desired position: a new position reads every careers page again once."""
    key = target.key if target else "all"
    return hashlib.sha256(f"{key}\n{text}".encode("utf-8")).hexdigest()


# -- discovery -------------------------------------------------------------------
def discover_directory(conn: Connection, client: PoliteClient, pages: int) -> dict[str, int]:
    before = db.count_companies(conn)
    listed = 0
    for page in range(1, pages + 1):
        resp = client.get(directory_url(page))
        if resp.status_code != 200:
            log.warning("HelloWorld directory page %d: HTTP %d", page, resp.status_code)
            break
        companies = parse_directory(resp.text)
        if not companies:
            break
        for company in companies:
            listed += 1
            db.upsert_company(conn, company.name, company_slug(company.name), source="helloworld", source_url=company.profile_url)
    return {"listed": listed, "new": db.count_companies(conn) - before}


def enrich_companies(
    conn: Connection,
    client: PoliteClient,
    browser: Browser,
    ai: CareersAI | None,
    limit: int,
    approved_only: bool = False,
) -> dict[str, int]:
    stats = {"websites": 0, "careers_found": 0, "careers_missing": 0, "errors": 0}
    for company in db.companies_needing_website(conn, limit, approved_only):
        website = None
        if is_helloworld_profile(company["source_url"]):
            try:
                resp = client.get(company["source_url"])
                if resp.status_code == 200:
                    website = parse_profile_website(resp.text)
            except FETCH_ERRORS as exc:
                log.warning("Profile of %s: %s", company["name"], exc)
        fields: dict[str, Any] = {"profile_checked_at": now()}
        if website:
            fields["website"] = website
            stats["websites"] += 1
        db.update_company(conn, company["id"], **fields)

    for company in db.companies_needing_careers(conn, limit, approved_only=approved_only):
        try:
            hit = find_careers_url(client, browser, ai, company["name"], company["website"])
        except FETCH_ERRORS as exc:
            db.update_company(conn, company["id"], careers_searched_at=now(), careers_error=short_error(exc))
            stats["errors"] += 1
            continue
        if hit:
            db.update_company(
                conn, company["id"], careers_url=hit.url, careers_url_source=hit.source,
                careers_searched_at=now(), careers_error=None,
            )
            stats["careers_found"] += 1
        else:
            db.update_company(conn, company["id"], careers_searched_at=now(), careers_error="No careers page found")
            stats["careers_missing"] += 1
    return stats


# -- careers pages ---------------------------------------------------------------
@dataclass
class CareersStats:
    companies: int = 0
    unchanged_pages: int = 0
    listed: int = 0
    fetched: int = 0
    changed: int = 0
    skipped_recent: int = 0
    off_target: int = 0
    errors: int = 0

    def as_dict(self) -> dict[str, int]:
        return asdict(self)


def fetch_job_page(browser: Browser, url: str) -> tuple[dict[str, Any], str, str]:
    """A job's own page as a visitor sees it: (metadata, text, Markdown or "").

    ATS pages often carry hidden markup (other jobs, translations) that HTML extraction picks up, so the
    rendered visible text is used and shown as it is; JSON-LD still gives the metadata. Only when the
    visible text is too short does the extracted content (and its Markdown) take over."""
    page = browser.render(url)
    meta, extracted = parse_job_page(page.html, page.url)
    if len(page.text) >= MIN_DETAIL_CHARS:
        return meta, page.text, ""
    return meta, extracted, html_to_markdown(page.html, page.url)


def crawl_company(
    conn: Connection,
    client: PoliteClient,
    browser: Browser,
    ai: CareersAI,
    company: dict[str, Any],
    stats: CareersStats,
    *,
    refetch_days: int = 7,
    target: Target | None = None,
) -> None:
    page = browser.render(company["careers_url"])
    digest = page_hash(page.text, target)
    if digest == company["careers_hash"]:
        db.touch_careers_links(conn, company["id"])
        db.update_company(conn, company["id"], careers_checked_at=now(), careers_error=None)
        stats.unchanged_pages += 1
        return

    links = clean_links(page.links)
    listing = ai.read_listing(company["name"], page.url, page.text, links)
    more = listing.more_jobs_link
    if not listing.jobs and more is not None and 0 <= more < len(links):
        # A landing page: follow it once, and start from the real list next time so its hash tracks new jobs
        page = browser.render(links[more].href)
        links = clean_links(page.links)
        listing = ai.read_listing(company["name"], page.url, page.text, links)
        if (listing.is_careers_page or listing.jobs) and company["careers_url_source"] != "manual":
            db.update_company(conn, company["id"], careers_url=page.url, careers_url_source="followed")
            digest = page_hash(page.text, target)
        # A hand-set careers URL stays, so the stored hash stays the one of that (landing) page

    if not listing.is_careers_page and not listing.jobs:
        db.update_company(conn, company["id"], careers_checked_at=now(), careers_error="Not a careers page")
        return

    for job in listing.jobs:
        stats.listed += 1
        inline = job.link is None or not 0 <= job.link < len(links)
        job_url = f"{strip_tracking(page.url)}#{slugify(job.title)}" if inline else links[job.link].href
        if target is not None and not target.fits(job.title):
            db.touch_seen(conn, job_url)  # still open: a job taken earlier stays active
            stats.off_target += 1
            continue
        if not inline and db.raw_seen_recently(conn, job_url, refetch_days):
            db.touch_seen(conn, job_url)
            stats.skipped_recent += 1
            continue
        if inline:
            meta: dict[str, Any] = {}
            text, markdown = page.text, ""
        else:
            try:
                meta, text, markdown = fetch_job_page(browser, job_url)
            except FETCH_ERRORS as exc:
                log.warning("%s job %s: %s", company["name"], job_url, exc)
                stats.errors += 1
                continue
        meta.update({
            "company_id": str(company["id"]),
            "careers_url": company["careers_url"],
            "location_text": job.location,
            "inline": inline,
        })
        stats.fetched += 1
        posting = Posting(
            source=SOURCE,
            url=job_url,
            title=job.title.strip(),
            company_name=company["name"],
            meta=meta,
            content_text=text,
            content_markdown=markdown,
        )
        if db.upsert_raw(conn, posting):
            stats.changed += 1
        else:
            db.touch_seen(conn, job_url)

    db.update_company(conn, company["id"], careers_hash=digest, careers_checked_at=now(), careers_error=None)


def crawl_careers(
    conn: Connection,
    client: PoliteClient,
    browser: Browser,
    ai: CareersAI,
    companies: list[dict[str, Any]],
    target: Target | None = None,
) -> CareersStats:
    """OpenAI errors propagate so the caller can stop the run; page errors are recorded per company.
    With a target, jobs whose title doesn't fit the desired position are skipped before their page is read."""
    stats = CareersStats()
    for company in companies:
        stats.companies += 1
        try:
            crawl_company(conn, client, browser, ai, company, stats, target=target)
        except FETCH_ERRORS as exc:
            log.warning("Careers page of %s: %s", company["name"], exc)
            db.update_company(conn, company["id"], careers_checked_at=now(), careers_error=short_error(exc))
            stats.errors += 1
    return stats
