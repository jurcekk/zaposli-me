from pathlib import Path

import httpx

from crawler.http import PoliteClient, RobotsDisallowed
from crawler.sources.helloworld import canonical_job_url, parse_detail, parse_list
from crawler.sources.jooble import to_posting

FIXTURES = Path(__file__).parent / "fixtures"


def test_helloworld_list_parses_cards():
    jobs = parse_list((FIXTURES / "helloworld_list.html").read_text(encoding="utf-8"))
    assert len(jobs) == 30
    first = jobs[0]
    assert first.url.startswith("https://www.helloworld.rs/posao/")
    assert "?" not in first.url
    assert first.external_id and first.external_id.isdigit()
    assert first.title
    assert first.company_name
    assert first.meta["location_text"]
    assert all(j.meta["tags"] is not None for j in jobs)
    assert sum(1 for j in jobs if j.meta["tags"]) > 20


def test_helloworld_detail_reads_json_ld_and_text():
    html = (FIXTURES / "helloworld_job.html").read_text(encoding="utf-8")
    meta, text = parse_detail(html, "https://www.helloworld.rs/posao/x/y/770626")
    assert meta["date_posted"] == "2026-12-09"
    assert meta["localities"] == ["Novi Sad"]
    assert meta["company_ld"] == "TIAC d.o.o."
    assert "Databricks" in text
    assert len(text) > 1000
    # the site menu must not end up in the posting text
    assert "Pretraži kompanije" not in text


def test_canonical_url_drops_tracking_params():
    assert (
        canonical_job_url("/posao/A/B/123?disable_saved_search=1&item_index=2")
        == "https://www.helloworld.rs/posao/A/B/123"
    )


def test_jooble_item_to_posting():
    posting = to_posting(
        {
            "title": "Senior Python Developer",
            "location": "Beograd",
            "snippet": "We are looking for&nbsp;a Python dev...",
            "salary": "",
            "source": "example.rs",
            "type": "Full-time",
            "link": "https://jooble.org/desc/123",
            "company": "Acme",
            "updated": "2026-12-10T00:00:00.0000000",
            "id": 123,
        }
    )
    assert posting is not None
    assert posting.external_id == "123"
    assert posting.meta["salary_text"] is None
    assert "Python dev" in posting.content_text


def _robots_transport(robots: str) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/robots.txt":
            return httpx.Response(200, text=robots)
        return httpx.Response(200, text="ok")

    return httpx.MockTransport(handler)


def test_polite_client_respects_robots_wildcards():
    robots = "User-agent: *\nDisallow: /*?\nDisallow: /search/\n"
    client = PoliteClient(min_delay=0, max_delay=0, transport=_robots_transport(robots))
    assert client.allowed("https://example.rs/oglasi-za-posao-it")
    assert not client.allowed("https://example.rs/oglasi?page=2")
    assert not client.allowed("https://example.rs/search/python")
    try:
        client.get("https://example.rs/search/python")
        raise AssertionError("expected RobotsDisallowed")
    except RobotsDisallowed:
        pass
    assert client.get("https://example.rs/ok").text == "ok"


def test_infostud_list_and_it_filter():
    from crawler.sources.infostud import looks_like_it, parse_list

    jobs = parse_list((FIXTURES / "infostud_list.html").read_text(encoding="utf-8"))
    assert len(jobs) >= 25
    assert all(j.url.startswith("https://poslovi.infostud.com/posao/") and "?" not in j.url for j in jobs)
    assert all(j.external_id and j.external_id.isdigit() for j in jobs)
    assert any(j.company_name for j in jobs)
    assert looks_like_it("Senior Java Developer")
    assert looks_like_it("Inženjer za mrežnu infrastrukturu")
    assert looks_like_it("Junior analitičar podataka")
    assert not looks_like_it("Vaspitač")
    assert not looks_like_it("Agent u call centru")


def test_joberty_detail_to_posting():
    import json

    from crawler.sources.joberty import detail_to_posting, is_serbian_job

    listing = json.loads((FIXTURES / "joberty_list.json").read_text(encoding="utf-8"))
    detail = json.loads((FIXTURES / "joberty_job.json").read_text(encoding="utf-8"))
    item = next(i for i in listing["items"] if i["id"] == detail["id"])
    assert is_serbian_job(item)
    posting = detail_to_posting(item, detail)
    assert posting.url == "https://www.joberty.com/sr/job/logifuture-rs-doo/information-security-engineer/84006"
    assert posting.meta["localities"] == ["Belgrade", "Kragujevac"]
    assert posting.meta["tags"] == ["DevOps", "SIEM"]
    assert posting.meta["valid_through"].startswith("2027-")
    assert "Information Security Engineer" in posting.content_text
    assert "<p>" not in posting.content_text
    # The published version keeps the description's headings and lists
    assert "### Responsibilities" in posting.content_markdown
    assert "\n- Deploying, configuring" in posting.content_markdown
    assert "<li>" not in posting.content_markdown


def test_job_page_markdown_keeps_the_postings_structure():
    from crawler.text import html_to_markdown

    html = (FIXTURES / "helloworld_job.html").read_text(encoding="utf-8")
    markdown = html_to_markdown(html, "https://www.helloworld.rs/posao/x/y/770626")
    assert "### About the Role" in markdown
    assert "**Databricks Data Engineers.**" in markdown
    assert "\n- Design and build batch and streaming pipelines" in markdown
    assert "Pretraži kompanije" not in markdown  # no site menu
    assert "\n\n\n" not in markdown


def test_markdown_of_empty_or_fragment_html():
    from crawler.text import html_to_markdown

    assert html_to_markdown("   ") == ""
    fragment = "<h3>Uslovi</h3><ul><li>Java 17 i Spring Boot</li><li>Najmanje 3 godine iskustva u razvoju</li></ul>" * 3
    markdown = html_to_markdown(fragment)
    assert "### Uslovi" in markdown and "- Java 17 i Spring Boot" in markdown
