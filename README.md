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
uv run crawler process --requeue --limit 1000   # process everything again after a prompt change
uv run playwright install chromium-headless-shell   # once: browser for careers pages
uv run crawler companies discover --pages 25    # ~300 companies from the HelloWorld directory
uv run crawler companies enrich --limit 50      # websites + careers pages (heuristics, then AI)
uv run crawler careers                          # read approved companies' careers pages
uv run crawler careers --company htec           # one company, any status (checking by hand)
uv run crawler daily                            # all sources + careers + enrich + processing + expiry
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

## Sign-in

Users sign in with OAuth only (Google for now); email sign-in is turned off in `supabase/config.jsonc`.
To use Google locally, set `"enabled": true` for it in `supabase/config.jsonc`, put
`SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` in `supabase/.env` and register the redirect URI
`http://127.0.0.1:54321/auth/v1/callback`.

For local development, the login page shows a **Dev sign-in** button (only when `NODE_ENV=development` and
Supabase runs on localhost; `/auth/dev-login` answers 404 everywhere else). It signs in as `dev@rezime.local`,
who is an admin.

### Admin

`/sr/admin` shows crawler runs and job counts; `/sr/admin/companies` is where companies are approved or
excluded, their website and careers page corrected, or new ones added (approved right away). Only approved
companies' careers pages are crawled. A careers URL entered by hand is never replaced by the crawler.

Grant admin rights in production (SQL editor):

```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where email = 'you@example.com');
```

## CV review

`/sr/cv` (signed in): the browser uploads a PDF or DOCX (also a LinkedIn profile PDF) straight to the private
`resumes` storage bucket, into the user's own folder; a Server Action then:

1. sniffs the real file type and extracts the text, page count, links and whether there is a photo
   (`src/lib/resume/extract.ts`); scanned PDFs without text are rejected;
2. parses the CV into structured data with the fast model (`src/lib/ai/resume.ts`), copying the CV's own words;
3. runs deterministic checks (`src/lib/resume/checks.ts`): length, contact, profile links, sections, dates,
   measurable results, JMBG (with control digit), birth date / marital status / nationality, photo;
4. reviews it with the smart model against the most requested technologies in active jobs of the same field;
   four categories score 1–5 (format & ATS, impact, skills vs. market, local conventions), the checks cap
   them (e.g. a JMBG caps local conventions at 1), and the overall score is their weighted average.

Suggestions quote the CV and never invent facts: numbers to add are left as `[placeholders]`.

The editor (`/sr/cv/<id>/edit`, or "create from scratch") edits the structured CV with a live preview and
three single-column, ATS-friendly templates (`src/lib/resume/document.ts`). Downloads come from
`/<locale>/cv/<id>/export?format=pdf|docx`: the PDF embeds Noto Sans (`src/assets/fonts`, SIL OFL) because
PDF's built-in fonts lack č, ć and đ; the DOCX uses Calibri. Section headings follow the CV's language.
Consent to CV processing is asked once and stored on the profile. Free accounts get 3 reviews a month
(`src/lib/usage.ts`); admins have no limit. Web unit tests: `npm test` in `apps/web`.

## Job matching and the email digest

"Jobs for you" (`/sr/matches`) and the match card on each job page score jobs against the user's primary CV:

1. The CV is embedded with the crawler's embedding model (`OPENAI_EMBEDDING_MODEL`; both sides must use the
   same one). `match_jobs` (pgvector, HNSW with iterative scans) returns the most similar active jobs,
   filtered by the user's cities (jobs without a city and remote jobs always pass).
2. Rules drop jobs more than one level away and jobs outside the settings (work mode, remote work abroad).
3. The fast model scores each remaining job 0-100 against the job's requirements and lists what matches,
   what's missing and tips. Scores are stored in `matches`; editing a CV clears its matches.

Each scored job counts toward the monthly `match` quota (`src/lib/usage.ts`). Settings live at `/sr/settings`.

The digest (`src/lib/matching/digest.ts`) and tracker reminders run from `GET /api/cron/digest` with
`Authorization: Bearer $CRON_SECRET`, once a day (`vercel.json`: 07:00 UTC). Daily digests go out every day,
weekly ones on Mondays. It scores jobs first seen since the last digest and emails up to 10 matches of 50%
or more. Every email has a signed unsubscribe link (`EMAIL_LINK_SECRET`) and a one-click
`List-Unsubscribe` header.

