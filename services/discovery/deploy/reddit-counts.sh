#!/usr/bin/env bash
# One Reddit mention-count run (task pdrdt), hourly and on its own: not part of the nightly discovery loop.
# This script never installs anything. `--print` shows the cron line for a person to add by hand.
#
#   bash deploy/reddit-counts.sh nairobi           one run (the job itself refuses to call while a gate is closed)
#   bash deploy/reddit-counts.sh nairobi --print   print the cron line, change nothing
#
# Settings come from the same env file as the tick (default ~/.config/plansy/discovery-<city>.env), never git:
#   PLANSY_REDDIT_CLIENT_ID=...       the Reddit app's client id (Nilay creates the app)
#   PLANSY_REDDIT_CLIENT_SECRET=...   its secret
#   PLANSY_REDDIT_USERNAME=...        optional: the app owner's Reddit name, for Reddit's user-agent rule
#   DISCOVERY_DATABASE_URL=...        optional: the real database (else the local SQLite store)
#   DISCOVERY_ALERT_WEBHOOK=...       optional: where alerts are POSTed
# A lock stops two runs at once; a failed run is retried by the next hourly run; repeated failures raise an alert.
# Logs: var/log/reddit-counts-<city>-<date>.log, kept 14 days. Secrets are never written to the log.
set -euo pipefail
CITY="${1:-nairobi}"
MODE="${2:-}"
[[ "$CITY" =~ ^[a-z][a-z0-9-]{1,40}$ ]] || { echo "city must be a plain id like 'nairobi'" >&2; exit 2; }
[[ -z "$MODE" || "$MODE" == "--print" ]] || { echo "unknown option $MODE" >&2; exit 2; }
HERE="$(cd "$(dirname "$0")/.." && pwd)"
if [[ "$MODE" == "--print" ]]; then
  # Minute 17: away from the tick's quarter hours.
  echo "17 * * * * bash $HERE/deploy/reddit-counts.sh $CITY"
  exit 0
fi
ENV_FILE="${DISCOVERY_ENV_FILE:-$HOME/.config/plansy/discovery-$CITY.env}"
[[ -f "$ENV_FILE" ]] || { echo "missing $ENV_FILE" >&2; exit 1; }
# Tried first with all output thrown away: a badly quoted value would be printed in part.
bash -eu -c '. "$1"' _ "$ENV_FILE" >/dev/null 2>&1 \
  || { echo "$ENV_FILE could not be read (put values in single quotes); not started." >&2; exit 2; }
set -a; source "$ENV_FILE"; set +a
# Under run-job.sh with a route that reaches a person, the runner's one alert covers this job's failures.
[[ "${PLANSY_JOB_PAGES:-0}" != 1 ]] || export PLANSY_JOB_ALERT_COVERS="reddit_counts"
mkdir -p "$HERE/var/log"
LOG="$HERE/var/log/reddit-counts-$CITY-$(date +%F).log"
cd "$HERE"
status=0
{
  echo "=== $(date -Iseconds)"
  timeout 30m "$HERE/.venv/bin/discovery" reddit-counts --city "$CITY"
} >>"$LOG" 2>&1 || status=$?
if [[ $status -ne 0 ]]; then
  echo "$(date -Iseconds) reddit-counts run ended with $status; the next hourly run retries" >>"$LOG"
fi
find "$HERE/var/log" -name "reddit-counts-$CITY-*.log" -mtime +14 -delete 2>/dev/null || true
# The exit code goes back to whoever started it, so infra/jobs/run-job.sh (JOBS_SOURCES_ON="reddit") can alert.
exit "$status"
