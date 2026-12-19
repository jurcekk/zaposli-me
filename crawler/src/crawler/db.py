"""Database access (direct Postgres connection; the crawler runs as a service user)."""

from __future__ import annotations

import json
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime
from typing import Any

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from crawler.config import settings
from crawler.models import Posting


@contextmanager
def connect(url: str | None = None) -> Iterator[psycopg.Connection]:
    dsn = url or settings.database_url
    if not dsn:
        raise RuntimeError("DATABASE_URL is not set (see crawler/.env)")
    with psycopg.connect(dsn, row_factory=dict_row, autocommit=True) as conn:
        yield conn


# -- crawl_runs ---------------------------------------------------------------
def start_run(conn: psycopg.Connection, source: str) -> str:
    row = conn.execute(
        "insert into crawl_runs (source) values (%s) returning id", (source,)
    ).fetchone()
    return str(row["id"])


def finish_run(
    conn: psycopg.Connection, run_id: str, stats: dict[str, Any], error: str | None = None, *, merge: bool = False
) -> None:
    """merge keeps keys already in stats (the app stores the process id of a run there)."""
    conn.execute(
        f"""update crawl_runs set finished_at = now(), status = %s, stats = {"stats || %s" if merge else "%s"}, error = %s
            where id = %s""",
        ("error" if error else "ok", Jsonb(stats), error, run_id),
    )


def update_run(conn: psycopg.Connection, run_id: str, stats: dict[str, Any]) -> None:
    """Progress of a running run (current step), merged into its stats."""
    conn.execute("update crawl_runs set stats = stats || %s where id = %s", (Jsonb(stats), run_id))


# -- raw_postings ------------------------------------------------------------
def raw_seen_recently(conn: psycopg.Connection, url: str, days: int = 7) -> bool:
    """Whether this posting's details were fetched in the last N days (so we skip refetching).

    Postings fetched before the app kept the published (Markdown) version are fetched again once."""
    row = conn.execute(
        """select 1 from raw_postings
           where url = %s and fetched_at > now() - make_interval(days => %s) and content_markdown is not null""",
        (url, days),
    ).fetchone()
    return row is not None


def external_ids(conn: psycopg.Connection, source: str, days: int = 60) -> set[str]:
    rows = conn.execute(
        """select external_id from raw_postings
           where source = %s and external_id is not null and fetched_at > now() - make_interval(days => %s)""",
        (source, days),
    ).fetchall()
    return {r["external_id"] for r in rows}


def touch_seen(conn: psycopg.Connection, url: str) -> None:
    """The posting is still listed by its source: refresh last_seen on the link and the job."""
    conn.execute(
        """with l as (
             update job_links set last_seen_at = now() where url = %s returning job_id
           )
           update jobs set last_seen_at = now(), missed_runs = 0
           where id in (select job_id from l)""",
        (url,),
    )


def upsert_raw(conn: psycopg.Connection, p: Posting) -> bool:
    """Store a raw posting. Returns True if it is new or its content changed (needs AI processing)."""
    row = conn.execute(
        """insert into raw_postings
             (source, url, external_id, company_name, title, meta, content_text, content_markdown, content_hash)
           values (%s, %s, %s, %s, %s, %s, %s, %s, %s)
           on conflict (url) do update set
             fetched_at = now(),
             title = excluded.title,
             company_name = excluded.company_name,
             meta = excluded.meta,
             content_text = excluded.content_text,
             content_markdown = excluded.content_markdown,
             content_hash = excluded.content_hash,
             processed_at = case when raw_postings.content_hash is distinct from excluded.content_hash
                                 then null else raw_postings.processed_at end
           returning processed_at""",
        (
            p.source, p.url, p.external_id, p.company_name, p.title,
            Jsonb(p.meta), p.content_text, p.content_markdown, p.content_hash,
        ),
    ).fetchone()
    return row["processed_at"] is None


def unprocessed(
    conn: psycopg.Connection, limit: int, source: str | None = None, include_heuristic: bool = False
) -> list[dict[str, Any]]:
    return conn.execute(
        """select * from raw_postings
           where (processed_at is null or (%s and process_error = 'heuristic'))
             and (%s::text is null or source = %s)
           order by fetched_at limit %s""",
        (include_heuristic, source, source, limit),
    ).fetchall()


