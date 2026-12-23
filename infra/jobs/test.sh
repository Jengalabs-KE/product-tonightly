#!/usr/bin/env bash
# Tests for the scheduled jobs: runner, jobs, crontab installer. No server, no Docker, no network, no database,
# nothing installed, no message sent (ALERT_DRY_RUN=1, a fake crontab and a fake df on PATH).
#
#   bash infra/jobs/test.sh
#
# Exit 0 if every test passed, 1 otherwise.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PASS=0; FAIL=0
pass() { PASS=$((PASS + 1)); printf '  ok    %s\n' "$1"; }
fail() { FAIL=$((FAIL + 1)); printf '  FAIL  %s\n' "$1"; [ -z "${2:-}" ] || printf '%s\n' "$2" | head -12 | sed 's/^/        /'; }
check() { if eval "$2"; then pass "$1"; else fail "$1" "${3:-}"; fi; }

# Every run here: own state folder, no settings files, alerts as a dry run, no waiting between tries.
export JOBS_ENV_FILE=/nonexistent MONITORING_ENV_FILE=/nonexistent ALERT_DRY_RUN=1 ALERT_ROUTES=log
export JOB_BACKOFF_SECONDS=0 JOBS_STATE_DIR="$T/state"
mkdir -p "$T/bin"
run() { bash "$HERE/run-job.sh" "$@"; }
alerts() { grep -c "alert\[dry-run\]: \[$1\]" "$2" || true; }

echo "runner: retries, one alert, recovered"
run demo -- bash -c 'exit 3' >"$T/r1" 2>&1; rc=$?
check "a failing job exits 1" '[ $rc = 1 ]' "$(cat "$T/r1")"
check "it is tried 3 times" '[ "$(grep -c "try [123] of 3" "$T/state/logs/"demo-*.log)" = 3 ]' "$(cat "$T/state/logs/"demo-*.log)"
check "then one FAIL alert" '[ "$(alerts FAIL "$T/r1")" = 1 ]' "$(cat "$T/r1")"
check "the run record says failed after 3 tries" 'tail -1 "$T/state/runs.tsv" | awk -F"\t" '"'"'$2=="demo" && $3=="failed" && $4==3 && $6==3 {ok=1} END {exit !ok}'"'" "$(cat "$T/state/runs.tsv")"
run demo -- bash -c 'exit 3' >"$T/r2" 2>&1
check "failing again sends no second alert" '[ "$(alerts FAIL "$T/r2")" = 0 ] && grep -q "already sent" "$T/r2"' "$(cat "$T/r2")"
# the health check trusts the mark only while it is renewed (by its modification time)
touch -d '5 hours ago' "$T/state/demo.failing"; cp "$T/state/demo.failing" "$T/mark.before"
run demo -- bash -c 'exit 3' >"$T/r2b" 2>&1
check "a run that still fails renews the mark's time, sends nothing and keeps its contents" \
  '[ $(( $(date +%s) - $(stat -c %Y "$T/state/demo.failing") )) -lt 60 ] && [ "$(alerts FAIL "$T/r2b")" = 0 ] && cmp -s "$T/mark.before" "$T/state/demo.failing"' "$(cat "$T/r2b"; ls -l "$T/state/demo.failing")"
run demo -- true >"$T/r3" 2>&1; rc=$?
check "the next good run exits 0 and says RECOVERED once" '[ $rc = 0 ] && [ "$(alerts RECOVERED "$T/r3")" = 1 ]' "$(cat "$T/r3")"
check "last_ok is written, the failing mark is gone" '[ -s "$T/state/demo.last_ok" ] && [ ! -e "$T/state/demo.failing" ]'
run demo -- true >"$T/r4" 2>&1
check "a second good run sends nothing" '[ "$(alerts RECOVERED "$T/r4")" = 0 ] && [ "$(alerts FAIL "$T/r4")" = 0 ]' "$(cat "$T/r4")"
# fails once, then works: retried, no alert
run flaky -- bash -c 'f='"$T"'/flaky.n; n=$(cat "$f" 2>/dev/null || echo 0); echo $((n+1)) >"$f"; [ "$n" -ge 1 ]' >"$T/r5" 2>&1; rc=$?
check "a job that fails once then works: exit 0, 2 tries, no alert" '[ $rc = 0 ] && tail -1 "$T/state/runs.tsv" | grep -q "flaky	ok	2" && [ "$(alerts FAIL "$T/r5")" = 0 ]' "$(cat "$T/r5"; cat "$T/state/runs.tsv")"
# backoff: 1s then 2s between three tries
start=$(date +%s); JOB_BACKOFF_SECONDS=1 run slow -- false >/dev/null 2>&1; took=$(( $(date +%s) - start ))
check "backoff doubles: 3 failed tries take at least 3 s" '[ "$took" -ge 3 ]' "took ${took}s"
# timeout
JOB_TIMEOUT=1 JOB_ATTEMPTS=1 run hang -- sleep 5 >"$T/r6" 2>&1; rc=$?
check "a try longer than JOB_TIMEOUT is stopped and recorded as timeout" '[ $rc = 1 ] && tail -1 "$T/state/runs.tsv" | grep -q "hang	timeout	1"' "$(cat "$T/r6"; tail -2 "$T/state/runs.tsv")"

echo "runner: lock"
run locked -- bash -c "touch $T/locked.started; sleep 3" >"$T/l1" 2>&1 &
bg=$!
for _ in $(seq 50); do [ -e "$T/locked.started" ] && break; sleep 0.1; done
run locked -- bash -c "touch $T/locked.second" >"$T/l2" 2>&1; rc=$?
wait "$bg"
check "a second start while it runs does nothing (exit 0, command not run)" '[ $rc = 0 ] && grep -q "already running" "$T/l2" && [ ! -e "$T/locked.second" ]' "$(cat "$T/l2")"
check "only one run is recorded" '[ "$(grep -c "	locked	" "$T/state/runs.tsv")" = 1 ]'

