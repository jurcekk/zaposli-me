from crawler.pipeline.normalize import (
    JobExtraction,
    detect_language,
    normalize_cities,
    parse_date,
)
from crawler.pipeline.process import job_fields, merge_technologies
from crawler.text import fingerprint, normalize_company, slugify


def test_normalize_cities():
    assert normalize_cities(["Beograd/Novi Sad | Hibrid"]) == ["Beograd", "Novi Sad"]
    assert normalize_cities(["Work from home or office in Niš, Kragujevac or Belgrade"]) == [
        "Niš", "Kragujevac", "Beograd",
    ]
    assert normalize_cities(["Remote"]) == []


def test_company_fingerprint_ignores_legal_suffix():
    assert normalize_company("TIAC d.o.o.") == normalize_company("TIAC DOO Novi Sad") == "tiac"
    assert fingerprint("Erste Bank a.d.", "Senior IT Analyst (m/ž)") == fingerprint(
        "Erste Bank", "Senior IT Analyst"
    )


def test_slugify_serbian():
    assert slugify("Senior Razvojni Inženjer — Đurđevak d.o.o.") == "senior-razvojni-inzenjer-djurdjevak-d-o-o"


def test_parse_date_formats():
    assert parse_date("2026-12-09").day == 9
    assert parse_date("2026-12-25T00:00:00").month == 12
    assert parse_date("24.12.2026.").year == 2026
    assert parse_date("not a date") is None


def test_job_fields_merges_source_tags_and_cities():
    ex = JobExtraction(
        daily_work="builds data pipelines", role_family="data_ml", category="data", seniority="mid", technologies=["Databricks", "Spark"],
        locations=["Novi Sad"], available_in_serbia=True, work_mode="hybrid", remote_abroad=False, salary_min=None,
        salary_max=None, salary_currency=None, salary_period=None, salary_type=None,
        summary="Data engineering on the Databricks platform.", requirements=["3+ years"],
        nice_to_have=[], responsibilities=[], benefits=[],
    )
    raw = {
        "title": "Databricks Data Engineer", "company_name": "TIAC d.o.o.", "source": "helloworld",
        "meta": {"tags": ["Spark", "Python"], "localities": ["Novi Sad"], "date_posted": "2026-12-09",
                 "valid_through": "2026-12-25T00:00:00"},
    }
    fields = job_fields(raw, ex, company_id=None, language="en")
    assert fields["technologies"] == ["Databricks", "Spark", "Python"]
    assert fields["cities"] == ["Novi Sad"]
    assert fields["work_mode"] == "hybrid"
    assert fields["posted_at"].day == 9
    assert fields["fingerprint"] == "tiac|databricks data engineer"
    assert fields["language"] == "en"


def test_detect_language_ignores_short_serbian_boilerplate():
    english = (
        "We are looking for a Senior Data Engineer to join our team. You will work with Spark and "
        "Databricks and be responsible for the data platform. Experience with Python is a must.\n"
    ) * 3
    badges = "Dodatni slobodni dani\nPrivatno zdravstveno osiguranje\nDobra atmosfera i moguce je napredovati."
    assert detect_language(english + badges) == "en"
    serbian = "Tražimo iskusnog programera za rad u timu. Poznavanje Jave i iskustvo od 3 godine su obavezni."
    assert detect_language(serbian) == "sr"


def test_role_family_decides_it():
    base = {
        "daily_work": "",
        "category": "other_tech",
        "seniority": "unknown",
        "technologies": [],
        "locations": [],
        "available_in_serbia": True,
        "work_mode": "unknown",
        "remote_abroad": False,
        "salary_min": None,
        "salary_max": None,
        "salary_currency": None,
        "salary_period": None,
        "salary_type": None,
        "summary": "",
        "requirements": [],
        "nice_to_have": [],
        "responsibilities": [],
        "benefits": [],
    }
    assert JobExtraction(role_family="devops_infrastructure", **base).is_it_job
    assert JobExtraction(role_family="technical_support_engineering", **base).is_it_job
    assert not JobExtraction(role_family="marketing", **base).is_it_job
    assert not JobExtraction(role_family="customer_support", **base).is_it_job


def test_merge_technologies_dedupes_and_drops_generic_tags():
    assert merge_technologies(["Cisco", "VLAN", "Segment Routing"], ["CISCO", "VLANs", "Segment routing", "Cloud", "ERP", "BGP"]) == [
        "Cisco", "VLAN", "Segment Routing", "BGP",
    ]
