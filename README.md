# rezime

**Get your CV scored by AI, then find IT jobs in Serbia that fit it.**

rezime is a free, open-source app that runs entirely on your own computer:

- **Your key, your bill.** Every AI feature uses your own OpenAI API key, with GPT-6 Luna, OpenAI's
  cheapest model, by default.
- **Your data stays with you.** Your CV, scores and applications live in a database on your machine.
  Nothing is hosted, and there are no accounts or sign-in.
- **Built for the Serbian IT market.** Postings come from HelloWorld.rs, Poslovi Infostud, Joberty and the
  careers pages of hundreds of IT companies in Serbia. The app is in Serbian (Latin script) and English
  and reads CVs in both languages.

## Contents

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [First run](#first-run)
- [Everyday use](#everyday-use)
- [What it costs](#what-it-costs)
- [Your data](#your-data)
- [Configuration](#configuration)
- [Job sources and companies](#job-sources-and-companies)
- [Troubleshooting](#troubleshooting)
- [Updating, stopping and removing](#updating-stopping-and-removing)
- [Development](#development)
- [Responsible use](#responsible-use)
- [License](#license)

## Features

**CV review, 1 to 5.** Upload a PDF or DOCX (a LinkedIn profile saved as PDF works too). You get an
overall score from 1 to 5 and a score in four areas:

- Format and ATS
- Results and wording
- Skills compared with what Serbian postings ask for
- Local conventions (photo, JMBG, date of birth…)

Suggestions are ordered by impact, each with a before/after rewrite that uses your own words. Numbers
only you know are left as `[placeholders]`.

**Desired position.** Tell the app what you're looking for, e.g. "Java backend developer", medior. If
you don't, it takes the position and level from your CV.

**Fetch jobs.** One button starts a crawler on your computer:

1. It reads the job sites and the companies' careers pages.
2. Postings whose title doesn't fit your position are skipped before any AI call, so you only pay for
   postings that could interest you.
3. For each remaining posting, the AI reads its technologies, level, city, work mode and salary (when
   stated). The posting's own text is kept as it was published, headings and lists included.

You can follow its progress and log in the app, and stop it at any time.

**Jobs for you.** Postings close to your CV are scored from 0 to 100, with what matches, what's missing
and how to close the gap. Without a CV, jobs are ranked by the position you entered.

**All jobs.** Browse every fetched posting by search, city, work mode, level and field, including remote
jobs at foreign companies open to people in Serbia. A job's page shows the whole posting as the employer
published it, with a link to the original. The AI tools for that job sit apart from it, in purple.

**For a single posting:**

- **Tailored CV.** The AI proposes changes for that posting and you accept or reject each one. It never
  invents skills or experience: anything your CV doesn't show is flagged and waits for your confirmation.
- **Cover letter.** Choose a formal, friendly or enthusiastic tone and a short or standard length, in
  Serbian or English. You can rewrite any paragraph and download it as DOCX.
- **ATS check.** Works for any posting: paste its text (e.g. from LinkedIn) or a link. It shows which
  keywords your CV covers and which are missing.

**CV editor.** Choose from three ATS-friendly templates (classic, modern, compact). PDF and DOCX
downloads keep Serbian characters.

**Application tracker.** A board from *saved* through *applied*, *interview* and *offer* to *rejected*.
Each application keeps notes, the date you applied and a reminder date, plus its tailored CV and letter.

**Live AI progress.** OpenAI's answers are streamed, so every AI action shows its current step, a progress
bar based on the work actually done, and the results as they are written: scores, requirements, keywords,
the letter's text. Good results come with a little celebration.

## Requirements

- macOS or Linux. On Windows, use [WSL2](https://learn.microsoft.com/windows/wsl/install).
- [Node.js](https://nodejs.org) 20 or newer.
- [Docker Desktop](https://www.docker.com/products/docker-desktop) (or OrbStack / Colima), running. The
  database (Supabase) runs in Docker; the first start downloads about 5 GB.
- [uv](https://docs.astral.sh/uv/getting-started/installation/), the Python package manager the crawler
  runs with. It installs Python 3.12 by itself.
- An [OpenAI API key](https://platform.openai.com/api-keys) with some credit. API credit is separate from
  a ChatGPT subscription.

## Installation

```bash
git clone https://github.com/jurcekk/zaposli-me.git
cd zaposli-me
npm run setup
npm run dev
```

Then open http://localhost:3000.

`npm run setup` does six things:

1. Installs the Supabase CLI.
2. Starts the database in Docker and creates its tables.
3. Asks for your OpenAI key (the input is hidden). It writes the key and the database settings to
   `apps/web/.env.local`, which only your user can read.
4. Installs the web app.
5. Installs the crawler and the headless browser it reads careers pages with.
6. Loads the bundled list of IT companies.

You can run it again at any time; it keeps your key and your data.

The app only listens on your own computer (127.0.0.1), so nobody else on your network can open it. That
is why it needs no sign-in.

## First run

The start page walks you through five steps:

1. **OpenAI key.** It shows whether your key is set.
2. **CV and score.** Go to **My CV**, upload your CV and wait about a minute for the review.
3. **Desired position.** Check what the app took from your CV, or enter a position, fields and level
   under **More → Settings**. The same page sets your cities and work modes (office, hybrid, remote).
4. **Fetch jobs.** Press **Fetch jobs**. The first fetch takes 10–30 minutes because the crawler waits a
   few seconds between requests to the same site; you can keep using the app meanwhile. Later fetches
   are faster, since only new postings and changed careers pages are processed.
5. **Jobs for you.** Open **For you** to see the best matches and their scores.

## Everyday use

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app at http://localhost:3000 |
| `npm run build`, then `npm start` | The same, faster: an optimized build (rebuild after updating) |
| `npm run crawl` | Fetches jobs from the terminal, like the button in the app |
| `npm run crawl -- --all` | Processes every IT posting, not only the ones that fit your position (costs more) |
| `npm run db:stop` / `npm run db:start` | Stops or starts the database; your data is kept |
| `npm test` | Runs the web app and crawler tests |

There is no schedule: fetch jobs whenever you want fresh postings, e.g. once a day. Postings that are no
longer listed at their source disappear on the next fetch.

## What it costs

The app is free; AI calls are billed to your OpenAI account. Every text task uses **GPT-6 Luna**
(`gpt-6-luna`), OpenAI's cheapest model, which reads and reviews documents well. At the time of writing
it costs $0.10 per million input tokens and $0.50 per million output tokens.

| What | Model setting | When |
|---|---|---|
| Reading postings that fit your position | `OPENAI_MODEL_FAST` | Once per new posting |
| Listing the jobs on a careers page | `OPENAI_MODEL_FAST` | Only when the page changed, or after you change your position |
| Reading your CV, scoring jobs against it, ATS check, paragraph rewrites | `OPENAI_MODEL_FAST` | When you ask |
| CV review, tailored CV, cover letter | `OPENAI_MODEL_SMART` | When you ask |
| Search vectors for postings, your CV and your position | `OPENAI_EMBEDDING_MODEL` (`text-embedding-3-small`) | Once per posting, per CV and per position change |

Both `OPENAI_MODEL_*` settings are `gpt-6-luna` by default. If you want a larger model to write your CV
review, tailored CVs and letters, set `OPENAI_MODEL_SMART` in `apps/web/.env.local`; it costs more.

To keep costs under control:

- **More → Settings** shows how many AI calls of each kind you made this month.
- Set a monthly spending limit for your key at
  [platform.openai.com](https://platform.openai.com/settings/organization/limits). When it is reached,
  the app tells you so instead of failing silently.
- A precise desired position means fewer postings go to the AI.

## Your data

- Everything is stored in the local Supabase database and file storage, in Docker on your computer: your
  CV files, their text, reviews, tailored versions, letters, applications and settings.
- Sent to OpenAI through your key: the text of your CV, the postings it's compared with, and what you
  write in the letter editor. OpenAI doesn't train on API data by default; see
  [OpenAI's API data policy](https://openai.com/enterprise-privacy/).
- The crawler respects each site's robots.txt and waits 2–5 seconds between requests to the same site.
  Its User-Agent names it and links to this project. It keeps each posting's text in your local database,
  to show it in the app next to a link to the original.
- The crawler's last log is in `crawler/logs/last-run.log`.

## Configuration

`npm run setup` writes `apps/web/.env.local` (git-ignored). The crawler reads the same file, so there is
one place for your key.

| Variable | |
|---|---|
| `OPENAI_API_KEY` | Your OpenAI key, needed for every AI feature |
| `OPENAI_MODEL_SMART`, `OPENAI_MODEL_FAST` | Text models, `gpt-6-luna` by default; see [What it costs](#what-it-costs) |
| `OPENAI_EMBEDDING_MODEL` | Search vectors, `text-embedding-3-small`; the app and the crawler must use the same one |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | The local database, from `npx supabase status -o env` |

Restart the app after changing this file.

Optional crawler-only settings go in `crawler/.env` (see `crawler/.env.example`). For example, a
[Jooble API key](https://jooble.org/api/about) adds Jooble as a source.

## Job sources and companies

| Source | How it is read |
|---|---|
| HelloWorld.rs | Listing pages and each posting's structured data, as allowed by robots.txt |
| Poslovi Infostud | The IT category listing. It shares postings with HelloWorld, so duplicates are skipped |
| Joberty | The public JSON API that its own website uses |
| Jooble | The official API; needs a key |
| Company careers pages | A headless browser renders the page and the AI lists the open positions on it, using only links that are on the page |
| LinkedIn | Not crawled. The jobs page has a LinkedIn search link, and you can paste any posting into the ATS check |

**Companies.** The bundled list (`crawler/data/companies.csv`) has 344 IT companies in Serbia. The 228
with a known careers page are approved, so their careers pages are read on every fetch. Under **Fetch
jobs → Companies** you can:

- approve or exclude companies;
- fix a careers page link;
- add a company by hand.

If a company has no careers link, the next fetch looks for one on its website.

To find more companies:

```bash
cd crawler
uv run crawler companies discover --pages 25   # companies from the HelloWorld directory
uv run crawler companies enrich --limit 50     # find their websites and careers pages
```

**Filtering.** A careers page is only read again by the AI when its text changed. Postings that aren't IT
roles, or can't be done from Serbia, are dropped by the AI.

## Troubleshooting

- **The start page says the database isn't running.** Start Docker Desktop, then run `npm run db:start`.
- **Ports are in use.** The database uses ports 54321–54322 and the app uses 3000. Stop whatever uses
  them, or start the app on another port: `npm run dev -- --port 3001`.
- **"No OpenAI key is set", or an AI action says the key is missing, invalid, out of credit or over its
  spend limit.**
  - Check `OPENAI_API_KEY` in `apps/web/.env.local`, and restart the app after changing it.
  - Check your credit and limits on [platform.openai.com](https://platform.openai.com/settings/organization/limits).
    A key can have its own spend limit, set on the
    [API keys](https://platform.openai.com/api-keys) page.
- **Fetching jobs says uv wasn't found.** Install uv, then start the app from a new terminal so it finds
  uv on your `PATH`.
- **Careers pages fail with a browser error.** Run `cd crawler && uv run playwright install chromium`.
- **A fetch was interrupted** (the app or the computer shut down). Start it again. What was already
  fetched is kept, and postings that weren't processed yet wait in the queue.
- **"For you" is empty.**
  - Check that a fetch has finished.
  - Make your desired position broader.
  - Remove city or work mode limits under **More → Settings**.

## Updating, stopping and removing

**Update to the latest version:**

```bash
git pull
npm run setup
```

The second command applies new database changes and keeps your data.

**Stop:** press Ctrl+C in the terminal running the app, then run `npm run db:stop`. Your data stays in
Docker for next time.

**Remove everything:**

1. Run `npx supabase stop --no-backup` in the project folder. This deletes the database and your stored
   CV files.
2. Delete the folder.

## Development

```
apps/web/     Next.js 16 (App Router, Cache Components, TypeScript, Tailwind)
crawler/      Python 3.12 (uv): job sources, careers pages, AI normalization, database writes
supabase/     config.jsonc and SQL migrations (Postgres, pgvector, row-level security, storage)
scripts/      setup.sh
```

- Code, comments and docs are in English. The app's text lives in `apps/web/src/i18n/dictionaries`
  (`sr.json`, `en.json`).
- Tests: `npm test` (web: Vitest; crawler: pytest against saved HTML and JSON fixtures).
- New migration: add a file to `supabase/migrations`, then run `npm run db:migrate`. Regenerate the
  database types with `npx supabase gen types typescript --local > apps/web/src/lib/database.types.ts`.
- Crawler commands: `cd crawler && uv run crawler --help`.

How the main parts work:

- **One local user** (`src/lib/local-user.ts`): the proxy signs the browser in as `me@rezime.local`,
  created on first use, so Supabase row-level security and storage policies work without a sign-in page.
  It only does this against a Supabase running on the same machine.
- **Desired position** (`src/lib/target.ts`, `crawler/src/crawler/target.py`): taken from Settings,
  otherwise from the primary CV. Before fetching a posting's details or calling the AI, the crawler
  checks its title against the position's words, its field and nearby fields, and a level within one
  step of yours.
- **Fetch jobs** (`src/lib/crawler.ts`): the app starts `uv run crawler run` as a background process. The
  crawler reports its step in `crawl_runs` (job sites → careers pages → AI processing → expired jobs)
  and writes its output to `crawler/logs/last-run.log`.
- **AI progress** (`src/app/api/ai/[task]/route.ts`, `src/lib/ai/tasks.ts`, `reporter.ts`,
  `structured.ts`): every AI action is a POST to `/api/ai/<task>`, which streams NDJSON events (step,
  phase, progress, partial result, done or error). Progress comes from finished steps, items done and the
  characters received against an expected size; partial JSON becomes the previews in `previews.ts`.
- **Full postings** (`crawler/src/crawler/text.py`, `public.job_posting`): the crawler stores each
  posting's text, plus a Markdown version with its headings, lists and bold text when the page has them.
  The job page renders the Markdown, or finds the lists in plain text.
- **AI calls** (`src/lib/ai/`, `crawler/src/crawler/pipeline/normalize.py`,
  `crawler/src/crawler/careers/ai.py`): the OpenAI Responses API with structured outputs (JSON schemas),
  on GPT-6 Luna by default.
- **CV review** (`src/lib/resume/`, `src/lib/ai/resume.ts`):
  - The text, page count, links and photo are read from the file.
  - The model structures the CV using its own words.
  - Deterministic checks cap the AI's scores: length, contact details, dates, measurable results, a
    JMBG (validated by its control digit), the photo, and more.
- **Matching** (`src/lib/matching/`):
  1. The CV, together with the desired position, is turned into a vector.
  2. `match_jobs` (pgvector) picks similar active postings in your cities.
  3. Rules drop postings more than one level away or outside your settings.
  4. The model scores the rest.
- **Tailoring** (`src/lib/tailor/changes.ts`): every proposed change is checked in code. A rewrite that
  adds a technology or number not in your CV is flagged and starts unaccepted; new skills always need
  your confirmation.
- **ATS check links** (`src/lib/ats/fetch-job.ts`): fetched by the server with SSRF guards:
  - only http(s) on default ports;
  - private addresses blocked before and after DNS;
  - size and time limits;
  - robots.txt respected.
- **Serbian text** addressed to the person never assumes their gender (`SERBIAN_STYLE` in
  `src/lib/ai/client.ts`).

Issues and pull requests are welcome.

## Responsible use

rezime is meant for your own job search. Postings belong to their publishers, so always check the
original and apply there. AI output can be wrong: you decide what goes into your CV and letters. Don't
point the crawler at sites whose terms forbid it, and keep its request rate as it is.

## License

[MIT](LICENSE). The bundled Noto Sans fonts are under the SIL Open Font License
(`apps/web/src/assets/fonts/OFL.txt`).
