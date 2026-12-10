#!/usr/bin/env bash
# The events job: one discovery tick for the city (EVENTS_CITY, default nairobi).
# run-job.sh runs this (lock, retries, timeout, disk guard, alert); cron starts it every 15 minutes.
# The tick itself decides what to do: inside the night window (00:00-06:00 server time by default) it reads
# every source due tonight, once a night, under its robots and opt-out rules; outside it, only re-checks and the
# night report. So events refresh once a day, and the health check turns red when no night report is fresh.
#
#   bash infra/jobs/job-events.sh [--dry-run]
#
# Settings: the discovery env file (DISCOVERY_ENV_FILE, default ~/.config/plansy/discovery-<city>.env), read by tick.sh.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
CITY=${EVENTS_CITY:-nairobi}
[[ "$CITY" =~ ^[a-z][a-z0-9-]{1,40}$ ]] || { echo "EVENTS_CITY must be a plain id like nairobi" >&2; exit 2; }
if [ "${1:-}" = --dry-run ]; then
  echo "  events step: bash services/discovery/deploy/tick.sh $CITY (night window and robots rules: discovery's own)"
  env_file=${DISCOVERY_ENV_FILE:-$HOME/.config/plansy/discovery-$CITY.env}
  if [ -f "$env_file" ]; then echo "  settings:  $env_file (found)"; else echo "  settings:  $env_file is MISSING: a real run would fail and alert"; fi
  exit 0
fi
exec bash "$ROOT/services/discovery/deploy/tick.sh" "$CITY"