echo "runner: disk guard"
cat >"$T/bin/df" <<'EOF'
#!/usr/bin/env bash
echo "Filesystem 1024-blocks Used Available Capacity Mounted on"
echo "/dev/fake 100 ${FAKE_DF_PCT} 1 ${FAKE_DF_PCT}% /"
EOF
chmod +x "$T/bin/df"
PATH="$T/bin:$PATH" FAKE_DF_PCT=80 JOB_DISK_GUARD="$T" run dl -- bash -c "touch $T/dl.ran" >"$T/d1" 2>&1; rc=$?
check "at 80% a download job does not start (exit 1, command not run)" '[ $rc = 1 ] && [ ! -e "$T/dl.ran" ] && grep -q "not started" "$T/d1"' "$(cat "$T/d1")"
check "and it alerts once, naming the disk" '[ "$(alerts FAIL "$T/d1")" = 1 ] && grep -q "disk at 80%" "$T/d1"' "$(cat "$T/d1")"
check "the run record says skipped_disk" 'tail -1 "$T/state/runs.tsv" | grep -q "dl	skipped_disk"'
PATH="$T/bin:$PATH" FAKE_DF_PCT=79 JOB_DISK_GUARD="$T" run dl -- bash -c "touch $T/dl.ran" >"$T/d2" 2>&1; rc=$?
check "at 79% it runs, and says recovered" '[ $rc = 0 ] && [ -e "$T/dl.ran" ] && [ "$(alerts RECOVERED "$T/d2")" = 1 ]' "$(cat "$T/d2")"
PATH="$T/bin:$PATH" FAKE_DF_PCT=95 JOB_DISK_GUARD="" run nodl -- true >"$T/d3" 2>&1; rc=$?
check "a job with no disk guard (trends) is not held back" '[ $rc = 0 ]' "$(cat "$T/d3")"
run places --dry-run >"$T/dp" 2>&1; run events --dry-run >"$T/de" 2>&1; run trends --dry-run >"$T/dt" 2>&1
check "places and events have a disk guard, trends has none" 'grep -q "does not start at 80%" "$T/dp" && grep -q "does not start at 80%" "$T/de" && grep -q "no guard" "$T/dt"' "$(cat "$T/dp" "$T/dt")"

echo "runner: pruning"
mkdir -p "$T/dl"; touch -d '30 days ago' "$T/dl/old.parquet" "$T/state/logs/demo-2000-01-01.log"; touch "$T/dl/new.parquet"
JOB_PRUNE="$T/dl:21" run pr -- true >/dev/null 2>&1
check "downloads older than the limit are deleted, new ones kept" '[ ! -e "$T/dl/old.parquet" ] && [ -e "$T/dl/new.parquet" ]'
check "the job logs older than 14 days are deleted" '[ ! -e "$T/state/logs/demo-2000-01-01.log" ]'
check "places prunes services/ingest/data after 21 days" 'grep -q "services/ingest/data:21" "$T/dp"'

echo "jobs"
env -u INGEST_DATABASE_URL bash "$HERE/job-places.sh" >"$T/p1" 2>&1; rc=$?
check "places refuses to run without INGEST_DATABASE_URL (never the shared database)" '[ $rc = 3 ] && grep -q "refusing" "$T/p1"' "$(cat "$T/p1")"
check "places runs the refresh command (forced, never --accept-drift), Foursquare included" 'grep -q "bin/run.sh refresh --area nairobi --force --osm-fetch overpass" "$T/dp" && ! grep -q -e "--reload" "$T/dp" && ! grep -q -e "--accept-drift" "$T/dp" && grep -q "Foursquare only with INGEST_FSQ_PATH" "$T/dp"' "$(cat "$T/dp")"

echo "places job and runner with a fake docker (no Docker needed)"
# A fake docker: records every argv and DATABASE_URL, can exit with FAKE_DOCKER_RC, or (FAKE_DOCKER_MODE=hang) start a
# "container" that ignores TERM and outlives its client, the way a Python PID 1 does. docker rm -f / stop kill it.
export FAKE_DOCKER_DIR="$T/fd"; mkdir -p "$FAKE_DOCKER_DIR/containers"
cat >"$T/bin/docker" <<'EOF'
#!/usr/bin/env bash
d="$FAKE_DOCKER_DIR"; mkdir -p "$d/containers"
echo "$*" >>"$d/calls"
case "${1:-}" in
  image|build) exit 0 ;;
  ps)
    for a in "$@"; do
      case "$a" in name=*) n=${a#name=}; n=${n#^}; n=${n%\$}; [ -e "$d/containers/$n" ] && echo "$n"; exit 0 ;; esac
    done
    exit 0 ;;
  rm|stop)
    for a in "$@"; do
      f="$d/containers/$a"
      if [ -e "$f" ]; then kill -9 "$(cat "$f")" 2>/dev/null; rm -f "$f"; fi
    done
    exit 0 ;;
  run)
    echo "$*" >>"$d/run.argv"; echo "${DATABASE_URL-UNSET}" >>"$d/run.env"
    name=""; prev=""
    for a in "$@"; do [ "$prev" = --name ] && name=$a; prev=$a; done
    if [ -n "$(ls -A "$d/containers" 2>/dev/null)" ]; then touch "$d/overlap"; fi
    if [ "${FAKE_DOCKER_MODE:-}" = hang ]; then
      ( trap '' TERM; sleep 6; rm -f "$d/containers/${name:-anon}" ) >/dev/null 2>&1 &
      echo $! >"$d/containers/${name:-anon}"
      wait $!
      exit 0
    fi
    exit "${FAKE_DOCKER_RC:-0}" ;;
