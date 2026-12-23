#!/usr/bin/env bash
# One scheduled discovery tick (cron runs this every 15 minutes: through infra/jobs/run-job.sh events, which
# adds retries and alerts; or alone through install-cron.sh). Exits with the tick's own code.
# Settings come from an env file outside the repo (default ~/.config/plansy/discovery-<city>.env):
#   DISCOVERY_DATABASE_URL=postgresql://...      the database the writer works in (required)
#   DISCOVERY_ALERT_WEBHOOK=https://...          optional: where alerts are POSTed as JSON
# Logs: var/log/tick-<city>-<date>.log, kept 14 days.
set -euo pipefail
CITY="${1:-nairobi}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="${DISCOVERY_ENV_FILE:-$HOME/.config/plansy/discovery-$CITY.env}"
[[ -f "$ENV_FILE" ]] || { echo "missing $ENV_FILE" >&2; exit 1; }
# The settings file holds database addresses: refuse one that others can read, or that is not ours.
if [[ -n "$(find "$ENV_FILE" -maxdepth 0 -perm /077 2>/dev/null)" || ! -O "$ENV_FILE" ]]; then
  echo "$ENV_FILE must be owned by this user and mode 600 (chmod 600 $ENV_FILE); not started." >&2; exit 2
fi
# A badly quoted value makes the shell print part of it, so it is tried first with all output thrown away.
bash -eu -c '. "$1"' _ "$ENV_FILE" >/dev/null 2>&1 \
  || { echo "$ENV_FILE could not be read (put values in single quotes); not started." >&2; exit 2; }
set -a; source "$ENV_FILE"; set +a
# Under run-job.sh with a route that reaches a person, the runner's one alert covers a failed night or step (the
# tick exits 3): the tick does not post those to the webhook too. Its other notices still go there.
[[ "${PLANSY_JOB_PAGES:-0}" != 1 ]] || export PLANSY_JOB_ALERT_COVERS="night_failed tick_step_failed night_unfinished"
mkdir -p "$HERE/var/log"
LOG="$HERE/var/log/tick-$CITY-$(date +%F).log"
cd "$HERE"
status=0
{
  echo "=== $(date -Iseconds)"
  timeout 6h "$HERE/.venv/bin/discovery" tick --city "$CITY" ${DISCOVERY_EXTRA_ARGS:-}
} >>"$LOG" 2>&1 || status=$?
if [[ $status -ne 0 ]]; then
  echo "$(date -Iseconds) tick failed (exit $status)" >>"$LOG"
  # The tick could not even record an alert: say so where ops will see it.
  # Under run-job.sh (PLANSY_UNDER_RUNJOB=1) the runner sends the one alert; this one would be a second.
  # Exit 3 is a failed night or step, not a crash: the tick has raised that alert itself.
  if [[ -n "${DISCOVERY_ALERT_WEBHOOK:-}" && "${PLANSY_UNDER_RUNJOB:-0}" != 1 && $status -ne 3 ]]; then
    curl -fsS -m 10 -H 'Content-Type: application/json' \
      -d "{\"service\":\"Plansy discovery\",\"severity\":\"critical\",\"key\":\"tick_crashed:$CITY\",\"message\":\"The discovery tick for $CITY exited with $status; see $LOG\"}" \
      "$DISCOVERY_ALERT_WEBHOOK" >/dev/null 2>&1 || true
  fi
fi
find "$HERE/var/log" -name "tick-$CITY-*.log" -mtime +14 -delete 2>/dev/null || true
# The tick's own exit code goes back to whoever started it, so infra/jobs/run-job.sh can retry and alert.
exit "$status"
