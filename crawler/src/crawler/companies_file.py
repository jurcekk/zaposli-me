"""The bundled company list (data/companies.csv): IT companies in Serbia and their careers pages.

A fresh install imports it so the crawler has careers pages to read right away; maintainers export the
list from their database to update it.
"""

from __future__ import annotations

import csv
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import psycopg

from crawler.text import company_slug

DEFAULT_FILE = Path(__file__).resolve().parents[2] / "data" / "companies.csv"
COLUMNS = ["name", "slug", "website", "careers_url", "status", "source", "source_url"]


def clean_url(value: str | None) -> str | None:
    """The first http(s) URL in the value ("https://a.rs/ www.a.rs" → "https://a.rs/"), else None."""
    for token in (value or "").split():
        parts = urlsplit(token)
        if parts.scheme in ("http", "https") and "." in parts.netloc and " " not in token:
            return token
    return None


def export_companies(conn: psycopg.Connection, path: Path = DEFAULT_FILE) -> int:
    """Writes every company that isn't excluded. Ones with a careers page are listed as approved."""
    rows = conn.execute(
        """select name, slug, website, careers_url, source, source_url from companies
           where status <> 'excluded' order by lower(name)"""
    ).fetchall()
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=COLUMNS)
        writer.writeheader()
        for row in rows:
            careers = clean_url(row["careers_url"])
            writer.writerow({
                "name": row["name"].strip(),
                "slug": row["slug"],
                "website": clean_url(row["website"]) or "",
                "careers_url": careers or "",
                "status": "approved" if careers else "suggested",
                "source": row["source"] or "",
                "source_url": clean_url(row["source_url"]) or "",
            })
    return len(rows)


def read_companies(path: Path = DEFAULT_FILE) -> list[dict[str, Any]]:
    with path.open(newline="", encoding="utf-8") as file:
        rows = []
        for row in csv.DictReader(file):
            name = (row.get("name") or "").strip()
            if not name:
                continue
            careers = clean_url(row.get("careers_url"))
            status = row.get("status") if row.get("status") in ("approved", "suggested") else "suggested"
            rows.append({
                "name": name,
                "slug": (row.get("slug") or "").strip() or company_slug(name),
                "website": clean_url(row.get("website")),
                "careers_url": careers,
                "status": status if careers else "suggested",  # nothing to crawl without a careers page
                "source": (row.get("source") or "list").strip(),
                "source_url": clean_url(row.get("source_url")),
            })
        return rows


def import_companies(conn: psycopg.Connection, rows: list[dict[str, Any]]) -> dict[str, int]:
    """Adds companies that aren't in the database yet; existing ones (and their review status) stay."""
    added = 0
    for row in rows:
        result = conn.execute(
            """insert into companies (name, slug, website, careers_url, status, source, source_url)
               values (%(name)s, %(slug)s, %(website)s, %(careers_url)s, %(status)s, %(source)s, %(source_url)s)
               on conflict (slug) do nothing""",
            row,
        )
        added += result.rowcount
    return {"listed": len(rows), "added": added}
