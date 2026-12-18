from crawler.pipeline.normalize import JobExtraction, normalize_cities, parse_date
from crawler.pipeline.process import job_fields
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
        is_it_job=True, category="data", seniority="mid", technologies=["Databricks", "Spark"],
        locations=["Novi Sad"], work_mode="hybrid", remote_abroad=False, salary_min=None,
        salary_max=None, salary_currency=None, salary_period=None, salary_type=None,
        language="en", summary="Data engineering na Databricks platformi.", requirements=["3+ godine"],
        nice_to_have=[], responsibilities=[], benefits=[],
    )
    raw = {
        "title": "Databricks Data Engineer", "company_name": "TIAC d.o.o.", "source": "helloworld",
        "meta": {"tags": ["Spark", "Python"], "localities": ["Novi Sad"], "date_posted": "2026-12-09",
                 "valid_through": "2026-12-25T00:00:00"},
    }
    fields = job_fields(raw, ex, company_id=None)
    assert fields["technologies"] == ["Databricks", "Spark", "Python"]
    assert fields["cities"] == ["Novi Sad"]
    assert fields["work_mode"] == "hybrid"
    assert fields["posted_at"].day == 9
    assert fields["fingerprint"] == "tiac|databricks data engineer"
