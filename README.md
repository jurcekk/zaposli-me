# rezime

**IT jobs in Serbia with an AI assistant for your CV.** Free and open source: it runs on your own computer
and uses your own OpenAI API key. Nothing is hosted, nothing is sold, and your CV stays in a database on
your machine.

The app is in Serbian (Latin script) and English, and works with CVs in both languages.

## What it does

- **Jobs from one place.** A crawler collects IT postings from HelloWorld.rs, Poslovi Infostud, Joberty
  and the careers pages of 200+ IT companies in Serbia (the list ships with the project), and Jooble if
  you have an API key. Each posting gets a short summary, technologies, level, city, work mode and
  salary when stated, and links to the original. Filters by city, level, field and remote work.
- **CV review, 1–5.** Upload a PDF or DOCX (a LinkedIn profile PDF works too). You get a score in four
  areas (format and ATS, results and wording, skills vs. what Serbian postings ask for, local
  conventions such as photo, JMBG or birth date) with concrete before/after suggestions.
- **CV editor.** Three ATS-friendly templates, PDF and DOCX download, Serbian characters included.
- **Jobs for you.** Postings scored 0–100 against your CV, with what matches, what's missing and tips.
  Optional daily or weekly email.
- **A CV tailored to a posting.** The AI proposes changes; you accept or reject each one. It never adds
  skills or experience your CV doesn't show: those are flagged and wait for your confirmation.
- **Cover letters.** Tone, length and language; rewrite any paragraph with an instruction; DOCX download.
- **ATS check** for any posting: paste its text (e.g. from LinkedIn) or a link.
- **Application tracker.** A board from "saved" to "offer", with notes and reminders.
- **Learning plan.** What postings for your target role ask for and your CV doesn't show yet, turned into
  week-by-week steps and portfolio project ideas.
- **Salary insights** from postings that state a salary.
- **AI assistant.** A chat that searches jobs, checks your fit, looks up salaries and can tailor your CV
  or write a letter when you ask.

## Requirements

