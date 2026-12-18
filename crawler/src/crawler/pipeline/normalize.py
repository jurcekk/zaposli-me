"""AI normalization of postings: IT or not, role, seniority, technologies, city, salary, summary."""

from __future__ import annotations

import logging
import re
from datetime import datetime
from typing import Literal

from openai import OpenAI
from pydantic import BaseModel, Field

from crawler.config import settings
from crawler.text import strip_accents

log = logging.getLogger(__name__)

MAX_INPUT_CHARS = 12_000

Category = Literal[
    "frontend", "backend", "fullstack", "mobile", "devops_cloud", "data", "ml_ai",
    "qa", "security", "embedded", "game_dev", "product_project", "design_ux", "other_tech",
]
Seniority = Literal["intern", "junior", "mid", "senior", "lead", "unknown"]


class JobExtraction(BaseModel):
    is_it_job: bool = Field(
        description="True for technical IT roles: development, QA, DevOps/cloud, data/ML, security, "
        "embedded, game dev, IT product/project management, UX/UI design, IT analyst, system admin. "
        "False for sales, HR, marketing, finance, helpdesk/customer support and non-IT jobs."
    )
    category: Category
    seniority: Seniority
    technologies: list[str] = Field(
        description="Specific technologies, languages, tools and platforms from the posting, in canonical form "
        "(e.g. 'JavaScript', 'React', 'Node.js', 'PostgreSQL', 'AWS', 'Kubernetes'). At most 20."
    )
    locations: list[str] = Field(
        description="Cities in Serbia listed as the place of work, in Serbian Latin script (e.g. 'Beograd', 'Novi Sad', 'Niš'). "
        "Empty if remote only or located outside Serbia."
    )
    work_mode: Literal["onsite", "hybrid", "remote", "unknown"]
    remote_abroad: bool = Field(
        description="True if it is remote work for a foreign company without an office in Serbia, open to candidates from Serbia."
    )
    salary_min: int | None
    salary_max: int | None
    salary_currency: Literal["RSD", "EUR", "USD"] | None
    salary_period: Literal["month", "year", "hour"] | None
    salary_type: Literal["gross", "net"] | None
    language: Literal["sr", "en"] = Field(description="Language the posting is written in.")
    summary: str = Field(
        description="2-3 sentences in the posting's language: what the role is, what the work involves and what the company offers. "
        "In your own words; do not copy the posting."
    )
    requirements: list[str] = Field(description="Required qualifications, short items (up to 12 words), at most 10.")
    nice_to_have: list[str] = Field(description="Nice-to-have qualifications, short items, at most 6.")
    responsibilities: list[str] = Field(description="Main responsibilities, short items, at most 8.")
    benefits: list[str] = Field(description="Benefits, short items, at most 8.")


SYSTEM_PROMPT = """You structure job postings from the Serbian market for an IT job platform.
Extract accurate data from the posting text according to the schema. Rules:
- Do not invent anything. If a value is missing, return null, an empty list or "unknown".
- The page text may contain parts that are not the posting (company reviews, other recommended jobs, menus). Ignore them.
- Salary: only if explicitly stated in the posting. Do not assume gross/net unless stated.
- Seniority: intern (internship), junior (0-2 years), mid (2-5, also called medior), senior (5+), lead (tech lead, principal, head, architect, team manager).
- Write the summary and list items in the posting's language (sr = Serbian in Latin script, en = English)."""


def build_input(title: str, company: str | None, meta: dict, content: str) -> str:
    hints = []
    if meta.get("location_text"):
        hints.append(f"Location (listing): {meta['location_text']}")
    if meta.get("localities"):
        hints.append(f"Location (structured): {', '.join(meta['localities'])}")
    if meta.get("tags"):
        hints.append(f"Source tags: {', '.join(meta['tags'])}")
    if meta.get("salary_text"):
        hints.append(f"Salary (source): {meta['salary_text']}")
    body = content[:MAX_INPUT_CHARS]
    return f"Title: {title}\nCompany: {company or 'unknown'}\n" + "\n".join(hints) + f"\n\nPosting text:\n{body}"


class Normalizer:
    def __init__(self, client: OpenAI | None = None, model: str | None = None):
        if client is None and not settings.openai_api_key:
            raise RuntimeError("OPENAI_API_KEY is not set (see crawler/.env)")
        self.client = client or OpenAI(api_key=settings.openai_api_key)
        self.model = model or settings.model_fast

    def extract(self, title: str, company: str | None, meta: dict, content: str) -> JobExtraction:
        response = self.client.responses.parse(
            model=self.model,
            instructions=SYSTEM_PROMPT,
            input=build_input(title, company, meta, content),
            text_format=JobExtraction,
        )
        parsed = response.output_parsed
        if parsed is None:
            raise RuntimeError("The model returned no structured output")
        return parsed

    def embed(self, text: str) -> list[float]:
        resp = self.client.embeddings.create(model=settings.embedding_model, input=text[:8000])
        return resp.data[0].embedding


# -- city normalization --------------------------------------------------------
CITY_ALIASES = {
    "beograd": "Beograd", "belgrade": "Beograd", "novi beograd": "Beograd", "zemun": "Beograd",
    "novi sad": "Novi Sad", "nis": "Niš", "kragujevac": "Kragujevac", "subotica": "Subotica",
    "cacak": "Čačak", "kraljevo": "Kraljevo", "zrenjanin": "Zrenjanin", "pancevo": "Pančevo",
    "smederevo": "Smederevo", "leskovac": "Leskovac", "valjevo": "Valjevo", "uzice": "Užice",
    "sabac": "Šabac", "sombor": "Sombor", "vranje": "Vranje", "novi pazar": "Novi Pazar",
    "krusevac": "Kruševac", "sremska mitrovica": "Sremska Mitrovica", "zajecar": "Zaječar",
    "pirot": "Pirot", "kikinda": "Kikinda", "jagodina": "Jagodina", "indjija": "Inđija",
    "vrsac": "Vršac", "pozarevac": "Požarevac", "loznica": "Loznica", "bor": "Bor",
}


_CITY_RE = re.compile(
    r"\b(" + "|".join(sorted((re.escape(k) for k in CITY_ALIASES), key=len, reverse=True)) + r")\b"
)


def normalize_cities(values: list[str]) -> list[str]:
    """Cities in order of appearance; also matches English names and text without diacritics."""
    out: list[str] = []
    for value in values:
        text = re.sub(r"[^a-z]+", " ", strip_accents(value.lower()))
        for match in _CITY_RE.finditer(text):
            city = CITY_ALIASES[match.group(1)]
            if city not in out:
                out.append(city)
    return out


def parse_date(value: str | None) -> datetime | None:
    if not value:
        return None
    value = value.strip()
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        pass
    for fmt in ("%d.%m.%Y.", "%d.%m.%Y"):
        try:
            return datetime.strptime(value, fmt)
        except ValueError:
            continue
    return None


def embedding_text(title: str, company: str, ex: JobExtraction) -> str:
    return "\n".join(
        [
            f"{title} — {company}",
            f"Category: {ex.category}; seniority: {ex.seniority}",
            "Technologies: " + ", ".join(ex.technologies),
            ex.summary,
            "Requirements: " + "; ".join(ex.requirements),
            "Nice to have: " + "; ".join(ex.nice_to_have),
            "Responsibilities: " + "; ".join(ex.responsibilities),
        ]
    )