def requeue_off_target(conn: psycopg.Connection) -> int:
    """Postings skipped for not fitting the desired position get another look (the position may have changed)."""
    return conn.execute(
        "update raw_postings set processed_at = null, process_error = null where process_error = 'off_target'"
    ).rowcount


def requeue(conn: psycopg.Connection, source: str | None = None) -> int:
    """Queue postings for processing again, e.g. after the extraction prompt changed."""
    return conn.execute(
        "update raw_postings set processed_at = null, process_error = null where %s::text is null or source = %s",
        (source, source),
    ).rowcount


def mark_processed(
    conn: psycopg.Connection, raw_id: str, job_id: str | None, error: str | None = None
) -> None:
    conn.execute(
        "update raw_postings set processed_at = now(), job_id = %s, process_error = %s where id = %s",
        (job_id, error, raw_id),
    )


# -- jobs ----------------------------------------------------------------------
def find_job_by_link(conn: psycopg.Connection, url: str) -> dict[str, Any] | None:
    return conn.execute(
        "select j.* from job_links l join jobs j on j.id = l.job_id where l.url = %s", (url,)
    ).fetchone()


def find_duplicate(conn: psycopg.Connection, fp: str) -> dict[str, Any] | None:
    """A job with the same fingerprint (same company + same title) seen in the last 60 days."""
    return conn.execute(
        """select * from jobs where fingerprint = %s and last_seen_at > now() - interval '60 days'
           order by last_seen_at desc limit 1""",
        (fp,),
    ).fetchone()


def slug_exists(conn: psycopg.Connection, slug: str) -> bool:
    return conn.execute("select 1 from jobs where slug = %s", (slug,)).fetchone() is not None


JOB_FIELDS = (
    "title", "company_id", "company_name", "category", "seniority", "technologies", "cities",
    "work_mode", "remote_abroad", "salary_min", "salary_max", "salary_currency", "salary_period",
    "salary_type", "language", "summary", "requirements", "nice_to_have", "responsibilities",
    "benefits", "posted_at", "valid_through", "fingerprint", "embedding",
)


def _vector(value: list[float] | None) -> str | None:
    return None if value is None else "[" + ",".join(f"{x:.6f}" for x in value) + "]"


def insert_job(conn: psycopg.Connection, slug: str, fields: dict[str, Any]) -> str:
    values = [
        _vector(fields.get(k)) if k == "embedding" else fields.get(k) for k in JOB_FIELDS
    ]
    cols = ", ".join(("slug",) + JOB_FIELDS)
    placeholders = ", ".join(["%s"] * (len(JOB_FIELDS) + 1))
    row = conn.execute(
        f"insert into jobs ({cols}) values ({placeholders}) returning id", [slug, *values]
    ).fetchone()
    return str(row["id"])


def update_job(conn: psycopg.Connection, job_id: str, fields: dict[str, Any]) -> None:
    keys = [k for k in JOB_FIELDS if k in fields]
    sets = ", ".join(f"{k} = %s" for k in keys)
    values = [_vector(fields[k]) if k == "embedding" else fields[k] for k in keys]
    conn.execute(
        f"update jobs set {sets}, last_seen_at = now(), is_active = true, missed_runs = 0 where id = %s",
        [*values, job_id],
    )


def add_link(
    conn: psycopg.Connection, job_id: str, source: str, url: str, external_id: str | None
) -> None:
    conn.execute(
        """insert into job_links (job_id, source, url, external_id) values (%s, %s, %s, %s)
           on conflict (url) do update set job_id = excluded.job_id, last_seen_at = now()""",
        (job_id, source, url, external_id),
    )
    conn.execute(
        "update jobs set last_seen_at = now(), is_active = true, missed_runs = 0 where id = %s",
        (job_id,),
    )


def remove_link(conn: psycopg.Connection, url: str) -> None:
    """Drop a posting's link; a job left without any link is deactivated (kept for users' references)."""
    row = conn.execute("delete from job_links where url = %s returning job_id", (url,)).fetchone()
    if row:
        conn.execute(
            """update jobs set is_active = false
               where id = %s and not exists (select 1 from job_links where job_id = %s)""",
            (row["job_id"], row["job_id"]),
        )


