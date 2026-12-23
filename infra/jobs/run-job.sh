#!/usr/bin/env bash
# Runs one scheduled server job: places (weekly), events (daily night batch) or trends (hourly watch).
# Cron starts it (see install-cron.sh); a person can start it by hand the same way.
#
#   bash infra/jobs/run-job.sh <places|events|trends> [--dry-run]
#   bash infra/jobs/run-job.sh src-<source> [--dry-run]     one data source from infra/jobs/sources.conf; does nothing
#                                                           unless the source is named in JOBS_SOURCES_ON (all are off)
#   bash infra/jobs/run-job.sh <name> -- <command...>      any other command under the same rules (tests use this)
#
# What every job gets:
#   lock      a second start while the job runs does nothing (exit 0, "already running")
#   retries   JOB_ATTEMPTS tries (default 3), waiting JOB_BACKOFF_SECONDS, then twice that, ... between them
#   timeout   each try is stopped after JOB_TIMEOUT (default per job, see job_defaults)
#   record    one line per run in <state>/runs.tsv: started, job, result, attempts, seconds, exit code;
#             <state>/<job>.last_ok holds the time of the last good run (the health check reads it)
#   alert     one FAIL alert through infra/monitoring/alert.sh after the last failed try, not again while it
#             keeps failing, and one RECOVERED alert on the next good run
#   disk      a job that downloads data does not start when its disk is at JOB_DISK_MAX_PCT (80) or more; it alerts
#   pruning   its own logs older than JOB_LOG_KEEP_DAYS (14), and the downloads the job names (JOB_PRUNE)
#
# --dry-run prints the plan (command, lock, retries, disk guard, alert routes) and runs nothing.
# Settings: infra/jobs/jobs.env (server only, git-ignored; see jobs.env.example). Names only, never values.
# Exit: 0 good run, dry run or already running; 1 the job failed or was held back by the disk guard; 2 bad usage.
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
ENV_FILE="${JOBS_ENV_FILE:-$HERE/jobs.env}"
if [ -f "$ENV_FILE" ]; then
  # The settings file holds database addresses: refuse one that others can read, or that is not ours.
  if [ -n "$(find "$ENV_FILE" -maxdepth 0 -perm /077 2>/dev/null)" ] || [ ! -O "$ENV_FILE" ]; then
    echo "$ENV_FILE must be owned by this user and mode 600 (chmod 600 $ENV_FILE); not started." >&2; exit 2
  fi
  # A badly quoted value makes the shell print part of it, so it is tried first with all output thrown away.
  bash -eu -c '. "$1"' _ "$ENV_FILE" >/dev/null 2>&1 \
    || { echo "$ENV_FILE could not be read (put values in single quotes); not started." >&2; exit 2; }
  set -a; . "$ENV_FILE"; set +a
fi
ALERT_SH=${JOBS_ALERT_SH:-$ROOT/infra/monitoring/alert.sh}
STATE=${JOBS_STATE_DIR:-${XDG_STATE_HOME:-$HOME/.local/state}/plansy-jobs}

usage() { sed -n 2,24p "$0" >&2; exit 2; }
NAME=${1:-}; shift || true
[[ "$NAME" =~ ^[a-z][a-z0-9-]{1,30}$ ]] || usage
DRY=0; CMD=()
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --) shift; CMD=("$@"); break ;;
    *) echo "Unknown argument: $1" >&2; usage ;;
  esac
  shift
done

# Per-job defaults. Any of them can be changed in jobs.env or the environment.
DEF_TIMEOUT=1h; DEF_GUARD=""; DEF_PRUNE=""
case "$NAME" in
  places) DEF_TIMEOUT=4h; DEF_GUARD="$ROOT/services/ingest"; DEF_PRUNE="$ROOT/services/ingest/data:21" ;;
  events) DEF_TIMEOUT=6h; DEF_GUARD="$ROOT/services/discovery" ;;
  trends) DEF_TIMEOUT=5m ;;
