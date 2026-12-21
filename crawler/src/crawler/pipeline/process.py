"""Raw posting processing: AI normalization -> duplicate merging -> write to `jobs`."""

from __future__ import annotations

import logging
from collections.abc import Sequence
from typing import Any

import openai

from crawler import db
from crawler.db import Connection
from crawler.pipeline.heuristic import heuristic_extract
from crawler.pipeline.normalize import (
    JobExtraction,
    Language,
    Normalizer,
    detect_language,
    embedding_text,
    normalize_cities,
    parse_date,
)
from crawler.target import Target
from crawler.text import company_slug, fingerprint, normalize_website, slugify

log = logging.getLogger(__name__)

UNKNOWN_COMPANY = "Unknown company"
# Tags some employers pick on job sites that name an area rather than a technology.
GENERIC_TAGS = frozenset({"cloud", "erp", "crm", "foundation", "api", "apis", "it", "software", "web", "saas", "database", "databases"})
MAX_TECHNOLOGIES = 20


def merge_technologies(ai: list[str], tags: list[str]) -> list[str]:
    """AI technologies first, then source tags; duplicates removed ignoring case and plural "s"."""
    out: dict[str, str] = {}
    for name in [*ai, *(t for t in tags if t.strip().lower() not in GENERIC_TAGS)]:
        name = name.strip()
        key = name.lower().removesuffix("s") if len(name) > 3 else name.lower()
        if name and key not in out:
            out[key] = name
    return list(out.values())[:MAX_TECHNOLOGIES]


def company_name(raw: dict[str, Any]) -> str:
    meta = raw.get("meta") or {}
    return raw.get("company_name") or meta.get("company_ld") or UNKNOWN_COMPANY


def job_fields(
    raw: dict[str, Any], ex: JobExtraction, company_id: str | None, language: Language
) -> dict[str, Any]:
    meta = raw.get("meta") or {}
    company = company_name(raw)
    cities = normalize_cities(ex.locations + meta.get("localities", []))
    if not cities and meta.get("location_text"):
        cities = normalize_cities([meta["location_text"]])
    technologies = merge_technologies(ex.technologies, meta.get("tags") or [])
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
        "language": language,
        "summary": ex.summary,
        "requirements": ex.requirements,
        "nice_to_have": ex.nice_to_have,
        "responsibilities": ex.responsibilities,
        "benefits": ex.benefits,
        "posted_at": parse_date(meta.get("date_posted")),
        "valid_through": parse_date(meta.get("valid_through")) or parse_date(meta.get("deadline")),
        "fingerprint": fingerprint(company, raw["title"]),
    }


def unique_slug(conn: Connection, title: str, company: str) -> str:
    base = slugify(f"{title} {company}")
    slug = base
    n = 2
    while db.slug_exists(conn, slug):
        slug = f"{base}-{n}"
        n += 1
    return slug


def process_one(conn: Connection, normalizer: Normalizer | None, raw: dict[str, Any]) -> str | None:
    """Return the job id, or None if the posting is not an IT job. Without a normalizer, does basic non-AI processing."""
    meta = raw.get("meta") or {}
    content = raw.get("content_text") or ""
    language = detect_language(content or raw["title"])
    if normalizer is None:
        ex = heuristic_extract(raw["title"], meta)
    else:
        ex = normalizer.extract(raw["title"], raw.get("company_name"), meta, content, language)
    rejection = None if ex.is_it_job else "not_it"
    if rejection is None and not ex.available_in_serbia:
        rejection = "not_in_serbia"  # e.g. a global careers page listing jobs abroad
    if rejection:
        # An earlier pass (e.g. --no-ai) may have published it already: take it down again
        db.remove_link(conn, raw["url"])
        db.mark_processed(conn, str(raw["id"]), None, error=rejection)
        return None

    company = company_name(raw)
    company_id = meta.get("company_id") or db.upsert_company(
        conn,
        company,
        company_slug(company),
        source=raw["source"],
        source_url=meta.get("company_profile_url"),
        website=normalize_website(meta.get("company_website")),
    )
    fields = job_fields(raw, ex, company_id, language)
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


BATCH = 200


def process_pending(
    conn: Connection,
    normalizer: Normalizer | None,
    limit: int = 200,
    sources: Sequence[str] | None = None,
    target: Target | None = None,
) -> dict[str, Any]:
    """Processes up to `limit` postings, of the given sources only (None: all). With a target, postings whose
    title doesn't fit the desired position are set aside as "off_target" (no AI call, not counted in the
    limit) and looked at again next time."""
    stats: dict[str, Any] = {"processed": 0, "jobs": 0, "rejected": 0, "off_target": 0, "errors": 0, "stopped": None}
    db.requeue_off_target(conn, sources)
    while stats["processed"] + stats["errors"] < limit and not stats["stopped"]:
        # Every posting in a batch leaves the queue (processed, set aside or failed), so this ends
        batch = db.unprocessed(conn, BATCH, sources, include_heuristic=normalizer is not None)
        if not batch:
            break
        for raw in batch:
            if stats["processed"] + stats["errors"] >= limit:
                break
            if target is not None and not target.fits(raw["title"]):
                db.mark_processed(conn, str(raw["id"]), raw.get("job_id"), error="off_target")
                stats["off_target"] += 1
                continue
            try:
                job_id = process_one(conn, normalizer, raw)
                stats["processed"] += 1
                if job_id:
                    stats["jobs"] += 1
                else:
                    stats["rejected"] += 1
            except openai.APIError as exc:
                if not is_posting_error(exc):
                    # No credits, bad key, API outage...: stop the run and leave the posting
                    # untouched so the next run picks it up again
                    log.error("OpenAI unavailable, processing stopped: %s", exc)
                    stats["stopped"] = str(exc)[:300]
                    break
                _record_error(conn, raw, exc, stats)
            except Exception as exc:  # noqa: BLE001 -- one bad posting must not stop the run
                _record_error(conn, raw, exc, stats)
    return stats


def is_posting_error(exc: openai.APIError) -> bool:
    """An error caused by the posting itself (e.g. invalid input), not by the account or the API."""
    return isinstance(exc, (openai.BadRequestError, openai.UnprocessableEntityError))


def _record_error(conn: Connection, raw: dict[str, Any], exc: Exception, stats: dict[str, Any]) -> None:
    log.exception("Error processing %s", raw["url"])
    # Keep job_id if the posting was already linked to a job (e.g. after --no-ai processing)
    db.mark_processed(conn, str(raw["id"]), raw.get("job_id"), error=str(exc)[:500])
    stats["errors"] += 1
