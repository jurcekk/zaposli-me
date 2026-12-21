"""Reading a site's listing: exactly the pages it has, each posting once."""

from __future__ import annotations

import json
import re
from pathlib import Path

import httpx
import pytest

from crawler.http import PoliteClient
from crawler.sources import helloworld, infostud
from crawler.sources.base import ListingError, page_count
from crawler.sources.helloworld import HelloWorldSource
from crawler.sources.infostud import InfostudSource
from crawler.sources.joberty import JobertySource
from crawler.sources.jooble import KEYWORDS, JoobleSource

FIXTURES = Path(__file__).parent / "fixtures"


class FakeSite:
    """Answers with `page(request)` and keeps the paths asked for (robots.txt aside: there is none)."""

    def __init__(self, page):
        self.requests: list[str] = []

        def handler(request: httpx.Request) -> httpx.Response:
            if request.url.path == "/robots.txt":
                return httpx.Response(404)
            self.requests.append(request.url.raw_path.decode())
            return page(request)

        self.client = PoliteClient(min_delay=0, max_delay=0, transport=httpx.MockTransport(handler))


def read(source, site: FakeSite, **options) -> tuple[list[str], list[tuple[int, int | None]]]:
    """The listing alone (no posting's details are fetched): the posting URLs and the pages reported."""
    urls: list[str] = []
    pages: list[tuple[int, int | None]] = []
    postings = source.iter_postings(
        site.client, should_fetch=lambda url, title: False, on_seen=urls.append,
        on_page=lambda page, count: pages.append((page, count)), **options,
    )
    assert list(postings) == []
    return urls, pages


def cards(ids: range) -> str:
    return "".join(f'<h3><a data-job-id="{i}" href="/posao/java-developer/acme/{i}?item_index=1">Java Developer</a></h3>' for i in ids)


def helloworld_site(total: int, heading: str | None = None) -> FakeSite:
    def page(request: httpx.Request) -> httpx.Response:
        match = re.fullmatch(r"/oglasi-za-posao(?:/stranica/(\d+))?", request.url.path)
        assert match, request.url
        offset = int(match.group(1) or 0)
        title = f"({total} oglasa)" if heading is None else heading
        # Past the end the site answers 200 with an empty list
        body = f'<div class="__search-title-and-sort"><h2>Posao <span>{title}</span></h2></div>'
        return httpx.Response(200, text=body + cards(range(offset, min(offset + 30, total))))

    return FakeSite(page)


def test_page_count():
    assert [page_count(total, 30) for total in (0, 1, 30, 31, 167)] == [1, 1, 1, 2, 6]


def test_helloworld_pages_come_from_the_real_listing():
    html = (FIXTURES / "helloworld_list.html").read_text(encoding="utf-8")
    assert helloworld.parse_page_count(html) == 6  # "(173 oglasa)", 30 per page
    # Without the heading: the link to the last page (/stranica/150)
    assert helloworld.parse_page_count(html.replace("173 oglasa", "")) == 6
    assert helloworld.parse_page_count("<h1>Something else</h1>") is None
    assert [helloworld.list_url(page) for page in (1, 2, 6)] == [
        "https://www.helloworld.rs/oglasi-za-posao",
        "https://www.helloworld.rs/oglasi-za-posao/stranica/30",
        "https://www.helloworld.rs/oglasi-za-posao/stranica/150",
    ]


def test_helloworld_reads_every_page_and_not_one_more():
    site = helloworld_site(total=65)
    urls, pages = read(HelloWorldSource(), site)
    assert site.requests == ["/oglasi-za-posao", "/oglasi-za-posao/stranica/30", "/oglasi-za-posao/stranica/60"]
    assert len(urls) == len(set(urls)) == 65
    assert pages == [(1, 3), (2, 3), (3, 3)]


def test_a_full_last_page_is_the_end():
    site = helloworld_site(total=60)
    urls, _ = read(HelloWorldSource(), site)
    assert len(urls) == 60 and len(site.requests) == 2


def test_max_pages_reads_fewer():
    site = helloworld_site(total=100)
    urls, pages = read(HelloWorldSource(), site, max_pages=2)
    assert len(urls) == 60 and pages == [(1, 4), (2, 4)]


def test_unknown_page_count_stops_at_the_first_page_without_postings():
    site = helloworld_site(total=65, heading="")
    urls, pages = read(HelloWorldSource(), site)
    assert len(urls) == 65 and pages == [(1, None), (2, None), (3, None)]
    assert len(site.requests) == 4  # the empty page tells that it's the end


