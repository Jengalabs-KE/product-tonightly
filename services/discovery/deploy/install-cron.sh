#!/usr/bin/env bash
# Installs (or removes) the discovery schedule in this user's crontab. Idempotent; touches only the
# lines between its own markers and leaves every other line exactly as it was. The night window itself
# (00:00-06:00 server time) is decided by `discovery tick` from the city config; cron only wakes it
# every 15 minutes.
#
#   bash deploy/install-cron.sh nairobi           install or update
#   bash deploy/install-cron.sh nairobi --remove  take it out again
#   bash deploy/install-cron.sh nairobi --print   show the lines, change nothing
set -euo pipefail
CITY="${1:-nairobi}"
MODE="${2:-}"
[[ "$CITY" =~ ^[a-z][a-z0-9-]{1,40}$ ]] || { echo "city must be a plain id like 'nairobi'" >&2; exit 2; }
[[ -z "$MODE" || "$MODE" == "--remove" || "$MODE" == "--print" ]] || { echo "unknown option $MODE" >&2; exit 2; }
HERE="$(cd "$(dirname "$0")/.." && pwd)"
[[ "$HERE" != *[[:space:]%]* ]] || { echo "the service path must not contain spaces or % (cron cannot run it)" >&2; exit 2; }
BEGIN="# >>> plansy-discovery-$CITY >>>"
END="# <<< plansy-discovery-$CITY <<<"
BLOCK="$BEGIN
*/15 * * * * bash $HERE/deploy/tick.sh $CITY
$END"
if [[ "$MODE" == "--print" ]]; then echo "$BLOCK"; exit 0; fi

# Read the current crontab. "No crontab yet" is fine; any other failure stops here, so a crontab that
# could not be read is never replaced.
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

# Our block must be whole (a begin marker without its end would swallow the lines after it).
nb="$(printf '%s\n' "$CURRENT" | grep -cxF -- "$BEGIN" || true)"
ne="$(printf '%s\n' "$CURRENT" | grep -cxF -- "$END" || true)"
if [[ "$nb" != "$ne" || "$nb" -gt 1 ]]; then
  echo "The crontab has a broken $CITY discovery block (markers do not pair up); fix it by hand. Nothing changed." >&2
  exit 1
fi
CLEAN="$(printf '%s\n' "$CURRENT" | awk -v b="$BEGIN" -v e="$END" '$0==b{skip=1;next} $0==e{skip=0;next} !skip')"

if [[ "$MODE" == "--remove" ]]; then
  if [[ "$nb" == 0 ]]; then echo "No $CITY discovery schedule installed; nothing changed."; exit 0; fi
  printf '%s\n' "$CLEAN" | crontab -
  echo "Removed the $CITY discovery schedule."
  exit 0
fi
[[ -x "$HERE/.venv/bin/discovery" ]] || { echo "Run 'uv sync' in $HERE first." >&2; exit 1; }
if [[ -n "$CLEAN" ]]; then
  printf '%s\n%s\n' "$CLEAN" "$BLOCK" | crontab -
else
  printf '%s\n' "$BLOCK" | crontab -
fi
echo "Installed: every 15 minutes, bash $HERE/deploy/tick.sh $CITY"
