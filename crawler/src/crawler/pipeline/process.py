"""Raw posting processing: AI normalization -> duplicate merging -> write to `jobs`."""

from __future__ import annotations

import logging
from typing import Any

import openai
import psycopg

from crawler import db
from crawler.pipeline.heuristic import heuristic_extract
from crawler.pipeline.normalize import (
    JobExtraction,
    Normalizer,
    embedding_text,
    normalize_cities,
    parse_date,
)
from crawler.text import fingerprint, slugify

log = logging.getLogger(__name__)

UNKNOWN_COMPANY = "Unknown company"


def company_name(raw: dict[str, Any]) -> str:
    meta = raw.get("meta") or {}
    return raw.get("company_name") or meta.get("company_ld") or UNKNOWN_COMPANY


def job_fields(raw: dict[str, Any], ex: JobExtraction, company_id: str | None) -> dict[str, Any]:
    meta = raw.get("meta") or {}
    company = company_name(raw)
    cities = normalize_cities(ex.locations + meta.get("localities", []))
    if not cities and meta.get("location_text"):
        cities = normalize_cities([meta["location_text"]])
    tags = meta.get("tags") or []
    technologies = list(dict.fromkeys([*ex.technologies, *tags]))[:25]
    return {
        "title": raw["title"],
        "company_id": company_id,
        "company_name": company,
        "category": ex.category,
        "seniority": ex.seniority,
        "technologies": technologies,
        "cities": cities,
        "work_mode": None if ex.work_mode == "unknown" else ex.work_mode,
        "remote_abroad": ex.remote_abroad,
        "salary_min": ex.salary_min,
        "salary_max": ex.salary_max,
        "salary_currency": ex.salary_currency,
        "salary_period": ex.salary_period,
        "salary_type": ex.salary_type,
        "language": ex.language,
        "summary": ex.summary,
        "requirements": ex.requirements,
        "nice_to_have": ex.nice_to_have,
        "responsibilities": ex.responsibilities,
        "benefits": ex.benefits,
        "posted_at": parse_date(meta.get("date_posted")),
        "valid_through": parse_date(meta.get("valid_through")) or parse_date(meta.get("deadline")),
        "fingerprint": fingerprint(company, raw["title"]),
    }


def unique_slug(conn: psycopg.Connection, title: str, company: str) -> str:
    base = slugify(f"{title} {company}")
    slug = base
    n = 2
    while db.slug_exists(conn, slug):
        slug = f"{base}-{n}"
        n += 1
    return slug


def process_one(conn: psycopg.Connection, normalizer: Normalizer | None, raw: dict[str, Any]) -> str | None:
    """Return the job id, or None if the posting is not an IT job. Without a normalizer, does basic non-AI processing."""
    meta = raw.get("meta") or {}
    if normalizer is None:
        ex = heuristic_extract(raw["title"], meta)
    else:
        ex = normalizer.extract(raw["title"], raw.get("company_name"), meta, raw.get("content_text") or "")
    if not ex.is_it_job:
        db.mark_processed(conn, str(raw["id"]), None, error="not_it")
        return None

    company = company_name(raw)
    company_slug = slugify(company)
    company_id = db.upsert_company(conn, company, company_slug, source=raw["source"])
    fields = job_fields(raw, ex, company_id)
    if normalizer is None:
        fields["summary"] = None
    else:
        fields["embedding"] = normalizer.embed(embedding_text(raw["title"], company, ex))

    existing = db.find_job_by_link(conn, raw["url"]) or db.find_duplicate(conn, fields["fingerprint"])
    if existing:
        job_id = str(existing["id"])
        db.update_job(conn, job_id, fields)
    else:
        job_id = db.insert_job(conn, unique_slug(conn, raw["title"], company), fields)
    db.add_link(conn, job_id, raw["source"], raw["url"], raw.get("external_id"))
    # "heuristic" = processed without AI; AI processing picks it up again later
    db.mark_processed(conn, str(raw["id"]), job_id, error="heuristic" if normalizer is None else None)
    return job_id


def process_pending(
    conn: psycopg.Connection, normalizer: Normalizer | None, limit: int = 200, source: str | None = None
) -> dict[str, Any]:
    stats: dict[str, Any] = {"processed": 0, "jobs": 0, "not_it": 0, "errors": 0, "stopped": None}
    for raw in db.unprocessed(conn, limit, source, include_heuristic=normalizer is not None):
        try:
            job_id = process_one(conn, normalizer, raw)
            stats["processed"] += 1
            if job_id:
                stats["jobs"] += 1
            else:
                stats["not_it"] += 1
        except openai.APIError as exc:
            if not is_posting_error(exc):
                # No credits, bad key, API outage...: stop the run and leave the posting
                # untouched so the next run picks it up again
                log.error("OpenAI unavailable, processing stopped: %s", exc)
                stats["stopped"] = str(exc)[:300]
                break
            _record_error(conn, raw, exc, stats)
        except Exception as exc:  # one bad posting must not stop the run
            _record_error(conn, raw, exc, stats)
    return stats


def is_posting_error(exc: openai.APIError) -> bool:
    """An error caused by the posting itself (e.g. invalid input), not by the account or the API."""
    return isinstance(exc, (openai.BadRequestError, openai.UnprocessableEntityError))


def _record_error(conn: psycopg.Connection, raw: dict[str, Any], exc: Exception, stats: dict[str, Any]) -> None:
    log.exception("Error processing %s", raw["url"])
    # Keep job_id if the posting was already linked to a job (e.g. after --no-ai processing)
    db.mark_processed(conn, str(raw["id"]), raw.get("job_id"), error=str(exc)[:500])
    stats["errors"] += 1
