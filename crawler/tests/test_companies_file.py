from pathlib import Path

from crawler.companies_file import clean_url, read_companies


def test_clean_url_takes_the_first_http_url():
    assert clean_url("https://jobs.a1.com/sr/ www.a1.rs") == "https://jobs.a1.com/sr/"
    assert clean_url("www.example.rs") is None
    assert clean_url("") is None
    assert clean_url(None) is None
    assert clean_url("ftp://x.rs") is None


def test_read_companies_needs_a_careers_page_to_approve(tmp_path: Path):
    path = tmp_path / "companies.csv"
    path.write_text(
        "name,slug,website,careers_url,status,source,source_url\n"
        "Firma A d.o.o.,firma-a-d-o-o,https://a.rs,https://a.rs/karijera,approved,helloworld,\n"
        "Firma B,,https://b.rs,,approved,helloworld,\n"
        ",,https://c.rs,,suggested,x,\n",
        encoding="utf-8",
    )
    rows = read_companies(path)
    assert [(r["name"], r["status"]) for r in rows] == [("Firma A d.o.o.", "approved"), ("Firma B", "suggested")]
    assert rows[0]["slug"] == "firma-a-d-o-o" and rows[0]["careers_url"] == "https://a.rs/karijera"
    assert rows[1]["slug"]  # derived from the name when the column is empty