esac
FINAL_CODES=${JOB_FINAL_CODES-}   # exit codes that are a deliberate stop, not a fault: no retry, straight to the alert
[ "$NAME" = places ] && FINAL_CODES=${JOB_FINAL_CODES-1}   # a drift stop (exit 1) must not pull Overpass again
# The tick exits 3 for a failed night or step: it tries the sources again itself, 15 minutes later.
[ "$NAME" = events ] && FINAL_CODES=${JOB_FINAL_CODES-3}
SOURCE_ENTRY=""
if [[ "$NAME" == src-* ]]; then
  SRC=${NAME#src-}
  SOURCE_ENTRY=$(grep -v '^#' "$HERE/sources.conf" | awk -F'|' -v n="$SRC" '$1==n {print; exit}')
  [ -n "$SOURCE_ENTRY" ] || { echo "No source named $SRC in infra/jobs/sources.conf" >&2; exit 2; }
  IFS='|' read -r _ _ _ s_timeout s_final _ s_cmd <<<"$SOURCE_ENTRY"
  DEF_TIMEOUT=$s_timeout
  [ "$s_final" = "-" ] || FINAL_CODES=${JOB_FINAL_CODES-$s_final}
  case " ${JOBS_SOURCES_ON:-} " in *" $SRC "*) SRC_ON=1 ;; *) SRC_ON=0 ;; esac
  if [ "$SRC_ON" = 0 ] && [ "${JOB_FORCE:-0}" != 1 ] && [ "$DRY" = 0 ]; then
    echo "Source $SRC is off (not in JOBS_SOURCES_ON); nothing run."
    exit 0
  fi
  if [ ${#CMD[@]} -eq 0 ]; then
    [ -n "$s_cmd" ] || { echo "Source $SRC has no scheduled command (by hand only); nothing run." >&2; exit 2; }
    read -ra CMD <<<"${s_cmd//@ROOT@/$ROOT}"
  fi
fi
if [ ${#CMD[@]} -eq 0 ]; then
  case "$NAME" in
    places|events|trends) CMD=(bash "$HERE/job-$NAME.sh") ;;
    *) echo "No built-in job named $NAME; give the command after --" >&2; exit 2 ;;
  esac
fi
ATTEMPTS=${JOB_ATTEMPTS:-3}
BACKOFF=${JOB_BACKOFF_SECONDS:-60}
TIMEOUT=${JOB_TIMEOUT:-$DEF_TIMEOUT}
GUARD=${JOB_DISK_GUARD-$DEF_GUARD}     # empty = this job downloads nothing, no disk guard
MAX_PCT=${JOB_DISK_MAX_PCT:-80}
PRUNE=${JOB_PRUNE-$DEF_PRUNE}           # "dir:days" (comma list): files in dir older than days are deleted after a run
LOG_KEEP=${JOB_LOG_KEEP_DAYS:-14}
[[ "$ATTEMPTS" =~ ^[1-9][0-9]?$ && "$BACKOFF" =~ ^[0-9]+$ && "$MAX_PCT" =~ ^[0-9]+$ && "$LOG_KEEP" =~ ^[0-9]+$ ]] \
  || { echo "JOB_ATTEMPTS, JOB_BACKOFF_SECONDS, JOB_DISK_MAX_PCT and JOB_LOG_KEEP_DAYS must be whole numbers" >&2; exit 2; }

if [ "$DRY" = 1 ]; then
  echo "Job $NAME: DRY RUN, nothing is run."
  echo "  command:   ${CMD[*]}"
  echo "  lock:      $STATE/$NAME.lock (a second start does nothing)"
  echo "  tries:     $ATTEMPTS, waiting ${BACKOFF}s and doubling between them; each try stopped after $TIMEOUT"
  if [ -n "$GUARD" ]; then echo "  disk:      does not start at ${MAX_PCT}% or more used on $GUARD"
  else echo "  disk:      no guard (downloads nothing)"; fi
  echo "  pruning:   logs older than ${LOG_KEEP} days${PRUNE:+; downloads: $PRUNE (dir:days)}"
  [ -z "$SOURCE_ENTRY" ] || echo "  source:    $SRC is $([ "${SRC_ON:-0}" = 1 ] && echo ON || echo OFF) (JOBS_SOURCES_ON); an OFF source does nothing when started"
  [ -z "$FINAL_CODES" ] || echo "  no retry:  exit code(s) $FINAL_CODES are a deliberate stop: alert at once"
  echo "  record:    $STATE/runs.tsv and $STATE/$NAME.last_ok"
  echo "  alert:     bash infra/monitoring/alert.sh FAIL|RECOVERED (routes: ${ALERT_ROUTES:-log}); not run in a dry run"
  [ "$NAME" != places ] && [ "$NAME" != events ] && [ "$NAME" != trends ] || bash "$HERE/job-$NAME.sh" --dry-run
  exit 0
fi

export JOBS_STATE_DIR="$STATE" PLANSY_UNDER_RUNJOB=1   # job-places.sh writes per-source marks here; tick.sh leaves alerting to us
# Does this runner's alert reach a person? If so, a job does not post the same failure to its own webhook too.
# alert.sh reads monitoring.env after the environment, so a line there wins. Nothing of the file is printed.
ROUTES=$(bash -c '[ -f "$1" ] && . "$1" >/dev/null 2>&1; printf %s "${ALERT_ROUTES:-log}"' _ "${MONITORING_ENV_FILE:-$ROOT/infra/monitoring/monitoring.env}" 2>/dev/null)
if grep -Eq '(^|,) *(email|whatsapp|ntfy) *(,|$)' <<<"$ROUTES"; then export PLANSY_JOB_PAGES=1; else export PLANSY_JOB_PAGES=0; fi
mkdir -p "$STATE/logs"
LOG="$STATE/logs/$NAME-$(date +%F).log"
say() { printf '%s %s %s\n' "$(date -Iseconds)" "$NAME" "$1" | tee -a "$LOG"; }

# The lock is held for the whole run (all tries). A second start sees it taken and does nothing.
exec 9>"$STATE/$NAME.lock"
if ! flock -n 9; then
  echo "Job $NAME is already running; this start does nothing."
  exit 0
fi

started=$(date +%s); started_iso=$(date -Iseconds)
record() { printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$started_iso" "$NAME" "$1" "$2" "$(( $(date +%s) - started ))" "$3" >>"$STATE/runs.tsv"; }
FAILING="$STATE/$NAME.failing"

# One FAIL alert per problem: the marker says one was sent. It is written only if the alert went out,
# so a route that failed is tried again on the next run.
# Each run that still fails renews the marker's time: the health check trusts it only while it is recent.
alert_fail() {
  if [ -f "$FAILING" ]; then touch "$FAILING"; say "still failing; the alert was already sent"; return; fi
  # pipefail: the pipe fails when alert.sh fails, whatever tee does.
  if bash "$ALERT_SH" FAIL "Plansy job $NAME: $1" <<<"$2" 2>&1 | tee -a "$LOG"; then
    printf '%s\t%s\n' "$(date -Iseconds)" "$1" >"$FAILING"
  fi
}

prune() {
  find "$STATE/logs" -maxdepth 1 -type f -name '*.log' -mtime +"$LOG_KEEP" -delete 2>/dev/null || true
  local spec dir days
  IFS=',' read -ra specs <<<"$PRUNE"
  for spec in "${specs[@]}"; do
    dir=${spec%:*}; days=${spec##*:}
    [ -d "$dir" ] && [[ "$days" =~ ^[0-9]+$ ]] || continue
    find "$dir" -maxdepth 1 -type f -mtime +"$days" -print -delete 2>/dev/null | sed 's/^/pruned /' >>"$LOG" || true
  done
}

# Disk guard: read df for the job's folder. At MAX_PCT or more the download is not started.
if [ -n "$GUARD" ]; then
  pct=$(df -P "$GUARD" 2>/dev/null | awk 'NR==2 {gsub("%","",$5); print $5}')
  if ! [[ "$pct" =~ ^[0-9]+$ ]]; then
    say "could not read the disk use of $GUARD; not started"
    record disk_unknown 0 1
    alert_fail "not started: disk use unknown" "The $NAME job did not start: df could not read $GUARD. Log: $LOG"
    exit 1
  fi
  if [ "$pct" -ge "$MAX_PCT" ]; then
    say "disk at ${pct}% (limit ${MAX_PCT}%); not started"
    record skipped_disk 0 1
    alert_fail "not started, disk at ${pct}%" "The $NAME job downloads data and did not start: the disk holding $GUARD is ${pct}% full (limit ${MAX_PCT}%). Free space (docs/runbooks/full-disk.md), then run it again. Log: $LOG"
    prune
    exit 1
  fi
fi

container_running() { [ -n "$(timeout 30 docker ps -q --filter "name=^$1\$" 2>/dev/null)" ]; }

# `timeout` stops only the docker client; the import inside the container can go on writing. So after a failed or
# timed-out try the named container (services/ingest/bin/run.sh reads PLANSY_JOB_CONTAINER) is removed, and the next
# try starts only when it is gone. Returns 1 if it is still running after three tries to remove it.
stop_container() {
  command -v docker >/dev/null 2>&1 || return 0
  local n=$1 i
  for i in 1 2 3; do
    container_running "$n" || return 0
    say "stopping container $n left running by try $attempt"
    timeout 60 docker rm -f "$n" >>"$LOG" 2>&1 || true
  done
  ! container_running "$n"
}

attempt=0; rc=1; wait_s=$BACKOFF
while [ "$attempt" -lt "$ATTEMPTS" ]; do
  attempt=$((attempt + 1))
  # systemd's run id is at the end, so stop-leftovers.sh removes only the container of its own run.
  export PLANSY_JOB_CONTAINER="plansy-job-$NAME-$$-$attempt${INVOCATION_ID:+-$INVOCATION_ID}"
  say "try $attempt of $ATTEMPTS: ${CMD[*]}"
  timeout --kill-after=60 "$TIMEOUT" "${CMD[@]}" >>"$LOG" 2>&1; rc=$?
  [ "$rc" = 0 ] && break
  if [ "$rc" = 124 ]; then say "try $attempt timed out after $TIMEOUT"; else say "try $attempt failed (exit $rc)"; fi
  case ",$FINAL_CODES," in *",$rc,"*) say "exit $rc is a deliberate stop; not tried again"; stop_container "$PLANSY_JOB_CONTAINER" || true; break ;; esac
  if ! stop_container "$PLANSY_JOB_CONTAINER"; then
    say "container $PLANSY_JOB_CONTAINER is still running and will not stop; not starting another try"
    break
  fi
  if [ "$attempt" -lt "$ATTEMPTS" ]; then sleep "$wait_s"; wait_s=$((wait_s * 2)); fi
done

if [ "$rc" = 0 ]; then
  say "ok after $attempt tries"
  record ok "$attempt" 0
  printf '%s\t%s\n' "$(date +%s)" "$(date -Iseconds)" >"$STATE/$NAME.last_ok"
  if [ -f "$FAILING" ]; then
    if bash "$ALERT_SH" RECOVERED "Plansy job $NAME is working again" <<<"The $NAME job ran fine after $attempt tries." 2>&1 | tee -a "$LOG"; then
      rm -f "$FAILING"
    fi
  fi
  prune
  exit 0
fi
result=failed; [ "$rc" = 124 ] && result=timeout
record "$result" "$attempt" "$rc"
say "$result after $attempt tries (exit $rc)"
tries=tries; times=times; [ "$attempt" != 1 ] || { tries=try; times=time; }
alert_fail "failed after $attempt $tries" "The $NAME job failed $attempt $times (last exit $rc$([ "$rc" = 124 ] && echo ", timed out after $TIMEOUT")). It runs again at its next time. Log: $LOG"
prune
exit 1
