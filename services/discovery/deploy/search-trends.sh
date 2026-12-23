#!/usr/bin/env bash
# Hourly search-trend counts (pdgtr): its own job, separate from the nightly tick.
#
#   bash deploy/search-trends.sh --print [city]   print the cron line to add by hand; changes nothing
#   bash deploy/search-trends.sh run [city]       one run (what the cron line calls)
#
# This script never installs cron. A person adds the printed line with `crontab -e`, after Nilay switches
# the source on (enabled = true for gtrends:<city> in config/cities/<city>.toml). While the source is off
# a run asks nothing and exits 0. The run holds its own lock (var/search-trends-<city>.lock), retries on
# the next hour after a failure, and raises an alert after three failed runs in a row.
# Settings come from the same env file as the tick (default ~/.config/plansy/discovery-<city>.env).
set -euo pipefail
MODE="${1:-}"
CITY="${2:-nairobi}"
[[ "$CITY" =~ ^[a-z][a-z0-9-]{1,40}$ ]] || { echo "city must be a plain id like 'nairobi'" >&2; exit 2; }
HERE="$(cd "$(dirname "$0")/.." && pwd)"
case "$MODE" in
  --print)
    echo "# plansy search-trends $CITY: hourly at minute 7 (add with crontab -e; never installed by a script)"
    echo "7 * * * * bash $HERE/deploy/search-trends.sh run $CITY"
    ;;
  run)
    ENV_FILE="${DISCOVERY_ENV_FILE:-$HOME/.config/plansy/discovery-$CITY.env}"
    if [[ -f "$ENV_FILE" ]]; then
      # Tried first with all output thrown away: a badly quoted value would be printed in part.
      bash -eu -c '. "$1"' _ "$ENV_FILE" >/dev/null 2>&1 \
        || { echo "$ENV_FILE could not be read (put values in single quotes); not started." >&2; exit 2; }
      set -a; source "$ENV_FILE"; set +a
    fi
    # Under run-job.sh with a route that reaches a person, the runner's one alert covers this job's failures.
    [[ "${PLANSY_JOB_PAGES:-0}" != 1 ]] || export PLANSY_JOB_ALERT_COVERS="source_failed source_blocked"
    mkdir -p "$HERE/var/log"
    LOG="$HERE/var/log/search-trends-$CITY-$(date +%F).log"
    cd "$HERE"
    status=0
    { echo "=== $(date -Iseconds)"; timeout 10m "$HERE/.venv/bin/discovery" search-trends --city "$CITY"; } >>"$LOG" 2>&1 \
      || status=$?
    [[ $status -eq 0 ]] || echo "$(date -Iseconds) search-trends failed (exit $status)" >>"$LOG"
    find "$HERE/var/log" -name "search-trends-$CITY-*.log" -mtime +14 -delete 2>/dev/null || true
    # The exit code goes back to whoever started it, so infra/jobs/run-job.sh can alert.
    exit "$status"
    ;;
  *)
    echo "usage: $0 --print [city] | run [city]" >&2
    exit 2
    ;;
esac
