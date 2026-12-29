"""Crawler CLI.

Everyday use is one command, which the app's "Fetch jobs" button also runs:
  uv run crawler run            # job sites + careers pages + AI processing of postings that fit the
                                # desired position + expiry; from the sources chosen in the app
  uv run crawler run --sources helloworld infostud    # only these sources (any combination, also careers)
  uv run crawler run --all      # process every IT posting, whatever the desired position

Single steps:
  uv run crawler crawl helloworld --max-pages 2 --dry-run   # print only, no database
  uv run crawler crawl helloworld                            # fetch into raw_postings
  uv run crawler process --limit 100                         # AI normalization -> jobs
  uv run crawler expire                                      # deactivate expired jobs
  uv run crawler careers                                     # read approved companies' careers pages
  uv run crawler companies import                            # add the bundled company list
  uv run crawler companies discover --pages 25               # add companies from the HelloWorld directory
  uv run crawler companies enrich                            # find websites and careers pages
"""

from __future__ import annotations

import argparse
import json
import logging
import signal
import sys
from collections.abc import Collection, Sequence
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from crawler.db import Connection
    from crawler.target import Target

log = logging.getLogger("crawler")

CAREERS = "careers"  # the careers pages step of a run, chosen like a job site


def _crawl(
    source_name: str,
    max_pages: int | None,
    dry_run: bool,
    refetch_days: int,
    target: Target | None = None,
    run_sources: Collection[str] = (),
) -> dict:
    """Fetches one source into raw_postings. run_sources: every source of the run this is part of."""
    from crawler import db
    from crawler.errors import short_error
    from crawler.http import PoliteClient
    from crawler.sources import SOURCES

    source = SOURCES[source_name]()
    stats: dict[str, int | None] = {"listed": 0, "fetched": 0, "changed": 0, "skipped_recent": 0, "off_target": 0}

    def log_page(page: int, pages: int | None) -> None:
        log.info("%s: listing page %d of %s", source_name, page, pages or "?")

    with PoliteClient() as client:
        if dry_run:
            for posting in source.iter_postings(client, max_pages=max_pages, on_page=log_page):
                stats["fetched"] += 1
                print(json.dumps(
                    {
                        "url": posting.url, "title": posting.title, "company": posting.company_name,
                        "meta": posting.meta, "text_chars": len(posting.content_text or ""),
                        "text_preview": (posting.content_text or "")[:300],
                    },
                    ensure_ascii=False,
                ))
            return stats

        with db.connect() as conn:
            if source_name == "infostud":
                # Infostud and HelloWorld share job IDs: don't fetch the same posting twice. In a run without
                # HelloWorld nothing will process what is still waiting from it, so Infostud fetches those.
                known = db.known_postings(conn, "helloworld", processed_only="helloworld" not in run_sources)
                source = SOURCES[source_name](known=known)
            run_id = db.start_run(conn, source_name)
            try:
                listed: set[str] = set()
                off_target: set[str] = set()

                def on_page(page: int, pages: int | None) -> None:
                    log_page(page, pages)
                    stats.update(page=page, pages=pages)
                    db.update_run(conn, run_id, stats)  # the app shows it while the run goes on

                def count_listed(url: str) -> None:
                    listed.add(url)
                    stats["listed"] = len(listed)

                def should_fetch(url: str, title: str) -> bool:
                    count_listed(url)
                    if target is not None and title and not target.fits(title):
                        off_target.add(url)  # details not fetched: no page load, no AI call
                        return False
                    return not db.raw_seen_recently(conn, url, refetch_days)

                def on_seen(url: str) -> None:
                    count_listed(url)
                    stats["off_target" if url in off_target else "skipped_recent"] += 1
                    db.touch_seen(conn, url)  # still listed: a job taken from it earlier stays active

                for posting in source.iter_postings(
                    client, max_pages=max_pages, should_fetch=should_fetch, on_seen=on_seen, on_page=on_page
                ):
                    stats["fetched"] += 1
                    if db.upsert_raw(conn, posting):
                        stats["changed"] += 1
                    else:
                        db.touch_seen(conn, posting.url)
                    db.update_run(conn, run_id, stats)
                db.finish_run(conn, run_id, stats)
            except Exception as exc:
                db.finish_run(conn, run_id, stats, error=short_error(exc))
                raise
    return stats