Email goes through Resend when `RESEND_API_KEY` is set (with `EMAIL_FROM` on a verified domain), otherwise
to the local Supabase Mailpit (`MAILPIT_URL`; open http://127.0.0.1:54324 to read it). To send one user's
digest now, ignoring the schedule:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/digest?user=<user id>&force=1"
```

## Applying: tailored CV, cover letter, ATS check

- **Tailored CV** (job page → "Prilagodi CV za ovaj oglas"): the larger model proposes a headline,
  summary, bullet rewrites and skills the job asks for (`src/lib/ai/tailor.ts`). `src/lib/tailor/changes.ts`
  checks every proposal: a rewrite that adds a technology or number the original CV doesn't contain is
  flagged and starts unaccepted, new skills always wait for confirmation, and claimed evidence must be a
  real quote. A version (`resume_versions`) stores the original CV and the changes; the tailored CV is the
  original plus the accepted changes, exported with `/<locale>/cv/<id>/export?version=<version id>`.
- **Cover letter** (job page): tone, length and language (the posting's by default), written from the
  tailored CV when there is one. Each paragraph can be edited or rewritten with an instruction; DOCX
  download at `/<locale>/letters/<id>/export`.
- **ATS check** (`/sr/ats`): pasted posting text or a link. Keywords count as found only when the CV has
  them literally (that's how ATS search works); experience in other words counts 40%. Links are read
  server-side with SSRF guards (`src/lib/ats/fetch-job.ts`: http(s) on default ports, internal addresses
  blocked for IP literals and at connect time after DNS, size and time limits, robots.txt respected);
  LinkedIn links are refused with a request to paste the text.

- **Application tracker** (`/sr/tracker`): a board with five statuses (drag a card or use its status menu).
  Jobs from our listings are added from the job page, linked to the CV and letter made for them; jobs from
  elsewhere are added by hand. Notes, applied date and a reminder date; reminders are emailed once on
  their day by the same daily cron as the digest (`src/lib/tracker/reminders.ts`).

- **Salary insights** (`/sr/salaries`, public): median and middle-half range per salary type (net/gross),
  filtered by field, level and city, plus a median table by field and level. Built from postings that
  state a salary in the last 12 months (expired ones too), via `salary_stats()` / `salary_overview()`:
  security-definer functions that return aggregates of at least 5 postings only.

- **Learning plan** (`/sr/learn`): for a target field and level, the field's most requested
  technologies (from our postings) are split into what the CV shows and what it lacks (code, not AI);
  the larger model turns that into steps sized to the hours per week, with resources named (linked to a
  web search, never invented URLs), and 3-5 portfolio projects. Steps can be ticked off.

- **AI assistant** (`/sr/assistant`): a chat that answers with the site's data through tools
  (`src/lib/assistant/tools.ts`): job search, job details, the CV, match scores, salaries, skills in demand,
  the tracker, and, only when asked, tailoring a CV or writing a letter (those use their monthly credits).
  `POST /api/assistant` streams NDJSON events; conversations are stored in `chat_threads`/`chat_messages`
  and sent to OpenAI with `store: false`. Free accounts get 20 messages a day.

- **Personal data** (ZZPL): Settings → "Tvoji podaci" downloads everything stored about the person as JSON
  (`/api/account/export`) and deletes the account (CV files first, then the auth user; every table cascades).
  `/privacy` and `/terms` are **drafts** (`src/lib/legal/content.ts`) to be reviewed by a lawyer; operator
  details come from the `LEGAL_*` env variables. `robots.txt` hides signed-in pages; `sitemap.xml` lists the
  public pages and every active posting.
- Dev sign-in (local only) accepts `email=<name>@rezime.local` for throwaway users, e.g. to test deletion.

Serbian text never assumes the person's gender (`SERBIAN_STYLE` in `src/lib/ai/client.ts`).

## Job sources

| Source | Method | Notes |
|---|---|---|
| HelloWorld.rs | HTML listing `?page=N` + posting page (JSON-LD) | allowed by robots.txt |
| Poslovi Infostud | HTML listing of the IT category | same posting database as HelloWorld (duplicates skipped by ID); non-IT titles filtered out |
| Joberty | public JSON API used by their own site | |
| Jooble | official REST API | needs an API key (pending) |
| Company careers pages | Playwright renders the page, AI lists the jobs | only approved companies; unchanged pages (same text hash) cost no AI call |
| LinkedIn | not fetched | only a search link + pasting a posting's text |

Every posting goes through the same AI normalization. It is dropped (and taken down if already published)
when the role is not an IT role or cannot be done from Serbia.

### Companies and careers pages

1. `companies discover` adds companies from the HelloWorld directory (most popular first) as *suggested*;
   companies also arrive from job postings.
2. `companies enrich` reads each company's website from its job-site profile, then finds the careers page:
   links on the homepage, then `/careers`, `/karijera`, `/jobs`, then an AI pick among the homepage links.
3. An admin approves companies in `/admin/companies`.
4. `careers` renders each approved careers page. If its text changed, the AI lists the open positions
   (only links that are on the page, never invented URLs), follows an "Open positions" link once when needed,
   and each job's own page goes into `raw_postings` with source `careers`.

`process` and `daily` exit with code 1 when OpenAI is unavailable (no credits, invalid key, outage); unprocessed postings stay queued for the next run.

### Cron on the server (VPS)

```cron
# Every day at 05:00 and 17:00 Belgrade time
CRON_TZ=Europe/Belgrade
0 5,17 * * * cd /opt/rezime/crawler && /usr/local/bin/uv run crawler daily >> /var/log/rezime-crawler.log 2>&1
```

The crawler respects robots.txt (including wildcards, via `protego`) and sends at most one request every 2–5 s per domain.
Users only see the AI summary and structured data, with a link to the original posting.