esac
exit 0
EOF
chmod +x "$T/bin/docker"
fdreset() { rm -rf "$FAKE_DOCKER_DIR"; mkdir -p "$FAKE_DOCKER_DIR/containers"; }
SECRET_URL='postgresql://u:s3cretpw@db.example:5432/x'
# major 1: a timed-out try leaves no container before the next try
fdreset
PATH="$T/bin:$PATH" FAKE_DOCKER_MODE=hang INGEST_DATABASE_URL="$SECRET_URL" JOB_TIMEOUT=1 JOB_ATTEMPTS=2 \
  run hangimport -- bash "$ROOT/services/ingest/bin/run.sh" overture --area nairobi >"$T/h1" 2>&1; rc=$?
check "a timed-out import try is recorded as timeout and tried again" '[ $rc = 1 ] && [ "$(wc -l <"$FAKE_DOCKER_DIR/run.argv")" = 2 ]' "$(cat "$T/h1"; cat "$FAKE_DOCKER_DIR/calls")"
check "the container is named for the job and run with --init" 'grep -q -e "--name plansy-job-hangimport-[0-9]*-1 " "$FAKE_DOCKER_DIR/run.argv" && grep -q -e "--init" "$FAKE_DOCKER_DIR/run.argv"' "$(cat "$FAKE_DOCKER_DIR/run.argv")"
check "the old container is stopped before try 2 starts (no overlap)" '[ ! -e "$FAKE_DOCKER_DIR/overlap" ]' "$(cat "$FAKE_DOCKER_DIR/calls")"
check "and none is left running at the end" '[ -z "$(ls -A "$FAKE_DOCKER_DIR/containers")" ]'
# a container that cannot be stopped: no second try
fdreset
mkdir -p "$T/bin2"; cp "$T/bin/docker" "$T/bin/docker.real"
cat >"$T/bin2/docker" <<'EOF'
#!/usr/bin/env bash
# like the fake, but "docker rm -f" does nothing: the container stays
case "${1:-}" in rm|stop) echo "$*" >>"$FAKE_DOCKER_DIR/calls"; exit 0 ;; esac
exec "$FAKE_REAL_DOCKER" "$@"
EOF
chmod +x "$T/bin2/docker"
PATH="$T/bin2:$T/bin:$PATH" FAKE_REAL_DOCKER="$T/bin/docker.real" FAKE_DOCKER_MODE=hang INGEST_DATABASE_URL="$SECRET_URL" JOB_TIMEOUT=1 JOB_ATTEMPTS=3 \
  run stuckimport -- bash "$ROOT/services/ingest/bin/run.sh" overture --area nairobi >"$T/h2" 2>&1; rc=$?
check "a container that will not stop ends the job: no second import starts" '[ $rc = 1 ] && [ "$(wc -l <"$FAKE_DOCKER_DIR/run.argv")" = 1 ] && grep -q "still running" "$T/h2"' "$(cat "$T/h2")"
sleep 6   # let the fake container end by itself

# major 2: the places job runs the refresh command and its exit code reaches the runner
fdreset
PATH="$T/bin:$PATH" INGEST_DATABASE_URL="$SECRET_URL" bash "$HERE/job-places.sh" >"$T/pj" 2>&1; rc=$?
check "places job: one run of 'tonightly_ingest.cli refresh --area nairobi --force --osm-fetch overpass', no --accept-drift" '[ $rc = 0 ] && [ "$(wc -l <"$FAKE_DOCKER_DIR/run.argv")" = 1 ] && grep -q "tonightly_ingest.cli refresh --area nairobi --force --osm-fetch overpass" "$FAKE_DOCKER_DIR/run.argv" && ! grep -q -e "--accept-drift" "$FAKE_DOCKER_DIR/run.argv"' "$(cat "$T/pj" "$FAKE_DOCKER_DIR/run.argv")"
for code in 1 3; do
  fdreset
  PATH="$T/bin:$PATH" FAKE_DOCKER_RC=$code INGEST_DATABASE_URL="$SECRET_URL" bash "$HERE/job-places.sh" >"$T/pj$code" 2>&1; rc=$?
  check "places job: refresh exit $code fails the job with exit $code" '[ $rc = '"$code"' ] && ! grep -q "places job finished" "$T/pj'"$code"'"' "$(cat "$T/pj$code")"
done
fdreset
PATH="$T/bin:$PATH" FAKE_DOCKER_RC=1 INGEST_DATABASE_URL="$SECRET_URL" JOB_ATTEMPTS=1 JOB_DISK_GUARD="" run places >"$T/pr" 2>&1; rc=$?
check "through the runner a drift stop (exit 1) is a failed run with one alert" '[ $rc = 1 ] && [ "$(alerts FAIL "$T/pr")" = 1 ] && tail -1 "$T/state/runs.tsv" | grep -q "places	failed"' "$(cat "$T/pr")"
rm -f "$T/state/places.failing"

