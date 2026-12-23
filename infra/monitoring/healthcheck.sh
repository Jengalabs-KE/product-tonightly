#!/usr/bin/env bash
# Plansy staging health check. Read-only: it looks, it never changes anything.
# A person (or the server's cron, once the Mac switches it on) runs it on jenga-cloud.
#
#   bash infra/monitoring/healthcheck.sh [--dry-run] [--alert] [--fixture DIR] [--json]
#
#   (no flag)     run every check against staging and print one line each
#   --dry-run     list every check and the command it would run; call nothing (no network, no docker)
#   --alert       also send an alert if a check is WARN or FAIL (routes: infra/monitoring/alert.sh).
#                 Sends once, repeats after ALERT_REPEAT_MINUTES, and says "recovered" once.
#   --fixture DIR read canned answers from DIR instead of staging (used to test this script; not allowed with --alert)
#   --json        print the result as one JSON line (for other tools)
#
# Exit code: 0 all OK (SKIP and WARN are allowed), 1 any FAIL, 2 bad usage.
# Settings: names only, in infra/monitoring/monitoring.env (server only, git-ignored). See the example.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
ENV_FILE="${MONITORING_ENV_FILE:-$HERE/monitoring.env}"

DRY=0; ALERT=0; JSON=0; FIXTURE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --alert) ALERT=1 ;;
    --json) JSON=1 ;;
    --fixture) FIXTURE=${2:?--fixture needs a folder}; shift ;;
    -h|--help) sed -n 2,17p "$0"; exit 0 ;;
    *) echo "Unknown argument: $1 (see --help)" >&2; exit 2 ;;
  esac
  shift
done
[ -z "$FIXTURE" ] || [ -d "$FIXTURE" ] || { echo "Fixture folder not found: $FIXTURE" >&2; exit 2; }
# A fixture run is a test. It must never send real alerts or write the real alert state.
[ -z "$FIXTURE" ] || [ "$ALERT" = 0 ] || { echo "--alert cannot be used with --fixture (a test must not page the team)." >&2; exit 2; }

# Settings file: read only if present. Values are never printed.
if [ -f "$ENV_FILE" ]; then set -a; . "$ENV_FILE"; set +a; fi

