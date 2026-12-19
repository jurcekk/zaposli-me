# rezime

**Get your CV scored by AI, then find IT jobs in Serbia that fit it.** A free, open-source app that runs
on your own computer, with your own OpenAI key.

![Home page: setup steps and the best job matches](docs/screenshots/home.webp)

## What it does

- **CV review:** upload a PDF or DOCX and get a score from 1 to 5, with before/after suggestions.
- **Job fetching:** collects IT jobs from HelloWorld, Poslovi Infostud, Joberty and the careers pages of
  hundreds of companies in Serbia.
- **Jobs for you:** the AI scores jobs against your CV (0–100) and explains what matches and what's
  missing.
- **For each job:** a tailored CV, a cover letter and an ATS keyword check.
- **Applications:** a board from saved to offer.

Your data stays in a database on your computer; only the text the AI works on goes to OpenAI. The app is
in Serbian and English.

<table>
  <tr>
    <td><img src="docs/screenshots/cv-review.webp" alt="CV review with an overall score and scores by category"></td>
    <td><img src="docs/screenshots/job.webp" alt="A job posting next to its AI tools"></td>
  </tr>
</table>

## Run it

You need:

- macOS or Linux (on Windows, WSL2)
- [Node.js](https://nodejs.org) 20+
- Docker running ([Docker Desktop](https://www.docker.com/products/docker-desktop), OrbStack or Colima)
- [uv](https://docs.astral.sh/uv/getting-started/installation/)
- an [OpenAI API key](https://platform.openai.com/api-keys) with credit

```bash
git clone https://github.com/jurcekk/zaposli-me.git
cd zaposli-me
npm run setup   # database, dependencies and crawler; asks for your OpenAI key
npm run dev     # then open http://localhost:3000
```

The home page walks you through the rest: upload your CV, set the position you want, and fetch jobs.

To start it again later, start Docker, then run `npm run db:start` and `npm run dev`.

Costs, privacy, settings and troubleshooting are in the [guide](docs/guide.md).

## License

[MIT](LICENSE). The bundled Noto Sans fonts are under the SIL Open Font License.