# major 3: the database URL never appears in a docker argv, and the container still gets it
fdreset
PATH="$T/bin:$PATH" INGEST_DATABASE_URL="$SECRET_URL" bash "$ROOT/services/ingest/bin/run.sh" overture --area nairobi >/dev/null 2>&1
PATH="$T/bin:$PATH" INGEST_DATABASE_URL="$SECRET_URL" bash "$ROOT/services/ingest/run-nairobi.sh" >/dev/null 2>&1
check "bin/run.sh and run-nairobi.sh made 3 docker runs" '[ "$(wc -l <"$FAKE_DOCKER_DIR/run.argv")" = 3 ]' "$(cat "$FAKE_DOCKER_DIR/calls")"
check "no docker call carries the password or the URL" '! grep -q -e "s3cretpw" -e "db.example" "$FAKE_DOCKER_DIR/calls"' "$(cat "$FAKE_DOCKER_DIR/calls")"
check "every run passes -e DATABASE_URL with no value" '[ "$(grep -c -e "-e DATABASE_URL " "$FAKE_DOCKER_DIR/run.argv")" = 3 ]' "$(cat "$FAKE_DOCKER_DIR/run.argv")"
check "docker sees the URL in its environment, every time" '[ "$(grep -cxF "$SECRET_URL" "$FAKE_DOCKER_DIR/run.env")" = 3 ]' "$(cat "$FAKE_DOCKER_DIR/run.env" | sed "s/s3cretpw/***/")"
cat >"$T/bin/fakepsql" <<'EOF'
#!/usr/bin/env bash
cat "$FAKE_PSQL_OUT"
EOF
chmod +x "$T/bin/fakepsql"
trend() { printf '%s\n' "$1" >"$T/psql.out"; FAKE_PSQL_OUT="$T/psql.out" PG_PREFIX="$T/bin/fakepsql" bash "$HERE/job-trends.sh" >"$T/tr" 2>&1; trc=$?; }
trend 'true|35|done'; check "trends: fresh hour and a good job pass" '[ $trc = 0 ]' "$(cat "$T/tr")"
trend 'true|200|done'; check "trends: an hour over 130 min old fails" '[ $trc = 1 ] && grep -q "200 min old" "$T/tr"' "$(cat "$T/tr")"
trend 'true|35|failed'; check "trends: a failed trending job fails" '[ $trc = 1 ]' "$(cat "$T/tr")"
trend 'false|35|done'; check "trends: a switched-off schedule fails" '[ $trc = 1 ] && grep -q "switched off" "$T/tr"' "$(cat "$T/tr")"
trend 'missing|none|none'; check "trends: a missing schedule row fails" '[ $trc = 1 ] && grep -q missing "$T/tr"' "$(cat "$T/tr")"
# tick.sh hands the tick's exit code back (a copy in a fake service folder, with a fake discovery command)
mkdir -p "$T/disc/deploy" "$T/disc/.venv/bin"; cp "$ROOT/services/discovery/deploy/tick.sh" "$T/disc/deploy/"
printf '#!/usr/bin/env bash\nexit "${FAKE_TICK_RC:-0}"\n' >"$T/disc/.venv/bin/discovery"; chmod +x "$T/disc/.venv/bin/discovery"
touch "$T/disc.env"; chmod 600 "$T/disc.env"
DISCOVERY_ENV_FILE="$T/disc.env" FAKE_TICK_RC=5 bash "$T/disc/deploy/tick.sh" nairobi >/dev/null 2>&1; rc=$?
check "tick.sh exits with the tick's code (5), so the runner retries and alerts" '[ $rc = 5 ]'
DISCOVERY_ENV_FILE="$T/disc.env" FAKE_TICK_RC=0 bash "$T/disc/deploy/tick.sh" nairobi >/dev/null 2>&1; rc=$?
check "tick.sh exits 0 after a good tick" '[ $rc = 0 ]'

echo "takedown drill guard (no database touched)"
for name in tonightly_staging postgres plansy_live tonightly_api; do
  DRILL_DB_NAME=$name bash "$HERE/takedown-drill.sh" --dry-run >"$T/dg" 2>&1; rc=$?
  check "the drill refuses database $name (exit 3)" '[ $rc = 3 ] && grep -q Refusing "$T/dg"' "$(cat "$T/dg")"
done
DRILL_DB_NAME=tonightly_ps212_drill bash "$HERE/takedown-drill.sh" --dry-run >"$T/dg" 2>&1; rc=$?
check "the drill accepts a drill database in a dry run" '[ $rc = 0 ] && grep -q "DRY RUN" "$T/dg"' "$(cat "$T/dg")"
check "the drill test itself refuses a database whose name says neither test nor drill" \
  'grep -q "\"test\" not in _name and \"drill\" not in _name" "$HERE/drill/test_takedown_drill.py"'

echo "crontab installer (fake crontab)"
cat >"$T/bin/crontab" <<'EOF'
#!/usr/bin/env bash
f="$FAKE_CRONTAB"
case "${1:-}" in
  -l) [ -f "$f" ] || { echo "no crontab for test" >&2; exit 1; }; cat "$f" ;;
  -) cat >"$f" ;;
  *) echo "fake crontab: unexpected $*" >&2; exit 9 ;;
