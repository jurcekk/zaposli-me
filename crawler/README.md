# rezime crawler

Collects IT job postings and companies' careers pages, normalizes them with OpenAI and writes them to
the database. Setup and usage are in the [main README](../README.md).

```bash
uv run crawler --help
uv run crawler daily     # everything, once a day
uv run pytest            # tests against saved fixtures
```
