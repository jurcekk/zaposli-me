"""HTML-to-text conversion and text normalization helpers."""

from __future__ import annotations

import json
import re
import unicodedata
from typing import Any

import trafilatura
from selectolax.lexbor import LexborHTMLParser as HTMLParser

_WS = re.compile(r"[ \t\u00a0]+")
_BLANKS = re.compile(r"\n\s*\n+")


def html_to_text(html: str, url: str | None = None) -> str:
    """Main page content as text (without menus, footers, scripts)."""
    text = trafilatura.extract(
        html,
        url=url,
        include_comments=False,
        include_tables=True,
        include_links=False,
        favor_recall=True,
    )
    if not text or len(text) < 200:
        text = _fallback_text(html)
    return clean_text(text)


def _fallback_text(html: str) -> str:
    tree = HTMLParser(html)
    for tag in tree.css("script, style, noscript, nav, header, footer, svg, form"):
        tag.decompose()
    body = tree.body
    return body.text(separator="\n") if body else ""


def clean_text(text: str) -> str:
    text = _WS.sub(" ", text)
    text = "\n".join(line.strip() for line in text.splitlines())
    return _BLANKS.sub("\n\n", text).strip()


def json_ld_objects(html: str) -> list[dict[str, Any]]:
    """All JSON-LD objects on the page (with @graph arrays flattened)."""
    tree = HTMLParser(html)
    found: list[dict[str, Any]] = []
    for node in tree.css('script[type="application/ld+json"]'):
        raw = node.text(deep=True, strip=True)
        if not raw:
            continue
        try:
            data = json.loads(raw, strict=False)
        except json.JSONDecodeError:
            continue
        stack = data if isinstance(data, list) else [data]
        for item in stack:
            if isinstance(item, dict) and "@graph" in item and isinstance(item["@graph"], list):
                found.extend(x for x in item["@graph"] if isinstance(x, dict))
            elif isinstance(item, dict):
                found.append(item)
    return found


def job_posting_ld(html: str) -> dict[str, Any] | None:
    for obj in json_ld_objects(html):
        t = obj.get("@type")
        if t == "JobPosting" or (isinstance(t, list) and "JobPosting" in t):
            return obj
    return None


_LEGAL_SUFFIXES = re.compile(
    r"\b(d\.?\s?o\.?\s?o\.?|doo|a\.?d\.?|ltd\.?|llc|inc\.?|gmbh|s\.?r\.?l\.?|ogranak|"
    r"beograd|novi sad|predstavnistvo|predstavništvo|serbia|srbija)\b",
    re.IGNORECASE,
)


def strip_accents(value: str) -> str:
    value = value.replace("đ", "dj").replace("Đ", "Dj")
    return "".join(
        c for c in unicodedata.normalize("NFKD", value) if not unicodedata.combining(c)
    )


def normalize_company(name: str) -> str:
    name = strip_accents(name.lower())
    name = _LEGAL_SUFFIXES.sub(" ", name)
    name = re.sub(r"[^a-z0-9]+", " ", name)
    return " ".join(name.split())


def normalize_title(title: str) -> str:
    title = strip_accents(title.lower())
    title = re.sub(r"\(.*?\)|\[.*?\]", " ", title)  # (m/ž), [Remote]...
    title = re.sub(r"[^a-z0-9+#.]+", " ", title)
    return " ".join(title.split())


def fingerprint(company: str, title: str) -> str:
    return f"{normalize_company(company)}|{normalize_title(title)}"


def slugify(value: str, max_len: int = 80) -> str:
    value = strip_accents(value.lower())
    value = re.sub(r"[^a-z0-9]+", "-", value).strip("-")
    return value[:max_len].rstrip("-") or "job"
