"""Link helpers shared by careers page discovery and job extraction."""

from __future__ import annotations

import re
from urllib.parse import parse_qsl, urlencode, urljoin, urlsplit, urlunsplit

from selectolax.lexbor import LexborHTMLParser as HTMLParser

from crawler.careers.browser import PageLink

# Hosted job boards (ATS) that companies use for their careers pages.
ATS_HOSTS = (
    "greenhouse.io", "lever.co", "workable.com", "smartrecruiters.com", "teamtailor.com", "recruitee.com",
    "bamboohr.com", "personio.", "ashbyhq.com", "breezy.hr", "join.com", "pinpointhq.com", "jobvite.com",
    "myworkdayjobs.com", "successfactors", "icims.com", "comeet.com", "homerun.co", "factorialhr",
)
# Social networks and the job boards we already crawl are never a company's own careers page.
SKIP_HOSTS = (
    "linkedin.com", "facebook.com", "instagram.com", "twitter.com", "x.com", "youtube.com", "tiktok.com",
    "glassdoor.", "github.com", "medium.com", "helloworld.rs", "infostud.com", "joberty.com", "google.com",
    "apple.com",
)
CAREERS_WORDS = re.compile(
    r"karijer|career|\bjobs?\b|poslovi|zaposlenj|open[\s_-]?positions|otvorene[\s_-]?pozicije|"
    r"join[\s_-]?(us|our|the)|pridru[zž]i|work[\s_-]with[\s_-]us|hiring|vacanc|konkurs",
    re.IGNORECASE,
)
NOT_CAREERS_PATH = re.compile(r"/(blog|news|vesti|novosti|press|events?|dogadjaji|tag|category)/", re.IGNORECASE)
TRACKING_PARAMS = re.compile(r"^(utm_\w+|fbclid|gclid|mc_cid|mc_eid|_hs\w+|ref)$", re.IGNORECASE)
_SECOND_LEVEL = {"co", "org", "edu", "in", "ac", "gov", "com", "net"}


def site_key(host: str) -> str:
    """Registrable domain, enough to tell "same company site" apart (careers.firma.rs ~ www.firma.rs)."""
    labels = host.lower().removeprefix("www.").split(".")
    if len(labels) >= 3 and labels[-2] in _SECOND_LEVEL and len(labels[-1]) == 2:
        return ".".join(labels[-3:])
    return ".".join(labels[-2:])


def strip_tracking(url: str) -> str:
    """Drop the fragment and tracking parameters, keep parameters that identify the job (e.g. gh_jid)."""
    parts = urlsplit(url)
    query = urlencode([(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if not TRACKING_PARAMS.match(k)])
    return urlunsplit((parts.scheme, parts.netloc, parts.path, query, ""))


def html_links(html: str, base_url: str) -> list[PageLink]:
    links = []
    for a in HTMLParser(html).css("a[href]"):
        href = (a.attributes.get("href") or "").strip()
        text = " ".join((a.text(separator=" ", strip=True) or a.attributes.get("aria-label") or a.attributes.get("title") or "").split())
        links.append(PageLink(text, urljoin(base_url, href)))
    return links


def clean_links(links: list[PageLink], limit: int = 250) -> list[PageLink]:
    """Absolute http(s) links without duplicates, social networks or mail/phone links."""
    seen: set[str] = set()
    out: list[PageLink] = []
    for link in links:
        if not link.href.startswith(("http://", "https://")):
            continue
        href = strip_tracking(link.href)
        host = urlsplit(href).hostname or ""
        if href in seen or any(s in host for s in SKIP_HOSTS):
            continue
        seen.add(href)
        out.append(PageLink(link.text[:120], href))
        if len(out) >= limit:
            break
    return out


def careers_score(link: PageLink, site_host: str) -> int:
    parts = urlsplit(link.href)
    host = parts.hostname or ""
    path = parts.path or "/"
    score = 0
    if any(ats in host for ats in ATS_HOSTS):
        score += 5
    if CAREERS_WORDS.search(path) or CAREERS_WORDS.search(host.split(".")[0]):
        score += 3
    if CAREERS_WORDS.search(link.text):
        score += 2
    if score and NOT_CAREERS_PATH.search(path):
        score -= 4
    if score > 0 and site_key(host) == site_key(site_host):
        score += 1
    return max(score, 0)


def best_careers_link(links: list[PageLink], site_url: str) -> PageLink | None:
    site_host = urlsplit(site_url).hostname or ""
    scored = [(careers_score(link, site_host), -len(link.href), link) for link in clean_links(links, limit=1000)]
    scored = [s for s in scored if s[0] > 0]
    if not scored:
        return None
    score, _, link = max(scored, key=lambda s: (s[0], s[1]))
    return link if score >= 3 else None


def format_links(links: list[PageLink]) -> str:
    return "\n".join(f"[{i}] {link.text or '-'} -> {link.href}" for i, link in enumerate(links))