def _process(limit: int, sources: Sequence[str] | None, no_ai: bool = False, target: Target | None = None) -> dict:
    from crawler import db
    from crawler.pipeline.normalize import Normalizer
    from crawler.pipeline.process import process_pending

    normalizer = None if no_ai else Normalizer()
    with db.connect() as conn:
        return process_pending(conn, normalizer, limit=limit, sources=sources, target=target)


def _companies_discover(pages: int) -> dict:
    from crawler import db
    from crawler.careers.crawl import discover_directory
    from crawler.http import PoliteClient

    with db.connect() as conn, PoliteClient() as client:
        return discover_directory(conn, client, pages)


def _companies_enrich(limit: int, use_ai: bool = True) -> dict:
    from crawler import db
    from crawler.careers.ai import CareersAI
    from crawler.careers.browser import Browser
    from crawler.careers.crawl import enrich_companies
    from crawler.config import settings
    from crawler.http import PoliteClient

    ai = CareersAI() if use_ai and settings.openai_api_key else None
    with db.connect() as conn, PoliteClient() as client, Browser(client) as browser:
        return enrich_companies(conn, client, browser, ai, limit)


def _careers(
    limit: int,
    max_age_hours: int,
    company_slug: str | None = None,
    target: Target | None = None,
    *,
    find_pages: bool = False,
) -> dict:
    """Reads approved companies' careers pages. find_pages: first look for the careers page of approved
    companies that don't have one yet (added by hand)."""
    from crawler import db
    from crawler.careers.ai import CareersAI
    from crawler.careers.browser import Browser
    from crawler.careers.crawl import crawl_careers, enrich_companies
    from crawler.errors import short_error
    from crawler.http import PoliteClient

    with db.connect() as conn, PoliteClient() as client, Browser(client) as browser:
        company = None
        if company_slug:  # one company regardless of status, for checking a careers page by hand
            company = db.find_company(conn, company_slug)
            if company is None or not company["careers_url"]:
                raise SystemExit(f"Company {company_slug!r} not found or has no careers URL")
        run_id = db.start_run(conn, CAREERS)
        try:
            ai = CareersAI()
            if find_pages:
                log.info("Companies: %s", enrich_companies(conn, client, browser, ai, 20, approved_only=True))
            companies = [company] if company else db.companies_due_for_careers(conn, max_age_hours, limit)
            stats = crawl_careers(conn, client, browser, ai, companies, target).as_dict()
        except Exception as exc:
            db.finish_run(conn, run_id, {}, error=short_error(exc))
            raise
        db.finish_run(conn, run_id, stats)
        return stats


def _expire(stale_days: int, sources: Sequence[str] | None = None) -> int:
    from crawler import db

    with db.connect() as conn:
        return db.expire_jobs(conn, stale_days, sources)


def _run_sources(conn: Connection, requested: Sequence[str] | None) -> list[str]:
    """What a run reads, in order: the sources asked for, else the ones chosen in the app, else all.
    HelloWorld comes before Infostud, which doesn't refetch postings HelloWorld has."""
    from crawler import db
    from crawler.config import settings
    from crawler.sources import SOURCES

    every = [*sorted(SOURCES), CAREERS]
    if requested:
        return [name for name in every if name in requested]
    chosen = db.crawl_sources(conn) or every
    return [name for name in every if name in chosen and (name != "jooble" or settings.jooble_api_key)]


