#!/usr/bin/env bash
# Puts the Plansy job units into this user's systemd, or takes them out. Without --apply it only prints.
#
#   bash infra/jobs/systemd/install-systemd.sh                    print the install plan; changes nothing
#   bash infra/jobs/systemd/install-systemd.sh --apply            install and start the three timers
#   bash infra/jobs/systemd/install-systemd.sh --remove           print the removal plan; changes nothing
#   bash infra/jobs/systemd/install-systemd.sh --remove --apply   stop the timers and take the units out
#   bash infra/jobs/systemd/install-systemd.sh --render <dir>     only write the filled-in units into <dir>
#
# The jobs run from the checkout this script is in. No sudo: these are user units.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
SYSTEMCTL=${SYSTEMCTL:-systemctl}
CRONTAB=${CRONTAB:-crontab}
DEST=${SYSTEMD_USER_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user}
UNITS=(plansy-places.service plansy-places.timer plansy-events.service plansy-events.timer
       plansy-trends.service plansy-trends.timer 'plansy-job-alert@.service')
TIMERS=(plansy-places.timer plansy-events.timer plansy-trends.timer)

APPLY=0; REMOVE=0; RENDER=""
while [ $# -gt 0 ]; do
  case "$1" in
    --apply) APPLY=1 ;;
    --remove) REMOVE=1 ;;
    --render) RENDER=${2:-}; [ -n "$RENDER" ] || { echo "--render needs a folder" >&2; exit 2; }; shift ;;
    *) echo "unknown option $1 (use --apply, --remove or --render <dir>)" >&2; exit 2 ;;
  esac
  shift
done
[[ "$ROOT" =~ ^[A-Za-z0-9/_.+-]+$ ]] || { echo "the repo path has characters a unit file cannot hold: $ROOT" >&2; exit 2; }

render() {  # render <dir>
  local u
  mkdir -p "$1"
  for u in "${UNITS[@]}"; do sed "s|@ROOT@|$ROOT|g" "$HERE/$u" >"$1/$u"; done
}

if [ -n "$RENDER" ]; then
  render "$RENDER"
  echo "units written to $RENDER (nothing installed)"
  exit 0
fi

if [ "$REMOVE" = 1 ]; then
  if [ "$APPLY" = 0 ]; then
    echo "PRINT ONLY: nothing is changed. Add --apply to do this:"
    echo "  $SYSTEMCTL --user disable --now ${TIMERS[*]}"
    for u in "${UNITS[@]}"; do echo "  delete $DEST/$u"; done
    echo "  $SYSTEMCTL --user daemon-reload"
    echo "A job that is running at that moment finishes."
    exit 0
  fi
  [ -f "$DEST/plansy-places.timer" ] || { echo "The Plansy job units are not installed in $DEST; nothing changed."; exit 0; }
  "$SYSTEMCTL" --user disable --now "${TIMERS[@]}"
  for u in "${UNITS[@]}"; do rm -f "$DEST/$u"; done
  "$SYSTEMCTL" --user daemon-reload
  echo "Removed the Plansy job units. A job that was running finishes."
  exit 0
fi

# What a job needs before it can run. Only presence and file mode are looked at; no value is read or printed.
MISSING=()
ENV_FILE="$ROOT/infra/jobs/jobs.env"
private() { [ -f "$1" ] && [ -O "$1" ] && [ -z "$(find "$1" -maxdepth 0 -perm /077 2>/dev/null)" ]; }
private "$ENV_FILE" || MISSING+=("$ENV_FILE (yours, mode 600; copy jobs.env.example)")
DISC_ENV="$HOME/.config/plansy/discovery-nairobi.env"
if [ -r "$ENV_FILE" ]; then
  named=$(sed -n 's/^DISCOVERY_ENV_FILE=//p' "$ENV_FILE" | tail -1 | tr -d "\"'")
  named=${named//'${HOME}'/$HOME}; named=${named//'$HOME'/$HOME}
  [ -z "$named" ] || DISC_ENV=$named
fi
private "$DISC_ENV" || MISSING+=("$DISC_ENV (yours, mode 600; services/discovery/README.md)")
[ -x "$ROOT/services/discovery/.venv/bin/discovery" ] || MISSING+=("$ROOT/services/discovery/.venv (run: uv sync, in services/discovery)")
cron=$("$CRONTAB" -l 2>/dev/null || true)
CRON_BLOCK=0
if grep -qE '^# >>> plansy-(jobs|discovery-)' <<<"$cron"; then CRON_BLOCK=1; fi

plan_checks() {
  echo "  jobs run from: $ROOT"
  if [ ${#MISSING[@]} -eq 0 ]; then echo "  needed files:  all present"
  else local m; for m in "${MISSING[@]}"; do echo "  MISSING:       $m"; done; fi
  [ "$CRON_BLOCK" = 0 ] || echo "  CONFLICT:      a Plansy cron schedule is installed; the jobs would be started twice"
}

if [ "$APPLY" = 0 ]; then
  echo "PRINT ONLY: nothing is changed. Add --apply to do this:"
  plan_checks
  for u in "${UNITS[@]}"; do echo "  write $DEST/$u"; done
  echo "  $SYSTEMCTL --user daemon-reload"
  echo "  $SYSTEMCTL --user enable --now ${TIMERS[*]}"
  echo "Times (Africa/Nairobi): places Monday 02:40; events every 15 min (sources once a night); trends hourly at :20."
  for u in "${UNITS[@]}"; do echo; echo "--- $u"; sed "s|@ROOT@|$ROOT|g" "$HERE/$u"; done
  exit 0
fi

if [ "$CRON_BLOCK" = 1 ]; then
  plan_checks >&2
  echo "Take the cron schedule out first (infra/jobs/install-cron.sh --remove, or the discovery one). Nothing changed." >&2
  exit 1
fi
if [ ${#MISSING[@]} -gt 0 ]; then
  plan_checks >&2
  echo "A job would fail at once without these. Nothing changed." >&2
  exit 1
fi
render "$DEST"
"$SYSTEMCTL" --user daemon-reload
"$SYSTEMCTL" --user enable --now "${TIMERS[@]}"
echo "Installed: places weekly (Mon 02:40), events every 15 min, trends hourly (:20), Nairobi time."
echo "Set JOBS_EXPECTED=1 in infra/monitoring/monitoring.env, so the health check knows the jobs should run."
