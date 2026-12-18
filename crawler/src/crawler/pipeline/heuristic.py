"""Basic processing without AI (local development and UI testing without an OpenAI key only).

Produces no summary or embedding; guesses category and seniority from title keywords
(the keyword lists include Serbian terms because the postings are Serbian).
"""

from __future__ import annotations

import re

from crawler.pipeline.normalize import JobExtraction

CATEGORY_RULES: list[tuple[str, str]] = [
    (r"\b(qa|test|tester|quality)\b", "qa"),
    (r"\b(devops|sre|cloud|platform|infrastructure|sistem|system administrator|sysadmin)\b", "devops_cloud"),
    (r"\b(machine learning|ml|ai|llm|nlp|computer vision)\b", "ml_ai"),
    (r"\b(data|bi|analytics|databricks|etl)\b", "data"),
    (r"\b(security|bezbednost|soc|pentest)\b", "security"),
    (r"\b(android|ios|mobile|flutter|react native)\b", "mobile"),
    (r"\b(full ?stack)\b", "fullstack"),
    (r"\b(frontend|front-end|react|angular|vue|javascript|typescript)\b", "frontend"),
    (r"\b(backend|back-end|java|\.net|python|golang|go|node|php|spring|django|laravel|symfony|ruby|rails|scala|rust|elixir)\b", "backend"),
    (r"\b(embedded|firmware|fpga)\b", "embedded"),
    (r"\b(game|unity|unreal)\b", "game_dev"),
    (r"\b(ux|ui|designer|dizajner)\b", "design_ux"),
    (r"\b(product|project|scrum|owner|manager|menadzer)\b", "product_project"),
]
SENIORITY_RULES: list[tuple[str, str]] = [
    (r"\b(intern|internship|praksa|praktikant|student)\b", "intern"),
    (r"\b(junior|jr)\b", "junior"),
    (r"\b(medior|mid|intermediate)\b", "mid"),
    (r"\b(senior|sr)\b", "senior"),
    (r"\b(lead|principal|head|architect|staff)\b", "lead"),
]


def _first_match(rules: list[tuple[str, str]], text: str, default: str) -> str:
    for pattern, value in rules:
        if re.search(pattern, text):
            return value
    return default


def heuristic_extract(title: str, meta: dict) -> JobExtraction:
    lower = title.lower()
    location = (meta.get("location_text") or "").lower()
    work_mode = "remote" if "remote" in location else "hybrid" if "hibrid" in location or "hybrid" in location else "onsite" if location else "unknown"
    return JobExtraction(
        daily_work="",
        role_family="software_development",
        category=_first_match(CATEGORY_RULES, lower, "other_tech"),
        seniority=_first_match(SENIORITY_RULES, lower, "unknown"),
        technologies=meta.get("tags") or [],
        locations=meta.get("localities") or [],
        available_in_serbia=True,
        work_mode=work_mode,
        remote_abroad=False,
        salary_min=None, salary_max=None, salary_currency=None, salary_period=None, salary_type=None,
        summary="",
        requirements=[], nice_to_have=[], responsibilities=[], benefits=[],
    )