def test_listing_that_grows_while_it_is_read():
    totals = iter([60, 61, 61])

    def page(request: httpx.Request) -> httpx.Response:
        total = next(totals)
        offset = int((re.search(r"stranica/(\d+)", request.url.path) or [0, 0])[1])
        body = f'<div class="__search-title-and-sort"><h2>({total} oglasa)</h2></div>'
        return httpx.Response(200, text=body + cards(range(offset, min(offset + 30, total))))

    urls, pages = read(HelloWorldSource(), FakeSite(page))
    assert len(urls) == 61 and pages == [(1, 2), (2, 3), (3, 3)]


def test_unreadable_listing_is_an_error():
    broken = FakeSite(lambda request: httpx.Response(403))
    with pytest.raises(ListingError, match="HTTP 403"):
        read(HelloWorldSource(), broken)
    # A page that lists nothing means the site changed, not that every job is gone
    redesigned = FakeSite(lambda request: httpx.Response(200, text="<h1>New look</h1>"))
    with pytest.raises(ListingError, match="No postings found"):
        read(HelloWorldSource(), redesigned)


def test_infostud_pages_come_from_the_real_listing():
    html = (FIXTURES / "infostud_list.html").read_text(encoding="utf-8")
    total = int(re.search(r'"totalPrimaryItems":(\d+)', html)[1])
    assert infostud.parse_page_count(html) == page_count(total, 30)  # from the page links
    assert infostud.parse_page_count(f'{{"totalPrimaryItems":{total}}}') == page_count(total, 30)
    assert infostud.parse_page_count("<h1>Something else</h1>") is None


def test_infostud_does_not_ask_for_pages_that_do_not_exist():
    def page(request: httpx.Request) -> httpx.Response:
        # The site answers with page 1 to a page number it doesn't have
        number = int(request.url.params.get("page", 1))
        first = (number - 1) * 30 if number <= 2 else 0
        links = "".join(f"<li><a href='#'>{n}</a></li>" for n in (1, 2))
        jobs = "".join(
            f'<div data-job-id="{i}"><h2>Java Developer</h2><a href="https://poslovi.infostud.com/posao/java/acme/{i}">x</a></div>'
            for i in range(first, min(first + 30, 40))
        )
        return httpx.Response(200, text=f'{jobs}<nav aria-label="pagination"><ul>{links}</ul></nav>')

    site = FakeSite(page)
    urls, pages = read(InfostudSource(), site)
    assert site.requests == ["/oglasi-za-posao-it", "/oglasi-za-posao-it?page=2"]
    assert len(urls) == 40 and pages == [(1, 2), (2, 2)]

    # A posting we have from HelloWorld is reported under its URL there, whatever its title
    urls, _ = read(InfostudSource(known={"7": "https://www.helloworld.rs/posao/java/acme/7"}), FakeSite(page))
    assert "https://www.helloworld.rs/posao/java/acme/7" in urls and len(urls) == 40


def test_joberty_reads_the_pages_the_api_reports():
    def page(request: httpx.Request) -> httpx.Response:
        number = int(request.url.params["page"])
        items = [{"id": number * 10 + i + 1, "jobTitle": "Java Developer", "cities": ["Belgrade (Serbia)"]} for i in range(2)]
        return httpx.Response(200, json={"items": items, "totalPage": 3})

    site = FakeSite(page)
    urls, pages = read(JobertySource(), site)
    assert len(urls) == 6 and len(site.requests) == 3 and pages == [(1, 3), (2, 3), (3, 3)]
    with pytest.raises(ListingError, match="HTTP 500"):
        read(JobertySource(), FakeSite(lambda request: httpx.Response(500)))


def test_jooble_stops_at_the_number_of_results():
    def page(request: httpx.Request) -> httpx.Response:
        query = json.loads(request.content)
        number, first = int(query["page"]), KEYWORDS.index(query["keywords"]) * 100
        jobs = [{"link": f"https://jooble.org/desc/{first + number * 10 + i}", "title": "Java Developer"} for i in range(2 if number == 1 else 1)]
        return httpx.Response(200, json={"totalCount": 3, "jobs": jobs})

    site = FakeSite(page)
    postings = list(JoobleSource(api_key="test").iter_postings(site.client))
    assert len(postings) == 3 * len(KEYWORDS)
    assert len(site.requests) == 2 * len(KEYWORDS)  # no third page, which would be empty
