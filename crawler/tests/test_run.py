"""The `crawler run` command: which sources it reads and what it leaves in the run's row for the app."""

from __future__ import annotations

import json

import httpx
import pytest

import crawler
from crawler import config, db
from crawler.errors import short_error

NO_JOBS = {"processed": 0, "jobs": 0, "rejected": 0, "off_target": 0, "errors": 0, "stopped": None}


@pytest.fixture
def run(tmp_path, monkeypatch):
    """Runs the command on an empty database with its steps replaced; returns (exit code, calls, the run's row)."""
    monkeypatch.setattr(db, "settings", config.Settings(
        database_path=tmp_path / "zaposli-me.db", openai_api_key=None, model_fast="", embedding_model="",
        jooble_api_key=None, user_agent="", min_delay=0, max_delay=0,
    ))
    monkeypatch.setattr(config, "settings", db.settings)
    monkeypatch.setattr("signal.signal", lambda *args: None)
    calls: list[tuple] = []
    failing: dict[str, Exception] = {}

    def step(name: str, result):
        def call(*args, **kwargs):
            calls.append((name, *args))
            if name in failing:
                raise failing[name]
            return result
        return call

    def crawl(name, max_pages, dry_run, refetch_days, target, sources):
        calls.append(("crawl", name))
        if name in failing:
            raise failing[name]
        return {"off_target": 2}

    monkeypatch.setattr(crawler, "_crawl", crawl)
    monkeypatch.setattr(crawler, "_careers", step("careers", {"off_target": 1}))
    monkeypatch.setattr(crawler, "_process", step("process", NO_JOBS))
    monkeypatch.setattr(crawler, "_expire", step("expire", 0))

    def start(*args: str, chosen: list[str] | None = None, errors: dict[str, Exception] | None = None):
        calls.clear()
        failing.clear()
        failing.update(errors or {})
        with db.connect() as conn:
            conn.execute("update profile set crawl_sources = ?", (None if chosen is None else json.dumps(chosen),))
        with pytest.raises(SystemExit) as exit_info:
            crawler.main(["run", "--all", *args])
        with db.connect() as conn:
            row = conn.execute("select * from crawl_runs where source = 'run' order by started_at desc, rowid desc limit 1").fetchone()
        return exit_info.value.code, list(calls), row

    return start


def fetched(calls: list[tuple]) -> list[str]:
    return [call[1] if call[0] == "crawl" else "careers" for call in calls if call[0] in ("crawl", "careers")]


def test_all_sources_by_default(run):
    code, calls, row = run()
    assert code == 0
    assert fetched(calls) == ["helloworld", "infostud", "joberty", "careers"]  # Jooble needs a key
    assert row["stats"]["sources"] == ["helloworld", "infostud", "joberty", "careers"]
    assert row["stats"]["step"] == "done" and row["stats"]["skipped_off_target"] == 7


def test_only_the_chosen_sources(run):
    code, calls, row = run(chosen=["infostud", "helloworld"])
    assert code == 0
    assert fetched(calls) == ["helloworld", "infostud"]
    # The AI and the expiry keep to them too
    assert ("process", 2000, ["helloworld", "infostud"]) in calls
    assert ("expire", 3, ["helloworld", "infostud"]) in calls
    assert row["stats"]["sources"] == ["helloworld", "infostud"]


def test_careers_pages_alone(run):
    _, calls, _ = run(chosen=["careers"])
    assert fetched(calls) == ["careers"]


def test_sources_on_the_command_line_win(run):
    _, calls, _ = run("--sources", "careers", "joberty", chosen=["helloworld"])
    assert fetched(calls) == ["joberty", "careers"]


def test_nothing_left_to_fetch(run):
    code, calls, row = run(chosen=["jooble"])  # its key was removed since
    assert code == 2 and calls == []
    assert row["status"] == "error" and row["error"] == "no_sources"


def test_a_failed_source_does_not_stop_the_run_or_expire_its_jobs(run):
    code, calls, row = run(errors={"infostud": httpx.ConnectError("[Errno 61] Connection refused")})
    assert code == 0 and row["status"] == "ok"
    assert fetched(calls) == ["helloworld", "infostud", "joberty", "careers"]
    assert ("expire", 3, ["helloworld", "joberty", "careers"]) in calls


def test_an_unexpected_error_is_left_for_the_app_to_explain(run):
    code, _, row = run(errors={"process": RuntimeError("OPENAI_API_KEY is not set (see crawler/.env)")})
    assert code == 1
    assert row["status"] == "error" and row["finished_at"]
    assert row["error"] == "RuntimeError: OPENAI_API_KEY is not set (see crawler/.env)"
    assert row["stats"]["step"] == "process"  # where it happened


def test_short_error_is_one_line():
    box = "BrowserType.launch: Executable doesn't exist at /x/headless_shell\n╔═════╗\n║ Run playwright install ║\n╚═════╝"
    assert short_error(RuntimeError(box)) == "RuntimeError: BrowserType.launch: Executable doesn't exist at /x/headless_shell"
    assert short_error(ValueError()) == "ValueError"
    assert len(short_error(ValueError("x" * 5000))) == 300
