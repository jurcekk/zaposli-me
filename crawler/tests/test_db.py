"""The crawler's queries against a real database file with the app's schema (db/migrations)."""

from __future__ import annotations

import struct
from datetime import UTC, datetime, timedelta, timezone

import pytest

from crawler import db
from crawler.models import Posting
from crawler.target import load_target


@pytest.fixture
def conn(tmp_path):
    with db.connect(tmp_path / "data" / "rezime.db") as connection:
        yield connection


def posting(url: str = "https://example.com/jobs/1", text: str = "Java, Spring", **meta) -> Posting:
    return Posting(
        source="helloworld",
        url=url,
        title="Java Developer",
        company_name="Acme",
        external_id="1",
        meta={"location": "Beograd", **meta},
        content_text=text,
        content_markdown="**Java**",
    )


def job_fields(**overrides):
    fields = {
        "title": "Senior Java Developer", "company_id": None, "company_name": "Ačme Đorđević",
        "category": "backend", "seniority": "senior", "technologies": ["Java", "Spring"], "cities": ["Beograd"],
        "work_mode": "hybrid", "remote_abroad": False, "salary_min": None, "salary_max": None,
        "salary_currency": None, "salary_period": None, "salary_type": None, "language": "sr",
        "summary": "Razvoj servisa", "requirements": ["Java"], "nice_to_have": [], "responsibilities": [],
        "benefits": [], "posted_at": datetime(2026, 12, 1, 9, 30), "valid_through": None,
        "fingerprint": "acme java", "embedding": [0.5, -1.0],
    }
    return {**fields, **overrides}


def test_connect_creates_the_schema_once(tmp_path):
    path = tmp_path / "rezime.db"
    with db.connect(path) as first:
        version = first.execute("pragma user_version").fetchone()["user_version"]
        assert version >= 1
        assert first.execute("select id from profile").fetchall() == [{"id": 1}]
    with db.connect(path) as again:
        assert again.execute("pragma user_version").fetchone()["user_version"] == version


def test_iso_is_utc_with_milliseconds():
    assert db.iso(datetime(2026, 12, 20, 10, 0, tzinfo=UTC)) == "2026-12-20T10:00:00.000Z"
    assert db.iso(datetime(2026, 12, 20, 10, 0)) == "2026-12-20T10:00:00.000Z"  # no zone: UTC
    belgrade = datetime(2026, 12, 20, 11, 0, tzinfo=timezone(timedelta(hours=1)))
    assert db.iso(belgrade) == "2026-12-20T10:00:00.000Z"


def test_upsert_raw_needs_processing_only_when_new_or_changed(conn):
    assert db.upsert_raw(conn, posting())
    raw = db.unprocessed(conn, 10)[0]
    assert raw["meta"] == {"location": "Beograd"}  # JSON comes back as a dict
    db.mark_processed(conn, raw["id"], None)
    assert not db.upsert_raw(conn, posting())  # same content
    assert db.upsert_raw(conn, posting(text="Java, Spring, Kafka"))  # changed
    assert db.raw_seen_recently(conn, "https://example.com/jobs/1")
    assert db.external_ids(conn, "helloworld") == {"1"}


def test_jobs_links_and_expiry(conn):
    company = db.upsert_company(conn, "Ačme", "acme", source="helloworld", website="https://acme.rs")
    assert db.upsert_company(conn, "Ačme", "acme", source="joberty") == company
    job_id = db.insert_job(conn, "senior-java-developer-acme", job_fields(company_id=company))
    db.add_link(conn, job_id, "helloworld", "https://example.com/jobs/1", "1")

    job = conn.execute("select * from jobs where id = ?", (job_id,)).fetchone()
    assert job["technologies"] == ["Java", "Spring"]
    assert job["posted_at"] == "2026-12-01T09:30:00.000Z"
    assert job["search_text"] == "senior java developer acme dordevic java spring razvoj servisa"
    assert struct.unpack("<2f", job["embedding"]) == (0.5, -1.0)
    assert db.find_job_by_link(conn, "https://example.com/jobs/1")["id"] == job_id
    assert db.find_duplicate(conn, "acme java")["id"] == job_id
    assert db.slug_exists(conn, "senior-java-developer-acme")

    db.update_job(conn, job_id, job_fields(title="Lead Java Developer"))
    assert conn.execute("select title from jobs where id = ?", (job_id,)).fetchone()["title"] == "Lead Java Developer"

    # Not seen for a week: expired
    old = db.ago(days=7)
    conn.execute("update jobs set last_seen_at = ? where id = ?", (old, job_id))
    assert db.expire_jobs(conn, stale_days=3) == 1
    db.touch_seen(conn, "https://example.com/jobs/1")
    assert conn.execute("select last_seen_at > ? as fresh from jobs where id = ?", (old, job_id)).fetchone()["fresh"] == 1

    db.remove_link(conn, "https://example.com/jobs/1")
    assert conn.execute("select is_active from jobs where id = ?", (job_id,)).fetchone()["is_active"] == 0


def test_runs_merge_stats(conn):
    run_id = db.start_run(conn, "run")
    conn.execute("update crawl_runs set stats = ? where id = ?", ('{"pid": 42}', run_id))
    db.update_run(conn, run_id, {"step": "process"})
    db.finish_run(conn, run_id, {"step": "done"}, merge=True)
    run = conn.execute("select * from crawl_runs where id = ?", (run_id,)).fetchone()
    assert run["stats"] == {"pid": 42, "step": "done"}
    assert run["status"] == "ok" and run["finished_at"]


def test_companies_needing_work(conn):
    a = db.upsert_company(conn, "A", "a", source="helloworld", source_url="https://helloworld.rs/a")
    b = db.upsert_company(conn, "B", "b", source="list", website="https://b.rs")
    assert [c["id"] for c in db.companies_needing_website(conn, 10)] == [a]
    assert [c["id"] for c in db.companies_needing_careers(conn, 10)] == [b]
    db.update_company(conn, b, careers_searched_at=datetime.now(UTC), careers_error="none found")
    assert db.companies_needing_careers(conn, 10) == []

    db.update_company(conn, b, status="approved", careers_url="https://b.rs/careers")
    assert [c["id"] for c in db.companies_due_for_careers(conn, 20, 10)] == [b]
    db.update_company(conn, b, careers_checked_at=datetime.now(UTC))
    assert db.companies_due_for_careers(conn, 20, 10) == []


def test_load_target_from_settings_then_cv(conn):
    assert load_target(conn) is None
    conn.execute(
        "insert into resumes (data, role_category, seniority, is_primary) values (?, 'backend', 'mid', 1)",
        ('{"basics": {"headline": "Java developer"}, "experience": []}',),
    )
    from_cv = load_target(conn)
    assert from_cv is not None and from_cv.fields >= {"backend"} and from_cv.seniority == "mid"
    conn.execute("update profile set target_categories = '[\"data\"]', target_seniority = 'senior' where id = 1")
    own = load_target(conn)
    assert own is not None and "data" in own.fields and own.seniority == "senior"
