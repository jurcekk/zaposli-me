import httpx
import openai
import pytest

from crawler.pipeline import process


def _api_error(cls: type[openai.APIStatusError], status: int) -> openai.APIStatusError:
    request = httpx.Request("POST", "https://api.openai.com/v1/responses")
    return cls("boom", response=httpx.Response(status, request=request), body=None)


@pytest.fixture
def raws(monkeypatch):
    rows = [{"id": i, "url": f"https://x.rs/{i}", "job_id": f"job-{i}"} for i in range(3)]
    marked: list[tuple] = []
    monkeypatch.setattr(process.db, "unprocessed", lambda *a, **k: rows)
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
    assert stats == {"processed": 2, "jobs": 2, "not_it": 0, "errors": 1, "stopped": None}
    assert raws == [("1", "job-1", "boom")]
