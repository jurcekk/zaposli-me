"""Company discovery and careers page crawling, without network, browser, AI or database."""

from pathlib import Path
from types import SimpleNamespace

import pytest

from crawler.careers import crawl
from crawler.target import make_target
from crawler.careers.ai import CareerJob, CareersListing
from crawler.careers.browser import PageLink, RenderedPage
from crawler.careers.directory import (
    directory_url,
    is_helloworld_profile,
    parse_directory,
    parse_profile_website,
)
from crawler.careers.finder import find_careers_url
from crawler.careers.links import (
    best_careers_link,
    clean_links,
    site_key,
    strip_tracking,
)

FIXTURES = Path(__file__).parent / "fixtures"


# -- directory ---------------------------------------------------------------------
def test_directory_pages_step_by_twelve():
    assert directory_url(1) == "https://www.helloworld.rs/kompanije"
    assert directory_url(3) == "https://www.helloworld.rs/kompanije/24"


def test_parse_directory():
    companies = parse_directory((FIXTURES / "helloworld_companies.html").read_text())
    assert len(companies) == 12
    assert companies[0].name == "NCR Voyix"
    assert companies[0].profile_url == "https://www.helloworld.rs/kompanija/NCR-Voyix/31"
    assert len({c.external_id for c in companies}) == 12


def test_parse_profile_website():
    assert parse_profile_website((FIXTURES / "helloworld_company.html").read_text()) == "http://www.tiacgroup.com/"
    assert is_helloworld_profile("https://www.helloworld.rs/kompanija/Tiac/12")
    assert not is_helloworld_profile("https://www.helloworld.rs/kompanije")
    assert not is_helloworld_profile(None)


# -- links ---------------------------------------------------------------------------
def test_site_key_and_tracking():
    assert site_key("careers.firma.rs") == site_key("www.firma.rs") == "firma.rs"
    assert site_key("jobs.firma.co.uk") == "firma.co.uk"
    assert strip_tracking("https://boards.greenhouse.io/x/jobs/1?gh_jid=1&utm_source=li#apply") == (
        "https://boards.greenhouse.io/x/jobs/1?gh_jid=1"
    )


def test_clean_links_drops_social_duplicates_and_mail():
    links = [
        PageLink("Careers", "https://firma.rs/careers?utm_source=x"),
        PageLink("Careers again", "https://firma.rs/careers"),
        PageLink("LinkedIn", "https://www.linkedin.com/company/firma"),
        PageLink("Mail", "mailto:hr@firma.rs"),
    ]
    assert [link.href for link in clean_links(links)] == ["https://firma.rs/careers"]


def test_best_careers_link_prefers_ats_and_ignores_blog():
    links = [
        PageLink("Blog: we are hiring!", "https://firma.rs/blog/we-are-hiring"),
        PageLink("About", "https://firma.rs/about"),
        PageLink("Karijera", "https://firma.rs/karijera"),
        PageLink("Open positions", "https://firma.teamtailor.com/jobs"),
    ]
    assert best_careers_link(links, "https://firma.rs").href == "https://firma.teamtailor.com/jobs"
    assert best_careers_link(links[:3], "https://firma.rs").href == "https://firma.rs/karijera"
    assert best_careers_link(links[:2], "https://firma.rs") is None


def test_listed_careers_website_is_used_directly():
    # No client, browser or AI needed: the website itself is the careers page
    hit = find_careers_url(None, None, None, "Luxoft", "https://career.luxoft.com/locations/serbia/")
    assert (hit.url, hit.source) == ("https://career.luxoft.com/locations/serbia/", "heuristic")


# -- careers page crawling --------------------------------------------------------------
class FakeBrowser:
    def __init__(self, pages: dict[str, RenderedPage]):
        self.pages = pages
        self.rendered: list[str] = []

    def render(self, url: str) -> RenderedPage:
        self.rendered.append(url)
        return self.pages[url]


class FakeAI:
    def __init__(self, listings: dict[str, CareersListing]):
        self.listings = listings
        self.calls: list[str] = []

    def read_listing(self, company, url, text, links):
        self.calls.append(url)
        return self.listings[url]


def page(url: str, text: str, links: list[PageLink] | None = None) -> RenderedPage:
    return RenderedPage(url=url, text=text, links=links or [], html=f"<html><body>{text}</body></html>")


@pytest.fixture
def fake_db(monkeypatch):
    calls: dict[str, list] = {"update": [], "touch_links": [], "raw": [], "touch": []}
    monkeypatch.setattr(crawl.db, "update_company", lambda conn, cid, **f: calls["update"].append(f))
    monkeypatch.setattr(crawl.db, "touch_careers_links", lambda conn, cid: calls["touch_links"].append(cid))
    monkeypatch.setattr(crawl.db, "raw_seen_recently", lambda conn, url, days: False)
    monkeypatch.setattr(crawl.db, "touch_seen", lambda conn, url: calls["touch"].append(url))
    monkeypatch.setattr(crawl.db, "upsert_raw", lambda conn, posting: calls["raw"].append(posting) or True)
    return calls


def company(**overrides):
    return {"id": "c1", "name": "Firma", "careers_url": "https://firma.rs/careers", "careers_hash": None,
            "careers_url_source": "heuristic"} | overrides


LONG_JOB_TEXT = "Senior Java Engineer in Belgrade. " * 20


def test_unchanged_page_costs_no_ai_call(fake_db):
    landing = page("https://firma.rs/careers", "Open positions: none right now")
    ai = FakeAI({})
    stats = crawl.CareersStats()
    crawl.crawl_company(None, None, FakeBrowser({landing.url: landing}), ai,
                        company(careers_hash=crawl.page_hash(landing.text)), stats)
    assert ai.calls == []
    assert fake_db["touch_links"] == ["c1"]
    assert stats.unchanged_pages == 1


