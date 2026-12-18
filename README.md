# rezime

IT jobs in Serbia + AI CV review. The app UI is in Serbian (Latin script) and English; all code, comments and docs are in English.

## Structure

```
apps/web/            Next.js 16 (App Router, Cache Components, TypeScript, Tailwind)
crawler/             Python 3.12 (uv): job fetching, AI normalization, database writes
supabase/            config.jsonc + SQL migrations (Postgres, pgvector, RLS, Storage)
```

## Running locally

Requirements: Node 24+, Docker (e.g. OrbStack), [uv](https://docs.astral.sh/uv/).

```bash
# 1) Database (local Supabase in Docker; applies the migrations)
npx supabase start

# 2) Crawler
cd crawler
cp .env.example .env            # set OPENAI_API_KEY (and JOOBLE_API_KEY if you have one)
uv run crawler crawl helloworld --max-pages 2   # fetch postings into raw_postings
uv run crawler process                          # AI normalization -> jobs
uv run crawler process --no-ai                  # without an OpenAI key (development only)
uv run crawler daily                            # all sources + processing + expiry (for cron)
uv run pytest                                   # tests against saved HTML/JSON fixtures

# 3) Web
cd apps/web
cp .env.example .env.local      # `npx supabase status` prints the local Supabase values
npm install
npm run dev                     # http://localhost:3000
```

Database types for the web app are generated from the local database:

```bash
npx supabase gen types typescript > apps/web/src/lib/database.types.ts
```

## Job sources

| Source | Method | Notes |
|---|---|---|
| HelloWorld.rs | HTML listing `?page=N` + posting page (JSON-LD) | allowed by robots.txt |
| Poslovi Infostud | HTML listing of the IT category | same posting database as HelloWorld (duplicates skipped by ID); non-IT titles filtered out |
| Joberty | public JSON API used by their own site | |
| Jooble | official REST API | needs an API key (pending) |
| LinkedIn | not fetched | only a search link + pasting a posting's text |

`process` exits with code 1 when OpenAI is unavailable (no credits, invalid key, outage); unprocessed postings stay queued for the next run.

### Cron on the server (VPS)

```cron
# Every day at 05:00 and 17:00 Belgrade time
CRON_TZ=Europe/Belgrade
0 5,17 * * * cd /opt/rezime/crawler && /usr/local/bin/uv run crawler daily >> /var/log/rezime-crawler.log 2>&1
```

The crawler respects robots.txt (including wildcards, via `protego`) and sends at most one request every 2–5 s per domain.
Users only see the AI summary and structured data, with a link to the original posting.
