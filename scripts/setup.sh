#!/usr/bin/env bash
# One-time setup for running zaposli-me on your computer (macOS, Linux, or Windows with WSL2).
# Safe to run again: it keeps keys you already set and only fills in what's missing.
set -euo pipefail
cd "$(dirname "$0")/.."

bold() { printf '\n\033[1m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || fail "Missing $1: $2"; }

need node "install Node.js 22.13 or newer (https://nodejs.org)"
need npm "it comes with Node.js"
need uv "install uv, the Python package manager (https://docs.astral.sh/uv/getting-started/installation/)"
# The database is SQLite through Node's built-in node:sqlite (22.13 or newer)
node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 13) ? 0 : 1)' \
  || fail "Node.js 22.13 or newer is needed (you have $(node -v))."

WEB_ENV=apps/web/.env.local
DATA_DIR="${ZAPOSLI_ME_DATA_DIR:-${REZIME_DATA_DIR:-data}}"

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

bold "1/4 Writing settings"
[ -f "$WEB_ENV" ] || cp apps/web/.env.example "$WEB_ENV"
# Earlier versions defaulted to larger models: move those to GPT-6 Luna, keep any other model you chose
for KEY in OPENAI_MODEL_SMART OPENAI_MODEL_FAST; do
  case "$(get_env "$WEB_ENV" "$KEY")" in
    gpt-5.5 | gpt-5.4-mini) set_env "$WEB_ENV" "$KEY" gpt-6-luna ;;
  esac
done
# Earlier versions ran a Supabase database in Docker: its settings are no longer used
FILE="$WEB_ENV" node -e '
  const fs = require("fs");
  const { FILE } = process.env;
  const text = fs.readFileSync(FILE, "utf8");
  const kept = text.split("\n").filter((line) => !/^(NEXT_PUBLIC_SUPABASE_\w*|SUPABASE_\w*)=|^# Local Supabase/.test(line));
  if (kept.length !== text.split("\n").length) fs.writeFileSync(FILE, kept.join("\n"));
'

OPENAI_KEY="${OPENAI_API_KEY:-$(get_env "$WEB_ENV" OPENAI_API_KEY)}"
if [ -z "$OPENAI_KEY" ] && [ -t 0 ]; then
  echo "zaposli-me uses your own OpenAI API key (https://platform.openai.com/api-keys)."
  read -r -s -p "Paste it here (input is hidden; Enter to skip and add it later): " OPENAI_KEY
  echo
fi
if [ -n "$OPENAI_KEY" ]; then
  set_env "$WEB_ENV" OPENAI_API_KEY "$OPENAI_KEY"
  echo "OpenAI key saved to $WEB_ENV (the crawler reads it from there too)."
else
  echo "No OpenAI key yet: add OPENAI_API_KEY to $WEB_ENV before using the AI features."
fi

bold "2/4 Installing the web app"
(cd apps/web && npm ci --no-audit --no-fund --loglevel=error)

bold "3/4 Installing the crawler (Python) and its browser"
(cd crawler && uv sync && uv run playwright install chromium)

bold "4/4 Preparing the database ($DATA_DIR/zaposli-me.db) and the list of IT companies"
# An earlier version kept its data in a Supabase database in Docker: move it over once, unless the new
# database already has data (an empty one may exist if the app was started before this step)
if command -v docker >/dev/null 2>&1 && docker inspect supabase_db_rezime >/dev/null 2>&1; then
  echo "Found the database of an earlier version, from when the app was called rezime (Supabase in Docker)."
  npm run --silent migrate:supabase -- --skip-if-filled \
    || fail "Moving the old data failed. Fix the problem above and run npm run setup again."
fi
(cd crawler && uv run crawler companies import)

bold "Done."
cat <<'NEXT'
Next:
  npm run dev       start the app, then open http://localhost:3000
                    upload your CV, then click "Preuzmi oglase" (Fetch jobs) to collect jobs for it

Everything the app keeps is in the data/ folder: back it up to keep your CVs and applications.
See README.md for costs and troubleshooting.
NEXT