def expire_jobs(conn: psycopg.Connection, stale_days: int = 3) -> int:
    """Deactivate jobs past their deadline or not listed by any source in the last N days."""
    cur = conn.execute(
        """update jobs set is_active = false
           where is_active and (
             last_seen_at < now() - make_interval(days => %s)
             or (valid_through is not null and valid_through < now())
           )""",
        (stale_days,),
    )
    return cur.rowcount


# -- companies -----------------------------------------------------------------
def upsert_company(
    conn: psycopg.Connection,
    name: str,
    slug: str,
    source: str,
    source_url: str | None = None,
    website: str | None = None,
) -> str:
    row = conn.execute(
        """insert into companies (name, slug, source, source_url, website)
           values (%s, %s, %s, %s, %s)
           on conflict (slug) do update set
             website = coalesce(companies.website, excluded.website),
             source_url = coalesce(companies.source_url, excluded.source_url)
           returning id""",
        (name, slug, source, source_url, website),
    ).fetchone()
    return str(row["id"])


def find_company(conn: psycopg.Connection, slug: str) -> dict[str, Any] | None:
    return conn.execute("select * from companies where slug = %s", (slug,)).fetchone()


def count_companies(conn: psycopg.Connection) -> int:
    return conn.execute("select count(*) as n from companies").fetchone()["n"]


COMPANY_FIELDS = frozenset({
    "website", "careers_url", "careers_url_source", "careers_hash", "careers_checked_at", "careers_error",
    "careers_searched_at", "profile_checked_at", "status", "notes",
})


def update_company(conn: psycopg.Connection, company_id: str, **fields: Any) -> None:
    unknown = set(fields) - COMPANY_FIELDS
    if unknown:
        raise ValueError(f"Unknown company fields: {unknown}")
    sets = ", ".join(f"{k} = %s" for k in fields)
    conn.execute(f"update companies set {sets} where id = %s", [*fields.values(), company_id])


def _statuses(approved_only: bool) -> tuple[str, ...]:
    return ("approved",) if approved_only else ("approved", "suggested")


def companies_needing_website(conn: psycopg.Connection, limit: int, approved_only: bool = False) -> list[dict[str, Any]]:
    """Companies with a job-site profile we haven't read yet for their website."""
    return conn.execute(
        """select * from companies
           where status::text = any(%s) and website is null and source_url is not null and profile_checked_at is null
           order by created_at limit %s""",
        (list(_statuses(approved_only)), limit),
    ).fetchall()


def companies_needing_careers(
    conn: psycopg.Connection, limit: int, retry_days: int = 30, approved_only: bool = False
) -> list[dict[str, Any]]:
    """Companies with a website but no careers page yet; failed lookups are retried after retry_days."""
    return conn.execute(
        """select * from companies
           where status::text = any(%s) and website is not null and careers_url is null
             and (careers_searched_at is null or careers_searched_at < now() - make_interval(days => %s))
           order by careers_searched_at nulls first, created_at limit %s""",
        (list(_statuses(approved_only)), retry_days, limit),
    ).fetchall()


def companies_due_for_careers(conn: psycopg.Connection, max_age_hours: int, limit: int) -> list[dict[str, Any]]:
    """Approved companies whose careers page wasn't checked in the last max_age_hours."""
    return conn.execute(
        """select * from companies
           where status = 'approved' and careers_url is not null
             and (careers_checked_at is null or careers_checked_at < now() - make_interval(hours => %s))
           order by careers_checked_at nulls first limit %s""",
        (max_age_hours, limit),
    ).fetchall()


def touch_careers_links(conn: psycopg.Connection, company_id: str) -> None:
    """The careers page is unchanged: every job taken from it is still open."""
    conn.execute(
        """with l as (
             update job_links set last_seen_at = now()
             where source = 'careers' and job_id in (select id from jobs where company_id = %s)
             returning job_id
           )
           update jobs set last_seen_at = now(), missed_runs = 0 where id in (select job_id from l)""",
        (company_id,),
    )


def to_jsonable(row: dict[str, Any]) -> str:
    def default(o: Any) -> Any:
        if isinstance(o, datetime):
            return o.isoformat()
        return str(o)

    return json.dumps(row, default=default, ensure_ascii=False)