PORT=${STAGING_PORT:-5188}
[[ "$PORT" =~ ^518[0-9]$ ]] || { echo "STAGING_PORT must be 5180-5189 (repo rule 6)." >&2; exit 2; }
BASE=${HC_BASE_URL:-http://127.0.0.1:$PORT}
DB=${STAGING_DB:-tonightly_staging}
DB_CONTAINER=${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}
# Prefix for psql. Default runs it inside the Supabase container. A test can set PG_PREFIX=env.
PG_PREFIX=${PG_PREFIX:-docker exec -i $DB_CONTAINER}
# Container names of the staging stack (project plansy-staging). Logs are read with `docker logs`, which needs no compose variables.
API_CONTAINER=${STAGING_API_CONTAINER:-plansy-staging-api-1}
WORKER_CONTAINER=${STAGING_WORKER_CONTAINER:-plansy-staging-worker-1}
BACKUPS=${STAGING_BACKUPS:-$ROOT/infra/staging/backups}
STATE_DIR=${MONITORING_STATE_DIR:-${XDG_STATE_HOME:-$HOME/.local/state}/plansy-monitoring}

# Thresholds (all can be changed in monitoring.env)
WORKER_STALE_SECONDS=${WORKER_STALE_SECONDS:-120}      # no heartbeat for this long = worker down
QUEUE_LAG_WARN_SECONDS=${QUEUE_LAG_WARN_SECONDS:-300}  # oldest ready job waiting this long = WARN
QUEUE_LAG_FAIL_SECONDS=${QUEUE_LAG_FAIL_SECONDS:-900}  # ... FAIL
JOB_STUCK_MINUTES=${JOB_STUCK_MINUTES:-10}             # the worker itself frees locks after 10
FAILED_JOBS_WARN=${FAILED_JOBS_WARN:-1}                # failed jobs in the last hour
FAILED_JOBS_FAIL=${FAILED_JOBS_FAIL:-10}
ERRORS_WARN=${ERRORS_WARN:-5}                          # "error" log lines in the last LOG_MINUTES
ERRORS_FAIL=${ERRORS_FAIL:-50}
LOG_MINUTES=${LOG_MINUTES:-10}
TAKEDOWN_WARN_HOURS=${TAKEDOWN_WARN_HOURS:-6}          # open takedown due within this many hours = WARN
DISK_WARN_PCT=${DISK_WARN_PCT:-80}
DISK_FAIL_PCT=${DISK_FAIL_PCT:-90}
BACKUP_MAX_AGE_HOURS=${BACKUP_MAX_AGE_HOURS:-48}
DELETION_LIST_MAX_MINUTES=${DELETION_LIST_MAX_MINUTES:-60}  # the list is copied every 5 minutes; older than this, a restore could bring someone back
BACKUP_FRESH_MINUTES=${BACKUP_FRESH_MINUTES:-10}       # a dump written in the last N minutes may still be being written: not judged unreadable
DRILL_MAX_AGE_DAYS=${DRILL_MAX_AGE_DAYS:-30}           # plan/06: a restore drill in the last 30 days
PLACES_JOB_MAX_HOURS=${PLACES_JOB_MAX_HOURS:-192}      # places refresh weekly: red after 8 days without a good run
EVENTS_JOB_MAX_HOURS=${EVENTS_JOB_MAX_HOURS:-7}        # the events job wakes every 15 minutes; a night tick may hold the lock up to 6 h (+15 min)
EVENTS_NIGHT_MAX_HOURS=${EVENTS_NIGHT_MAX_HOURS:-30}   # events refresh nightly: red when the newest night report is older
TRENDS_MAX_MINUTES=${TRENDS_MAX_MINUTES:-130}          # trends refresh hourly
JOBS_STATE_DIR=${JOBS_STATE_DIR:-${XDG_STATE_HOME:-$HOME/.local/state}/plansy-jobs}
ALERT_REPEAT_MINUTES=${ALERT_REPEAT_MINUTES:-60}
SKIP_WARN_RUNS=${SKIP_WARN_RUNS:-6}                    # a check that is SKIP this many runs in a row becomes a WARN (6 runs = 30 min at */5)

RESULTS=()   # "name|STATUS|detail"
add() { RESULTS+=("$1|$2|$3"); }

# ---- Data sources: each one reads staging, or a fixture file. Only these touch the outside. ----
sh_psql() { $PG_PREFIX psql -X -q -tA -F '|' -v ON_ERROR_STOP=1 -U postgres -d "$DB" -c "$1"; }
src() { # src <name> <command...>: print the fixture file if there is one, else run the command
  local name=$1; shift
  if [ -n "$FIXTURE" ]; then
    [ -f "$FIXTURE/$name" ] || return 3
    cat "$FIXTURE/$name"
  else "$@"; fi
}
src_api_health() { src api-health.json curl -fsS --max-time 8 "$BASE/_api/health"; }
src_api_version() { src api-version.json curl -fsS --max-time 8 "$BASE/_api/version"; }
src_web_status() { src web.status curl -s -o /dev/null --max-time 10 -w '%{http_code}' "$BASE/"; }
src_db_ping() { src db.ping sh_psql "select 1"; }
src_worker_age() { src worker.age_seconds sh_psql "select coalesce(extract(epoch from now() - max(seen_at))::bigint::text, 'none') from public.worker_heartbeats"; }
# Failed: dropped in the last hour, or out of tries and still tried again (a plan's deadline, which the worker never drops).
src_jobs() { src jobs.tsv sh_psql "select
    count(*) filter (where state='queued' and run_at <= now()),
    coalesce(extract(epoch from now() - min(run_at) filter (where state='queued' and run_at <= now()))::bigint, 0),
    count(*) filter (where state='running' and locked_at < now() - interval '$JOB_STUCK_MINUTES minutes'),
    count(*) filter (where (state='failed' and finished_at > now() - interval '1 hour') or (state='queued' and attempts >= max_attempts) or (state='running' and attempts > max_attempts)),
    coalesce((select string_agg(kind || ' x' || n, ', ') from (select kind, count(*) n from public.jobs
       where (state='failed' and finished_at > now() - interval '1 hour') or (state='queued' and attempts >= max_attempts) or (state='running' and attempts > max_attempts) group by kind order by 2 desc limit 3) k), '')
  from public.jobs where state in ('queued','running','failed')"; }
src_takedowns() { src takedowns.tsv sh_psql "select
    count(*) filter (where due_at < now()),
    count(*) filter (where due_at >= now() and due_at < now() + interval '$TAKEDOWN_WARN_HOURS hours')
  from public.takedown_requests where state in ('received','escalated')"; }
src_budget() { src budget.tsv sh_psql "select service, breaker_state from public.budget_days
  where day = (now() at time zone 'Africa/Nairobi')::date and breaker_state <> 'ok' order by service"; }
src_errors_cmd() { # count "error" log lines of both app containers; fails if either log can not be read
  local c n total=0
  for c in "$API_CONTAINER" "$WORKER_CONTAINER"; do
    n=$(docker logs --since "${LOG_MINUTES}m" "$c" 2>&1 | grep -c '"level":"error"' || true)
    docker inspect "$c" >/dev/null 2>&1 || return 1
    total=$((total + n))
  done
  echo "$total"
}
src_errors() { src errors.count src_errors_cmd; }
src_disk_cmd() { # line 1: used % of the repo's filesystem; line 2 (if readable): used % of Docker's data filesystem
  df -P "$ROOT" | awk 'NR==2 {gsub("%","",$5); print $5}'
  local droot; droot=$(docker info --format '{{.DockerRootDir}}' 2>/dev/null) || droot=""
  if [ -n "$droot" ] && df -P "$droot" >/dev/null 2>&1; then df -P "$droot" | awk 'NR==2 {gsub("%","",$5); print $5}'; fi
}
src_disk() { src disk.pct src_disk_cmd; }
# The nightly backup, the deletion list and deploy.sh's dump are three things, each judged on its own: a fresh dump must never
# hide a nightly backup that stopped working or a list nobody copies.
src_backup_age_cmd() { # the newest nightly encrypted backup: "<hours>", "unreadable <hours>" or "none"
  local f n h t named
  f=$({ ls -1 "$BACKUPS"/nightly/plansy-*.backup.gpg 2>/dev/null || true; } | awk '{n = $0; sub(/\.backup\.gpg$/, "", n); print substr(n, length(n) - 15) "\t" $0}' | sort | tail -1 | cut -f2-)
  [ -n "$f" ] || { echo none; return 0; }
  # Its age: the time in its name or the file's own, whichever is older (a copied or touched file is not a new backup).
  t=$(stat -c %Y "$f"); n=${f%.backup.gpg}; n=${n: -16}
  if [[ "$n" =~ ^([0-9]{4})([0-9]{2})([0-9]{2})T([0-9]{2})([0-9]{2})([0-9]{2})Z$ ]]; then
    named=$(date -u -d "${BASH_REMATCH[1]}-${BASH_REMATCH[2]}-${BASH_REMATCH[3]} ${BASH_REMATCH[4]}:${BASH_REMATCH[5]}:${BASH_REMATCH[6]}" +%s 2>/dev/null) && [ "$named" -lt "$t" ] && t=$named
  fi
  h=$(( ($(date +%s) - t) / 3600 ))
  # Its checksum file says whether it is still whole (no key needed; the weekly drill opens it).
  if [ -f "$f.sha256" ] && [ "$(sha256sum "$f" | cut -d' ' -f1)" = "$(cut -d' ' -f1 "$f.sha256")" ]; then echo "$h"; else echo "unreadable $h"; fi
}
src_deletions_cmd() { # minutes since the deletion list was copied out of the database, or "none"
  local t; t=$(stat -c %Y "$BACKUPS/deletion-list.gpg" 2>/dev/null) || { echo none; return 0; }
  echo $(( ($(date +%s) - t) / 60 ))
}
src_dump_age_cmd() { # the newest plain .dump (deploy.sh writes one at each deploy): "<hours>", "unreadable <hours>", "unchecked <hours>" or "none"
  local f; f=$(ls -1t "$BACKUPS"/*.dump "$BACKUPS"/nightly/*.dump 2>/dev/null | head -1 || true)
  [ -n "$f" ] || { echo none; return 0; }
  local h=$(( ($(date +%s) - $(stat -c %Y "$f")) / 3600 ))
  # Read the whole archive (pg_restore -f /dev/null needs no database). --list is not enough: it only reads the table of contents at the
  # start, so a dump cut off at 85% still passes it. A file already proved readable (same name, size, time) is not read again.
  local sig; sig="$f $(stat -c '%s %Y' "$f")"
  if [ -f "$STATE_DIR/backup-verified" ] && [ "$(cat "$STATE_DIR/backup-verified")" = "$sig" ]; then echo "$h"; return 0; fi
  local elog rc=0; elog=$(mktemp)
  $PG_PREFIX pg_restore -f /dev/null <"$f" >/dev/null 2>"$elog" || rc=$?
  if [ "$rc" = 0 ]; then
    rm -f "$elog"
    { [ "$ALERT" = 1 ] && mkdir -p "$STATE_DIR" && printf '%s' "$sig" >"$STATE_DIR/backup-verified"; } 2>/dev/null || true
    echo "$h"
  elif ! grep -Eq '^pg_restore: ' "$elog"; then
    # pg_restore did not start (container down, docker exec refused) and printed nothing of its own: we could not check, so no verdict.
    # Any line from pg_restore itself (cut off, "could not uncompress data", "possibly corrupt archive", another language) means it ran
    # and found the file damaged.
    rm -f "$elog"; echo "unchecked $h"
  elif [ $(( $(date +%s) - $(stat -c %Y "$f") )) -lt $(( BACKUP_FRESH_MINUTES * 60 )) ]; then
    # Written a moment ago: it may still be being written. Not judged, not cached as verified.
    rm -f "$elog"; echo "unchecked $h"
  else rm -f "$elog"; echo "unreadable $h"; fi
}
src_backup_age() { src backup.age_hours src_backup_age_cmd; }
src_deletions() { src deletions.age_minutes src_deletions_cmd; }
src_dump_age() { src deploy-dump.age_hours src_dump_age_cmd; }
src_drill_age_cmd() { # "<days since the last PASS>", "failed [<time of the latest FAIL line>]", "notrun" or "none"
  local f="$BACKUPS/drill-log.tsv" r kind ts
  [ -f "$f" ] || { echo none; return 0; }
  # The state comes from the latest PASS or FAIL line (file order = time order). NOTRUN lines never hide a FAIL.
  r=$(awk -F'\t' '$2=="PASS" {p=NR; t=$1} $2=="FAIL" {fl=NR; ft=$1} $2=="NOTRUN" {n=NR}
    END { if (fl > p) print "failed " ft; else if (!p) print (n ? "notrun" : "none"); else if (n > p) print "notrun"; else print "pass " t }' "$f")
  read -r kind ts <<<"$r"
  if [ "$kind" = pass ]; then date -u -d "$ts" +%s >/dev/null 2>&1 && echo $(( ($(date +%s) - $(date -u -d "$ts" +%s)) / 86400 )) || echo none
  else echo "${kind:-none}"; fi
}
src_drill_age() { src drill.age_days src_drill_age_cmd; }
# Scheduled jobs (infra/jobs): hours since the last good run of a job, from the runner's own record.
# "none expected": never ran, but the plansy-jobs schedule is installed (or JOBS_EXPECTED=1), so it should have.
# "none": never ran and not switched on yet.
src_job_age_cmd() {
  local f="$JOBS_STATE_DIR/$1.last_ok" t
  if [ -f "$f" ] && t=$(cut -f1 "$f") && num "$t"; then echo $(( ($(date +%s) - t) / 3600 )); return 0; fi
  if [ "${JOBS_EXPECTED:-0}" = 1 ] || crontab -l 2>/dev/null | grep -qxF '# >>> plansy-jobs >>>'; then echo "none expected"; else echo none; fi
}
src_job_places() { src job-places.age_hours src_job_age_cmd places; }
src_job_events() { src job-events.age_hours src_job_age_cmd events; }
# Data sources (infra/jobs/sources.conf) switched on in JOBS_SOURCES_ON. All are off unless named there.
src_sources_on_cmd() {
  if [ -n "${JOBS_SOURCES_ON:-}" ]; then echo "$JOBS_SOURCES_ON"; return 0; fi
  local f=${JOBS_ENV_FILE:-$ROOT/infra/jobs/jobs.env}
  [ -f "$f" ] && sed -n 's/^JOBS_SOURCES_ON=//p' "$f" | tail -1 | tr -d "\"'" || true
}
src_sources_on() { src jobs.sources_on src_sources_on_cmd; }
src_sources_paused() { # keys (from the list given) that are paused or opted out in public.sources, one per line
  local keys; keys=$(printf "'%s'," "$@"); keys=${keys%,}
  src sources.paused sh_psql "select key from public.sources where key in ($keys) and (paused or opted_out) order by key"
}
src_events_night() { src events-night.age_hours sh_psql "select coalesce((extract(epoch from now() - max(finished_at)) / 3600)::bigint::text, 'none')
  from public.discovery_nights where finished_at is not null"; }
src_trends() { src trends.age_minutes sh_psql "select coalesce((extract(epoch from now() - max(last_run_at)) / 60)::bigint::text, 'none') from ranking.trending_runs"; }
# The URL is a secret: it goes in on stdin as a curl config, so it never shows in the process list.
src_heartbeat_ping() { printf 'url = "%s"\n' "$(sed 's/[\\"]/\\&/g' <<<"$HEARTBEAT_PING_URL")" | curl -K - -fsS --max-time 8 -o /dev/null; }

# Checks, in the order shown. Name, what it reads, the rule.
CHECKS=(
 "api|GET \$BASE/_api/health through the front door|OK if HTTP 200 and ok=true"
 "web|GET \$BASE/ through the front door|OK if HTTP 200"
 "database|select 1 on $DB (inside $DB_CONTAINER), and the API's own database field|OK if both say up"
 "worker|public.worker_heartbeats: seconds since the newest heartbeat (read in the database, so it works with the API down)|FAIL if no heartbeat for ${WORKER_STALE_SECONDS}s"
 "queue|public.jobs: ready jobs waiting, stuck running jobs|WARN at ${QUEUE_LAG_WARN_SECONDS}s lag, FAIL at ${QUEUE_LAG_FAIL_SECONDS}s or a job stuck over ${JOB_STUCK_MINUTES} min"
 "failed_jobs|public.jobs failed in the last hour, or out of tries and still tried again, by kind|WARN at ${FAILED_JOBS_WARN}, FAIL at ${FAILED_JOBS_FAIL}"
 "errors|\"level\":\"error\" lines in the API and worker logs, last ${LOG_MINUTES} min|WARN at ${ERRORS_WARN}, FAIL at ${ERRORS_FAIL}"
 "takedowns|public.takedown_requests open past due_at (the 24-hour promise)|FAIL if any is overdue, WARN if one is due within ${TAKEDOWN_WARN_HOURS}h"
 "budget|public.budget_days breaker for today (Nairobi)|WARN at warn_70, FAIL if tripped"
 "disk|df of the repo folder and of Docker's data folder (docker info)|WARN at ${DISK_WARN_PCT}%, FAIL at ${DISK_FAIL_PCT}%"
 "backup|the newest nightly encrypted backup in infra/staging/backups/nightly: its age, and the file against its checksum|FAIL if there is none, if it is damaged or cut off, or older than ${BACKUP_MAX_AGE_HOURS}h (a .dump never counts)"
 "deletions|the age of the deletion list, infra/staging/backups/deletion-list.gpg|FAIL if there is none or it is over ${DELETION_LIST_MAX_MINUTES} min old"
 "deploy_dump|the newest plain .dump in infra/staging/backups (written by deploy.sh), read in full with pg_restore|FAIL if it is damaged or cut off; SKIP if pg_restore could not run or it is under ${BACKUP_FRESH_MINUTES} min old and unreadable; OK if there is none"
 "drill|infra/staging/backups/drill-log.tsv (written by backup-drill.sh)|state from the latest PASS or FAIL line: FAIL if that is a FAIL. WARN if a NOTRUN is newer than the last PASS (and no FAIL came after it), if only NOTRUN lines exist, if the last PASS is older than ${DRILL_MAX_AGE_DAYS} days, or none"
 "places_job|the places job's last good run (infra/jobs: \$JOBS_STATE_DIR/places.last_ok)|FAIL if older than ${PLACES_JOB_MAX_HOURS}h, or never ran while the schedule is installed; OK (not switched on) if never ran and not installed"
 "events_job|the events job's last good run (events.last_ok) and the newest finished night in public.discovery_nights|FAIL if the job's last good run is older than ${EVENTS_JOB_MAX_HOURS}h or the newest night report older than ${EVENTS_NIGHT_MAX_HOURS}h (once switched on)"
 "places_<source>|per-source marks (places-<source>.last_ok): Overture, OSM, FSQ, Wikidata, judged once they have loaded|FAIL if a source that loaded before was not loaded or confirmed current within ${PLACES_JOB_MAX_HOURS}h"
 "src_<name>|each data source named in JOBS_SOURCES_ON (infra/jobs/sources.conf): its last good run, and whether public.sources has it paused|FAIL if older than that source's grace (daily 50h, weekly 192h, hourly 3h); WARN if switched on but paused; none are on by default"
 "trends|newest hour stored in ranking.trending_runs (the worker's trending_hourly schedule)|FAIL if older than ${TRENDS_MAX_MINUTES} min; WARN if none yet"
)

if [ "$DRY" = 1 ]; then
  echo "Plansy staging health check: DRY RUN. Nothing is called: no network, no docker, no database."
  echo "Front door: $BASE   Database: $DB in $DB_CONTAINER"
  n=0
  for c in "${CHECKS[@]}"; do
    n=$((n + 1)); IFS='|' read -r name what rule <<<"$c"
    printf '[%d] %-10s reads: %s\n               rule: %s\n' "$n" "$name" "${what//\\\$BASE/$BASE}" "$rule"
  done
  if [ "$ALERT" = 1 ]; then
    echo "[+] alert     routes (names only): ${ALERT_ROUTES:-log}   repeat after ${ALERT_REPEAT_MINUTES} min"
    echo "              would run: bash infra/monitoring/alert.sh <WARN|FAIL|RECOVERED> <subject> (dry run: not run)"
  fi
  [ -z "${HEARTBEAT_PING_URL:-}" ] || echo "[+] heartbeat ping to the URL named HEARTBEAT_PING_URL after a clean run (dry run: not run)"
  echo "Dry run finished: ${#CHECKS[@]} checks listed, nothing changed."
  exit 0
fi

# ---- Run the checks ----
num() { [[ "${1:-}" =~ ^[0-9]+$ ]]; }
FIX_NOTE=""; [ -z "$FIXTURE" ] || FIX_NOTE=" (fixture)"

api_json=""; api_err=""
if api_json=$(src_api_health 2>&1); then
  if jq -e . >/dev/null 2>&1 <<<"$api_json"; then
    ok=$(jq -r '.ok' <<<"$api_json")
    if [ "$ok" = true ]; then
      ver=$(src_api_version 2>/dev/null | jq -r '"v" + .version + " " + ((.commit // "no-commit")[0:8])' 2>/dev/null || true)
      add api OK "HTTP 200, ok=true${ver:+, $ver}"
    else add api FAIL "answered but ok=$ok"; fi
  else add api FAIL "answered something that is not JSON"; api_json=""; fi
else add api FAIL "no answer from $BASE/_api/health"; api_json=""; fi

code=$(src_web_status 2>/dev/null || true); code=${code: -3}; [[ "$code" =~ ^[0-9]{3}$ ]] || code=000
if [ "$code" = 200 ]; then add web OK "HTTP 200"; else add web FAIL "HTTP $code from $BASE/"; fi

dbping=$(src_db_ping 2>/dev/null || true)
api_db=$([ -n "$api_json" ] && jq -r '.database' <<<"$api_json" || echo unknown)
if [ "$dbping" = 1 ] && [ "$api_db" = ok ]; then add database OK "$DB answers; the API reaches it"
elif [ "$dbping" = 1 ] && [ "$api_db" = unknown ]; then add database WARN "$DB answers; the API gave no answer to confirm it"
elif [ "$dbping" = 1 ]; then add database FAIL "$DB answers, but the API says database=$api_db"
else add database FAIL "$DB does not answer select 1${api_db:+ (API says database=$api_db)}"; fi

# The worker says it is alive in the database (public.worker_heartbeats); read it there, so this still works when the API is down.
wage=$(src_worker_age 2>/dev/null || true)
if [ "$wage" = none ]; then add worker FAIL "no worker has ever said it is alive"
elif num "$wage"; then
  if [ "$wage" -gt "$WORKER_STALE_SECONDS" ]; then add worker FAIL "last heartbeat ${wage}s ago (limit ${WORKER_STALE_SECONDS}s)"
  else add worker OK "last heartbeat ${wage}s ago"; fi
else add worker FAIL "could not read public.worker_heartbeats"; fi

if jobs=$(src_jobs 2>/dev/null) && IFS='|' read -r ready lag stuck failed kinds <<<"$jobs" && num "${ready:-}" && num "${lag:-}" && num "${stuck:-}" && num "${failed:-}"; then
  st=OK; msg="$ready ready, oldest waiting ${lag}s, $stuck stuck"
  if [ "$stuck" -gt 0 ] || [ "$lag" -ge "$QUEUE_LAG_FAIL_SECONDS" ]; then st=FAIL
  elif [ "$lag" -ge "$QUEUE_LAG_WARN_SECONDS" ]; then st=WARN; fi
  add queue "$st" "$msg"
  st=OK; [ "$failed" -ge "$FAILED_JOBS_WARN" ] && st=WARN; [ "$failed" -ge "$FAILED_JOBS_FAIL" ] && st=FAIL
  add failed_jobs "$st" "$failed in the last hour or still failing${kinds:+ ($kinds)}"
else add queue FAIL "could not read public.jobs"; add failed_jobs SKIP "could not read public.jobs"; fi

if errs=$(src_errors 2>/dev/null) && num "$errs"; then
  st=OK; [ "$errs" -ge "$ERRORS_WARN" ] && st=WARN; [ "$errs" -ge "$ERRORS_FAIL" ] && st=FAIL
  add errors "$st" "$errs error lines in the last ${LOG_MINUTES} min"
else add errors SKIP "could not read the container logs"; fi

if td=$(src_takedowns 2>/dev/null) && IFS='|' read -r over soon <<<"$td" && num "${over:-}" && num "${soon:-}"; then
  if [ "$over" -gt 0 ]; then add takedowns FAIL "$over open past the 24-hour clock, $soon more due within ${TAKEDOWN_WARN_HOURS}h"
  elif [ "$soon" -gt 0 ]; then add takedowns WARN "$soon due within ${TAKEDOWN_WARN_HOURS}h"
  else add takedowns OK "none overdue or due soon"; fi
else add takedowns FAIL "could not read public.takedown_requests"; fi

if bud=$(src_budget 2>/dev/null); then
  if grep -q '|tripped' <<<"$bud"; then add budget FAIL "tripped: $(grep '|tripped' <<<"$bud" | cut -d'|' -f1 | paste -sd, -)"
  elif [ -n "$bud" ]; then add budget WARN "70% reached: $(cut -d'|' -f1 <<<"$bud" | paste -sd, -)"
  else add budget OK "no breaker raised today"; fi
else add budget FAIL "could not read public.budget_days"; fi

if disk_out=$(src_disk 2>/dev/null) && repo_pct=$(head -n 1 <<<"$disk_out") && num "$repo_pct"; then
  docker_pct=$(sed -n 2p <<<"$disk_out"); pct=$repo_pct; detail="${repo_pct}% used (repo folder)"
  if num "$docker_pct"; then
    [ "$docker_pct" -le "$pct" ] || pct=$docker_pct
    detail="${repo_pct}% used (repo folder), ${docker_pct}% (Docker data)"
  else detail="$detail; Docker's own data folder could not be read"; fi
  st=OK; [ "$pct" -ge "$DISK_WARN_PCT" ] && st=WARN; [ "$pct" -ge "$DISK_FAIL_PCT" ] && st=FAIL
  add disk "$st" "$detail"
else add disk SKIP "could not read df"; fi

bk=$(src_backup_age 2>/dev/null || echo none)
if [[ "$bk" =~ ^unreadable\ ([0-9]+)$ ]]; then add backup FAIL "the newest nightly backup (${BASH_REMATCH[1]}h old) does not match its checksum: damaged or cut off"
elif num "$bk"; then
  if [ "$bk" -gt "$BACKUP_MAX_AGE_HOURS" ]; then add backup FAIL "the newest nightly backup is ${bk}h old (limit ${BACKUP_MAX_AGE_HOURS}h): run infra/monitoring/nightly-backup.sh --apply and see why cron does not"
  else add backup OK "the newest nightly backup is ${bk}h old and whole"; fi
else add backup FAIL "there is no nightly backup in infra/staging/backups/nightly: run infra/monitoring/nightly-backup.sh --apply (a .dump from deploy.sh does not count)"; fi
dl=$(src_deletions 2>/dev/null || echo none)
if ! num "$dl"; then add deletions FAIL "there is no deletion list, so nothing can be restored: run infra/monitoring/deletion-list.sh sync --apply"
elif [ "$dl" -gt "$DELETION_LIST_MAX_MINUTES" ]; then add deletions FAIL "the deletion list was last copied out ${dl} min ago (limit ${DELETION_LIST_MAX_MINUTES}): run infra/monitoring/deletion-list.sh sync --apply and see why cron does not"
else add deletions OK "the deletion list was copied out ${dl} min ago"; fi
dd=$(src_dump_age 2>/dev/null || echo none)
if [[ "$dd" =~ ^unreadable\ ([0-9]+)$ ]]; then add deploy_dump FAIL "the newest dump (${BASH_REMATCH[1]}h old) is not a readable archive (pg_restore could not read it all): it may be cut off"
elif [[ "$dd" =~ ^unchecked\ ([0-9]+)$ ]]; then add deploy_dump SKIP "could not check the newest dump (${BASH_REMATCH[1]}h old): pg_restore did not run, or the dump is still being written"
elif num "$dd"; then add deploy_dump OK "the newest dump is ${dd}h old"
else add deploy_dump OK "none kept (deploy.sh writes one at each deploy)"; fi

dr=$(src_drill_age 2>/dev/null || echo none)
if num "$dr"; then
  if [ "$dr" -gt "$DRILL_MAX_AGE_DAYS" ]; then add drill WARN "last passing restore drill ${dr} days ago (limit ${DRILL_MAX_AGE_DAYS})"
  else add drill OK "last passing restore drill ${dr} days ago"; fi
elif [ "$dr" = notrun ]; then add drill WARN "the latest restore drill could not start (see the last line of infra/staging/backups/drill-log.tsv); run it by hand once the stack is up"
elif [ "${dr%% *}" = failed ]; then add drill FAIL "the restore drill${dr#failed} FAILED: run grep FAIL infra/staging/backups/drill-log.tsv | tail -1"
else add drill WARN "no passing restore drill on record"; fi

# Scheduled jobs (infra/jobs). A job that has never run is only red once its schedule is installed.
job_line() { # job_line <check name> <age or none...> <limit hours> <what>
  local name=$1 age=$2 limit=$3 what=$4
  if num "$age"; then
    if [ "$age" -gt "$limit" ]; then add "$name" FAIL "last good $what ${age}h ago (limit ${limit}h): see docs/runbooks/scheduled-jobs.md"
    else add "$name" OK "last good $what ${age}h ago"; fi
  elif [ "$age" = "none expected" ]; then add "$name" FAIL "the schedule is installed but no good $what is on record"
  elif [ "$age" = none ]; then add "$name" OK "not switched on yet (no run record, no schedule installed)"
  else add "$name" SKIP "could not read the run record"; fi
}
job_line places_job "$(src_job_places 2>/dev/null || echo unreadable)" "$PLACES_JOB_MAX_HOURS" "places run"
ev=$(src_job_events 2>/dev/null || echo unreadable); night=$(src_events_night 2>/dev/null || echo unreadable)
job_line events_job "$ev" "$EVENTS_JOB_MAX_HOURS" "events run"
if [ "${RESULTS[-1]%%|*}" = events_job ] && [ "$(cut -d'|' -f2 <<<"${RESULTS[-1]}")" = OK ] && [ "$ev" != none ]; then
  # The job runs every 15 minutes; the real "daily" proof is the night report.
  if num "$night" && [ "$night" -gt "$EVENTS_NIGHT_MAX_HOURS" ]; then
    RESULTS[-1]="events_job|FAIL|the newest night report is ${night}h old (limit ${EVENTS_NIGHT_MAX_HOURS}h): events did not refresh last night"
  elif [ "$night" = none ]; then RESULTS[-1]="events_job|FAIL|no night report on record in public.discovery_nights"
  elif num "$night"; then RESULTS[-1]="${RESULTS[-1]}; newest night report ${night}h ago"
  else RESULTS[-1]="events_job|SKIP|could not read public.discovery_nights"; fi
fi
# Per source, not per group: a source that loaded before but has not been confirmed current within the grace is red,
# even when the places job as a whole kept exiting 0. Judged only once the source has a mark (the group line covers "never").
for ps in overture osm fsq wikidata; do
  pa=$(src job-places-$ps.age_hours src_job_age_cmd "places-$ps" 2>/dev/null || echo unreadable)
  if num "$pa"; then
    if [ "$pa" -gt "$PLACES_JOB_MAX_HOURS" ]; then add "places_$ps" FAIL "last loaded or confirmed current ${pa}h ago (limit ${PLACES_JOB_MAX_HOURS}h): paused, skipped or failing while the rest of the job ran; see docs/runbooks/scheduled-jobs.md"
    else add "places_$ps" OK "last loaded or confirmed current ${pa}h ago"; fi
  fi
done
# Data sources switched on in JOBS_SOURCES_ON: each has its own freshness line (grace from sources.conf).
on=$(src_sources_on 2>/dev/null || true); on=${on//,/ }
if [ -z "${on// /}" ]; then add sources_on OK "no per-source job is switched on (JOBS_SOURCES_ON is empty)"
else
  keys=(); declare -A keyof
  for sname in $on; do
    row=$(grep -v '^#' "$ROOT/infra/jobs/sources.conf" 2>/dev/null | awk -F'|' -v n="$sname" '$1==n {print; exit}')
    if [ -z "$row" ]; then add "src_$sname" FAIL "named in JOBS_SOURCES_ON but not in infra/jobs/sources.conf"; continue; fi
    IFS='|' read -r _ _ grace _ _ skey _ <<<"$row"
    if ! num "$grace"; then add "src_$sname" WARN "switched on but has no schedule or freshness rule (by hand only)"; continue; fi
    job_line "src_$sname" "$(src job-src-$sname.age_hours src_job_age_cmd "src-$sname" 2>/dev/null || echo unreadable)" "$grace" "$sname run"
    if [ "$skey" != "-" ]; then keys+=("$skey"); keyof[$skey]=$sname; fi
  done
  if [ ${#keys[@]} -gt 0 ]; then
    if pz=$(src_sources_paused "${keys[@]}" 2>/dev/null); then
      for k in $pz; do add "src_${keyof[$k]}_switch" WARN "switched on in JOBS_SOURCES_ON but paused or opted out in public.sources ($k): it runs and loads nothing"; done
    else add sources_paused SKIP "could not read public.sources"; fi
  fi
fi
tr=$(src_trends 2>/dev/null || echo unreadable)
if num "$tr"; then
  if [ "$tr" -gt "$TRENDS_MAX_MINUTES" ]; then add trends FAIL "newest trending hour stored ${tr} min ago (limit ${TRENDS_MAX_MINUTES}): the worker's trending_hourly job is not running"
  else add trends OK "newest trending hour stored ${tr} min ago"; fi
elif [ "$tr" = none ]; then add trends WARN "no trending hour stored yet"
else add trends SKIP "could not read ranking.trending_runs"; fi

# A check that can not look (SKIP) never alerts by itself. If it stays SKIP for SKIP_WARN_RUNS runs in a row, it becomes a WARN, so a broken check does not hide forever.
# Counted only for scheduled runs (--alert), in the state folder; a plain run writes nothing.
if [ "$ALERT" = 1 ] && [ -z "$FIXTURE" ]; then
  mkdir -p "$STATE_DIR"; skf="$STATE_DIR/skip-counts"; new_skf=$(mktemp "$STATE_DIR/.skip.XXXXXX"); NEW=()
  for r in "${RESULTS[@]}"; do
    IFS='|' read -r name status detail <<<"$r"
    if [ "$status" = SKIP ]; then
      n=$(awk -v k="$name" '$1==k {print $2}' "$skf" 2>/dev/null || true); n=$(( ${n:-0} + 1 ))
      echo "$name $n" >>"$new_skf"
      if [ "$n" -ge "$SKIP_WARN_RUNS" ]; then r="$name|WARN|skipped $n runs in a row, so nobody can see it: $detail"; fi
    fi
    NEW+=("$r")
  done
  mv -f "$new_skf" "$skf"; RESULTS=("${NEW[@]}")
fi

# ---- Report ----
worst=OK
for r in "${RESULTS[@]}"; do
  IFS='|' read -r name status detail <<<"$r"
  case "$status" in FAIL) worst=FAIL ;; WARN) [ "$worst" = FAIL ] || worst=WARN ;; esac
done
if [ "$JSON" = 1 ]; then
  printf '%s\n' "${RESULTS[@]}" | jq -Rn --arg w "$worst" '{overall:$w, checks:[inputs|split("|")|{name:.[0],status:.[1],detail:(.[2:]|join("|"))}]}' -c
else
  echo "Plansy staging health$FIX_NOTE: $worst   ($BASE, $(date -u +%Y-%m-%dT%H:%M:%SZ))"
  for r in "${RESULTS[@]}"; do IFS='|' read -r name status detail <<<"$r"; printf '  %-5s %-11s %s\n' "$status" "$name" "$detail"; done
fi

# ---- Alert (once per problem, repeat later, say when it is over) ----
# A job that infra/jobs/run-job.sh has already alerted (<job>.failing) is not sent again from here, at once or as
# a repeat: its line stays red in the report, and the runner says "recovered" itself.
# The mark counts only while the runner is alive: it renews the mark's time on each run that still fails. A mark
# older than the job's own limit (schedule removed, cron dead) holds nothing back.
told_by_runner() { # told_by_runner <check name>
  local job hours t
  case "$1" in
    places_job|places_overture|places_osm|places_fsq|places_wikidata) job=places; hours=$PLACES_JOB_MAX_HOURS ;;
    events_job) job=events; hours=$EVENTS_JOB_MAX_HOURS ;;
    trends) job=trends; hours=3 ;;   # the watch runs hourly
    src_*) job="src-${1#src_}"   # the source's grace, third column of sources.conf
      hours=$(awk -F'|' -v n="${1#src_}" '$1==n {print $3; exit}' "$ROOT/infra/jobs/sources.conf" 2>/dev/null || true) ;;
    *) return 1 ;;
  esac
  num "$hours" && t=$(stat -c %Y "$JOBS_STATE_DIR/$job.failing" 2>/dev/null) && [ $(( $(date +%s) - t )) -le $(( hours * 3600 )) ]
}
if [ "$ALERT" = 1 ]; then
  mkdir -p "$STATE_DIR"
  sf="$STATE_DIR/last-alert"
  level=OK; subject=""; body=""; told=""
  for r in "${RESULTS[@]}"; do
    IFS='|' read -r name status detail <<<"$r"
    case "$status" in FAIL|WARN) ;; *) continue ;; esac
    if [ "$status" = FAIL ] && told_by_runner "$name"; then told+="$name "; continue; fi
    [ "$status" = FAIL ] && level=FAIL || { [ "$level" = FAIL ] || level=WARN; }
    subject+="$name($status) "; body+="$status $name: $detail"$'\n'
  done
  sig=$(printf '%s' "$subject" | sha256sum | cut -c1-16)
  now_s=$(date +%s)
  [ -z "$told" ] || echo "The job runner has already sent the alert for: $told(not sent again)."
  # "level" leaves out what the runner alerted, so the end of everything else is said even while such a job is red.
  if [ "$level" = OK ]; then
    if [ -f "$sf" ]; then
      r_subject="Plansy staging is healthy again"; r_body="All checks are OK now."
      if [ -n "$told" ]; then
        r_subject="Plansy staging: other checks OK again, still failing: ${told% }"
        r_body="All other checks are OK now. Still failing (the job runner has sent that alert): ${told% }."
      fi
      bash "$HERE/alert.sh" RECOVERED "$r_subject" <<<"$r_body" && rm -f "$sf"
    fi
  else
    last_sig=""; last_t=0
    [ -f "$sf" ] && IFS=' ' read -r last_sig last_t <"$sf" || true
    if [ "$sig" != "$last_sig" ] || [ $(( now_s - ${last_t:-0} )) -ge $(( ALERT_REPEAT_MINUTES * 60 )) ]; then
      bash "$HERE/alert.sh" "$level" "Plansy staging: $level ${subject}" <<<"${body%$'\n'}" && echo "$sig $now_s" >"$sf"
    else echo "Alert already sent for this problem; next repeat after ${ALERT_REPEAT_MINUTES} min."; fi
  fi
fi

# Dead-man's switch: tell an outside watcher we ran and nothing FAILed. If this stops, it alerts us.
if [ -n "${HEARTBEAT_PING_URL:-}" ] && [ "$worst" != FAIL ] && [ -z "$FIXTURE" ]; then src_heartbeat_ping || echo "Heartbeat ping failed (non-fatal)." >&2; fi

[ "$worst" != FAIL ]
