#!/usr/bin/env bash
# One run of the Instagram trends job (cron runs this hourly; see trends-cron.sh, which this repo does NOT
# install). The job itself decides whether it may make a request: kill file, enabled = false, a halt, the
# source paused or purged, the daily cap. It stops for good at the first challenge.
#
# Settings come from an env file outside the repo (default ~/.config/plansy/trends-<city>.env):
#   PLANSY_TRENDS_IG_USER=<the Plansy Instagram account>   required; the session file is ~/.config/instaloader/session-<user>,
#                                                          made by Nilay with `instaloader --login <user>`
#   DISCOVERY_DATABASE_URL=postgresql://...                optional; without it the local SQLite store is used
#   DISCOVERY_ALERT_WEBHOOK=https://...                    optional; alerts are POSTed as JSON
#   PLANSY_TRENDS_ALERT_CMD="/path/to/notify --flag"       optional; run (no shell) with the alert text as last argument
# Exit code: 0 ran or stopped normally; 2 no usable session; 3 halted (a challenge); anything else a crash. A non-zero
# code is passed on, so infra/jobs/run-job.sh (JOBS_SOURCES_ON="igtrends") alerts on every one of them. This script never
# reads or writes a password; the login is Nilay's own step (instaloader --login), outside it.
# Logs: var/log/trends-<city>-<date>.log, kept 14 days. The job's own state: var/trends/<city>/.
set -euo pipefail
CITY="${1:-nairobi}"
[[ "$CITY" =~ ^[a-z][a-z0-9-]{1,40}$ ]] || { echo "city must be a plain id like 'nairobi'" >&2; exit 2; }
HERE="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="${PLANSY_TRENDS_ENV_FILE:-$HOME/.config/plansy/trends-$CITY.env}"
[[ -f "$ENV_FILE" ]] || { echo "missing $ENV_FILE" >&2; exit 1; }
# The settings file holds database addresses: refuse one that others can read, or that is not ours.
if [[ -n "$(find "$ENV_FILE" -maxdepth 0 -perm /077 2>/dev/null)" || ! -O "$ENV_FILE" ]]; then
  echo "$ENV_FILE must be owned by this user and mode 600 (chmod 600 $ENV_FILE); not started." >&2; exit 2
fi
# A badly quoted value makes the shell print part of it, so it is tried first with all output thrown away.
bash -eu -c '. "$1"' _ "$ENV_FILE" >/dev/null 2>&1 \
  || { echo "$ENV_FILE could not be read (put values in single quotes); not started." >&2; exit 2; }
set -a; source "$ENV_FILE"; set +a
mkdir -p "$HERE/var/log"
LOG="$HERE/var/log/trends-$CITY-$(date +%F).log"
cd "$HERE"
status=0
{
  echo "=== $(date -Iseconds)"
  timeout 70m "$HERE/.venv/bin/discovery" trends run --city "$CITY"
} >>"$LOG" 2>&1 || status=$?
# 0: ran or stopped normally. 2: no usable session (Nilay's login step). 3: halted (a challenge). Others: a crash.
if [[ $status -ne 0 ]]; then
  echo "$(date -Iseconds) trends run exit $status" >>"$LOG"
  echo "Instagram trends run for $CITY exited $status (2 = no usable session, 3 = halted by a challenge); see $LOG" >&2
fi
find "$HERE/var/log" -name "trends-$CITY-*.log" -mtime +14 -delete 2>/dev/null || true
# The exit code goes back to whoever started it, so run-job.sh can alert (never silently exit 0 after a failure).
exit "$status"
