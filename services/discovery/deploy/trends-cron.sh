#!/usr/bin/env bash
# The cron line for the Instagram trends job. NOT installed by any build step: the server operator runs
# `--install` once, after Nilay's login step and after he switches the job on.
#
#   bash deploy/trends-cron.sh nairobi            print the line (changes nothing)
#   bash deploy/trends-cron.sh nairobi --install  add it to this user's crontab (idempotent, own markers)
#   bash deploy/trends-cron.sh nairobi --remove   take it out again
#
# Hourly, at minute 17 (away from the discovery tick's quarter hours). One run at a time is enforced by the
# job's own lock; a run stops at its request and time budget (40 requests, 50 minutes by default).
set -euo pipefail
CITY="${1:-nairobi}"
MODE="${2:---print}"
[[ "$CITY" =~ ^[a-z][a-z0-9-]{1,40}$ ]] || { echo "city must be a plain id like 'nairobi'" >&2; exit 2; }
[[ "$MODE" == "--print" || "$MODE" == "--install" || "$MODE" == "--remove" ]] || { echo "unknown option $MODE" >&2; exit 2; }
HERE="$(cd "$(dirname "$0")/.." && pwd)"
[[ "$HERE" != *[[:space:]%]* ]] || { echo "the service path must not contain spaces or % (cron cannot run it)" >&2; exit 2; }
BEGIN="# >>> plansy-trends-$CITY >>>"
END="# <<< plansy-trends-$CITY <<<"
# The line goes through infra/jobs/run-job.sh, so a failed run is retried, alerted and checked for freshness.
# JOB_FORCE=1: an operator who runs --install has switched this source on; it is the same job as JOBS_SOURCES_ON="igtrends"
# (do not use both: the jobs installer would add a second line).
RUNJOB="$(cd "$HERE/../.." && pwd)/infra/jobs/run-job.sh"
BLOCK="$BEGIN
17 * * * * JOB_FORCE=1 bash $RUNJOB src-igtrends
$END"
if [[ "$MODE" == "--print" ]]; then echo "$BLOCK"; exit 0; fi

ERR="$(mktemp)"
trap 'rm -f "$ERR"' EXIT
if CURRENT="$(crontab -l 2>"$ERR")"; then
  :
elif grep -qi "no crontab" "$ERR"; then
  CURRENT=""
else
  cat "$ERR" >&2
  echo "Could not read the crontab; nothing changed." >&2
  exit 1
fi
nb="$(printf '%s\n' "$CURRENT" | grep -cxF -- "$BEGIN" || true)"
ne="$(printf '%s\n' "$CURRENT" | grep -cxF -- "$END" || true)"
if [[ "$nb" != "$ne" || "$nb" -gt 1 ]]; then
  echo "The crontab has a broken $CITY trends block (markers do not pair up); fix it by hand. Nothing changed." >&2
  exit 1
fi
CLEAN="$(printf '%s\n' "$CURRENT" | awk -v b="$BEGIN" -v e="$END" '$0==b{skip=1;next} $0==e{skip=0;next} !skip')"
if [[ "$MODE" == "--remove" ]]; then
  if [[ "$nb" == 0 ]]; then echo "No $CITY trends schedule installed; nothing changed."; exit 0; fi
  printf '%s\n' "$CLEAN" | crontab -
  echo "Removed the $CITY trends schedule."
  exit 0
fi
[[ -x "$HERE/.venv/bin/discovery" ]] || { echo "Run 'uv sync --extra trends' in $HERE first." >&2; exit 1; }
"$HERE/.venv/bin/python" -c "import instaloader" 2>/dev/null || { echo "Instaloader is missing: run 'uv sync --extra trends'." >&2; exit 1; }
if [[ -n "$CLEAN" ]]; then
  printf '%s\n%s\n' "$CLEAN" "$BLOCK" | crontab -
else
  printf '%s\n' "$BLOCK" | crontab -
fi
echo "Installed: hourly at :17, run-job.sh src-igtrends (retries, alert, freshness)"
