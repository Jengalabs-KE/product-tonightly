#!/usr/bin/env bash
# Installs (or removes) the discovery schedule in this user's crontab. Idempotent; touches only the
# lines between its own markers. The night window itself (00:00-06:00 server time) is decided by
# `discovery tick` from the city config; cron only wakes it every 15 minutes.
#
#   bash deploy/install-cron.sh nairobi           install or update
#   bash deploy/install-cron.sh nairobi --remove  take it out again
#   bash deploy/install-cron.sh nairobi --print   show the lines, change nothing
set -euo pipefail
CITY="${1:-nairobi}"
MODE="${2:-}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
BEGIN="# >>> plansy-discovery-$CITY >>>"
END="# <<< plansy-discovery-$CITY <<<"
BLOCK="$BEGIN
*/15 * * * * bash $HERE/deploy/tick.sh $CITY
$END"
if [[ "$MODE" == "--print" ]]; then echo "$BLOCK"; exit 0; fi
CURRENT="$(crontab -l 2>/dev/null || true)"
CLEAN="$(printf '%s\n' "$CURRENT" | awk -v b="$BEGIN" -v e="$END" '$0==b{skip=1;next} $0==e{skip=0;next} !skip')"
if [[ "$MODE" == "--remove" ]]; then
  printf '%s\n' "$CLEAN" | sed '/^$/N;/^\n$/D' | crontab -
  echo "Removed the $CITY discovery schedule."
  exit 0
fi
[[ -x "$HERE/.venv/bin/discovery" ]] || { echo "Run 'uv sync' in $HERE first." >&2; exit 1; }
printf '%s\n%s\n' "$CLEAN" "$BLOCK" | sed '/^$/N;/^\n$/D' | crontab -
echo "Installed: every 15 minutes, bash $HERE/deploy/tick.sh $CITY"
