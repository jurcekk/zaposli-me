from crawler.config import load_settings


def test_reads_with_gpt6_luna_unless_another_model_is_set(monkeypatch):
    monkeypatch.delenv("OPENAI_MODEL_FAST", raising=False)
    assert load_settings().model_fast == "gpt-6-luna"

    monkeypatch.setenv("OPENAI_MODEL_FAST", "")
    assert load_settings().model_fast == "gpt-6-luna"

    monkeypatch.setenv("OPENAI_MODEL_FAST", "gpt-6-sol")
    assert load_settings().model_fast == "gpt-6-sol"
