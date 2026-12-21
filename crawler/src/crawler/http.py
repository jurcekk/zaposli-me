"""HTTP client that respects robots.txt and keeps a slow per-domain pace."""

from __future__ import annotations

import logging
import random
import time
from typing import Self
from urllib.parse import urlsplit

import httpx
from protego import Protego

from crawler.config import settings

log = logging.getLogger(__name__)


class RobotsDisallowed(Exception):
    """The URL is disallowed by robots.txt; we don't fetch it."""


class PoliteClient:
    def __init__(
        self,
        user_agent: str | None = None,
        min_delay: float | None = None,
        max_delay: float | None = None,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.user_agent = user_agent or settings.user_agent
        self.min_delay = settings.min_delay if min_delay is None else min_delay
        self.max_delay = settings.max_delay if max_delay is None else max_delay
        self._client = httpx.Client(
            headers={"User-Agent": self.user_agent, "Accept-Language": "sr,en;q=0.8"},
            follow_redirects=True,
            timeout=httpx.Timeout(30.0),
            transport=transport,
        )
        self._robots: dict[str, Protego | None] = {}
        self._last_request: dict[str, float] = {}

    # -- robots.txt ---------------------------------------------------------
    def _origin(self, url: str) -> str:
        parts = urlsplit(url)
        return f"{parts.scheme}://{parts.netloc}"

    def _robots_for(self, url: str) -> Protego | None:
        origin = self._origin(url)
        if origin not in self._robots:
            try:
                self._wait(origin)
                resp = self._client.get(f"{origin}/robots.txt")
                if resp.status_code == 200:
                    self._robots[origin] = Protego.parse(resp.text)
                else:
                    # No robots.txt (4xx) = everything allowed
                    self._robots[origin] = None
            except httpx.HTTPError as exc:
                log.warning("robots.txt unavailable for %s: %s", origin, exc)
                self._robots[origin] = None
        return self._robots[origin]

    def allowed(self, url: str) -> bool:
        robots = self._robots_for(url)
        return robots is None or robots.can_fetch(url, self.user_agent)

    # -- pacing --------------------------------------------------------------
    def _wait(self, origin: str) -> None:
        last = self._last_request.get(origin)
        delay = random.uniform(self.min_delay, self.max_delay)
        if last is not None:
            remaining = last + delay - time.monotonic()
            if remaining > 0:
                time.sleep(remaining)
        self._last_request[origin] = time.monotonic()

    def wait_turn(self, url: str) -> None:
        """Pace a request made outside this client (e.g. a browser page load) like our own."""
        self._wait(self._origin(url))

    # -- requests ----------------------------------------------------------
    def request(self, method: str, url: str, *, check_robots: bool = True, **kwargs) -> httpx.Response:
        if check_robots and not self.allowed(url):
            raise RobotsDisallowed(url)
        origin = self._origin(url)
        reason = ""
        for attempt in range(3):
            self._wait(origin)
            try:
                resp = self._client.request(method, url, **kwargs)
            except httpx.TransportError as exc:
                log.warning("Error fetching %s (attempt %d): %s", url, attempt + 1, exc)
                reason = str(exc) or type(exc).__name__
                time.sleep(5 * (attempt + 1))
                continue
            if resp.status_code in (429, 503):
                retry_after = resp.headers.get("Retry-After")
                pause = float(retry_after) if retry_after and retry_after.isdigit() else 30.0 * (attempt + 1)
                log.warning("%s returned %d, pausing %.0fs", origin, resp.status_code, pause)
                reason = f"HTTP {resp.status_code}"
                time.sleep(pause)
                continue
            return resp
        raise httpx.HTTPError(f"{reason} (3 attempts): {url}")

    def get(self, url: str, **kwargs) -> httpx.Response:
        return self.request("GET", url, **kwargs)

    def post(self, url: str, **kwargs) -> httpx.Response:
        return self.request("POST", url, **kwargs)

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *exc) -> None:
        self.close()
