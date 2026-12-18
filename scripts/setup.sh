#!/usr/bin/env bash
# One-time setup for running rezime on your computer (macOS, Linux, or Windows with WSL2).
# Safe to run again: it keeps keys you already set and only fills in what's missing.
set -euo pipefail
cd "$(dirname "$0")/.."

bold() { printf '\n\033[1m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || fail "Missing $1: $2"; }

need node "install Node.js 20 or newer (https://nodejs.org)"
need npm "it comes with Node.js"
need docker "install Docker Desktop (https://www.docker.com/products/docker-desktop) and start it"
need uv "install uv, the Python package manager (https://docs.astral.sh/uv/getting-started/installation/)"
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' || fail "Node.js 20 or newer is needed (you have $(node -v))."
docker info >/dev/null 2>&1 || fail "Docker isn't running. Start Docker Desktop, then run this again."

WEB_ENV=apps/web/.env.local
CRAWLER_ENV=crawler/.env

# Sets KEY=value in an env file (creating it from its .env.example), leaving other lines alone.
# The value is passed through the environment, never on a command line or to the terminal.
set_env() {
  FILE="$1" KEY="$2" VALUE="$3" node -e '
    const fs = require("fs");
    const { FILE, KEY, VALUE } = process.env;
    let text = fs.existsSync(FILE) ? fs.readFileSync(FILE, "utf8") : "";
    const line = `${KEY}=${VALUE}`;
    const pattern = new RegExp(`^${KEY}=.*$`, "m");
    text = pattern.test(text) ? text.replace(pattern, () => line) : `${text.replace(/\n?$/, "\n")}${line}\n`;
    fs.writeFileSync(FILE, text);
    fs.chmodSync(FILE, 0o600); // API keys: readable by this user only
  '
}
get_env() { [ -f "$1" ] && grep -E "^$2=" "$1" | tail -n1 | cut -d= -f2- || true; }

bold "1/6 Installing tools (Supabase CLI)"
npm install --no-audit --no-fund --loglevel=error

bold "2/6 Starting the local database (Supabase in Docker; the first run downloads a few GB)"
npx supabase start
npx supabase migration up

bold "3/6 Writing settings"
[ -f "$WEB_ENV" ] || cp apps/web/.env.example "$WEB_ENV"
[ -f "$CRAWLER_ENV" ] || cp crawler/.env.example "$CRAWLER_ENV"
STATUS="$(npx supabase status -o env)"
status_value() { printf '%s\n' "$STATUS" | grep -E "^$1=" | head -n1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
set_env "$WEB_ENV" NEXT_PUBLIC_SUPABASE_URL "$(status_value API_URL)"
set_env "$WEB_ENV" NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY "$(status_value PUBLISHABLE_KEY)"
set_env "$WEB_ENV" SUPABASE_SECRET_KEY "$(status_value SECRET_KEY)"
set_env "$CRAWLER_ENV" DATABASE_URL "$(status_value DB_URL)"
for KEY in CRON_SECRET EMAIL_LINK_SECRET; do
  [ -n "$(get_env "$WEB_ENV" "$KEY")" ] || set_env "$WEB_ENV" "$KEY" "$(node -e 'console.log(require("crypto").randomBytes(32).toString("base64url"))')"
done

OPENAI_KEY="${OPENAI_API_KEY:-$(get_env "$WEB_ENV" OPENAI_API_KEY)}"
if [ -z "$OPENAI_KEY" ] && [ -t 0 ]; then
  echo "rezime uses your own OpenAI API key (https://platform.openai.com/api-keys)."
  read -r -s -p "Paste it here (input is hidden; Enter to skip and add it later): " OPENAI_KEY
  echo
fi
if [ -n "$OPENAI_KEY" ]; then
  set_env "$WEB_ENV" OPENAI_API_KEY "$OPENAI_KEY"
  set_env "$CRAWLER_ENV" OPENAI_API_KEY "$OPENAI_KEY"
  echo "OpenAI key saved to $WEB_ENV and $CRAWLER_ENV."
else
  echo "No OpenAI key yet: add OPENAI_API_KEY to $WEB_ENV and $CRAWLER_ENV before using the AI features."
fi

bold "4/6 Installing the web app"
(cd apps/web && npm ci --no-audit --no-fund --loglevel=error)

bold "5/6 Installing the crawler (Python) and its browser"
(cd crawler && uv sync && uv run playwright install chromium)

bold "6/6 Loading the list of IT companies"
(cd crawler && uv run crawler companies import)

bold "Done."
cat <<'NEXT'
Next:
  npm run crawl     collect today's jobs (first run: 10-30 minutes; uses your OpenAI key)
  npm run dev       start the app, then open http://localhost:3000

See README.md for daily updates, email digests and costs.
NEXT
