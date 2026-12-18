# rezime

**Get your CV scored by AI, then find IT jobs in Serbia that fit it.** Free and open source: it runs on
your own computer and uses your own OpenAI API key. Nothing is hosted, there are no accounts, and your CV
stays in a database on your machine.

The app is in Serbian (Latin script) and English, and works with CVs in both languages.

## How it works

1. **Upload your CV** (PDF or DOCX, a LinkedIn profile PDF works too) and get a **score from 1 to 5** in
   four areas: format and ATS, results and wording, skills vs. what Serbian postings ask for, and local
   conventions (photo, JMBG, birth date…), with concrete before/after suggestions.
2. **Say what you're looking for**, e.g. "Java backend developer", medior. Without it, the position and
   level are taken from your CV.
3. **Fetch jobs** with one button. A crawler on your computer reads HelloWorld.rs, Poslovi Infostud,
   Joberty and the careers pages of 200+ IT companies in Serbia (the list ships with the project).
   Postings whose title doesn't fit your position are skipped before any AI call, so you only pay for
   the ones that could interest you. Each remaining posting gets a short summary, technologies, level,
   city, work mode and salary when stated, with a link to the original.
4. **Jobs for you**: postings scored 0–100 against your CV, with what matches, what's missing and tips.
   Without a CV, jobs are ranked by the position you entered.

Also included:

- **CV editor** with three ATS-friendly templates, PDF and DOCX download (Serbian characters included).
- **A CV tailored to a posting**: the AI proposes changes and you accept or reject each one. It never adds
  skills or experience your CV doesn't show: those are flagged and wait for your confirmation.
- **Cover letters**: tone, length and language; rewrite any paragraph; DOCX download.
- **ATS check** for any posting: paste its text (e.g. from LinkedIn) or a link.
- **Application tracker**: a board from "saved" to "offer", with notes and reminder dates.

## Requirements