esac
echo "$*" >>"$f.calls"
EOF
chmod +x "$T/bin/crontab"
export FAKE_CRONTAB="$T/crontab.txt"
printf '# the team'"'"'s own line\n5 4 * * * echo keep-me\n' >"$FAKE_CRONTAB"; cp "$FAKE_CRONTAB" "$T/crontab.orig"
inst() { PATH="$T/bin:$PATH" bash "$HERE/install-cron.sh" "$@"; }
inst --print >"$T/c0" 2>&1
check "--print shows the block and never calls crontab" '[ ! -e "$FAKE_CRONTAB.calls" ] && grep -q "plansy-jobs" "$T/c0"' "$(cat "$T/c0")"
inst >/dev/null 2>&1; cp "$FAKE_CRONTAB" "$T/c1"; inst >/dev/null 2>&1
check "installing twice changes nothing" 'cmp -s "$T/c1" "$FAKE_CRONTAB"' "$(diff "$T/c1" "$FAKE_CRONTAB")"
check "other crontab lines are kept" 'grep -qx "5 4 \* \* \* echo keep-me" "$FAKE_CRONTAB" && head -1 "$FAKE_CRONTAB" | grep -q "the team"'
check "places weekly (Mon 02:40)" 'grep -q "^40 2 \* \* 1 .*run-job.sh places " "$FAKE_CRONTAB"'
check "events every 15 minutes (the tick keeps its night window)" 'grep -q "^\*/15 \* \* \* \* .*run-job.sh events " "$FAKE_CRONTAB"'
check "trends watched hourly" 'grep -q "^20 \* \* \* \* .*run-job.sh trends " "$FAKE_CRONTAB"'
check "exactly one block" '[ "$(grep -c "^# >>> plansy-jobs >>>" "$FAKE_CRONTAB")" = 1 ]'
inst --remove >/dev/null 2>&1
check "--remove gives back the crontab as it was" 'cmp -s "$T/crontab.orig" "$FAKE_CRONTAB"' "$(diff "$T/crontab.orig" "$FAKE_CRONTAB")"
inst --remove >"$T/c2" 2>&1
check "--remove twice changes nothing" 'cmp -s "$T/crontab.orig" "$FAKE_CRONTAB" && grep -q "nothing changed" "$T/c2"'
printf '%s\n' "# >>> plansy-discovery-nairobi >>>" "*/15 * * * * bash x/deploy/tick.sh nairobi" "# <<< plansy-discovery-nairobi <<<" >>"$FAKE_CRONTAB"
cp "$FAKE_CRONTAB" "$T/c3"; inst >"$T/c4" 2>&1; rc=$?
check "the old discovery-only block blocks the install (no double tick)" '[ $rc = 1 ] && cmp -s "$T/c3" "$FAKE_CRONTAB"' "$(cat "$T/c4")"
rm -f "$FAKE_CRONTAB"; inst >/dev/null 2>&1
check "an empty crontab gets just the block" '[ "$(head -1 "$FAKE_CRONTAB")" = "# >>> plansy-jobs >>>" ] && [ "$(wc -l <"$FAKE_CRONTAB")" = 5 ]' "$(cat "$FAKE_CRONTAB")"
printf '# >>> plansy-jobs >>>\nstray\n' >"$FAKE_CRONTAB"; cp "$FAKE_CRONTAB" "$T/c5"; inst >/dev/null 2>&1; rc=$?
check "a broken block is refused and left alone" '[ $rc = 1 ] && cmp -s "$T/c5" "$FAKE_CRONTAB"'

echo "sources: all off by default (Major 1), exit 4 and failures reach the alert (Majors 2, 3)"
SRCS=$(grep -v '^#' "$HERE/sources.conf" | awk -F'|' 'NF>2 {print $1}')
rm -f "$FAKE_CRONTAB"; inst >/dev/null 2>&1
check "default install schedules none of the sources.conf entries" '! grep -q "run-job.sh src-" "$FAKE_CRONTAB" && [ "$(grep -c "run-job.sh" "$FAKE_CRONTAB")" = 3 ]' "$(cat "$FAKE_CRONTAB")"
check "sources.conf lists every data source (13)" '[ "$(echo "$SRCS" | wc -w)" = 13 ]' "$SRCS"
inst --print >"$T/s1" 2>&1
check "--print by default: still the 3 groups (places, events, trends), no src- line" '[ "$(grep -c "run-job.sh src-" "$T/s1")" = 0 ] && grep -q "run-job.sh places" "$T/s1" && grep -q "run-job.sh events" "$T/s1" && grep -q "run-job.sh trends" "$T/s1"' "$(cat "$T/s1")"
JOBS_SOURCES_ON="tiktok" inst --print >"$T/s2" 2>&1
check "JOBS_SOURCES_ON=tiktok adds exactly one line, for tiktok only" '[ "$(grep -c "run-job.sh src-" "$T/s2")" = 1 ] && grep -q "^30 3 \* \* \* .*run-job.sh src-tiktok" "$T/s2"' "$(cat "$T/s2")"
JOBS_SOURCES_ON="meetup" inst --print >"$T/s3" 2>&1; rc=$?
check "a source with no schedule cannot be switched on (exit 2)" '[ $rc = 2 ]' "$(cat "$T/s3")"
JOBS_SOURCES_ON="nosuch" inst --print >"$T/s3" 2>&1; rc=$?
check "an unknown source name is refused (exit 2)" '[ $rc = 2 ]' "$(cat "$T/s3")"
# run-job src-<name>: off does nothing
fdreset
PATH="$T/bin:$PATH" INGEST_DATABASE_URL="$SECRET_URL" run src-tiktok >"$T/s4" 2>&1; rc=$?
check "run-job src-tiktok while off: exit 0, nothing run, no record" '[ $rc = 0 ] && [ ! -e "$FAKE_DOCKER_DIR/run.argv" ] && ! grep -q "src-tiktok" "$T/state/runs.tsv" && grep -qi "off" "$T/s4"' "$(cat "$T/s4")"
PATH="$T/bin:$PATH" INGEST_DATABASE_URL="$SECRET_URL" run src-tiktok --dry-run >"$T/s5" 2>&1; rc=$?
check "dry run of an off source says OFF" '[ $rc = 0 ] && grep -q "OFF" "$T/s5"' "$(cat "$T/s5")"
PATH="$T/bin:$PATH" INGEST_DATABASE_URL="$SECRET_URL" JOBS_SOURCES_ON="tiktok" run src-tiktok >"$T/s6" 2>&1; rc=$?
check "run-job src-tiktok when named in JOBS_SOURCES_ON: the ingest command runs" '[ $rc = 0 ] && grep -q "tonightly_ingest.tiktok_trends run" "$FAKE_DOCKER_DIR/run.argv"' "$(cat "$T/s6" "$FAKE_DOCKER_DIR/run.argv" 2>&1)"
fdreset
PATH="$T/bin:$PATH" INGEST_DATABASE_URL="$SECRET_URL" JOB_FORCE=1 run src-tiktok >"$T/s7" 2>&1; rc=$?
check "JOB_FORCE=1 runs an off source (the by-hand route)" '[ $rc = 0 ] && grep -q "tiktok_trends" "$FAKE_DOCKER_DIR/run.argv"' "$(cat "$T/s7")"
JOBS_SOURCES_ON=meetup run src-meetup >"$T/s8" 2>&1; rc=$?
check "a source with no command is refused (exit 2)" '[ $rc = 2 ]' "$(cat "$T/s8")"
# Major 2: places exit 4 (nothing loaded) fails with one alert
rm -f "$T/state/places.failing"; fdreset
PATH="$T/bin:$PATH" FAKE_DOCKER_RC=4 INGEST_DATABASE_URL="$SECRET_URL" JOB_ATTEMPTS=1 JOB_DISK_GUARD="" run places >"$T/s9" 2>&1; rc=$?
check "places: refresh exit 4 (nothing loaded) is a failed run with one alert, no last_ok" '[ $rc = 1 ] && [ "$(alerts FAIL "$T/s9")" = 1 ]' "$(cat "$T/s9")"
check "places job passes --require-load to the refresh" 'grep -q -e "--require-load" "$FAKE_DOCKER_DIR/run.argv"' "$(cat "$FAKE_DOCKER_DIR/run.argv")"
rm -f "$T/state/places.failing"
# places drift (1) is a deliberate stop: one try, one alert
fdreset
PATH="$T/bin:$PATH" FAKE_DOCKER_RC=1 INGEST_DATABASE_URL="$SECRET_URL" JOB_DISK_GUARD="" run places >"$T/s10" 2>&1; rc=$?
check "places drift (exit 1) is not retried: one run, one alert" '[ $rc = 1 ] && [ "$(wc -l <"$FAKE_DOCKER_DIR/run.argv")" = 1 ] && [ "$(alerts FAIL "$T/s10")" = 1 ]' "$(cat "$T/s10")"
rm -f "$T/state/places.failing"
# Major 3: trends-tick.sh passes the exit code on (a copy in a fake service folder)
mkdir -p "$T/ig/deploy" "$T/ig/.venv/bin"; cp "$ROOT/services/discovery/deploy/trends-tick.sh" "$T/ig/deploy/"
printf '#!/usr/bin/env bash\nexit "${FAKE_TICK_RC:-0}"\n' >"$T/ig/.venv/bin/discovery"; chmod +x "$T/ig/.venv/bin/discovery"
: >"$T/ig.env"; chmod 600 "$T/ig.env"
for code in 0 2 3 7; do
  PLANSY_TRENDS_ENV_FILE="$T/ig.env" FAKE_TICK_RC=$code bash "$T/ig/deploy/trends-tick.sh" nairobi >/dev/null 2>"$T/ige"; rc=$?
  check "trends-tick.sh exits $code when the job exits $code" '[ $rc = '"$code"' ]' "$(cat "$T/ige")"