- macOS, Linux, or Windows with [WSL2](https://learn.microsoft.com/windows/wsl/install)
- [Node.js](https://nodejs.org) 20 or newer
- [Docker Desktop](https://www.docker.com/products/docker-desktop) (or OrbStack / Colima), running. The
  local database (Supabase) runs in Docker; the first start downloads a few GB of images.
- [uv](https://docs.astral.sh/uv/getting-started/installation/), the Python package manager (it installs
  Python 3.12 for the crawler by itself)
- An [OpenAI API key](https://platform.openai.com/api-keys) with some credit. This is separate from a
  ChatGPT subscription.

## Quick start

```bash
git clone https://github.com/jurcekk/zaposli-me.git
cd zaposli-me
npm run setup     # checks the requirements, starts the database, asks for your OpenAI key, installs everything
npm run crawl     # collects today's jobs (the first run takes a while)
npm run dev       # starts the app
```

Open http://localhost:3000, click **Uđi** (no password: the app only listens on your own computer), and
upload your CV.

`npm run setup` is safe to run again (for example after `git pull`): it keeps your keys and data and
applies new database migrations.

## Everyday use

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app at http://localhost:3000 |
| `npm run build` then `npm start` | The same, faster (an optimized build; rebuild after updates) |
| `npm run crawl` | Collects new jobs, reads careers pages, marks expired postings |
| `npm run emails` | Sends the job digest and reminders that are due (the app must be running) |
| `npm run db:stop` / `npm run db:start` | Stops or starts the database (your data is kept) |
| `npm test` | Runs the web and crawler tests |

To refresh jobs every morning, add a cron job (`crontab -e`; on macOS give your terminal Full Disk Access
if cron can't read the folder). Cron has a minimal `PATH`, so set it:

```cron
PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin
0 7 * * * cd /path/to/zaposli-me && npm run crawl >> crawl.log 2>&1
30 7 * * * cd /path/to/zaposli-me && npm run emails >> emails.log 2>&1
```

## What it costs

The app is free; the AI calls are billed to your OpenAI account. Settings in the app shows how many AI
calls you made this month, and you can set a monthly spending limit at
[platform.openai.com](https://platform.openai.com/settings/organization/limits).

| What | Model (env variable) | When |
|---|---|---|
| Reading postings and careers pages | small (`OPENAI_MODEL_FAST`) | Once per new posting; a careers page only when its text changed |
| Matching jobs to your CV, ATS check, paragraph rewrites | small | When you ask, and for new postings in the email digest |
| CV review, tailored CV, cover letter, learning plan, assistant | larger (`OPENAI_MODEL_SMART`) | When you ask |
| Search vectors for jobs and your CV | embeddings (`OPENAI_EMBEDDING_MODEL`) | Once per posting and per CV change |

To spend less, point `OPENAI_MODEL_SMART` at the smaller model in `apps/web/.env.local` (quality drops a
little). Keep `OPENAI_EMBEDDING_MODEL` the same in both env files.

## Your data

- Everything is stored in the local Supabase database and storage, in Docker on your computer.
- Sent to OpenAI through your key: your CV's text, the postings being compared, and what you write to the
  assistant or the letter editor. See [OpenAI's API data policy](https://openai.com/enterprise-privacy/).
- Settings → "Tvoji podaci" downloads everything as JSON or deletes the account and its files.
- The crawler respects each site's robots.txt, waits 2–5 s between requests to the same site, and names
  itself in the User-Agent with `CRAWLER_CONTACT_URL`. It stores a summary and a link to each original
  posting, not a copy of it.

## Configuration

`npm run setup` writes two files (both are git-ignored):

**`apps/web/.env.local`**

| Variable | |
|---|---|
| `OPENAI_API_KEY` | Your OpenAI key (required for the AI features) |
| `OPENAI_MODEL_SMART`, `OPENAI_MODEL_FAST`, `OPENAI_EMBEDDING_MODEL` | Models, see [What it costs](#what-it-costs) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | Local database, from `npx supabase status -o env` |
| `LOCAL_SIGN_IN` | `false` turns off the one-click sign-in |
| `AUTH_GOOGLE_ENABLED` | `true` shows "Continue with Google" (see below) |
| `RESEND_API_KEY`, `EMAIL_FROM` | Real email through [Resend](https://resend.com); without them mail goes to the local inbox at http://127.0.0.1:54324 |
| `CRON_SECRET`, `EMAIL_LINK_SECRET` | Generated by the setup script |

**`crawler/.env`**

| Variable | |
|---|---|
| `OPENAI_API_KEY` | The same key |
| `DATABASE_URL` | Local database |
| `JOOBLE_API_KEY` | Optional, from [jooble.org/api/about](https://jooble.org/api/about) |
| `CRAWLER_CONTACT_URL` | A page about you or this project, sent in the User-Agent |

**Signing in with Google** (only if you share your install with others): create an OAuth client in
Google Cloud with the redirect URI `http://127.0.0.1:54321/auth/v1/callback`, set `"enabled": true` for
`google` in `supabase/config.jsonc`, put `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and
`SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` in `supabase/.env`, restart the database, and set
`AUTH_GOOGLE_ENABLED=true`.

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
page approved. In the app, **Admin → Companies** (`/sr/admin/companies`) lets you approve or exclude
companies, fix a careers URL, or add one. To find more companies:

```bash
cd crawler
uv run crawler companies discover --pages 25   # companies from the HelloWorld directory
uv run crawler companies enrich --limit 50     # find their websites and careers pages
uv run crawler companies export                # write the list back to data/companies.csv
```

Postings that aren't IT roles, or can't be done from Serbia, are dropped. A posting disappears when its
source no longer lists it.

## Troubleshooting

- **"Docker isn't running"**: start Docker Desktop and run `npm run setup` again.
- **Ports in use**: the database uses 54321–54324 and the app 3000. Stop what's using them, or run
  `npm run dev -- --port 3001`.
- **Yellow "OpenAI ključ" banner, or AI actions say the key is missing or invalid**: put a valid key in
  `apps/web/.env.local` and `crawler/.env`, check your credit on platform.openai.com, and restart the app.
- **`npm run crawl` exits with an error about OpenAI**: same as above. Postings it couldn't process stay
  queued for the next run.
- **Careers pages fail with a browser error**: `cd crawler && uv run playwright install chromium`.

## Development

```
apps/web/     Next.js 16 (App Router, Cache Components, TypeScript, Tailwind)
crawler/      Python 3.12 (uv): sources, careers pages, AI normalization, database writes
supabase/     config.jsonc and SQL migrations (Postgres, pgvector, row-level security, storage)
scripts/      setup.sh, send-emails.sh
```

- Code, comments and docs are in English; the app's UI text is in `apps/web/src/i18n/dictionaries`.
- Database types: `npx supabase gen types typescript --local > apps/web/src/lib/database.types.ts`.
- New migration: add a file to `supabase/migrations`, then `npm run db:migrate`.
- Tests: `npm test` (web: Vitest; crawler: pytest against saved HTML/JSON fixtures).
- Crawler commands: `cd crawler && uv run crawler --help` (`crawl <source>`, `process`, `careers`,
  `companies …`, `expire`, `daily`).

How the main parts work:

- **CV review** (`src/lib/resume/`, `src/lib/ai/resume.ts`): the text, page count, links and photo are
  read from the file; the fast model structures the CV using its own words; deterministic checks
  (length, contact, dates, measurable results, JMBG with its control digit, photo…) cap the AI's scores;
  suggestions quote the CV and leave numbers to add as `[placeholders]`.
- **Matching** (`src/lib/matching/`): the CV is embedded; `match_jobs` (pgvector) picks similar active
  postings filtered by your cities; rules drop postings more than one level away or outside your
  settings; the fast model scores the rest.
- **Tailoring** (`src/lib/tailor/changes.ts`): every proposed change is checked in code: a rewrite that
  introduces a technology or number not in the original CV is flagged and starts unaccepted; new skills
  always need your confirmation.
- **ATS check links** (`src/lib/ats/fetch-job.ts`): fetched server-side with SSRF guards (http(s) on
  default ports, private addresses blocked before and after DNS, size and time limits, robots.txt).
- **Assistant** (`src/lib/assistant/`): OpenAI function calling over the app's own data; replies stream
  from `POST /api/assistant`; requests use `store: false`.
- Serbian text addressed to the person never assumes their gender (`SERBIAN_STYLE` in
  `src/lib/ai/client.ts`).

## Responsible use

rezime is meant for your own job search. Postings belong to their publishers: always check and apply on
the original. AI output can be wrong; you decide what goes into your CV and letters. Don't point the
crawler at sites whose terms forbid it, and keep its request rate as it is.

## License

[MIT](LICENSE). The bundled Noto Sans fonts are under the SIL Open Font License
(`apps/web/src/assets/fonts/OFL.txt`).
