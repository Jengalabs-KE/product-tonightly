#!/usr/bin/env bash
# One scheduled discovery tick (cron runs this every 15 minutes; see install-cron.sh).
# Settings come from an env file outside the repo (default ~/.config/plansy/discovery-<city>.env):
#   DISCOVERY_DATABASE_URL=postgresql://...      the database the writer works in (required)
#   DISCOVERY_ALERT_WEBHOOK=https://...          optional: where alerts are POSTed as JSON
# Logs: var/log/tick-<city>-<date>.log, kept 14 days.
set -euo pipefail
CITY="${1:-nairobi}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="${DISCOVERY_ENV_FILE:-$HOME/.config/plansy/discovery-$CITY.env}"
[[ -f "$ENV_FILE" ]] || { echo "missing $ENV_FILE" >&2; exit 1; }
set -a; source "$ENV_FILE"; set +a
mkdir -p "$HERE/var/log"
LOG="$HERE/var/log/tick-$CITY-$(date +%F).log"
cd "$HERE"
{
  echo "=== $(date -Iseconds)"
  "$HERE/.venv/bin/discovery" tick --city "$CITY" ${DISCOVERY_EXTRA_ARGS:-}
} >>"$LOG" 2>&1 || echo "$(date -Iseconds) tick failed (exit $?)" >>"$LOG"
find "$HERE/var/log" -name "tick-$CITY-*.log" -mtime +14 -delete 2>/dev/null || true