done
check "trends-tick.sh names the failure on stderr" 'grep -q "exited 7" "$T/ige"' "$(cat "$T/ige")"
check "trends-tick.sh never handles a password" '! grep -qiE "password|passwd|--login" <(grep -v "^#" "$ROOT/services/discovery/deploy/trends-tick.sh")'
check "igtrends entry: exit codes 2 and 3 are final (never retried)" 'grep "^igtrends|" "$HERE/sources.conf" | awk -F"|" "{print \$5}" | grep -qx "2,3"'
FC=$(grep "^igtrends|" "$HERE/sources.conf" | awk -F"|" '{print $5}')
for code in 2 3; do
  rm -f "$T/state/fc.failing"; : >"$T/fc.n"
  JOB_FINAL_CODES="$FC" JOB_DISK_GUARD="" run fc -- bash -c 'echo x >>"'"$T"'/fc.n"; exit '"$code" >"$T/fc$code" 2>&1; rc=$?
  check "igtrends final codes ($FC): exit $code is tried once and alerts once" '[ $rc = 1 ] && [ "$(wc -l <"$T/fc.n")" = 1 ] && [ "$(alerts FAIL "$T/fc'"$code"'")" = 1 ]' "$(cat "$T/fc$code")"
done
# tick.sh: no webhook of its own under the runner
printf 'DISCOVERY_ALERT_WEBHOOK=http://127.0.0.1:9/never\n' >"$T/disc2.env"; chmod 600 "$T/disc2.env"
printf '#!/usr/bin/env bash\nexit 5\n' >"$T/disc/.venv/bin/discovery"
PLANSY_UNDER_RUNJOB=1 DISCOVERY_ENV_FILE="$T/disc2.env" bash "$T/disc/deploy/tick.sh" nairobi >"$T/tk" 2>&1; rc=$?
check "tick.sh under the runner: exit 5 passed on, no webhook attempted" '[ $rc = 5 ] && ! grep -qi "webhook" "$T/tk"' "$(cat "$T/tk")"
# jobs.env must be private
printf 'JOBS_SOURCES_ON=\n' >"$T/je"; chmod 644 "$T/je"
JOBS_ENV_FILE="$T/je" run demo -- true >"$T/je1" 2>&1; rc=$?
check "a jobs.env readable by others is refused (exit 2)" '[ $rc = 2 ]' "$(cat "$T/je1")"
chmod 600 "$T/je"
JOBS_ENV_FILE="$T/je" run demo -- true >"$T/je2" 2>&1; rc=$?
check "a private jobs.env (mode 600) is accepted" '[ $rc = 0 ]' "$(cat "$T/je2")"

# the discovery and trends env files must be private too
chmod 644 "$T/disc.env" "$T/ig.env"
DISCOVERY_ENV_FILE="$T/disc.env" FAKE_TICK_RC=0 bash "$T/disc/deploy/tick.sh" nairobi >"$T/de1" 2>&1; rc=$?
check "tick.sh refuses a discovery env file readable by others (exit 2)" '[ $rc = 2 ] && grep -q "mode 600" "$T/de1"' "$(cat "$T/de1")"
PLANSY_TRENDS_ENV_FILE="$T/ig.env" FAKE_TICK_RC=0 bash "$T/ig/deploy/trends-tick.sh" nairobi >"$T/de2" 2>&1; rc=$?
check "trends-tick.sh refuses a trends env file readable by others (exit 2)" '[ $rc = 2 ] && grep -q "mode 600" "$T/de2"' "$(cat "$T/de2")"
chmod 600 "$T/disc.env" "$T/ig.env"
DISCOVERY_ENV_FILE="$T/disc.env" FAKE_TICK_RC=0 bash "$T/disc/deploy/tick.sh" nairobi >"$T/de3" 2>&1; rc=$?
check "tick.sh accepts a private discovery env file" '[ $rc != 2 ] && ! grep -q "mode 600" "$T/de3"' "rc=$rc $(cat "$T/de3")"
PLANSY_TRENDS_ENV_FILE="$T/ig.env" FAKE_TICK_RC=0 bash "$T/ig/deploy/trends-tick.sh" nairobi >/dev/null 2>&1; rc=$?
check "trends-tick.sh accepts a private trends env file" '[ $rc = 0 ]'

