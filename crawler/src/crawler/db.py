"""Database access: the SQLite file the web app also uses (data/zaposli-me.db).

Values are stored the way db/migrations/0001_init.sql describes: times as UTC ISO 8601 text
("2026-12-20T10:00:00.000Z"), lists and objects as JSON text, booleans as 0/1 and vectors as float32
bytes. Rows come back as dicts, with JSON columns decoded.
"""

from __future__ import annotations

import json
import re
import sqlite3
import struct
from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

from crawler.config import MIGRATIONS_DIR, settings
from crawler.models import Posting
from crawler.text import search_text

Connection = sqlite3.Connection

# The database's name from when the app was called rezime
OLD_DATABASE_NAME = "rezime.db"

# A column name means the same thing in every table (same list as apps/web/src/lib/db/sqlite.ts)
JSON_COLUMNS = frozenset({
    "technologies", "cities", "requirements", "nice_to_have", "responsibilities", "benefits", "meta", "stats",
    "target_categories", "preferred_cities", "preferred_work_modes", "crawl_sources", "data", "file_facts", "changes",
    "categories", "suggestions", "strengths", "checks", "explanation", "result",
})

# A job nobody listed for this long is taken down even if its source hasn't been fetched since
FORGET_DAYS = 30

# The current time in SQL, in the stored format
NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')"


def iso(value: datetime | date) -> str:
    """A time in the stored format. A time without a zone is taken as UTC, a date as its midnight."""
    if not isinstance(value, datetime):
        value = datetime(value.year, value.month, value.day)
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def ago(**delta: float) -> str:
    """The time `delta` ago (timedelta arguments: days=7, hours=20), in the stored format."""
    return iso(datetime.now(UTC) - timedelta(**delta))


def vector(values: Sequence[float] | None) -> bytes | None:
    return None if values is None else struct.pack(f"<{len(values)}f", *values)


def _encode(value: Any) -> Any:
    if isinstance(value, datetime | date):
        return iso(value)
    if isinstance(value, dict | list | tuple):
        return json.dumps(value, ensure_ascii=False)
    return value


def _params(values: Sequence[Any]) -> list[Any]:
    return [_encode(v) for v in values]


