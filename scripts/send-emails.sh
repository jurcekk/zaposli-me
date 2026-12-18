#!/usr/bin/env bash
# Sends the job digest and tracker reminders that are due (the app must be running).
# Reads CRON_SECRET from apps/web/.env.local without printing it.
set -euo pipefail
cd "$(dirname "$0")/.."
SECRET="$(grep -E '^CRON_SECRET=' apps/web/.env.local | tail -n1 | cut -d= -f2-)"
[ -n "$SECRET" ] || { echo "CRON_SECRET is missing in apps/web/.env.local: run npm run setup" >&2; exit 1; }
URL="${REZIME_URL:-http://127.0.0.1:3000}/api/cron/digest"
curl -fsS -H "Authorization: Bearer $SECRET" "$URL"
echo