echo "searchtrends: a dead job is a failed run, not a healthy one"
mkdir -p "$T/st/deploy" "$T/st/.venv/bin"; cp "$ROOT/services/discovery/deploy/search-trends.sh" "$T/st/deploy/"
printf '#!/usr/bin/env bash\necho x >>"%s"\nexit "${FAKE_ST_RC:-0}"\n' "$T/st.n" >"$T/st/.venv/bin/discovery"; chmod +x "$T/st/.venv/bin/discovery"
echo 'DISCOVERY_DATABASE_URL=postgresql://made-up.invalid/x' >"$T/st.env"; chmod 600 "$T/st.env"
st() { DISCOVERY_ENV_FILE="$T/st.env" bash "$T/st/deploy/search-trends.sh" run nairobi >"$T/sto" 2>&1; }
for code in 0 1 3 7; do
  FAKE_ST_RC=$code st; rc=$?
  check "search-trends.sh exits $code when the job exits $code" '[ $rc = '"$code"' ]' "$(cat "$T/sto")"
done
: >"$T/st.n"
chmod 644 "$T/st.env"; st; rc=$?
check "search-trends.sh refuses a settings file readable by others, nothing run" '[ $rc = 2 ] && grep -q "mode 600" "$T/sto" && [ ! -s "$T/st.n" ]' "$(cat "$T/sto")"
chmod 600 "$T/st.env"
for line in "# DISCOVERY_DATABASE_URL=x" "DISCOVERY_DATABASE_URL=" 'DISCOVERY_DATABASE_URL="  "'; do
  echo "$line" >"$T/st.env"; (unset DISCOVERY_DATABASE_URL; st); rc=$?
  check "search-trends.sh refuses settings with no database address ($line), nothing run" '[ $rc = 1 ] && grep -q "DISCOVERY_DATABASE_URL is empty" "$T/sto" && [ ! -s "$T/st.n" ]' "$(cat "$T/sto")"
done
rm -f "$T/st.env"; st; rc=$?
check "search-trends.sh refuses a missing settings file, nothing run" '[ $rc = 1 ] && grep -q "missing" "$T/sto" && [ ! -s "$T/st.n" ]' "$(cat "$T/sto")"
echo 'DISCOVERY_DATABASE_URL=postgresql://made-up.invalid/x' >"$T/st.env"; chmod 600 "$T/st.env"
FC=$(grep "^searchtrends|" "$HERE/sources.conf" | awk -F"|" '{print $5}')
check "searchtrends entry: failed (exit 1) and blocked (exit 3) are final (never retried)" '[ "$FC" = 1,3 ]'
rm "$T/st/.venv/bin/discovery"
DISCOVERY_ENV_FILE="$T/st.env" JOB_ATTEMPTS=1 run searchdead -- bash "$T/st/deploy/search-trends.sh" run nairobi >"$T/sto" 2>&1; rc=$?
check "with no program installed the run is failed, alerts, and writes no last_ok" '[ $rc = 1 ] && [ "$(alerts FAIL "$T/sto")" = 1 ] && [ ! -e "$T/state/searchdead.last_ok" ]' "$(cat "$T/sto")"
echo "source jobs broken on purpose: one alert at a log and a stand-in receiver, then recovered"
bash "$HERE/alert-drill.sh" >"$T/drill" 2>&1; rc=$?
check "the alert drill passes: 3 broken runs give one FAIL, the repair one RECOVERED" \
  '[ $rc = 0 ] && grep -q "Drill passed" "$T/drill"' "$(cat "$T/drill")"
