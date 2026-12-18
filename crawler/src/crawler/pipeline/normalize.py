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
Language = Literal["sr", "en"]

# The model names what the person does; code decides what counts as IT. A role family is more
# reliable than asking for an "is IT" boolean, which models answer too generously on IT job sites.
RoleFamily = Literal[
    "software_development", "qa_testing", "devops_infrastructure", "data_ml", "security",
    "embedded_hardware", "game_development", "product_project_analysis", "ux_ui_design",
    "technical_support_engineering",
    "customer_support", "marketing", "sales", "hr_recruiting", "office_administration",
    "finance_legal", "other_non_it",
]
IT_ROLE_FAMILIES: frozenset[str] = frozenset({
    "software_development", "qa_testing", "devops_infrastructure", "data_ml", "security",
    "embedded_hardware", "game_development", "product_project_analysis", "ux_ui_design",
    "technical_support_engineering",
})

ROLE_FAMILY_GUIDE = (
    "What the person actually does day to day. "
    "software_development: building software, including developers and administrators of business platforms "
    "(Salesforce, SAP/ERP, MES, CRM). qa_testing: testing and quality assurance. devops_infrastructure: DevOps, "
    "SRE, cloud, system, network and database administration, IT administrators. data_ml: data engineering, BI, "
    "analytics, machine learning. security: information security. embedded_hardware: embedded, firmware, "
    "electronics. game_development: everyone making games (programmers, game artists, designers, game math). "
    "product_project_analysis: managers, owners and analysts of software products or IT projects (product/"
    "project/program managers, product owners, business, systems and IT analysts). ux_ui_design: UX/UI and "
    "product design. technical_support_engineering: L2/L3 support that requires engineering skills (Linux, "
    "networks, databases). "
    "Not IT, even at a tech company or on an IT job site: customer_support (service desk, L1 support, customer "
    "service), marketing (including SEO, affiliate, content and web publishing), sales (also business "
    "development, account and client success management, sales operations and pre-sales consulting for "
    "non-software products), hr_recruiting, office_administration, finance_legal, other_non_it (manufacturing, "
    "production, mechanical, maintenance, purchasing and logistics roles, also when they use SAP or Excel, and "
    "general graduate programs without a technical track). Using business software does not make a role IT."
)
CATEGORY_GUIDE = (
    "frontend / backend / fullstack / mobile: software development by focus. "
    "devops_cloud: DevOps, SRE, cloud, system and network administration, database administration, IT infrastructure. "
    "data: data engineering, BI, analytics. ml_ai: machine learning, AI and LLM engineering. qa: testing and QA. "
    "security. embedded: embedded, firmware, hardware. game_dev: game development, including game math and design. "
    "product_project: product, project and program management, product owners, business/systems/IT analysts, "
    "scrum masters. design_ux: UX/UI design. other_tech: technical roles that fit nowhere else (e.g. ERP, MES or "
    "CRM specialists, technical support engineers), and any non-IT role."
)


class JobExtraction(BaseModel):
    # Generated first on purpose: describing the work before naming a family makes the classification steadier.
    daily_work: str = Field(
        description="One short English sentence: what this person mainly does all day, and the core skill it needs "
        "(e.g. 'writes backend services in Java', 'handles supplier quotes and orders in SAP')."
    )
    role_family: RoleFamily = Field(description=ROLE_FAMILY_GUIDE + " Decide from daily_work, not from the job title.")
    category: Category = Field(description=CATEGORY_GUIDE)
    seniority: Seniority
    technologies: list[str] = Field(
        description="Hard technical skills the role uses or requires: programming languages, frameworks, libraries, "
        "databases, cloud platforms, DevOps/testing/data tools and named products (e.g. 'SAP', 'Salesforce'), "
        "in canonical form (e.g. 'JavaScript', 'React', 'Node.js', 'PostgreSQL', 'AWS', 'Kubernetes'). "
        "Exclude generic words ('Cloud', 'APIs', 'ERP', 'CRM'), office software (Excel, Microsoft 365), "
        "soft skills, devices or perks from benefits, and anything from text that is not the posting. At most 15."
    )
    locations: list[str] = Field(
        description="Cities in Serbia listed as the place of work, in Serbian Latin script (e.g. 'Beograd', 'Novi Sad', 'Niš'). "
        "Empty if remote only or located outside Serbia."
    )
    available_in_serbia: bool = Field(
        description="True if someone living in Serbia can take the job: it is located in Serbia (a city or just "
        "'Serbia', also among other countries) or it is remote and open to candidates in Serbia. False if it is only "
        "in other countries."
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
    summary: str = Field(
        description="2-3 sentences in the output language: what the role is, what the work involves and what the "
        "company offers. In your own words; do not copy the posting."
    )
    requirements: list[str] = Field(description="Required qualifications, short items (up to 12 words), at most 10.")
    nice_to_have: list[str] = Field(description="Nice-to-have qualifications, short items, at most 6.")
    responsibilities: list[str] = Field(description="Main responsibilities, short items, at most 8.")
    benefits: list[str] = Field(description="Benefits, short items, at most 8.")

    @property
    def is_it_job(self) -> bool:
        return self.role_family in IT_ROLE_FAMILIES


SYSTEM_PROMPT = """You structure job postings from the Serbian market for an IT job platform.
Extract accurate data from the posting text according to the schema. Rules:
- Do not invent anything. If a value is missing, return null, an empty list or "unknown".
- The page text may contain parts that are not the posting (company reviews, the site's benefit badges, other recommended jobs, menus). Ignore them.
- Salary: only if explicitly stated in the posting. Do not assume gross/net unless stated.
- Seniority: intern (internship), junior (0-2 years), mid (2-5, also called medior), senior (5+), lead (tech lead, principal, head, architect, team manager).
- Write the summary and every list item in the output language named in the input. Serbian is always in Latin script, never Cyrillic."""

LANGUAGE_NAMES: dict[str, str] = {"sr": "Serbian (Latin script)", "en": "English"}

# Frequent function words; counting them is enough to tell Serbian from English postings.
_SR_WORDS = frozenset(
    ["i", "u", "je", "za", "sa", "na", "se", "da", "od", "će", "kao", "ili", "su", "iz", "rad", "rada", "iskustvo", "poznavanje", "znanje", "godina", "posao", "tim", "nudimo", "tražimo", "radno", "mesto"]
)
_EN_WORDS = frozenset(
    ["the", "and", "to", "of", "you", "we", "with", "for", "in", "our", "will", "are", "is", "be", "your", "an", "as", "on", "experience", "team", "work"]
)


def detect_language(text: str) -> Language:
    """Posting language by function-word counts (site boilerplate in Serbian is usually far shorter)."""
    words = re.findall(r"[a-zčćšžđ]+", text.lower())
    sr = sum(w in _SR_WORDS for w in words)
    en = sum(w in _EN_WORDS for w in words)
    return "sr" if sr > en else "en"


def build_input(title: str, company: str | None, meta: dict, content: str, language: Language) -> str:
    hints = [f"Output language: {LANGUAGE_NAMES[language]}"]
    if meta.get("inline"):
        hints.append("Note: this careers page lists several positions; describe only the one with the title above.")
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

    def extract(
        self, title: str, company: str | None, meta: dict, content: str, language: Language
    ) -> JobExtraction:
        response = self.client.responses.parse(
            model=self.model,
            instructions=SYSTEM_PROMPT,
            input=build_input(title, company, meta, content, language),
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
