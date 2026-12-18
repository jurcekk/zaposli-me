from types import SimpleNamespace

import httpx
import openai
import pytest

from crawler.pipeline import process
from crawler.target import make_target


def _api_error(cls: type[openai.APIStatusError], status: int) -> openai.APIStatusError:
    request = httpx.Request("POST", "https://api.openai.com/v1/responses")
    return cls("boom", response=httpx.Response(status, request=request), body=None)


@pytest.fixture
def raws(monkeypatch):
    rows = [{"id": i, "url": f"https://x.rs/{i}", "job_id": f"job-{i}", "title": f"Java Developer {i}"} for i in range(3)]
    marked: list[tuple] = []
    batches = [rows]  # one batch, then the queue is empty
    monkeypatch.setattr(process.db, "unprocessed", lambda *a, **k: batches.pop() if batches else [])
    monkeypatch.setattr(process.db, "requeue_off_target", lambda conn: 0)
    monkeypatch.setattr(process.db, "mark_processed", lambda conn, rid, jid, error=None: marked.append((rid, jid, error)))
    return marked


def test_account_error_stops_without_marking(monkeypatch, raws):
    def fail(*a):
        raise _api_error(openai.RateLimitError, 429)

    monkeypatch.setattr(process, "process_one", fail)
    stats = process.process_pending(None, normalizer=object())
    assert stats["stopped"] and stats["errors"] == 0
    assert raws == []  # postings stay for the next run


def test_posting_error_is_recorded_and_keeps_job(monkeypatch, raws):
    def fail(conn, normalizer, raw):
        if raw["id"] == 1:
            raise _api_error(openai.BadRequestError, 400)
        return "job"

    monkeypatch.setattr(process, "process_one", fail)
    stats = process.process_pending(None, normalizer=object())
    assert stats == {"processed": 2, "jobs": 2, "rejected": 0, "off_target": 0, "errors": 1, "stopped": None}
    assert raws == [("1", "job-1", "boom")]


def test_not_it_posting_is_taken_down(monkeypatch):
    calls: list[tuple] = []
    monkeypatch.setattr(process.db, "remove_link", lambda conn, url: calls.append(("remove_link", url)))
    monkeypatch.setattr(process.db, "mark_processed", lambda conn, rid, jid, error=None: calls.append(("mark", jid, error)))

    class FakeNormalizer:
        def extract(self, title, company, meta, content, language):
            assert language == "en"
            return SimpleNamespace(is_it_job=False)

    raw = {"id": 7, "url": "https://x.rs/7", "title": "Marketing Specialist", "meta": {},
           "content_text": "We are looking for a marketing specialist to join our team and work with you."}
    assert process.process_one(None, FakeNormalizer(), raw) is None
    assert calls == [("remove_link", "https://x.rs/7"), ("mark", None, "not_it")]


def test_it_job_abroad_is_rejected(monkeypatch):
    calls: list[tuple] = []
    monkeypatch.setattr(process.db, "remove_link", lambda conn, url: calls.append(("remove_link", url)))
    monkeypatch.setattr(process.db, "mark_processed", lambda conn, rid, jid, error=None: calls.append(("mark", jid, error)))

    class FakeNormalizer:
        def extract(self, title, company, meta, content, language):
            return SimpleNamespace(is_it_job=True, available_in_serbia=False)

    raw = {"id": 8, "url": "https://careers.example.com/jobs/java", "title": "Senior Java Engineer",
           "meta": {}, "content_text": "Guatemala, Guatemala (Hybrid). We are looking for a Java engineer."}
    assert process.process_one(None, FakeNormalizer(), raw) is None
    assert calls == [("remove_link", "https://careers.example.com/jobs/java"), ("mark", None, "not_in_serbia")]


def test_postings_off_the_desired_position_skip_the_ai(monkeypatch, raws):
    raws_titles = ["Java Developer", "QA Tester", "Software Engineer"]
    rows = [{"id": i, "url": f"https://x.rs/{i}", "job_id": None, "title": title} for i, title in enumerate(raws_titles)]
    batches = [rows]
    monkeypatch.setattr(process.db, "unprocessed", lambda *a, **k: batches.pop() if batches else [])
    seen: list[str] = []
    monkeypatch.setattr(process, "process_one", lambda conn, normalizer, raw: seen.append(raw["title"]) or "job")
    stats = process.process_pending(None, normalizer=object(), target=make_target("Java backend developer", [], None))
    assert seen == ["Java Developer", "Software Engineer"]
    assert stats["off_target"] == 1 and stats["jobs"] == 2
    assert raws == [("1", None, "off_target")]
