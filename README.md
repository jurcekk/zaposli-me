# zaposli-me

**Get your CV scored by AI, then find IT jobs in Serbia that fit it.** A free, open-source app that runs
on your own computer, with your own OpenAI key.

![Home page: setup steps and the best job matches](docs/screenshots/home.webp)

## What it does

- **CV review:** upload a PDF or DOCX and get a score from 1 to 5, with before/after suggestions.
- **Job fetching:** collects IT jobs from HelloWorld, Poslovi Infostud, Joberty and the careers pages of
  hundreds of companies in Serbia. You choose which of them to read.
- **Jobs for you:** the AI scores jobs against your CV (0–100) and explains what matches and what's
  missing.
- **For each job:** a tailored CV, a cover letter and an ATS keyword check. The last two also work for
  any posting you paste, e.g. from LinkedIn.
- **Applications:** a board from saved to offer.

Your data stays in one database file on your computer; only the text the AI works on goes to OpenAI.
The app is in Serbian and English.

<table>
  <tr>
    <td><img src="docs/screenshots/cv-review.webp" alt="CV review with an overall score and scores by category"></td>
    <td><img src="docs/screenshots/job.webp" alt="A job posting next to its AI tools"></td>
  </tr>
</table>

## Run it

You need:

- macOS or Linux (on Windows, WSL2)
- [Node.js](https://nodejs.org) 22.13+ (24 recommended)
- [uv](https://docs.astral.sh/uv/getting-started/installation/)
- an [OpenAI API key](https://platform.openai.com/api-keys) with credit

No Docker and no database server: the database is a single SQLite file that the app creates itself.

```bash
git clone https://github.com/jurcekk/zaposli-me.git
cd zaposli-me
npm run setup   # dependencies, crawler and database; asks for your OpenAI key
npm run dev     # then open http://localhost:3000
```

The home page walks you through the rest: upload your CV, set the position you want, and fetch jobs.

To start it again later, run `npm run dev`. Everything the app keeps (the database and your CV files) is
in the `data/` folder; copy it to back up.

**Updating:** `git pull`, then `npm run setup`. Earlier versions kept their data in Supabase, in Docker. If
you used one, keep Docker running for this one update: `npm run setup` moves your data into `data/` and
Docker isn't needed after that.

Costs, privacy, settings and troubleshooting are in the [guide](docs/guide.md).

## License

[MIT](LICENSE). The bundled Noto Sans fonts are under the SIL Open Font License.