def _dict_row(cursor: sqlite3.Cursor, row: tuple[Any, ...]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for (name, *_), value in zip(cursor.description, row, strict=True):
        out[name] = json.loads(value) if name in JSON_COLUMNS and isinstance(value, str) else value
    return out


def _execute(conn: Connection, sql: str, params: Sequence[Any] = ()) -> sqlite3.Cursor:
    return conn.execute(sql, _params(params))


def migrate(conn: Connection, directory: Path = MIGRATIONS_DIR) -> None:
    """Applies the migrations the database doesn't have yet (PRAGMA user_version is the last applied).
    Each runs in its own transaction with the write lock held, so the app and the crawler starting
    together apply it once."""
    found = (re.match(r"(\d+)_.+\.sql$", path.name) for path in directory.glob("*.sql"))
    migrations = sorted((int(m.group(1)), directory / m.group(0)) for m in found if m)

    def user_version() -> int:
        return conn.execute("pragma user_version").fetchone()["user_version"]

    if not migrations or user_version() >= migrations[-1][0]:
        return
    for number, path in migrations:
        conn.execute("begin immediate")
        try:
            if user_version() < number:
                conn.executescript(path.read_text(encoding="utf-8"))
                conn.execute(f"pragma user_version = {number}")
            conn.execute("commit")
        except BaseException:
            conn.execute("rollback")
            raise


def adopt_old_database(path: Path) -> None:
    """Takes over the database under its old name (rezime.db, next to `path`): renames it with its -wal and
    -shm files, those first, so whoever opens the new name finds it whole. Nothing to do once the new file
    exists. The app does the same (apps/web/src/lib/db/sqlite.ts, adoptOldDatabase)."""
    old = path.with_name(OLD_DATABASE_NAME)
    if path.exists() or not old.exists():
        return
    for suffix in ("-wal", "-shm", ""):
        try:
            Path(f"{old}{suffix}").rename(f"{path}{suffix}")
        except FileNotFoundError:
            pass  # no such file, or taken over meanwhile


@contextmanager
def connect(path: Path | str | None = None) -> Iterator[Connection]:
    """Opens the database (creating it and its folder the first time) and brings its schema up to date."""
    if path is None:
        adopt_old_database(settings.database_path)
    target = path or settings.database_path
    if target != ":memory:":
        Path(target).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(target, timeout=10, autocommit=True)
    try:
        conn.row_factory = _dict_row
        # WAL lets the app read while the crawler writes; busy_timeout waits for the other's write lock
        conn.executescript(
            "pragma journal_mode = wal; pragma synchronous = normal; pragma busy_timeout = 10000; pragma foreign_keys = on;"
        )
        migrate(conn)
        yield conn
    finally:
        conn.close()


@contextmanager
def transaction(conn: Connection) -> Iterator[None]:
    """Groups statements into one transaction (nested use joins the outer one)."""
    if conn.in_transaction:
        yield
        return
    conn.execute("begin immediate")
    try:
        yield
    except BaseException:
        conn.execute("rollback")
        raise
    conn.execute("commit")


# -- profile --------------------------------------------------------------------
def crawl_sources(conn: Connection) -> list[str] | None:
    """The sources the person chose in the app, or None when they never chose (all of them)."""
    row = conn.execute("select crawl_sources from profile where id = 1").fetchone()
    return row["crawl_sources"] if row else None


# -- crawl_runs ---------------------------------------------------------------
def start_run(conn: Connection, source: str) -> str:
    return _execute(conn, "insert into crawl_runs (source) values (?) returning id", (source,)).fetchone()["id"]


def _merge_stats(conn: Connection, run_id: str, stats: dict[str, Any]) -> dict[str, Any]:
    row = _execute(conn, "select stats from crawl_runs where id = ?", (run_id,)).fetchone()
    current = row["stats"] if row and isinstance(row["stats"], dict) else {}
    return {**current, **stats}


def finish_run(
    conn: Connection, run_id: str, stats: dict[str, Any], error: str | None = None, *, merge: bool = False
) -> None:
    """merge keeps keys already in stats (the app stores the process id of a run there)."""
    with transaction(conn):
        _execute(
            conn,
            f"update crawl_runs set finished_at = {NOW}, status = ?, stats = ?, error = ? where id = ?",
            ("error" if error else "ok", _merge_stats(conn, run_id, stats) if merge else stats, error, run_id),
        )


def update_run(conn: Connection, run_id: str, stats: dict[str, Any]) -> None:
    """Progress of a running run (current step), merged into its stats."""
    with transaction(conn):
        _execute(conn, "update crawl_runs set stats = ? where id = ?", (_merge_stats(conn, run_id, stats), run_id))


# -- raw_postings ------------------------------------------------------------
def raw_seen_recently(conn: Connection, url: str, days: int = 7) -> bool:
    """Whether this posting's details were fetched in the last N days (so we skip refetching).

    Postings fetched before the app kept the published (Markdown) version are fetched again once."""
    row = _execute(
        conn,
        "select 1 from raw_postings where url = ? and fetched_at > ? and content_markdown is not null",
        (url, ago(days=days)),
    ).fetchone()
    return row is not None


def known_postings(conn: Connection, source: str, days: int = 60, *, processed_only: bool = False) -> dict[str, str]:
    """The postings we have from a source: external ID -> URL. processed_only leaves out the ones still
    waiting for the AI (or set aside for not fitting the desired position)."""
    rows = _execute(
        conn,
        """select external_id, url from raw_postings
           where source = ? and external_id is not null and fetched_at > ?
             and (not ? or (processed_at is not null and process_error is not 'off_target'))""",
        (source, ago(days=days), processed_only),
    ).fetchall()
    return {r["external_id"]: r["url"] for r in rows}


def touch_seen(conn: Connection, url: str) -> None:
    """The posting is still listed by its source: refresh last_seen on the link and the job. A job taken down
    for not being seen (e.g. its source wasn't fetched for a while) is open again, unless its deadline passed."""
    with transaction(conn):
        _execute(
            conn,
            f"""update jobs set last_seen_at = {NOW}, missed_runs = 0,
                  is_active = case when valid_through < {NOW} then is_active else 1 end
                where id in (select job_id from job_links where url = ?)""",
            (url,),
        )
        _execute(conn, f"update job_links set last_seen_at = {NOW} where url = ?", (url,))


def upsert_raw(conn: Connection, p: Posting) -> bool:
    """Store a raw posting. Returns True if it is new or its content changed (needs AI processing)."""
    row = _execute(
        conn,
        f"""insert into raw_postings
              (source, url, external_id, company_name, title, meta, content_text, content_markdown, content_hash)
            values (?, ?, ?, ?, ?, ?, ?, ?, ?)
            on conflict (url) do update set
              fetched_at = {NOW},
              title = excluded.title,
              company_name = excluded.company_name,
              meta = excluded.meta,
              content_text = excluded.content_text,
              content_markdown = excluded.content_markdown,
              content_hash = excluded.content_hash,
              processed_at = case when raw_postings.content_hash is not excluded.content_hash
                                  then null else raw_postings.processed_at end
            returning processed_at""",
        (
            p.source, p.url, p.external_id, p.company_name, p.title,
            p.meta, p.content_text, p.content_markdown, p.content_hash,
        ),
    ).fetchone()
    return row["processed_at"] is None


# Rows of the given sources; the parameter is given twice, None means every source
IN_SOURCES = "(? is null or source in (select value from json_each(?)))"


def unprocessed(
    conn: Connection, limit: int, sources: Sequence[str] | None = None, include_heuristic: bool = False
) -> list[dict[str, Any]]:
    return _execute(
        conn,
        f"""select * from raw_postings
            where (processed_at is null or (? and process_error = 'heuristic')) and {IN_SOURCES}
            order by fetched_at limit ?""",
        (include_heuristic, sources, sources, limit),
    ).fetchall()


def requeue_off_target(conn: Connection, sources: Sequence[str] | None = None) -> int:
    """Postings skipped for not fitting the desired position get another look (the position may have changed)."""
    return _execute(
        conn,
        f"""update raw_postings set processed_at = null, process_error = null
            where process_error = 'off_target' and {IN_SOURCES}""",
        (sources, sources),
    ).rowcount


def requeue(conn: Connection, source: str | None = None) -> int:
    """Queue postings for processing again, e.g. after the extraction prompt changed."""
    return _execute(
        conn,
        "update raw_postings set processed_at = null, process_error = null where ? is null or source = ?",
        (source, source),
    ).rowcount


def mark_processed(conn: Connection, raw_id: str, job_id: str | None, error: str | None = None) -> None:
    _execute(
        conn,
        f"update raw_postings set processed_at = {NOW}, job_id = ?, process_error = ? where id = ?",
        (job_id, error, raw_id),
    )


# -- jobs ----------------------------------------------------------------------
def find_job_by_link(conn: Connection, url: str) -> dict[str, Any] | None:
    return _execute(
        conn, "select j.* from job_links l join jobs j on j.id = l.job_id where l.url = ?", (url,)
    ).fetchone()


def find_duplicate(conn: Connection, fp: str) -> dict[str, Any] | None:
    """A job with the same fingerprint (same company + same title) seen in the last 60 days."""
    return _execute(
        conn,
        "select * from jobs where fingerprint = ? and last_seen_at > ? order by last_seen_at desc limit 1",
        (fp, ago(days=60)),
    ).fetchone()


def slug_exists(conn: Connection, slug: str) -> bool:
    return _execute(conn, "select 1 from jobs where slug = ?", (slug,)).fetchone() is not None


JOB_FIELDS = (
    "title", "company_id", "company_name", "category", "seniority", "technologies", "cities",
    "work_mode", "remote_abroad", "salary_min", "salary_max", "salary_currency", "salary_period",
    "salary_type", "language", "summary", "requirements", "nice_to_have", "responsibilities",
    "benefits", "posted_at", "valid_through", "fingerprint", "embedding",
)
SEARCH_FIELDS = ("title", "company_name", "technologies", "summary")


def _job_values(fields: dict[str, Any]) -> dict[str, Any]:
    """The columns to write: known fields, the vector as bytes, and the search text when its parts change."""
    values = {k: vector(fields[k]) if k == "embedding" else fields[k] for k in JOB_FIELDS if k in fields}
    if all(k in fields for k in SEARCH_FIELDS):
        values["search_text"] = search_text(*(fields[k] for k in SEARCH_FIELDS))
    return values


def insert_job(conn: Connection, slug: str, fields: dict[str, Any]) -> str:
    values = {"slug": slug, **_job_values(fields)}
    cols = ", ".join(values)
    placeholders = ", ".join("?" * len(values))
    return _execute(
        conn, f"insert into jobs ({cols}) values ({placeholders}) returning id", list(values.values())
    ).fetchone()["id"]


def update_job(conn: Connection, job_id: str, fields: dict[str, Any]) -> None:
    values = _job_values(fields)
    sets = "".join(f"{k} = ?, " for k in values)
    _execute(
        conn,
        f"update jobs set {sets}last_seen_at = {NOW}, is_active = 1, missed_runs = 0 where id = ?",
        [*values.values(), job_id],
    )


def add_link(conn: Connection, job_id: str, source: str, url: str, external_id: str | None) -> None:
    with transaction(conn):
        _execute(
            conn,
            f"""insert into job_links (job_id, source, url, external_id) values (?, ?, ?, ?)
                on conflict (url) do update set job_id = excluded.job_id, last_seen_at = {NOW}""",
            (job_id, source, url, external_id),
        )
        _execute(conn, f"update jobs set last_seen_at = {NOW}, is_active = 1, missed_runs = 0 where id = ?", (job_id,))


def remove_link(conn: Connection, url: str) -> None:
    """Drop a posting's link; a job left without any link is deactivated (kept for users' references)."""
    with transaction(conn):
        row = _execute(conn, "delete from job_links where url = ? returning job_id", (url,)).fetchone()
        if row:
            _execute(
                conn,
                "update jobs set is_active = 0 where id = ? and not exists (select 1 from job_links where job_id = ?)",
                (row["job_id"], row["job_id"]),
            )


def expire_jobs(conn: Connection, stale_days: int = 3, sources: Sequence[str] | None = None) -> int:
    """Deactivate jobs past their deadline, and jobs no longer listed: not seen for N days although every source
    they came from was read. `sources` are the ones just read to the end (None: all). A job from a source that
    wasn't read may well be open, so it stays, but not longer than FORGET_DAYS."""
    return _execute(
        conn,
        """update jobs set is_active = 0
           where is_active = 1 and (
             valid_through < ?
             or last_seen_at < ?
             or (last_seen_at < ? and (? is null or not exists (
               select 1 from job_links
               where job_id = jobs.id and source not in (select value from json_each(?)))))
           )""",
        (ago(), ago(days=max(stale_days, FORGET_DAYS)), ago(days=stale_days), sources, sources),
    ).rowcount


# -- companies -----------------------------------------------------------------
def upsert_company(
    conn: Connection,
    name: str,
    slug: str,
    source: str,
    source_url: str | None = None,
    website: str | None = None,
) -> str:
    return _execute(
        conn,
        """insert into companies (name, slug, source, source_url, website)
           values (?, ?, ?, ?, ?)
           on conflict (slug) do update set
             website = coalesce(companies.website, excluded.website),
             source_url = coalesce(companies.source_url, excluded.source_url)
           returning id""",
        (name, slug, source, source_url, website),
    ).fetchone()["id"]


def find_company(conn: Connection, slug: str) -> dict[str, Any] | None:
    return _execute(conn, "select * from companies where slug = ?", (slug,)).fetchone()


def count_companies(conn: Connection) -> int:
    return conn.execute("select count(*) as n from companies").fetchone()["n"]


COMPANY_FIELDS = frozenset({
    "website", "careers_url", "careers_url_source", "careers_hash", "careers_checked_at", "careers_error",
    "careers_searched_at", "profile_checked_at", "status", "notes",
})


def update_company(conn: Connection, company_id: str, **fields: Any) -> None:
    unknown = set(fields) - COMPANY_FIELDS
    if unknown:
        raise ValueError(f"Unknown company fields: {unknown}")
    sets = ", ".join(f"{k} = ?" for k in fields)
    _execute(conn, f"update companies set {sets} where id = ?", [*fields.values(), company_id])


def _statuses(approved_only: bool) -> tuple[str, ...]:
    return ("approved",) if approved_only else ("approved", "suggested")


def companies_needing_website(conn: Connection, limit: int, approved_only: bool = False) -> list[dict[str, Any]]:
    """Companies with a job-site profile we haven't read yet for their website."""
    statuses = _statuses(approved_only)
    return _execute(
        conn,
        f"""select * from companies
            where status in ({", ".join("?" * len(statuses))})
              and website is null and source_url is not null and profile_checked_at is null
            order by created_at limit ?""",
        (*statuses, limit),
    ).fetchall()


def companies_needing_careers(
    conn: Connection, limit: int, retry_days: int = 30, approved_only: bool = False
) -> list[dict[str, Any]]:
    """Companies with a website but no careers page yet; failed lookups are retried after retry_days."""
    statuses = _statuses(approved_only)
    return _execute(
        conn,
        f"""select * from companies
            where status in ({", ".join("?" * len(statuses))}) and website is not null and careers_url is null
              and (careers_searched_at is null or careers_searched_at < ?)
            order by careers_searched_at nulls first, created_at limit ?""",
        (*statuses, ago(days=retry_days), limit),
    ).fetchall()


def companies_due_for_careers(conn: Connection, max_age_hours: int, limit: int) -> list[dict[str, Any]]:
    """Approved companies whose careers page wasn't checked in the last max_age_hours."""
    return _execute(
        conn,
        """select * from companies
           where status = 'approved' and careers_url is not null
             and (careers_checked_at is null or careers_checked_at < ?)
           order by careers_checked_at nulls first limit ?""",
        (ago(hours=max_age_hours), limit),
    ).fetchall()


def touch_careers_links(conn: Connection, company_id: str) -> None:
    """The careers page is unchanged: every job taken from it is still open."""
    links = "select job_id from job_links where source = 'careers' and job_id in (select id from jobs where company_id = ?)"
    with transaction(conn):
        _execute(conn, f"update jobs set last_seen_at = {NOW}, missed_runs = 0 where id in ({links})", (company_id,))
        _execute(
            conn,
            f"""update job_links set last_seen_at = {NOW}
                where source = 'careers' and job_id in (select id from jobs where company_id = ?)""",
            (company_id,),
        )


def to_jsonable(row: dict[str, Any]) -> str:
    def default(o: Any) -> Any:
        if isinstance(o, datetime):
            return o.isoformat()
        return str(o)

    return json.dumps(row, default=default, ensure_ascii=False)
