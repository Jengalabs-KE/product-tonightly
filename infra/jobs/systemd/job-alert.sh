#!/usr/bin/env bash
# The failure alert behind OnFailure= in the Plansy job units.
#
#   bash infra/jobs/systemd/job-alert.sh <job> [exit-status] [result]
#
# systemd passes the exit status and result as MONITOR_EXIT_STATUS and MONITOR_SERVICE_RESULT; the arguments are
# for a run by hand.
# It always writes one line to <state>/unit-failures.tsv: time (Nairobi), job, result, exit status.
# It sends an alert through infra/monitoring/alert.sh only if none is out for this job. run-job.sh alerts for the
# failures it sees itself and leaves <state>/<job>.failing; this is the backstop for what it cannot report (a time
# limit, a kill, a settings file it refused). The same mark means the next good run says RECOVERED.
# The alert holds the job name, time, result and exit status. No log lines, settings or user data.
# Exit: 0 recorded (and alerted, or already alerted); 1 the alert did not go out; 2 bad usage.
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
JOB=${1:-}
[[ "$JOB" =~ ^[a-z][a-z0-9-]{1,30}$ ]] || { echo "usage: job-alert.sh <job> [exit-status] [result]" >&2; exit 2; }
STATUS=${2:-${MONITOR_EXIT_STATUS:-unknown}}
RESULT=${3:-${MONITOR_SERVICE_RESULT:-unknown}}
# A number or a signal name, and a systemd result word. Anything else is not repeated.
[[ "$STATUS" =~ ^[A-Za-z0-9]{1,20}$ ]] || STATUS=unknown
[[ "$RESULT" =~ ^[a-z-]{1,30}$ ]] || RESULT=unknown

# The state folder as run-job.sh picks it. jobs.env is not run here (it holds database addresses, and a broken
# one is a failure this script must still report): only its JOBS_STATE_DIR line is read.
ENV_FILE=${JOBS_ENV_FILE:-$ROOT/infra/jobs/jobs.env}
from_file=""
if [ -r "$ENV_FILE" ]; then
  from_file=$(sed -nE 's/^(export )?JOBS_STATE_DIR=//p' "$ENV_FILE" | tail -1)
  case "$from_file" in   # as the shell reads it: a quoted value ends at its quote, a bare one at the first space
    \"*) from_file=${from_file#\"}; from_file=${from_file%%\"*} ;;
    \'*) from_file=${from_file#\'}; from_file=${from_file%%\'*} ;;
    *) from_file=${from_file%%[[:space:];]*} ;;
  esac
  from_file=${from_file/#\~\//$HOME/}
  from_file=${from_file//'${HOME}'/$HOME}
  from_file=${from_file//'$HOME'/$HOME}
fi
STATE=${from_file:-${JOBS_STATE_DIR:-${XDG_STATE_HOME:-$HOME/.local/state}/plansy-jobs}}
ALERT_SH=${JOBS_ALERT_SH:-$ROOT/infra/monitoring/alert.sh}
now=$(TZ=Africa/Nairobi date -Iseconds)

mkdir -p "$STATE"
printf '%s\t%s\t%s\t%s\n' "$now" "$JOB" "$RESULT" "$STATUS" >>"$STATE/unit-failures.tsv" \
  || echo "could not write $STATE/unit-failures.tsv" >&2
echo "job $JOB failed: result $RESULT, exit status $STATUS, at $now"

MARK="$STATE/$JOB.failing"
if [ -f "$MARK" ]; then
  echo "an alert for $JOB is already out; recorded only"
  exit 0
fi
body="The $JOB job failed at $now: result $RESULT, exit status $STATUS. It runs again at its next time.
On the server: journalctl --user -u plansy-$JOB.service, and the logs in ${STATE/#$HOME/\~}/logs/.
A run cut off by its time limit is not in runs.tsv; it is in ${STATE/#$HOME/\~}/unit-failures.tsv."
if bash "$ALERT_SH" FAIL "Plansy job $JOB: unit failed" <<<"$body"; then
  printf '%s\t%s\n' "$now" "unit failed" >"$MARK"
  exit 0
fi
echo "the alert for $JOB did not go out; it is tried again at the next failure" >&2
exit 1
