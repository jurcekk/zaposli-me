# zaposli-me guide

Everything about running zaposli-me: features, setup, costs, your data, configuration and troubleshooting.
The short version is in the [README](../README.md).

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

**Fetch jobs.** Choose where to look (HelloWorld, Infostud, Joberty, careers pages: any combination, which
the app remembers) and one button starts a crawler on your computer:

1. It reads the job sites and the companies' careers pages you chose. Each site says how many pages of
   postings it has, and the crawler reads exactly those.
2. Postings whose title doesn't fit your position are skipped before any AI call, so you only pay for
   postings that could interest you.
3. For each remaining posting, the AI reads its technologies, level, city, work mode and salary (when
   stated). The posting's own text is kept as it was published, headings and lists included.

You can follow its progress in the app ("page 3 of 6"), open its log, and stop it at any time.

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
- **ATS check.** Shows which of the posting's keywords your CV covers and which are missing.

The ATS check and the cover letter also work for postings from elsewhere: open **ATS check**, paste the
posting's text (e.g. from LinkedIn) or a link, and choose which of the two you want. After a check, the
letter for the same posting is one click away.

**CV editor.** Choose from three ATS-friendly templates (classic, modern, compact). PDF and DOCX
downloads keep Serbian characters.

**Several CVs.** Give each CV a name when you upload it, or later with the pencil next to it. Only you see
the name. Pick the primary one under **My CV**, **For you** or **Fetch jobs**: jobs for you, tailored CVs
and cover letters use it, and so does the desired position when you haven't set one.

**Application tracker.** A board from *saved* through *applied*, *interview* and *offer* to *rejected*.
Each application keeps notes, the date you applied and a reminder date, plus its tailored CV and letter.

**Live AI progress.** OpenAI's answers are streamed, so every AI action shows its current step, a progress
bar based on the work actually done, and the results as they are written: scores, requirements, keywords,
the letter's text. A top CV score or a job offer gets a small celebration.

## Requirements

