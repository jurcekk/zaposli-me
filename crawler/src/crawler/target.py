"""The desired position: which postings are worth sending to the AI.

The person sets it in the app (Settings: position, fields, level). Without that it comes from their
primary CV (headline, field, level), the same rule as the web app's lib/target.ts. A check of the posting's
title decides, without AI, whether the posting could fit; the AI normalization then decides for real.
Titles are often vague, so the check lets through what *could* fit rather than only sure matches.
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field

import psycopg

from crawler.pipeline.heuristic import CATEGORY_RULES, SENIORITY_RULES
from crawler.text import strip_accents

LEVELS = ("intern", "junior", "mid", "senior", "lead")
CATEGORIES = frozenset(
    {"frontend", "backend", "fullstack", "mobile", "devops_cloud", "data", "ml_ai", "qa", "security",
     "embedded", "game_dev", "product_project", "design_ux"}
)
# Fields close enough that a posting in one is worth a look for the other
NEARBY = {
    "backend": {"fullstack"},
    "frontend": {"fullstack"},
    "fullstack": {"backend", "frontend"},
    "data": {"ml_ai"},
    "ml_ai": {"data"},
}
DEV_CATEGORIES = frozenset({"backend", "frontend", "fullstack", "mobile", "embedded", "game_dev"})
# "Software Engineer", "Programer", "Inženjer za razvoj softvera": a developer role of any field
GENERIC_DEV = re.compile(r"\b(software|developer|programer|programmer|engineer|inzenjer|razvoj\w*|softver\w*|coder)\b")
# Words in a position's name that say nothing about which postings fit it
STOPWORDS = frozenset(
    {"developer", "developers", "engineer", "inzenjer", "programer", "programmer", "software", "softver", "softvera",
     "razvoj", "za", "i", "and", "or", "of", "the", "in", "na", "sa", "sr", "jr", "medior", "specialist",
     "specijalista", "expert", "ekspert", "position", "pozicija", "posao", "job", "rad", "remote", "team", "tim",
     *LEVELS}
)


def normalize(text: str) -> str:
    return strip_accents(text.lower())


def has_word(word: str, text: str) -> bool:
    return re.search(rf"(?<![a-z0-9]){re.escape(word)}(?![a-z0-9])", text) is not None


def title_categories(text: str) -> set[str]:
    return {category for pattern, category in CATEGORY_RULES if re.search(pattern, text)}


def title_level(text: str) -> str | None:
    for pattern, level in SENIORITY_RULES:
        if re.search(pattern, text):
            return level
    return None


def seniority_fits(wanted: str, posting: str) -> bool:
    """One level up or down, and anything from senior up for senior people (as matching in the app)."""
    a, b = LEVELS.index(wanted), LEVELS.index(posting)
    return abs(a - b) <= 1 or (a >= 3 and b >= 3)


def role_words(role: str | None) -> tuple[str, ...]:
    """The telling words of a position's name: "Java backend developer" -> ("java", "backend")."""
    tokens = (token.strip(".") for token in re.findall(r"[a-z0-9+#.]+", normalize(role or "")))
    return tuple(dict.fromkeys(t for t in tokens if (len(t) >= 2 or t in {"c", "r"}) and t not in STOPWORDS))


@dataclass(frozen=True)
class Target:
    role: str | None
    categories: frozenset[str]
    seniority: str | None
    words: tuple[str, ...] = field(init=False)
    fields: frozenset[str] = field(init=False)

    def __post_init__(self) -> None:
        object.__setattr__(self, "words", role_words(self.role))
        wanted = set(self.categories) or title_categories(normalize(self.role or ""))
        object.__setattr__(self, "fields", frozenset(wanted | {n for c in wanted for n in NEARBY.get(c, ())}))

    @property
    def key(self) -> str:
        """Changes whenever the position does (stored with careers page hashes)."""
        raw = f"{self.role or ''}|{','.join(sorted(self.categories))}|{self.seniority or ''}"
        return hashlib.sha256(raw.encode()).hexdigest()[:16]

    def describe(self) -> str:
        return " · ".join(filter(None, [self.role, ", ".join(sorted(self.categories)), self.seniority]))

    def fits(self, title: str) -> bool:
        text = normalize(title)
        level = title_level(text)
        if self.seniority and level and not seniority_fits(self.seniority, level):
            return False
        if any(has_word(word, text) for word in self.words):
            return True
        found = title_categories(text)
        if found & self.fields:
            return True
        # A title naming no field ("Software Engineer") fits any developer position
        return not found and bool(self.fields & DEV_CATEGORIES) and GENERIC_DEV.search(text) is not None


def make_target(role: str | None, categories: list[str] | None, seniority: str | None) -> Target | None:
    role = (role or "").strip() or None
    cats = frozenset(c for c in categories or [] if c in CATEGORIES)
    level = seniority if seniority in LEVELS else None
    if not role and not cats:
        return None
    return Target(role, cats, level)


def load_target(conn: psycopg.Connection) -> Target | None:
    """The local user's desired position: from Settings, else from their primary CV."""
    row = conn.execute(
        """select p.target_role, p.target_categories::text[] as target_categories, p.target_seniority::text as target_seniority,
                  r.role_category::text as cv_category, r.seniority::text as cv_seniority,
                  coalesce(nullif(trim(r.data -> 'basics' ->> 'headline'), ''), r.data -> 'experience' -> 0 ->> 'title') as cv_role
           from profiles p
           left join lateral (
             select role_category, seniority, data from resumes where user_id = p.id
             order by is_primary desc, created_at desc limit 1
           ) r on true
           order by p.created_at limit 1"""
    ).fetchone()
    if row is None:
        return None
    seniority = row["target_seniority"] or row["cv_seniority"]
    own = make_target(row["target_role"], row["target_categories"], seniority)
    if own is not None:
        return own
    cv_categories = [row["cv_category"]] if row["cv_category"] else []
    return make_target(row["cv_role"], cv_categories, seniority)
