#!/usr/bin/env bash
# Breaks a made-up job on purpose, then repairs it, and checks what was sent: one FAIL alert for the broken job
# (not one per run), then one RECOVERED from the next good run.
#
#   bash infra/jobs/alert-drill.sh [--dry-run]
#
# Safe to run anywhere: everything is in a temporary folder, no settings file is read, and the only routes are a
# log there and a stand-in receiver on this machine (infra/monitoring/standin-receiver.py). No real job, source,
# database or person is touched. Exit 0 the drill passed, 1 it did not, 2 bad usage.
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
case "${1:-}" in
  "") ;;
  --dry-run)
    echo "Alert drill: DRY RUN, nothing is run."
    echo "  job:       a made-up job 'drill' through infra/jobs/run-job.sh: broken for 3 runs, then repaired for 2"
    echo "  routes:    a log in a temporary folder and a stand-in receiver on 127.0.0.1"
    echo "  passes if: exactly one FAIL and then one RECOVERED arrive at both"
    exit 0 ;;
  *) echo "usage: alert-drill.sh [--dry-run]" >&2; exit 2 ;;
esac

T=$(mktemp -d); RECEIVER=""
cleanup() { [ -z "$RECEIVER" ] || kill "$RECEIVER" 2>/dev/null; rm -rf "${T:?}"; }
trap cleanup EXIT

python3 "$ROOT/infra/monitoring/standin-receiver.py" --out "$T/received.jsonl" --port-file "$T/port" &
RECEIVER=$!
for _ in $(seq 100); do [ -s "$T/port" ] && break; sleep 0.1; done
[ -s "$T/port" ] || { echo "the stand-in receiver did not start" >&2; exit 1; }
PORT=$(cat "$T/port")

# Nothing of the machine's own settings may reach this run: the drill must never page a person.
unset JOBS_ALERT_SH JOB_FINAL_CODES JOB_TIMEOUT JOB_PRUNE
export JOBS_ENV_FILE=/nonexistent MONITORING_ENV_FILE=/nonexistent JOBS_STATE_DIR="$T/state" MONITORING_STATE_DIR="$T/mon"
export ALERT_ROUTES=log,ntfy NTFY_URL="http://127.0.0.1:$PORT" NTFY_TOPIC=drill ALERT_LOG="$T/alerts.log" ALERT_DRY_RUN=0
export no_proxy=127.0.0.1 NO_PROXY=127.0.0.1 JOB_ATTEMPTS=3 JOB_BACKOFF_SECONDS=0 JOB_DISK_GUARD=""

job() { bash "$HERE/run-job.sh" drill -- test -e "$T/repaired" >>"$T/runs.out" 2>&1; }
codes=""
for _ in 1 2 3; do job; codes+="$? "; done       # broken on purpose
touch "$T/repaired"
for _ in 1 2; do job; codes+="$? "; done         # repaired

touch "$T/alerts.log" "$T/received.jsonl"
echo "Run exit codes (3 broken, 2 repaired): $codes"
echo "Alert log:"; cut -d'|' -f1 "$T/alerts.log" | sed 's/^/  /'
echo "Stand-in receiver got:"; sed -nE 's/.*"title": "([^"]*)".*/  \1/p' "$T/received.jsonl"

count() { grep -c -- "$1" "$2"; }
if [ "$codes" = "1 1 1 0 0 " ] &&
   [ "$(count ' FAIL Plansy job drill' "$T/alerts.log")" = 1 ] && [ "$(count ' RECOVERED Plansy job drill' "$T/alerts.log")" = 1 ] &&
   [ "$(count '"title": "\[FAIL\] Plansy job drill' "$T/received.jsonl")" = 1 ] &&
   [ "$(count '"title": "\[RECOVERED\] Plansy job drill' "$T/received.jsonl")" = 1 ] &&
   [ "$(wc -l <"$T/received.jsonl")" = 2 ]; then
  echo "Drill passed: one alert for the broken job, one RECOVERED after the repair."
  exit 0
fi
echo "Drill FAILED. What the runs printed:" >&2
cat "$T/runs.out" >&2
exit 1
