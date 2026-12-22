#!/usr/bin/env bash
# Puts the three scheduled jobs in this user's crontab, or takes them out. Idempotent: it touches only the
# lines between its own markers and leaves every other line exactly as it was. Nothing runs until cron starts it.
#
#   bash infra/jobs/install-cron.sh --print    show the lines, change nothing
#   bash infra/jobs/install-cron.sh            install or update
#   bash infra/jobs/install-cron.sh --remove   take them out again
#
# Times are server time:
#   places  weekly, Monday 02:40          bash infra/jobs/run-job.sh places
#   events  every 15 minutes               bash infra/jobs/run-job.sh events   (the discovery tick decides the night window)
#   trends  hourly, at 20 past             bash infra/jobs/run-job.sh trends   (the worker computes trends; this watches them)
# Data sources (infra/jobs/sources.conf: Instagram trends, TikTok, YouTube, Wikipedia views, Commons, venue crawl, ...):
# ALL OFF. A source gets a cron line only when it is named in JOBS_SOURCES_ON (jobs.env or the environment), for example
#   JOBS_SOURCES_ON="tiktok youtube"
# With the setting empty or missing, the block is exactly the three lines above. Which sources go on is Nilay's decision.
# The old discovery-only block (services/discovery/deploy/install-cron.sh) would run the tick twice: take it out first.
set -euo pipefail
MODE="${1:-}"
[[ -z "$MODE" || "$MODE" == "--remove" || "$MODE" == "--print" ]] || { echo "unknown option $MODE (use --print or --remove)" >&2; exit 2; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
[[ "$ROOT" != *[[:space:]%]* ]] || { echo "the repo path must not contain spaces or % (cron cannot run it)" >&2; exit 2; }
BEGIN="# >>> plansy-jobs >>>"
END="# <<< plansy-jobs <<<"
LOGF='"$HOME/.local/state/plansy-jobs/cron.log"'
ENV_FILE="${JOBS_ENV_FILE:-$ROOT/infra/jobs/jobs.env}"
ON="${JOBS_SOURCES_ON-}"
if [[ -z "$ON" && -f "$ENV_FILE" ]]; then   # read the one setting; the file is not run
  ON="$(sed -n 's/^JOBS_SOURCES_ON=//p' "$ENV_FILE" | tail -1 | tr -d "\"'")"
fi
SRC_LINES=""
for src in $ON; do
  entry="$(grep -v '^#' "$ROOT/infra/jobs/sources.conf" | awk -F'|' -v n="$src" '$1==n {print; exit}')"
  [[ -n "$entry" ]] || { echo "JOBS_SOURCES_ON names $src, which is not in infra/jobs/sources.conf. Nothing changed." >&2; exit 2; }
  IFS='|' read -r _ cron _ _ _ _ cmd <<<"$entry"
  if [[ "$cron" == "-" || -z "$cmd" ]]; then echo "JOBS_SOURCES_ON names $src, which has no schedule (by hand only). Nothing changed." >&2; exit 2; fi
  SRC_LINES+="$cron mkdir -p \"\$HOME/.local/state/plansy-jobs\" && bash $ROOT/infra/jobs/run-job.sh src-$src >>$LOGF 2>&1
"
done
BLOCK="$BEGIN
40 2 * * 1 mkdir -p \"\$HOME/.local/state/plansy-jobs\" && bash $ROOT/infra/jobs/run-job.sh places >>$LOGF 2>&1
*/15 * * * * mkdir -p \"\$HOME/.local/state/plansy-jobs\" && bash $ROOT/infra/jobs/run-job.sh events >>$LOGF 2>&1
20 * * * * mkdir -p \"\$HOME/.local/state/plansy-jobs\" && bash $ROOT/infra/jobs/run-job.sh trends >>$LOGF 2>&1
${SRC_LINES}$END"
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
  echo "The crontab has a broken plansy-jobs block (markers do not pair up); fix it by hand. Nothing changed." >&2
  exit 1
fi
CLEAN="$(printf '%s\n' "$CURRENT" | awk -v b="$BEGIN" -v e="$END" '$0==b{skip=1;next} $0==e{skip=0;next} !skip')"

if [[ "$MODE" == "--remove" ]]; then
  if [[ "$nb" == 0 ]]; then echo "No plansy-jobs schedule installed; nothing changed."; exit 0; fi
  printf '%s\n' "$CLEAN" | crontab -
  echo "Removed the plansy-jobs schedule (places, events, trends)."
  exit 0
fi
UNIT_DIR=${SYSTEMD_USER_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user}
if ls "$UNIT_DIR"/plansy-{places,events,trends}.timer 2>/dev/null | grep -q .; then
  echo "The systemd job units are installed; the jobs would be started twice. Remove them first:" >&2
  echo "  bash infra/jobs/systemd/install-systemd.sh --remove --apply" >&2
  echo "Nothing changed." >&2
  exit 1
fi
if printf '%s\n' "$CLEAN" | grep -q '^# >>> plansy-discovery-'; then
  echo "The discovery-only schedule is installed too; it would run the tick twice. Remove it first:" >&2
  echo "  bash services/discovery/deploy/install-cron.sh nairobi --remove" >&2
  echo "Nothing changed." >&2
  exit 1
fi
if [[ -n "$CLEAN" ]]; then
  printf '%s\n%s\n' "$CLEAN" "$BLOCK" | crontab -
else
  printf '%s\n' "$BLOCK" | crontab -
fi
echo "Installed: places weekly (Mon 02:40), events every 15 min (night window inside), trends watch hourly (:20); sources on: ${ON:-none}."
