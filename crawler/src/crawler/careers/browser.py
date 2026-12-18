"""Headless Chromium for pages that need JavaScript: careers pages, ATS job boards, embedded iframes.

Page loads go through the same robots.txt check and per-domain pacing as PoliteClient requests.
The browser starts lazily, so commands that never render a page don't pay for it.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Self

from playwright.sync_api import Browser as PwBrowser
from playwright.sync_api import BrowserContext, Playwright, sync_playwright
from playwright.sync_api import Error as PlaywrightError
from playwright.sync_api import TimeoutError as PlaywrightTimeout

from crawler.http import PoliteClient, RobotsDisallowed
from crawler.text import clean_text

log = logging.getLogger(__name__)

BLOCKED_RESOURCES = frozenset({"image", "media", "font"})
_LINKS_JS = """els => els.map(e => [
  (e.innerText || e.getAttribute('aria-label') || e.title || '').trim().replace(/\\s+/g, ' '),
  e.href
])"""


class PageLoadError(Exception):
    """The page could not be loaded (HTTP error status or navigation failure)."""


@dataclass
class PageLink:
    text: str
    href: str


@dataclass
class RenderedPage:
    url: str
    text: str
    links: list[PageLink]
    html: str


class Browser:
    def __init__(self, client: PoliteClient, timeout_ms: int = 30_000) -> None:
        self.client = client
        self.timeout_ms = timeout_ms
        self._pw: Playwright | None = None
        self._browser: PwBrowser | None = None
        self._context: BrowserContext | None = None

    def _ensure_started(self) -> BrowserContext:
        if self._context is None:
            self._pw = sync_playwright().start()
            self._browser = self._pw.chromium.launch()
            self._context = self._browser.new_context(user_agent=self.client.user_agent, locale="sr-RS")
            self._context.route(
                "**/*",
                lambda route: route.abort()
                if route.request.resource_type in BLOCKED_RESOURCES
                else route.continue_(),
            )
        return self._context

    def render(self, url: str) -> RenderedPage:
        if not self.client.allowed(url):
            raise RobotsDisallowed(url)
        self.client.wait_turn(url)
        page = self._ensure_started().new_page()
        try:
            try:
                response = page.goto(url, wait_until="domcontentloaded", timeout=self.timeout_ms)
            except PlaywrightError as exc:
                raise PageLoadError(f"{url}: {exc.message.splitlines()[0]}") from exc
            if response is not None and response.status >= 400:
                raise PageLoadError(f"HTTP {response.status}: {url}")
            try:
                page.wait_for_load_state("networkidle", timeout=10_000)
            except PlaywrightTimeout:
                pass  # pages with long polling never go idle; use what has loaded

            texts: list[str] = []
            links: list[PageLink] = []
            for frame in page.frames:  # job boards are often embedded in iframes
                try:
                    texts.append(frame.inner_text("body", timeout=5_000))
                    links.extend(PageLink(text, href) for text, href in frame.eval_on_selector_all("a[href]", _LINKS_JS) if href)
                except PlaywrightError:
                    continue  # detached frame or a frame without a body
            return RenderedPage(url=page.url, text=clean_text("\n\n".join(texts)), links=links, html=page.content())
        finally:
            page.close()

    def close(self) -> None:
        if self._context is not None:
            self._context.close()
        if self._browser is not None:
            self._browser.close()
        if self._pw is not None:
            self._pw.stop()
        self._pw = self._browser = self._context = None

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()
