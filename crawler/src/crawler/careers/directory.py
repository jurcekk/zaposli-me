"""HelloWorld company directory: Serbia's IT employers ordered by popularity, with profile pages.

Directory: https://www.helloworld.rs/kompanije, then /kompanije/12, /kompanije/24... (12 companies per page).
Profile:   /kompanija/<name>/<id>; the contact block links to the company's own website.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass

from selectolax.lexbor import LexborHTMLParser as HTMLParser

from crawler.text import normalize_website

BASE = "https://www.helloworld.rs"
DIRECTORY_URL = BASE + "/kompanije"
PAGE_SIZE = 12
_PROFILE_PATH = re.compile(r"^/kompanija/([^/?#]+)/(\d+)$")
# Each card registers analytics data with the clean company name: companyList_<id> = {...};
_CARD_DATA = re.compile(r"companyList_(\d+)\s*=\s*(\{[^{}]*\});")


@dataclass
class DirectoryCompany:
    name: str
    profile_url: str
    external_id: str


def directory_url(page: int) -> str:
    """URL of a 1-based directory page."""
    return DIRECTORY_URL if page <= 1 else f"{DIRECTORY_URL}/{(page - 1) * PAGE_SIZE}"


def parse_directory(html: str) -> list[DirectoryCompany]:
    names: dict[str, str] = {}
    for match in _CARD_DATA.finditer(html):
        try:
            data = json.loads(match.group(2))
        except json.JSONDecodeError:
            continue
        if data.get("hw_company_name"):
            names[match.group(1)] = data["hw_company_name"]

    companies: dict[str, DirectoryCompany] = {}
    for a in HTMLParser(html).css('a[href^="/kompanija/"]'):
        match = _PROFILE_PATH.match(a.attributes.get("href") or "")
        if not match or match.group(2) in companies:
            continue
        company_id = match.group(2)
        name = names.get(company_id) or match.group(1).replace("-", " ")
        companies[company_id] = DirectoryCompany(name=name, profile_url=BASE + match.group(0), external_id=company_id)
    return list(companies.values())


def parse_profile_website(html: str) -> str | None:
    """The company's own website from its HelloWorld profile, if listed."""
    for a in HTMLParser(html).css("div.break-all a.link[href]"):
        href = a.attributes.get("href") or ""
        if href.startswith(("http://", "https://")) and "helloworld.rs" not in href:
            return normalize_website(href)
    return None


def is_helloworld_profile(url: str | None) -> bool:
    return bool(url) and url.startswith(BASE + "/kompanija/")