# The two hourly discovery scripts, in a copy of the service folder with a fake discovery command, under the real
# runner and sources.conf rules. The alert goes to a log file and a stand-in receiver on 127.0.0.1.
B="$T/broken"; mkdir -p "$B/infra/jobs" "$B/infra/monitoring" "$B/services/discovery/deploy" "$B/services/discovery/.venv/bin"
cp "$HERE/run-job.sh" "$HERE/sources.conf" "$B/infra/jobs/"
cp "$ROOT/infra/monitoring/alert.sh" "$ROOT/infra/monitoring/standin-receiver.py" "$B/infra/monitoring/"
cp "$ROOT/services/discovery/deploy/reddit-counts.sh" "$ROOT/services/discovery/deploy/search-trends.sh" "$B/services/discovery/deploy/"
cat >"$B/services/discovery/.venv/bin/discovery" <<'EOF'
#!/usr/bin/env bash
echo "$1 covers=[${PLANSY_JOB_ALERT_COVERS:-}]" >>"$FAKE_DIR/discovery.calls"
[ -e "$FAKE_DIR/repaired" ]
EOF
chmod +x "$B/services/discovery/.venv/bin/discovery"
echo 'DISCOVERY_DATABASE_URL=postgresql://made-up.invalid/x' >"$B/disc.env"; chmod 600 "$B/disc.env"
python3 "$B/infra/monitoring/standin-receiver.py" --out "$B/received.jsonl" --port-file "$B/port" &
RECEIVER=$!
trap 'kill "$RECEIVER" 2>/dev/null; rm -rf "$T"' EXIT
for _ in $(seq 100); do [ -s "$B/port" ] && break; sleep 0.1; done
src() { # src <name>: one hourly run of a source job, alerts for real to the log and the stand-in receiver only
  FAKE_DIR="$B" DISCOVERY_ENV_FILE="$B/disc.env" JOBS_SOURCES_ON="reddit searchtrends" JOBS_STATE_DIR="$B/state" \
  ALERT_DRY_RUN=0 ALERT_ROUTES=log,ntfy NTFY_URL="http://127.0.0.1:$(cat "$B/port")" NTFY_TOPIC=drill ALERT_LOG="$B/alerts.log" \
  MONITORING_STATE_DIR="$B/mon" no_proxy=127.0.0.1 NO_PROXY=127.0.0.1 bash "$B/infra/jobs/run-job.sh" "$@" >>"$B/out" 2>&1
}
got() { grep -c -- "\"title\": \"\[$1\] Plansy job $2" "$B/received.jsonl" 2>/dev/null || true; }
logged() { grep -c -- " $1 Plansy job $2" "$B/alerts.log" 2>/dev/null || true; }
for job in reddit searchtrends; do
  rm -f "$B/repaired"; : >"$B/discovery.calls"
  src "src-$job"; rc1=$?; calls=$(wc -l <"$B/discovery.calls"); src "src-$job"; src "src-$job"
  check "$job broken: the run fails (exit 1) and is not asked again within the run" '[ $rc1 = 1 ] && [ "$calls" = 1 ]' "$(cat "$B/out")"
  check "$job broken for 3 runs: one FAIL in the log and one at the receiver" \
    '[ "$(logged FAIL src-$job)" = 1 ] && [ "$(got FAIL src-$job)" = 1 ]' "$(cat "$B/alerts.log" "$B/received.jsonl")"
  touch "$B/repaired"; src "src-$job"; rc=$?; src "src-$job"
  check "$job repaired: the next run is good and RECOVERED arrives once" \
    '[ $rc = 0 ] && [ "$(logged RECOVERED src-$job)" = 1 ] && [ "$(got RECOVERED src-$job)" = 1 ]' "$(cat "$B/out" "$B/received.jsonl")"
done
check "nothing else was sent: 2 jobs, 4 messages" '[ "$(wc -l <"$B/received.jsonl")" = 4 ]' "$(cat "$B/received.jsonl")"
check "under the runner with a paging route, the job is told not to post the same failure itself" \
  'grep -qx "search-trends covers=\[source_failed source_blocked\]" "$B/discovery.calls"' "$(cat "$B/discovery.calls")"
: >"$B/discovery.calls"; rm -f "$B/repaired"
FAKE_DIR="$B" DISCOVERY_ENV_FILE="$B/disc.env" JOBS_SOURCES_ON="reddit" JOBS_STATE_DIR="$B/state2" ALERT_LOG="$B/alerts2.log" \
  ALERT_DRY_RUN=0 MONITORING_STATE_DIR="$B/mon" bash "$B/infra/jobs/run-job.sh" src-reddit >>"$B/out" 2>&1
check "log route only (tells nobody): the job keeps its own webhook notice" 'grep -qx "reddit-counts covers=\[\]" "$B/discovery.calls"' "$(cat "$B/discovery.calls")"
rm -f "$B/repaired"
FAKE_DIR="$B" DISCOVERY_ENV_FILE="$B/disc.env" bash "$B/services/discovery/deploy/reddit-counts.sh" nairobi >/dev/null 2>&1; rc=$?
check "reddit-counts.sh alone passes the job's exit code on" '[ $rc = 1 ]'
FAKE_DIR="$B" DISCOVERY_ENV_FILE="$B/disc.env" bash "$B/services/discovery/deploy/search-trends.sh" run nairobi >/dev/null 2>&1; rc=$?
check "search-trends.sh alone passes the job's exit code on" '[ $rc = 1 ]'
kill "$RECEIVER" 2>/dev/null; wait "$RECEIVER" 2>/dev/null

echo "runbook: every switch command runs as --print or a dry run"
RB="$ROOT/docs/runbooks/scheduled-jobs.md"
while IFS= read -r cmd; do
  [ -n "$cmd" ] || continue
  case "$cmd" in
    "bash infra/jobs/install-cron.sh"|"bash infra/jobs/install-cron.sh --remove") try="$cmd --print"; try=${try/ --remove --print/ --print} ;;
    "bash infra/jobs/install-cron.sh --print") try="$cmd" ;;
    "bash infra/jobs/run-job.sh "*|*"infra/jobs/takedown-drill.sh"*|"bash infra/jobs/alert-drill.sh") try="$cmd --dry-run" ;;
    *) fail "runbook: no dry-run form known for: $cmd"; continue ;;
  esac
  if (cd "$ROOT" && PATH="$T/bin:$PATH" eval "$try") >"$T/rb" 2>&1; then pass "runbook: $try"; else fail "runbook: $try" "$(cat "$T/rb")"; fi
done < <(grep -oE '^    ([A-Z_]+=[^ ]+ )*bash infra/jobs/[^#]*[^ #]' "$RB" | sed 's/^    //' | grep -v 'infra/jobs/test.sh' | sort -u)
check "the runbook says what places runs now, and what to do on a drift stop" 'grep -q "bin/run.sh refresh --area nairobi --force --osm-fetch overpass" "$RB" && grep -q "drift stop" "$RB" && grep -q "never passes" "$RB" && ! grep -q "run-nairobi.sh --refresh" "$RB"'
check "the runbook names switch on, switch off and the drill" 'grep -q "^    bash infra/jobs/install-cron.sh$" "$RB" && grep -q "^    bash infra/jobs/install-cron.sh --remove$" "$RB" && grep -q "takedown-drill.sh" "$RB"'

echo
echo "infra/jobs tests: $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]
