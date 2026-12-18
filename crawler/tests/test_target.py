from crawler.target import Target, make_target, role_words


def target(role=None, categories=(), seniority=None) -> Target:
    result = make_target(role, list(categories), seniority)
    assert result is not None
    return result


def test_role_words_keep_technologies_and_drop_filler():
    assert role_words("Senior Java Backend Developer") == ("java", "backend")
    assert role_words("C# / .NET inženjer") == ("c#", "net")
    assert role_words("Node.js developer") == ("node.js",)


def test_fits_by_word_field_and_generic_developer_titles():
    java = target("Java backend developer")
    assert java.fits("Java Developer")
    assert java.fits("Back-end Engineer (Spring)")
    assert java.fits("Software Engineer")
    assert java.fits("Fullstack developer (React + Java)")
    assert not java.fits("JavaScript Developer")
    assert not java.fits("QA Tester")
    assert not java.fits("Data Analyst")


def test_fields_without_a_role():
    data = target(categories=["data"])
    assert data.fits("Senior Data Engineer")
    assert data.fits("Machine Learning Engineer")  # nearby field
    assert not data.fits("Software Engineer")  # generic developer titles only fit developer fields
    assert not data.fits("Frontend Developer")


def test_level_too_far_away_is_skipped():
    mid = target("Frontend developer", seniority="mid")
    assert mid.fits("Senior Frontend Developer")
    assert mid.fits("Junior React developer")
    assert not mid.fits("Frontend Intern")
    assert not mid.fits("Lead Frontend Engineer")
    assert mid.fits("Frontend Developer")  # no level in the title


def test_no_position_means_no_target():
    assert make_target("  ", [], "mid") is None
    assert make_target(None, ["other_tech"], None) is None


def test_key_changes_with_the_position():
    assert target("Java developer").key != target("Java developer", seniority="senior").key
    assert target("Java developer").key == target("Java developer").key