- macOS or Linux. On Windows, use [WSL2](https://learn.microsoft.com/windows/wsl/install).
- [Node.js](https://nodejs.org) 22.13 or newer (24 recommended). The database is a SQLite file that
  Node opens itself, so nothing else needs to run.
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

`npm run setup` does four things:

1. Asks for your OpenAI key (the input is hidden) and writes it to `apps/web/.env.local`, which only
   your user can read.
2. Installs the web app.
3. Installs the crawler and the headless browser it reads careers pages with.
4. Creates the database, `data/zaposli-me.db`, and loads the bundled list of IT companies into it.

You can run it again at any time; it keeps your key and your data.

The app only listens on your own computer (127.0.0.1), so nobody else on your network can open it. That
is why it needs no sign-in.

## First run

The start page walks you through five steps:

1. **OpenAI key.** It shows whether your key is set.
2. **CV and score.** Go to **My CV**, upload your CV and wait about a minute for the review.
3. **Desired position.** Check what the app took from your CV, or enter a position, fields and level
   under **Settings**. The same page sets your cities and work modes (office, hybrid, remote).
4. **Fetch jobs.** Press **Fetch jobs**. The first fetch takes 10–30 minutes because the crawler waits a
   few seconds between requests to the same site; you can keep using the app meanwhile. Later fetches
   are faster, since only new postings and changed careers pages are processed.
5. **Jobs for you.** Open **For you** to see the best matches and their scores.

## Everyday use

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app at http://localhost:3000 |
| `npm run build`, then `npm start` | The same, faster: an optimized build (rebuild after updating) |
| `npm run crawl` | Fetches jobs from the terminal, from the sources chosen in the app |
| `npm run crawl -- --sources helloworld infostud` | Only from these sources (`helloworld`, `infostud`, `joberty`, `jooble`, `careers`) |
| `npm run crawl -- --all` | Processes every IT posting, not only the ones that fit your position (costs more) |
| `npm test` | Runs the web app and crawler tests |

There is no schedule: fetch jobs whenever you want fresh postings, e.g. once a day. Postings that are no
longer listed at their source disappear on the next fetch. When you fetch from only some of the sources,
postings from the others stay until their deadline, or for 30 days if they weren't seen again.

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

- **Settings** shows how many AI calls of each kind you made this month.
- Set a monthly spending limit for your key at
  [platform.openai.com](https://platform.openai.com/settings/organization/limits). When it is reached,
  the app tells you so instead of failing silently.
- A precise desired position means fewer postings go to the AI.

## Your data

- Everything is stored in the `data/` folder on your computer: the database `data/zaposli-me.db` (your CVs'
  text, reviews, tailored versions, letters, applications, settings and the fetched jobs) and your
  uploaded CV files in `data/uploads/`. To back everything up, copy that folder while the app and the
  crawler aren't running.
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
| `ZAPOSLI_ME_DATA_DIR` | Where the database and CV files are kept, `data/` by default; the app and the crawler both read it from here (the old name, `REZIME_DATA_DIR`, still works) |

Restart the app after changing this file.

Optional crawler-only settings go in `crawler/.env` (see `crawler/.env.example`). For example, a
[Jooble API key](https://jooble.org/api/about) adds Jooble as a source.

## Job sources and companies

| Source | How it is read |
|---|---|
| HelloWorld.rs | All pages of its listing and each posting's structured data, as allowed by robots.txt |
| Poslovi Infostud | The IT category listing. It shares postings with HelloWorld, so duplicates are skipped |
| Joberty | The public JSON API that its own website uses |
| Jooble | The official API; needs a key |
| Company careers pages | A headless browser renders the page and the AI lists the open positions on it, using only links that are on the page |
| LinkedIn | Not crawled. The jobs page has a LinkedIn search link, and you can paste any posting under **ATS check** |

**Companies.** The bundled list (`crawler/data/companies.csv`) has 344 IT companies in Serbia. The 228
with a known careers page are approved, so their careers pages are read on every fetch that includes
careers pages. Under **Fetch jobs → Companies** you can:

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

When something fails, the app shows one short sentence. The original error is under **Technical details**
next to it; include it if you open an issue.

- **Port 3000 is in use.** Stop whatever uses it, or start the app on another port:
  `npm run dev -- --port 3001`.
- **"zaposli-me only answers on localhost."** Open the app at http://localhost:3000 or http://127.0.0.1:3000.
  It refuses other host names, so a website can't reach it through a domain pointed at your computer.
- **"database is locked".** The app and the crawler share the database and wait up to 10 seconds for
  each other; this only appears if something else holds it longer, e.g. a database tool with an open
  transaction. Close that tool.
- **The app was called rezime before.** The first time the new version starts, it renames the database
  `data/rezime.db` to `data/zaposli-me.db` by itself, so your data stays. There is nothing to do.
- **You used the app before it switched from Supabase to SQLite** (it was called rezime then).
  `npm run setup` moves the old data over by itself when it finds the old database container. If it
  didn't (e.g. Docker wasn't running), stop the app, start Docker and run
  `npm run migrate:supabase -- --force`; the database made meanwhile is kept as a `.bak` copy. Then the
  old containers can go: `docker rm -f $(docker ps -aq --filter name=_rezime)` and
  `docker volume rm supabase_db_rezime supabase_storage_rezime`.
- **"No OpenAI key is set", or an AI action says the key is missing, invalid, out of credit or over its
  spend limit.**
  - Check `OPENAI_API_KEY` in `apps/web/.env.local`, and restart the app after changing it.
  - Check your credit and limits on [platform.openai.com](https://platform.openai.com/settings/organization/limits).
    A key can have its own spend limit, set on the
    [API keys](https://platform.openai.com/api-keys) page.
- **Fetching jobs says uv wasn't found.** Install uv, then start the app from a new terminal so it finds
  uv on your `PATH`.
- **"The crawler's browser is missing."** Careers pages need it. Run `npm run setup`, or only
  `cd crawler && uv run playwright install chromium`.
- **"We found no postings on the site."** The site has probably changed its pages, so the crawler can't read
  them. Jobs you already have stay. Update the app, and open an issue if it still happens.
- **A fetch was interrupted** (the app or the computer shut down). Start it again. What was already
  fetched is kept, and postings that weren't processed yet wait in the queue.
- **"For you" is empty.**
  - Check that a fetch has finished.
  - Make your desired position broader.
  - Remove city or work mode limits under **Settings**.

## Updating, stopping and removing

**Update to the latest version:**

```bash
git pull
npm run setup
```

The second command installs what changed; the app brings the database up to date when it starts, and
keeps your data.

**Stop:** press Ctrl+C in the terminal running the app. Your data stays in `data/` for next time.

**Remove everything:** delete the project folder. That deletes the database and your stored CV files too
(unless you moved them elsewhere with `ZAPOSLI_ME_DATA_DIR`).

## Development

```
apps/web/     Next.js 16 (App Router, Cache Components, TypeScript, Tailwind)
crawler/      Python 3.12 (uv): job sources, careers pages, AI normalization, database writes
db/           SQL migrations for the SQLite database, shared by the app and the crawler
data/         the database and uploaded CV files (created on first run, git-ignored)
scripts/      setup.sh, migrate-from-supabase.ts
```

- Code, comments and docs are in English. The app's text lives in `apps/web/src/i18n/dictionaries`
  (`sr.json`, `en.json`).
- Tests: `npm test` (web: Vitest; crawler: pytest against saved HTML and JSON fixtures).
- Database changes: add the next numbered file to `db/migrations` (never edit one that was applied).
  The app and the crawler apply new files when they open the database, tracked by `PRAGMA user_version`.
  Update the row types in `apps/web/src/lib/db/types.ts` to match.
- Crawler commands: `cd crawler && uv run crawler --help`.

How the main parts work:

- **Database** (`src/lib/db/`, `crawler/src/crawler/db.py`): one SQLite file, opened with Node's built-in
  `node:sqlite` and Python's `sqlite3`, in WAL mode so the app reads while the crawler writes. Lists and
  objects are JSON text, vectors float32 BLOBs; each side converts them by column name. Queries are
  synchronous, so `getDb()` awaits `io()` first to keep them out of prerendering.
- **No sign-in** (`src/proxy.ts`): the app listens on 127.0.0.1 only. The proxy answers only requests for
  `localhost`/`127.0.0.1` (against DNS rebinding) and refuses POSTs from other origins, so other websites
  open in the same browser can't read your data or spend your OpenAI credit.
- **Desired position** (`src/lib/target.ts`, `crawler/src/crawler/target.py`): taken from Settings,
  otherwise from the primary CV. Before fetching a posting's details or calling the AI, the crawler
  checks its title against the position's words, its field and nearby fields, and a level within one
  step of yours.
- **Fetch jobs** (`src/lib/crawler.ts`): the app starts `uv run crawler run --sources …` as a background
  process. The crawler reports its step in `crawl_runs` (job sites → careers pages → AI processing →
  expired jobs), with the page it is on for each site, and writes its output to
  `crawler/logs/last-run.log`. Only sources that were read to the end can expire jobs.
- **Listing pages** (`crawler/src/crawler/sources/base.py`, `listed_jobs`): every source says how many pages its
  listing has, read from the page itself (HelloWorld's posting count, Infostud's page links). The crawler
  goes to that page and no further.
- **Errors** (`src/lib/errors.ts`, `src/components/error-notice.tsx`, `error-card.tsx`): the app never prints a
  raw error into a page. A stored crawler error is recognized by its text and shown as a short sentence
  with the original folded away; `error.tsx` does the same for a page that fails. Server actions return
  their errors, and `attempt()` catches the ones that don't answer, so nothing typed is lost.
- **AI progress** (`src/app/api/ai/[task]/route.ts`, `src/lib/ai/tasks.ts`, `reporter.ts`,
  `structured.ts`): every AI action is a POST to `/api/ai/<task>`, which streams NDJSON events (step,
  phase, progress, partial result, done or error). Progress comes from finished steps, items done and the
  characters received against an expected size; partial JSON becomes the previews in `previews.ts`.
- **Full postings** (`crawler/src/crawler/text.py`, `getJobPosting` in `src/lib/jobs.ts`): the crawler stores each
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
  2. The most similar active postings in your cities are picked by cosine similarity, computed in the
     app (`vectors.ts`): a few thousand vectors take milliseconds.
  3. Rules drop postings more than one level away or outside your settings.
  4. The model scores the rest.
- **Tailoring** (`src/lib/tailor/changes.ts`): every proposed change is checked in code. A rewrite that
  adds a technology or number not in your CV is flagged and starts unaccepted; new skills always need
  your confirmation.
- **Postings from elsewhere** (`src/lib/ats/posting.ts`): pasted, or a link that the server fetches
  (`fetch-job.ts`) with SSRF guards:
  - only http(s) on default ports;
  - private addresses blocked before and after DNS;
  - size and time limits;
  - robots.txt respected.
- **Serbian text** addressed to the person never assumes their gender (`SERBIAN_STYLE` in
  `src/lib/ai/client.ts`).

Issues and pull requests are welcome.

## Responsible use

zaposli-me is meant for your own job search. Postings belong to their publishers, so always check the
original and apply there. AI output can be wrong: you decide what goes into your CV and letters. Don't
point the crawler at sites whose terms forbid it, and keep its request rate as it is.

## License

[MIT](../LICENSE). The bundled Noto Sans fonts are under the SIL Open Font License
(`apps/web/src/assets/fonts/OFL.txt`).