def _run(run_id: str | None, all_postings: bool, requested: list[str] | None, process_limit: int, careers_limit: int) -> int:
    """One refresh, step by step. Progress goes to the run's crawl_runs row, which the app shows."""
    import openai

    from crawler import db
    from crawler.errors import short_error
    from crawler.target import load_target

    with db.connect() as conn:
        run_id = run_id or db.start_run(conn, "run")
        target = None if all_postings else load_target(conn)
        if target is None and not all_postings:
            log.error("No desired position: set one in the app (Settings) or upload a CV, or run with --all")
            db.finish_run(conn, run_id, {"step": "start"}, error="no_target", merge=True)
            return 2
        sources = _run_sources(conn, requested)
        if not sources:
            log.error("None of the chosen sources can be fetched: choose others in the app or with --sources")
            db.finish_run(conn, run_id, {"step": "start"}, error="no_sources", merge=True)
            return 2
        log.info("Desired position: %s", target.describe() if target else "all IT postings")
        log.info("Sources: %s", ", ".join(sources))

        # The app's Stop button sends SIGTERM: leave the run marked as stopped
        def stop(signum: int, frame: object) -> None:
            db.finish_run(conn, run_id, {}, error="stopped", merge=True)
            sys.exit(143)

        signal.signal(signal.SIGTERM, stop)
        summary: dict = {"target": target.describe() if target else "all", "sources": sources, "skipped_off_target": 0}

        def step(name: str) -> None:
            db.update_run(conn, run_id, {**summary, "step": name})

        openai_failed = False
        complete: list[str] = []  # sources read to the end: only their jobs can turn out to be gone
        try:
            for name in sources:
                step(name)
                try:
                    if name == CAREERS:
                        stats = _careers(careers_limit, 20, target=target, find_pages=True)
                    else:
                        stats = _crawl(name, None, False, 7, target, sources)
                except openai.APIError as exc:  # reading careers pages takes the AI
                    log.error("OpenAI unavailable, %s stopped: %s", name, exc)
                    openai_failed = True
                except Exception:
                    log.exception("Source %s failed", name)
                else:
                    summary["skipped_off_target"] += stats["off_target"]
                    complete.append(name)
                    log.info("%s: %s", name, stats)

            step("process")
            processed = _process(process_limit, sources, target=target)
            log.info("Processing: %s", processed)
            step("expire")
            expired = _expire(3, complete)
            log.info("Deactivated jobs: %d", expired)
        except Exception as exc:
            log.exception("The run failed")
            db.finish_run(conn, run_id, {}, error=short_error(exc), merge=True)
            return 1

        stopped = bool(processed["stopped"]) or openai_failed
        db.finish_run(
            conn, run_id, {**summary, "step": "done", "process": processed, "expired": expired},
            error="openai" if stopped else None, merge=True,
        )
        return 1 if stopped else 0