- macOS, Linux, or Windows with [WSL2](https://learn.microsoft.com/windows/wsl/install)
- [Node.js](https://nodejs.org) 20 or newer
- [Docker Desktop](https://www.docker.com/products/docker-desktop) (or OrbStack / Colima), running. The
  database (Supabase) runs in Docker; the first start downloads about 5 GB.
- [uv](https://docs.astral.sh/uv/getting-started/installation/), the Python package manager the crawler
  runs with (it installs Python 3.12 by itself)
- An [OpenAI API key](https://platform.openai.com/api-keys) with some credit. This is separate from a
  ChatGPT subscription.

## Quick start

```bash
git clone https://github.com/jurcekk/zaposli-me.git
cd zaposli-me
npm run setup     # checks the requirements, starts the database, asks for your OpenAI key, installs everything
npm run dev       # starts the app
```

Open http://localhost:3000. The start page walks you through the steps: upload your CV, check the
position, then **Preuzmi oglase** (Fetch jobs). The first fetch takes 10–30 minutes because the crawler
pauses a few seconds between requests to the same site; you can keep using the app meanwhile.

There is no sign-in: the app only listens on your own computer (127.0.0.1), so nobody else on your
network can open it.

`npm run setup` is safe to run again (for example after `git pull`): it keeps your key and data and
applies new database migrations.

## Everyday use

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app at http://localhost:3000 |
| `npm run build` then `npm start` | The same, faster (an optimized build; rebuild after updates) |
| `npm run crawl` | Fetches jobs from the terminal, same as the button in the app |
| `npm run db:stop` / `npm run db:start` | Stops or starts the database (your data is kept) |
| `npm test` | Runs the web and crawler tests |

To process every IT posting regardless of your position (costs more): `cd crawler && uv run crawler run --all`.

## What it costs

The app is free; the AI calls are billed to your OpenAI account. Every text task uses **GPT-6 Luna**
(`gpt-6-luna`), OpenAI's cheapest model ($0.10 per million input tokens, $0.50 per million output tokens
at the time of writing), which reads and reviews documents well. Settings shows how many AI calls you made
this month, and you can set a monthly spending limit at
[platform.openai.com](https://platform.openai.com/settings/organization/limits).

| What | Model (env variable) | When |
|---|---|---|
| Reading postings that fit your position | `OPENAI_MODEL_FAST` | Once per new posting |
| Listing the jobs on a careers page | `OPENAI_MODEL_FAST` | Only when the page changed, or after you change your position |
| Reading your CV, matching jobs to it, ATS check, paragraph rewrites | `OPENAI_MODEL_FAST` | When you ask |
| CV review, tailored CV, cover letter | `OPENAI_MODEL_SMART` | When you ask |
| Search vectors for jobs, your CV and your position | `OPENAI_EMBEDDING_MODEL` (`text-embedding-3-small`) | Once per posting, per CV and per position change |

Both `OPENAI_MODEL_*` variables are `gpt-6-luna` by default. If you'd rather have a larger model write
your CV review, tailored CVs and letters, set `OPENAI_MODEL_SMART` in `apps/web/.env.local` (it costs
more).

## Your data

- Everything is stored in the local Supabase database and storage, in Docker on your computer.
- Sent to OpenAI through your key: your CV's text, the postings being compared, and what you write in the
  letter editor. See [OpenAI's API data policy](https://openai.com/enterprise-privacy/).
- The crawler respects each site's robots.txt, waits 2–5 s between requests to the same site, and names
  itself in the User-Agent with a link to this project. It stores a summary and a link to each original
  posting, not a copy of it.

## Configuration

`npm run setup` writes `apps/web/.env.local` (git-ignored). The crawler reads the same file.

| Variable | |
|---|---|
| `OPENAI_API_KEY` | Your OpenAI key (required for the AI features) |
| `OPENAI_MODEL_SMART`, `OPENAI_MODEL_FAST`, `OPENAI_EMBEDDING_MODEL` | Models (GPT-6 Luna by default), see [What it costs](#what-it-costs) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | Local database, from `npx supabase status -o env` |

Optional crawler-only settings go in `crawler/.env` (see `crawler/.env.example`): a
[Jooble API key](https://jooble.org/api/about) adds Jooble as a source.

## Job sources and companies

| Source | How |
|---|---|
| HelloWorld.rs | Listing pages and the posting's structured data (allowed by robots.txt) |
| Poslovi Infostud | IT category listing (same posting database as HelloWorld; duplicates skipped) |
| Joberty | The public JSON API their own site uses |
| Jooble | Official API, needs a key |
| Company careers pages | A headless browser renders the page and the AI lists the open positions (only links that are on the page) |
| LinkedIn | Not crawled. Search there and paste a posting into the ATS check |

The company list is `crawler/data/companies.csv`; setup imports it, with every company that has a careers
page approved. **Fetch jobs → Firme** (`/sr/crawler/companies`) lets you approve or exclude companies, fix
a careers URL, or add one (without a careers URL, the next fetch looks for it on the company's website).
To find more companies:

```bash
cd crawler
uv run crawler companies discover --pages 25   # companies from the HelloWorld directory
uv run crawler companies enrich --limit 50     # find their websites and careers pages
uv run crawler companies export                # write the list back to data/companies.csv
```

Postings that aren't IT roles, or can't be done from Serbia, are dropped by the AI. A posting disappears
when its source no longer lists it.

## Troubleshooting

- **"Docker isn't running"** or the start page says the database isn't available: start Docker Desktop,
  then `npm run db:start`.
- **Ports in use**: the database uses 54321–54322 and the app 3000. Stop what's using them, or run
  `npm run dev -- --port 3001`.
- **Yellow "OpenAI ključ" banner, or AI actions say the key is missing or invalid**: put a valid key in
  `apps/web/.env.local`, check your credit on platform.openai.com, and restart the app.
- **"uv nije pronađen"** when fetching jobs: install uv, then restart the app from a new terminal so it
  sees uv on the `PATH`.
- **Careers pages fail with a browser error**: `cd crawler && uv run playwright install chromium`.
- **A fetch was interrupted** (app or computer shut down): start it again; what was already fetched is
  kept, and postings that weren't processed yet wait in the queue.

## Development

```
apps/web/     Next.js 16 (App Router, Cache Components, TypeScript, Tailwind)
crawler/      Python 3.12 (uv): sources, careers pages, AI normalization, database writes
supabase/     config.jsonc and SQL migrations (Postgres, pgvector, row-level security, storage)
scripts/      setup.sh
```

- Code, comments and docs are in English; the app's UI text is in `apps/web/src/i18n/dictionaries`.
- Database types: `npx supabase gen types typescript --local > apps/web/src/lib/database.types.ts`.
- New migration: add a file to `supabase/migrations`, then `npm run db:migrate`.
- Tests: `npm test` (web: Vitest; crawler: pytest against saved HTML/JSON fixtures).
- Crawler commands: `cd crawler && uv run crawler --help`.

How the main parts work:

- **One local user** (`src/lib/local-user.ts`): the proxy signs every browser in as `me@rezime.local`,
  created on first use, so Supabase row-level security and storage policies work without a sign-in page.
  It only does this against a Supabase on the same machine.
- **Desired position** (`src/lib/target.ts`, `crawler/src/crawler/target.py`): set in Settings, else taken
  from the primary CV. The crawler checks each posting's title against it (the position's words, its
  field and nearby fields, its level ±1) before fetching details or calling the AI.
- **Fetch jobs** (`src/lib/crawler.ts`): the app starts `uv run crawler run` as a background process; the
  crawler reports its step in `crawl_runs`, and its output goes to `crawler/logs/last-run.log`.
- **CV review** (`src/lib/resume/`, `src/lib/ai/resume.ts`): the text, page count, links and photo are
  read from the file; the model structures the CV using its own words; deterministic checks
  (length, contact, dates, measurable results, JMBG with its control digit, photo…) cap the AI's scores;
  suggestions quote the CV and leave numbers to add as `[placeholders]`.
- **Matching** (`src/lib/matching/`): the CV (plus the desired position) is embedded; `match_jobs`
  (pgvector) picks similar active postings filtered by your cities; rules drop postings more than one
  level away or outside your settings; the model scores the rest.
- **Tailoring** (`src/lib/tailor/changes.ts`): every proposed change is checked in code: a rewrite that
  introduces a technology or number not in the original CV is flagged and starts unaccepted; new skills
  always need your confirmation.
- **ATS check links** (`src/lib/ats/fetch-job.ts`): fetched server-side with SSRF guards (http(s) on
  default ports, private addresses blocked before and after DNS, size and time limits, robots.txt).
- Serbian text addressed to the person never assumes their gender (`SERBIAN_STYLE` in
  `src/lib/ai/client.ts`).

## Responsible use

rezime is meant for your own job search. Postings belong to their publishers: always check and apply on
the original. AI output can be wrong; you decide what goes into your CV and letters. Don't point the
crawler at sites whose terms forbid it, and keep its request rate as it is.

## License

[MIT](LICENSE). The bundled Noto Sans fonts are under the SIL Open Font License
(`apps/web/src/assets/fonts/OFL.txt`).