def test_landing_page_is_followed_once_and_jobs_are_read(fake_db):
    board_links = [PageLink("Senior Java Engineer", "https://firma.teamtailor.com/jobs/1-java?utm_source=x")]
    landing = page("https://firma.rs/careers", "Join us", [PageLink("See open positions", "https://firma.teamtailor.com/jobs")])
    board = page("https://firma.teamtailor.com/jobs", "Senior Java Engineer · Beograd\nQA Engineer · Novi Sad", board_links)
    job = page("https://firma.teamtailor.com/jobs/1-java", LONG_JOB_TEXT)
    browser = FakeBrowser({p.url: p for p in (landing, board, job)})
    ai = FakeAI({
        landing.url: CareersListing(is_careers_page=True, jobs=[], more_jobs_link=0),
        board.url: CareersListing(is_careers_page=True, more_jobs_link=None, jobs=[
            CareerJob(title="Senior Java Engineer", link=0, location="Beograd"),
            CareerJob(title="QA Engineer", link=None, location="Novi Sad"),   # described on the list itself
            CareerJob(title="DevOps Engineer", link=7, location=None),        # invented index: treated as inline
        ]),
    })
    stats = crawl.CareersStats()
    crawl.crawl_company(None, None, browser, ai, company(), stats)

    assert ai.calls == [landing.url, board.url]
    assert {"careers_url": board.url, "careers_url_source": "followed"} in fake_db["update"]
    assert fake_db["update"][-1]["careers_hash"] == crawl.page_hash(board.text)
    urls = [p.url for p in fake_db["raw"]]
    assert urls == [
        "https://firma.teamtailor.com/jobs/1-java",
        "https://firma.teamtailor.com/jobs#qa-engineer",
        "https://firma.teamtailor.com/jobs#devops-engineer",
    ]
    java, qa, _ = fake_db["raw"]
    assert java.content_text == LONG_JOB_TEXT and not java.meta["inline"]
    assert qa.content_text == board.text and qa.meta["inline"] and qa.meta["location_text"] == "Novi Sad"
    # Visible page text is shown as it is (no formatted version), so the posting isn't refetched for one
    assert java.content_markdown == "" and qa.content_markdown == ""
    assert all(p.source == "careers" and p.meta["company_id"] == "c1" for p in fake_db["raw"])
    assert stats.listed == 3 and stats.fetched == 3 and stats.changed == 3


def test_manual_careers_url_is_kept_with_its_own_hash(fake_db):
    landing = page("https://firma.rs/careers", "Join us", [PageLink("Jobs", "https://firma.teamtailor.com/jobs")])
    board = page("https://firma.teamtailor.com/jobs", "No open positions")
    ai = FakeAI({
        landing.url: CareersListing(is_careers_page=True, jobs=[], more_jobs_link=0),
        board.url: CareersListing(is_careers_page=True, jobs=[], more_jobs_link=None),
    })
    crawl.crawl_company(None, None, FakeBrowser({landing.url: landing, board.url: board}), ai,
                        company(careers_url_source="manual"), crawl.CareersStats())
    assert not any("careers_url" in update for update in fake_db["update"])
    assert fake_db["update"][-1]["careers_hash"] == crawl.page_hash(landing.text)


def test_not_a_careers_page_is_flagged(fake_db):
    home = page("https://firma.rs/careers", "We build software")
    ai = FakeAI({home.url: CareersListing(is_careers_page=False, jobs=[], more_jobs_link=None)})
    crawl.crawl_company(None, None, FakeBrowser({home.url: home}), ai, company(), crawl.CareersStats())
    assert fake_db["update"][-1]["careers_error"] == "Not a careers page"
    assert "careers_hash" not in fake_db["update"][-1]  # checked again next time


def test_page_errors_are_recorded_per_company(fake_db):
    class FailingBrowser:
        def render(self, url):
            raise crawl.PageLoadError(f"{url}: timeout")

    stats = crawl.crawl_careers(None, None, FailingBrowser(), SimpleNamespace(), [company(), company(id="c2")])
    assert stats.errors == 2 and stats.companies == 2
    assert all("timeout" in update["careers_error"] for update in fake_db["update"])


def test_jobs_off_the_desired_position_are_not_fetched(fake_db):
    board_links = [
        PageLink("Senior Java Engineer", "https://firma.rs/jobs/1-java"),
        PageLink("QA Engineer", "https://firma.rs/jobs/2-qa"),
    ]
    board = page("https://firma.rs/careers", "Senior Java Engineer\nQA Engineer", board_links)
    job = page("https://firma.rs/jobs/1-java", LONG_JOB_TEXT)
    ai = FakeAI({board.url: CareersListing(is_careers_page=True, more_jobs_link=None, jobs=[
        CareerJob(title="Senior Java Engineer", link=0, location=None),
        CareerJob(title="QA Engineer", link=1, location=None),
    ])})
    target = make_target("Java backend developer", [], None)
    stats = crawl.CareersStats()
    crawl.crawl_company(None, None, FakeBrowser({board.url: board, job.url: job}), ai, company(), stats, target=target)

    assert [p.url for p in fake_db["raw"]] == ["https://firma.rs/jobs/1-java"]
    assert fake_db["touch"] == ["https://firma.rs/jobs/2-qa"]  # an earlier job from it stays active
    assert stats.off_target == 1
    # The hash includes the position, so a new position reads the page again
    assert fake_db["update"][-1]["careers_hash"] == crawl.page_hash(board.text, target) != crawl.page_hash(board.text)