def main(argv: list[str] | None = None) -> None:
    from crawler.sources import SOURCES

    parser = argparse.ArgumentParser(prog="crawler", description="zaposli-me IT job crawler")
    parser.add_argument("-v", "--verbose", action="store_true")
    sub = parser.add_subparsers(dest="command", required=True)

    p_crawl = sub.add_parser("crawl", help="Fetch postings from one source")
    p_crawl.add_argument("source", choices=sorted(SOURCES))
    p_crawl.add_argument("--max-pages", type=int, default=None)
    p_crawl.add_argument("--dry-run", action="store_true", help="Print postings without writing to the database")
    p_crawl.add_argument("--refetch-days", type=int, default=7,
                         help="Don't refetch details of a posting fetched in the last N days")

    p_proc = sub.add_parser("process", help="AI normalization of unprocessed postings")
    p_proc.add_argument("--limit", type=int, default=200)
    p_proc.add_argument("--source", default=None)
    p_proc.add_argument("--no-ai", action="store_true",
                        help="Basic processing without OpenAI (local development only)")
    p_proc.add_argument("--requeue", action="store_true",
                        help="Process already processed postings again (after prompt changes); raise --limit to match")
    p_proc.add_argument("--all", action="store_true", help="Every IT posting, not only ones that fit the desired position")

    p_exp = sub.add_parser("expire", help="Deactivate expired jobs")
    p_exp.add_argument("--stale-days", type=int, default=3)

    p_comp = sub.add_parser("companies", help="Company discovery")
    comp_sub = p_comp.add_subparsers(dest="action", required=True)
    p_disc = comp_sub.add_parser("discover", help="Add companies from the HelloWorld directory (most popular first)")
    p_disc.add_argument("--pages", type=int, default=25, help="Directory pages to read (12 companies each)")
    p_imp = comp_sub.add_parser("import", help="Add companies from the bundled list (data/companies.csv)")
    p_imp.add_argument("--file", default=None)
    p_exp_c = comp_sub.add_parser("export", help="Write the company list to data/companies.csv (maintainers)")
    p_exp_c.add_argument("--file", default=None)
    p_enr = comp_sub.add_parser("enrich", help="Find websites and careers pages of companies")
    p_enr.add_argument("--limit", type=int, default=50)
    p_enr.add_argument("--no-ai", action="store_true", help="Heuristics only, no AI fallback")

    p_car = sub.add_parser("careers", help="Read approved companies' careers pages")
    p_car.add_argument("--limit", type=int, default=300)
    p_car.add_argument("--max-age-hours", type=int, default=20, help="Skip pages checked more recently")
    p_car.add_argument("--company", default=None, help="Only this company slug (any status)")

    p_run = sub.add_parser("run", help="Job sites + careers pages + AI processing + expiry (the app's Fetch jobs)")
    p_run.add_argument("--all", action="store_true", help="Every IT posting, not only ones that fit the desired position")
    p_run.add_argument("--sources", nargs="+", default=None, choices=[*sorted(SOURCES), CAREERS],
                       help="Only these sources (default: the ones chosen in the app, or all)")
    p_run.add_argument("--process-limit", type=int, default=2000)
    p_run.add_argument("--careers-limit", type=int, default=300)
    p_run.add_argument("--run-id", default=None, help=argparse.SUPPRESS)  # set by the app

    args = parser.parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
        stream=sys.stderr,
    )

    if args.command == "crawl":
        stats = _crawl(args.source, args.max_pages, args.dry_run, args.refetch_days)
        log.info("Done: %s", stats)
    elif args.command == "process":
        if args.requeue:
            from crawler import db

            with db.connect() as conn:
                log.info("Requeued postings: %d", db.requeue(conn, args.source))
        target = None
        if not args.all:
            from crawler import db
            from crawler.target import load_target

            with db.connect() as conn:
                target = load_target(conn)
            log.info("Desired position: %s", target.describe() if target else "none set, processing all IT postings")
        stats = _process(args.limit, [args.source] if args.source else None, args.no_ai, target)
        log.info("Processing: %s", stats)
        if stats["stopped"]:
            sys.exit(1)
    elif args.command == "expire":
        log.info("Deactivated jobs: %d", _expire(args.stale_days))
    elif args.command == "companies" and args.action == "discover":
        log.info("Companies: %s", _companies_discover(args.pages))
    elif args.command == "companies" and args.action in ("import", "export"):
        from pathlib import Path

        from crawler import db
        from crawler.companies_file import DEFAULT_FILE, export_companies, import_companies, read_companies

        path = Path(args.file) if args.file else DEFAULT_FILE
        with db.connect() as conn:
            if args.action == "import":
                log.info("Companies: %s", import_companies(conn, read_companies(path)))
            else:
                log.info("Exported %d companies to %s", export_companies(conn, path), path)
    elif args.command == "companies" and args.action == "enrich":
        log.info("Companies: %s", _companies_enrich(args.limit, use_ai=not args.no_ai))
    elif args.command == "careers":
        log.info("Careers pages: %s", _careers(args.limit, args.max_age_hours, args.company))
    elif args.command == "run":
        sys.exit(_run(args.run_id, args.all, args.sources, args.process_limit, args.careers_limit))
