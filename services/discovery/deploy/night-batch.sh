#!/usr/bin/env bash
# One night's batch job on the small open model on THIS machine (22:00 to 06:00; see README).
#
#   night-batch.sh [city] [pages|categories]
#
#   pages       (default) venue pages waiting in the queue: python -m discovery.night_batch
#   categories  the T21 category check on a JSON lines file: python -m discovery.category_batch
#
# Settings come from a file outside the repo (NIGHT_BATCH_ENV_FILE, default
# ~/.config/plansy/night-batch-<city>.env), like tick.sh:
#   DISCOVERY_DATABASE_URL=postgresql://...          pages: the database (else the SQLite file in var/)
#   DISCOVERY_LOCAL_ENDPOINT=http://127.0.0.1:8080/v1/chat/completions
#                                                    the model server; this machine only. Unset: nothing is sent
#   DISCOVERY_LOCAL_MODEL=small-open-model           the name the server answers to
#   DISCOVERY_LOCAL_PAGE_CAP=20                      pages a night (optional)
#   DISCOVERY_LOCAL_PAGE_TIMEOUT=120                 seconds a page (optional)
#   NIGHT_BATCH_MAX_LOAD=0.7                         1-minute load per CPU above which nothing is sent (optional)
#   CATEGORY_INPUT=/path/places.jsonl                categories: the places to check
#   CATEGORY_OUTPUT=/path/categories.jsonl           categories: the answers (read first: a rerun goes on)
#   CATEGORY_SPARE=0                                 categories: 1 lets the spare hosts be used IF their keys
#                                                    (CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN, OPENROUTER_API_KEY)
#                                                    are in this file too. Off by default.
#   CATEGORY_SPARE_DAILY_CAP=100                     categories: requests a day for each spare host
# Logs: var/log/night-batch-<city>-<job>-<date>.log, kept 14 days. Nothing here is scheduled: see README
# for an example cron line that a person may add later.
set -euo pipefail
CITY="${1:-nairobi}"
JOB="${2:-pages}"
[[ "$CITY" =~ ^[a-z0-9_-]+$ ]] || { echo "the city must be lower-case letters, digits, - or _" >&2; exit 2; }
HERE="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="${NIGHT_BATCH_ENV_FILE:-$HOME/.config/plansy/night-batch-$CITY.env}"
[[ -f "$ENV_FILE" ]] || { echo "missing $ENV_FILE: nothing is sent" >&2; exit 1; }
# Tried first with all output thrown away: a badly quoted value would be printed in part.
bash -eu -c '. "$1"' _ "$ENV_FILE" >/dev/null 2>&1 \
  || { echo "$ENV_FILE could not be read (put values in single quotes); nothing is sent" >&2; exit 2; }
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
PY="${DISCOVERY_PYTHON:-$HERE/.venv/bin/python}"
VAR="${NIGHT_BATCH_VAR_DIR:-$HERE/var}"
mkdir -p "$VAR/log"
LOG="$VAR/log/night-batch-$CITY-$JOB-$(date +%F).log"
cd "$HERE"

ARGS=(--city "$CITY" --var-dir "$VAR" --max-load "${NIGHT_BATCH_MAX_LOAD:-0.7}")
[[ -n "${NIGHT_BATCH_CONFIG_DIR:-}" ]] && ARGS+=(--config-dir "$NIGHT_BATCH_CONFIG_DIR")
case "$JOB" in
  pages)
    MODULE=discovery.night_batch
    [[ -n "${NIGHT_BATCH_DB:-}" ]] && ARGS+=(--db "$NIGHT_BATCH_DB")
    ;;
  categories)
    MODULE=discovery.category_batch
    [[ -n "${CATEGORY_INPUT:-}" && -n "${CATEGORY_OUTPUT:-}" ]] || {
      echo "categories: set CATEGORY_INPUT and CATEGORY_OUTPUT in $ENV_FILE: nothing is sent" >&2; exit 1; }
    ARGS+=(--input "$CATEGORY_INPUT" --output "$CATEGORY_OUTPUT"
           --spare-daily-cap "${CATEGORY_SPARE_DAILY_CAP:-100}")
    [[ "${CATEGORY_SPARE:-0}" == "1" ]] && ARGS+=(--spare)
    ;;
  *) echo "the job must be pages or categories" >&2; exit 2 ;;
esac

status=0
(
  echo "=== $(date -Iseconds) $JOB"
  # One run at a time per city and job (flock -n gives up at once if one is going; exit 1). The model itself is
  # shared one page at a time through the tick's lock, inside the Python jobs.
  if command -v flock >/dev/null 2>&1; then
    exec flock -n "$VAR/night-batch-$CITY-$JOB.lock" timeout 9h "$PY" -m "$MODULE" "${ARGS[@]}"
  fi
  exec timeout 9h "$PY" -m "$MODULE" "${ARGS[@]}"
) >>"$LOG" 2>&1 || status=$?
if [[ $status -ne 0 ]]; then
  echo "$(date -Iseconds) $JOB failed (exit $status)" >>"$LOG"
fi
find "$VAR/log" -name "night-batch-$CITY-*.log" -mtime +14 -delete 2>/dev/null || true
exit "$status"
