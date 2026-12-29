# zaposli-me crawler

Collects IT job postings and companies' careers pages, normalizes the ones that fit the desired position
with OpenAI and writes them to the database. The app's "Preuzmi oglase" (Fetch jobs) button runs it; setup
and usage are in the [main README](../README.md).

```bash
uv run crawler --help
uv run crawler run                                  # what the button runs, for the sources chosen in the app
uv run crawler run --sources helloworld infostud    # only these (also: joberty, jooble, careers)
uv run crawler run --all                            # every IT posting, whatever the desired position
uv run pytest                                       # tests against saved fixtures
```
