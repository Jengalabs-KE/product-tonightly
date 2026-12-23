#!/usr/bin/env bash
# Tests for the monitoring scripts. No server, no Docker, no network, no spend, nothing is installed.
#
#   bash infra/monitoring/test.sh
#
# Part 1 (always): crontab lines, health check against fixtures, dry runs with failing tools, alert routes,
#                  the "skipped too long" warning, alert state.
# Part 2 (only if Postgres server binaries are found, otherwise "SKIP"): a throwaway Postgres on a unix
#                  socket in a temporary folder (never a TCP port) is used to run the nightly backup and the drill
#                  with a writer running at the same time, and with a cut-off backup.
# Exit 0 if every test passed, 1 otherwise. Skipped tests are printed and do not fail the run.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
T=$(mktemp -d); PASS=0; FAIL=0; SKIPPED=0; SKIP_NOTE=""
PGDIR=""; WRITER=""
run_pg_user() { if [ "$(id -u)" = 0 ]; then runuser -u nobody -- "$@"; else "$@"; fi; }
cleanup() {
  [ -z "$WRITER" ] || kill "$WRITER" 2>/dev/null || true
  if [ -n "$PGDIR" ] && [ -d "$PGDIR/data" ]; then run_pg_user "$PGBIN/pg_ctl" -D "$PGDIR/data" -m immediate stop >/dev/null 2>&1 || true; fi
  [ -z "$PGDIR" ] || rm -rf "${PGDIR:?}"
  rm -rf "${T:?}"
}
trap cleanup EXIT
export MONITORING_ENV_FILE=/nonexistent   # never read a real settings file
pass() { PASS=$((PASS + 1)); printf '  ok    %s\n' "$1"; }
fail() { FAIL=$((FAIL + 1)); printf '  FAIL  %s\n' "$1"; [ -z "${2:-}" ] || printf '        %s\n' "$2" | head -6; }
has() { grep -Fq -- "$2" <<<"$1"; }

# A whole nightly backup and a fresh deletion list (made-up files), for the tests whose server is healthy.
mkdir -p "$T/okbk/nightly"; okb="$T/okbk/nightly/plansy-tonightly_staging-$(date -u +%Y%m%dT%H%M%SZ).backup.gpg"
echo made-up >"$okb"; (cd "$T/okbk/nightly" && sha256sum "${okb##*/}" >"${okb##*/}.sha256"); echo made-up >"$T/okbk/deletion-list.gpg"

echo "Part 1: no database needed"
# --- crontab: every line that must change something carries --apply
cron_bad=$(grep -v '^[[:space:]]*#' "$HERE/crontab.example" | grep -E 'nightly-backup\.sh|backup-drill\.sh' | grep -v -- '--apply' || true)
[ -z "$cron_bad" ] && pass "crontab: nightly backup and drill lines both have --apply" || fail "crontab: a line without --apply" "$cron_bad"
grep -v '^[[:space:]]*#' "$HERE/crontab.example" | grep -q 'nightly-backup.sh --apply' && pass "crontab: the nightly backup line exists" || fail "crontab: no nightly backup line"

# --- health check against fixtures
bash "$HERE/healthcheck.sh" --fixture "$HERE/fixtures/healthy" >"$T/h.out" 2>&1; rc=$?
[ $rc = 0 ] && ! grep -Eq '^ +(FAIL|WARN)' "$T/h.out" && pass "healthcheck: healthy fixture, exit 0, no WARN or FAIL" || fail "healthcheck: healthy fixture (exit $rc)" "$(cat "$T/h.out")"
bash "$HERE/healthcheck.sh" --fixture "$HERE/fixtures/broken" >"$T/b.out" 2>&1; rc=$?
[ $rc = 1 ] && [ "$(grep -c '^  FAIL' "$T/b.out")" -ge 8 ] && pass "healthcheck: broken fixture, exit 1, 8 or more FAIL" || fail "healthcheck: broken fixture (exit $rc)" "$(cat "$T/b.out")"
bash "$HERE/healthcheck.sh" --fixture "$HERE/fixtures/healthy" --alert >"$T/fa.out" 2>&1; rc=$?
[ $rc = 2 ] && pass "healthcheck: --fixture with --alert is refused (exit 2)" || fail "healthcheck: --fixture --alert should exit 2, got $rc" "$(cat "$T/fa.out")"
# new states: a cut-off newest backup is FAIL, a drill that could not start is WARN, Docker's disk counts
cp -r "$HERE/fixtures/healthy" "$T/fx"; echo "unreadable 3" >"$T/fx/backup.age_hours"; echo notrun >"$T/fx/drill.age_days"; printf '30\n95\n' >"$T/fx/disk.pct"
out=$(bash "$HERE/healthcheck.sh" --fixture "$T/fx" 2>&1 || true)
has "$out" "FAIL  backup" && has "$out" "WARN  drill" && has "$out" "FAIL  disk" && pass "healthcheck: unreadable backup = FAIL, notrun drill = WARN, full Docker disk = FAIL" || fail "healthcheck: new states" "$out"
# scheduled jobs (infra/jobs): one line per job kind; a stale last good run turns that line red
grep -q '^  OK    places_job ' "$T/h.out" && grep -q '^  OK    events_job ' "$T/h.out" && grep -q '^  OK    trends ' "$T/h.out" \
  && pass "healthcheck: healthy fixture has places_job, events_job and trends OK" || fail "healthcheck: job lines in the healthy fixture" "$(cat "$T/h.out")"
grep -q '^  FAIL  places_job ' "$T/b.out" && grep -q '^  FAIL  events_job ' "$T/b.out" && grep -q '^  FAIL  trends ' "$T/b.out" \
  && pass "healthcheck: broken fixture has places_job, events_job and trends FAIL" || fail "healthcheck: job lines in the broken fixture" "$(cat "$T/b.out")"
jobfx() { rm -rf "$T/jf"; cp -r "$HERE/fixtures/healthy" "$T/jf"; printf '%s\n' "$2" >"$T/jf/$1"; bash "$HERE/healthcheck.sh" --fixture "$T/jf" 2>&1 || true; }
out=$(jobfx job-places.age_hours 193); has "$out" "FAIL  places_job" && ! has "$out" "FAIL  events_job" && pass "healthcheck: places 193h after its last good run = FAIL (weekly + 1 day)" || fail "healthcheck: stale places" "$out"
out=$(jobfx job-places.age_hours 191); has "$out" "OK    places_job" && pass "healthcheck: places 191h = OK" || fail "healthcheck: places 191h" "$out"
out=$(jobfx job-events.age_hours 8); has "$out" "FAIL  events_job" && pass "healthcheck: events job 8h without a good run = FAIL (tick may hold the lock 6h)" || fail "healthcheck: stale events job" "$out"
out=$(jobfx events-night.age_hours 31); has "$out" "FAIL  events_job" && has "$out" "night report is 31h old" && pass "healthcheck: newest night report 31h old = FAIL (events refresh daily)" || fail "healthcheck: stale night report" "$out"
out=$(jobfx trends.age_minutes 131); has "$out" "FAIL  trends" && pass "healthcheck: trends 131 min old = FAIL (hourly)" || fail "healthcheck: stale trends" "$out"
out=$(jobfx job-places.age_hours none); has "$out" "OK    places_job  not switched on" && pass "healthcheck: a job never run and not installed = OK (not switched on)" || fail "healthcheck: job not switched on" "$out"
out=$(jobfx job-places.age_hours "none expected"); has "$out" "FAIL  places_job" && pass "healthcheck: a job installed but never run = FAIL" || fail "healthcheck: job installed, never ran" "$out"
out=$(jobfx job-events.age_hours none); has "$out" "OK    events_job" && pass "healthcheck: events not switched on ignores the night report" || fail "healthcheck: events not switched on" "$out"

# --- per-source lines (all off by default) and per-source places marks
jobfx2() { rm -rf "$T/jf"; cp -r "$HERE/fixtures/healthy" "$T/jf"; for kv in "$@"; do printf '%s\n' "${kv#*=}" >"$T/jf/${kv%%=*}"; done; bash "$HERE/healthcheck.sh" --fixture "$T/jf" 2>&1 || true; }
out=$(jobfx2); has "$out" "OK    sources_on" && ! has "$out" "src_tiktok" && pass "healthcheck: no source switched on = OK sources_on, no src_ line" || fail "healthcheck: sources_on default" "$out"
out=$(jobfx2 jobs.sources_on="tiktok" job-src-tiktok.age_hours=10); has "$out" "OK    src_tiktok" && pass "healthcheck: a switched-on source 10h after its last good run = OK" || fail "healthcheck: src fresh" "$out"
out=$(jobfx2 jobs.sources_on="tiktok" job-src-tiktok.age_hours=51); has "$out" "FAIL  src_tiktok" && pass "healthcheck: a daily source 51h old = FAIL (grace 50h)" || fail "healthcheck: src stale" "$out"
out=$(jobfx2 jobs.sources_on="tiktok" job-src-tiktok.age_hours="none expected"); has "$out" "FAIL  src_tiktok" && pass "healthcheck: a switched-on source that never ran = FAIL" || fail "healthcheck: src never ran" "$out"
out=$(jobfx2 jobs.sources_on="igtrends" job-src-igtrends.age_hours=4); has "$out" "FAIL  src_igtrends" && pass "healthcheck: hourly Instagram trends 4h old = FAIL (grace 3h)" || fail "healthcheck: igtrends stale" "$out"
out=$(jobfx2 jobs.sources_on="tiktok" job-src-tiktok.age_hours=5 sources.paused="tiktok_creative_center"); has "$out" "WARN  src_tiktok_switch" && pass "healthcheck: a switched-on source that is paused in public.sources = WARN" || fail "healthcheck: paused" "$out"
out=$(jobfx2 job-places-osm.age_hours=193); has "$out" "FAIL  places_osm" && pass "healthcheck: OSM last loaded 193h ago = FAIL" || fail "healthcheck: places_osm stale" "$out"
out=$(jobfx2 job-places-osm.age_hours=20); has "$out" "OK    places_osm" && pass "healthcheck: OSM loaded 20h ago = OK" || fail "healthcheck: places_osm fresh" "$out"
out=$(jobfx2 job-places-fsq.age_hours=none); ! has "$out" "FAIL  places_fsq" && pass "healthcheck: a places source that never loaded is not judged" || fail "healthcheck: places_fsq none" "$out"

# --- shims: docker and curl fail loudly and leave a mark if they are ever called
mkdir -p "$T/shim"
printf '#!/bin/sh\necho "docker $*" >>"%s/called"\nexit 1\n' "$T" >"$T/shim/docker"; chmod +x "$T/shim/docker"
printf '#!/bin/sh\necho "curl $*" >>"%s/called"\nexit 1\n' "$T" >"$T/shim/curl"; chmod +x "$T/shim/curl"
out=$(PATH="$T/shim:$PATH" HEARTBEAT_PING_URL=http://x.invalid/ ALERT_ROUTES=ntfy NTFY_TOPIC=t bash "$HERE/healthcheck.sh" --dry-run --alert 2>&1); rc=$?
[ $rc = 0 ] && [ ! -e "$T/called" ] && has "$out" "19 checks listed" && pass "healthcheck: --dry-run calls no docker and no curl" || fail "healthcheck: dry run called a tool or failed" "$out $(cat "$T/called" 2>/dev/null)"
out=$(PATH="$T/shim:$PATH" bash "$HERE/backup-drill.sh" 2>&1); rc=$?
[ $rc = 0 ] && [ ! -e "$T/called" ] && has "$out" "nothing touched" && pass "drill: dry run touches nothing" || fail "drill: dry run" "$out"
out=$(PATH="$T/shim:$PATH" STAGING_BACKUPS="$T/bk" bash "$HERE/nightly-backup.sh" 2>&1); rc=$?
[ $rc = 0 ] && [ ! -e "$T/called" ] && [ ! -e "$T/bk" ] && has "$out" "nothing touched" && pass "nightly backup: dry run touches nothing" || fail "nightly backup: dry run" "$out"

# --- alert.sh
export MONITORING_STATE_DIR="$T/state" ALERT_LOG="$T/state/alerts.log"
echo "details" | bash "$HERE/alert.sh" FAIL "subject one" >/dev/null 2>&1; rc=$?
[ $rc = 0 ] && grep -q 'FAIL subject one' "$T/state/alerts.log" && pass "alert: log route writes a line, exit 0" || fail "alert: log route (exit $rc)"
echo "ok now" | bash "$HERE/alert.sh" RECOVERED "back" >/dev/null 2>&1; grep -q 'RECOVERED back' "$T/state/alerts.log" && pass "alert: recovered line written" || fail "alert: recovered line"
# shim curl that records its arguments and its standard input
printf '#!/bin/sh\necho "ARGV: $*" >>"%s/curl.argv"\ncat >>"%s/curl.stdin"\nexit ${CURL_RC:-0}\n' "$T" "$T" >"$T/shim/curl"
out=$(echo body | PATH="$T/shim:$PATH" ALERT_ROUTES=log,ntfy NTFY_TOPIC=SECRETTOPIC123 CURL_RC=1 bash "$HERE/alert.sh" FAIL "s" 2>&1); rc=$?
[ $rc = 1 ] && has "$out" "alert[ntfy]: FAILED" && pass "alert: ntfy failed, log written: exit 1 (so the next run tries again)" || fail "alert: failed paging route must give exit 1 (got $rc)" "$out"
rm -f "$T/curl.argv" "$T/curl.stdin"
out=$(echo body | PATH="$T/shim:$PATH" ALERT_ROUTES=log,ntfy NTFY_TOPIC=SECRETTOPIC123 bash "$HERE/alert.sh" FAIL "s" 2>&1); rc=$?
[ $rc = 0 ] && pass "alert: ntfy delivered: exit 0" || fail "alert: ntfy delivered should exit 0" "$out"
! grep -q SECRETTOPIC123 "$T/curl.argv" && grep -q SECRETTOPIC123 "$T/curl.stdin" && pass "alert: the ntfy topic is on curl's stdin, not in its command line" || fail "alert: ntfy topic leaked into argv" "$(cat "$T/curl.argv")"
rm -f "$T/curl.argv" "$T/curl.stdin"
msg_pass='pa"ss\w'
echo body | PATH="$T/shim:$PATH" ALERT_ROUTES=email ALERT_SMTP_URL=smtps://x.invalid ALERT_SMTP_USER=me ALERT_SMTP_PASS="$msg_pass" ALERT_EMAIL_FROM=a@x.invalid ALERT_EMAIL_TO=b@x.invalid bash "$HERE/alert.sh" FAIL "s" >/dev/null 2>&1
has "$(cat "$T/curl.stdin")" 'user = "me:pa\"ss\\w"' && ! grep -q 'pa"ss' "$T/curl.argv" && pass "alert: a password with a quote and a backslash is escaped, and not in argv" || fail "alert: smtp escaping" "$(cat "$T/curl.stdin")"

# --- healthcheck --alert with nothing reachable: alert once, then hold; a check stuck on SKIP becomes a WARN
rm -f "$T/curl.argv" "$T/curl.stdin" "$T/called"; rm -rf "${T:?}/state"
run_hc() { PATH="$T/shim:$PATH" CURL_RC=1 PG_PREFIX=false STAGING_BACKUPS="$T/nobk" SKIP_WARN_RUNS=3 ALERT_ROUTES=log bash "$HERE/healthcheck.sh" --alert 2>&1 || true; }
o1=$(run_hc); o2=$(run_hc)
[ "$(grep -c 'Plansy staging: FAIL' "$T/state/alerts.log")" = 1 ] && has "$o2" "Alert already sent" && pass "healthcheck --alert: one alert per problem, then 'already sent'" || fail "healthcheck --alert: repeat logic" "$o2"
o3=$(run_hc)
has "$o1" "SKIP  errors" && has "$o3" "WARN  errors" && has "$o3" "skipped 3 runs in a row" && pass "healthcheck: a check that stays SKIP for 3 runs becomes WARN" || fail "healthcheck: SKIP streak" "$o1 --- $o3"
# a failed paging route: the state file is not written, so the next run sends again
rm -rf "${T:?}/state"
PATH="$T/shim:$PATH" CURL_RC=1 PG_PREFIX=false STAGING_BACKUPS="$T/nobk" ALERT_ROUTES=log,ntfy NTFY_TOPIC=zzz bash "$HERE/healthcheck.sh" --alert >/dev/null 2>&1 || true
[ ! -f "$T/state/last-alert" ] && pass "healthcheck --alert: log-only delivery does not count when a paging route failed (no state written)" || fail "healthcheck --alert: state written although ntfy failed"
# a job the runner has already alerted (<job>.failing) is not sent again from the health check, at once or as a repeat
rm -rf "${T:?}/state" "$T/jobs-state"; mkdir -p "$T/jobs-state"
date -d '20 days ago' +%s >"$T/jobs-state/places.last_ok"; touch "$T/jobs-state/places.failing"
told_hc() { PATH="$T/shim:$PATH" CURL_RC=1 PG_PREFIX=false STAGING_BACKUPS="$T/nobk" JOBS_STATE_DIR="$T/jobs-state" ALERT_ROUTES=log ALERT_REPEAT_MINUTES=0 bash "$HERE/healthcheck.sh" --alert 2>&1 || true; }
o1=$(told_hc); o2=$(told_hc)
has "$o1" "FAIL  places_job" && has "$o1" "already sent the alert for: places_job" && ! grep -q 'places_job' "$T/state/alerts.log" \
  && grep -q 'Plansy staging: FAIL api(FAIL)' "$T/state/alerts.log" \
  && pass "healthcheck --alert: a job already alerted by the runner stays red but is not sent again; other checks still are" \
  || fail "healthcheck --alert: runner-alerted job" "$o1 --- $(cat "$T/state/alerts.log" 2>/dev/null)"
rm -rf "${T:?}/state" "$T/jobs-state/places.failing"; o3=$(told_hc)
grep -q 'places_job(FAIL)' "$T/state/alerts.log" && pass "healthcheck --alert: a stale job with no runner alert out is still sent" || fail "healthcheck --alert: stale job not sent" "$o3"
rm -rf "${T:?}/state"
# a healthy made-up server (fake curl, psql, docker, crontab) where the runner-alerted job is the only red line
mkdir -p "$T/ok" "$T/okbk"; echo dump >"$T/okbk/tonightly_staging-20300101T000000Z.dump"
printf '%s\tPASS\t1s\tfresh\t0B\tnote\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >"$T/okbk/drill-log.tsv"
cat >"$T/ok/curl" <<'EOF'
#!/bin/sh
case "$*" in *_api/health*) [ -z "${API_DOWN:-}" ] || exit 22; echo '{"ok":true,"database":"ok"}' ;; *_api/version*) echo '{"version":"1","commit":"made-up"}' ;; *) printf 200 ;; esac
EOF
printf '#!/bin/sh\n[ "$1" != info ]\n' >"$T/ok/docker"; printf '#!/bin/sh\nexit 1\n' >"$T/ok/crontab"
cat >"$T/ok-pg.sh" <<'EOF'
case "$*" in
  pg_restore*) cat >/dev/null ;;
  *worker_heartbeats*) echo 5 ;;
  *"from public.jobs"*) echo '0|0|0|0|' ;;
  *takedown_requests*) echo '0|0' ;;
  *budget_days*) : ;;
  *discovery_nights*) echo 3 ;;
  *trending_runs*) echo "${TRENDS_AGE:-10}" ;;
  *"from public.sources"*) : ;;
  *) echo 1 ;;
esac
EOF
chmod +x "$T/ok/curl" "$T/ok/docker" "$T/ok/crontab"
ok_hc() { PATH="$T/ok:$PATH" PG_PREFIX="bash $T/ok-pg.sh" STAGING_BACKUPS="$T/okbk" JOBS_STATE_DIR="$T/jobs-state" JOBS_ENV_FILE=/nonexistent DISK_WARN_PCT=101 DISK_FAIL_PCT=101 ALERT_ROUTES=log ALERT_REPEAT_MINUTES="${REP:-0}" bash "$HERE/healthcheck.sh" --alert 2>&1; }
touch "$T/jobs-state/places.failing"; o4=$(ok_hc); rc=$?
[ $rc = 1 ] && [ "$(grep -cE '^ +(FAIL|WARN)' <<<"$o4")" = 1 ] && [ ! -e "$T/state/alerts.log" ] \
  && pass "healthcheck --alert: the only red line is a job the runner alerted: nothing is sent (exit still 1)" \
  || fail "healthcheck --alert: sent although the runner had alerted (exit $rc)" "$o4"
date +%s >"$T/jobs-state/places.last_ok"; rm -f "$T/jobs-state/places.failing"; o5=$(ok_hc); rc=$?
[ $rc = 0 ] && [ ! -e "$T/state/alerts.log" ] && pass "healthcheck --alert: after the job recovers, all OK and still nothing from the health check" \
  || fail "healthcheck --alert: after recovery (exit $rc)" "$o5"
rm -rf "${T:?}/state"
# with a runner-alerted job still red, another outage is sent, its end is sent, and a second one inside the repeat limit is sent again
sent() { grep -c "Z $1 " "$T/state/alerts.log" 2>/dev/null || true; }
date -d '20 days ago' +%s >"$T/jobs-state/places.last_ok"; touch "$T/jobs-state/places.failing"
o1=$(API_DOWN=1 REP=60 ok_hc); o2=$(REP=60 ok_hc); first_up=$(grep 'Z RECOVERED ' "$T/state/alerts.log" 2>/dev/null)
o3=$(API_DOWN=1 REP=60 ok_hc); o4=$(REP=60 ok_hc); o5=$(REP=60 ok_hc)
[ "$(sent FAIL)" = 2 ] && [ "$(sent RECOVERED)" = 2 ] \
  && pass "healthcheck --alert: with a runner-alerted job red, an outage, its end and a second outage are each sent once" \
  || fail "healthcheck --alert: outages beside a runner-alerted job" "$(cat "$T/state/alerts.log" 2>/dev/null) --- $o3"
[ -n "$first_up" ] && ! has "$first_up" "healthy again" && ! has "$first_up" "All checks are OK" && has "$first_up" "still failing: places_job" \
  && pass "healthcheck --alert: that recovery does not claim all is OK and names the job still failing" \
  || fail "healthcheck --alert: recovery text with a job still red" "$first_up"
# then everything is green: one RECOVERED that says all is OK, and nothing more
rm -rf "${T:?}/state" "$T/jobs-state/places.failing"; date +%s >"$T/jobs-state/places.last_ok"
o1=$(API_DOWN=1 ok_hc); o2=$(ok_hc); o3=$(ok_hc)
[ "$(sent RECOVERED)" = 1 ] && grep -q 'Z RECOVERED Plansy staging is healthy again | All checks are OK now' "$T/state/alerts.log" && [ "$(wc -l <"$T/state/alerts.log")" = 2 ] \
  && pass "healthcheck --alert: with everything green, one RECOVERED says all is OK and nothing more follows" \
  || fail "healthcheck --alert: all-green recovery" "$(cat "$T/state/alerts.log" 2>/dev/null)"
# the runner's mark holds an alert back only while the runner keeps renewing it: within each job's own limit (hours)
for c in places_job:places:192 events_job:events:7 trends:trends:3 src_tiktok:src-tiktok:50 src_igtrends:src-igtrends:3; do
  IFS=: read -r line job hours <<<"$c"
  for age in fresh:-10 stale:10; do
    rm -rf "${T:?}/state" "${T:?}/jobs-state"; mkdir -p "$T/jobs-state"
    tr_age=10; on=""
    case "$job" in
      trends) tr_age=5000 ;;
      *) date -d '20 days ago' +%s >"$T/jobs-state/$job.last_ok" ;;
    esac
    case "$job" in src-*) on=${job#src-} ;; esac
    touch -d "$(( hours * 60 + ${age#*:} )) minutes ago" "$T/jobs-state/$job.failing"
    o=$(TRENDS_AGE=$tr_age JOBS_SOURCES_ON=$on ok_hc)
    if [ "${age%:*}" = fresh ]; then
      has "$o" "FAIL  $line" && [ ! -e "$T/state/alerts.log" ] \
        && pass "healthcheck --alert: $line with a mark just under ${hours}h old is left to the runner" \
        || fail "healthcheck --alert: $line, fresh mark" "$o"
    else
      grep -q "$line(FAIL)" "$T/state/alerts.log" 2>/dev/null \
        && pass "healthcheck --alert: $line with a mark just over ${hours}h old is sent" \
        || fail "healthcheck --alert: $line, stale mark" "$o"
    fi
  done
done
rm -rf "${T:?}/state" "${T:?}/jobs-state"; mkdir -p "$T/jobs-state"
# the errors check reads docker logs of the app containers, not docker compose
out=$(grep -n 'docker compose' "$HERE/healthcheck.sh" | grep -v '^[0-9]*: *#' || true)
[ -z "$out" ] && pass "healthcheck: no 'docker compose' call (needs no staging variables)" || fail "healthcheck: still calls docker compose" "$out"
# runbooks: no hand-run docker compose except the subshell pattern that loads .env.staging
bad=$(grep -n 'docker compose' "$ROOT"/docs/runbooks/*.md | grep -v 'rotate-a-key.md' || true)
[ -z "$bad" ] && pass "runbooks: no hand-run docker compose outside rotate-a-key.md (which loads .env.staging first)" || fail "runbooks: docker compose line without the settings loaded" "$bad"

# --- the drill line reads the latest PASS or FAIL line; a NOTRUN never hides a failed restore
hc_line() { # hc_line <check name> <backups folder>: run the real checks (nothing reachable) and print one check's line
  PATH="$T/shim:$PATH" CURL_RC=1 PG_PREFIX=false STAGING_BACKUPS="$2" bash "$HERE/healthcheck.sh" 2>&1 | grep -E "^ +[A-Z]+ +$1 " || true
}
mk_log() { # mk_log <folder> <days ago>:STATE ...  (oldest first)
  mkdir -p "$1"; : >"$1/drill-log.tsv"; local e
  for e in "${@:2}"; do printf '%s\t%s\t1s\tfresh\t0B\tnote\n' "$(date -u -d "${e%%:*} days ago" +%Y-%m-%dT%H:%M:%SZ)" "${e#*:}" >>"$1/drill-log.tsv"; done
}
mk_log "$T/dl1" 3:PASS 2:FAIL 1:NOTRUN;           out=$(hc_line drill "$T/dl1")
has "$out" "FAIL  drill" && pass "healthcheck: a FAIL then a NOTRUN shows FAIL on the drill line" || fail "healthcheck: FAIL then NOTRUN" "$out"
has "$out" "grep FAIL" && has "$out" "tail -1" && ! has "$out" "read the last line" && pass "healthcheck: the red drill line points at the FAIL line, not the last line" || fail "healthcheck: drill FAIL line text" "$out"
mk_log "$T/dl2" 3:PASS 1:NOTRUN;                  out=$(hc_line drill "$T/dl2")
has "$out" "WARN  drill" && has "$out" "could not start" && pass "healthcheck: a recent PASS then a NOTRUN shows WARN on the drill line" || fail "healthcheck: PASS then NOTRUN" "$out"
mk_log "$T/dl3" 3:NOTRUN 1:PASS;                  out=$(hc_line drill "$T/dl3")
has "$out" "OK    drill" && pass "healthcheck: a NOTRUN, then a later PASS shows OK on the drill line" || fail "healthcheck: NOTRUN then PASS" "$out"
mk_log "$T/dl4" 3:NOTRUN 2:NOTRUN;                out=$(hc_line drill "$T/dl4")
has "$out" "WARN  drill" && has "$out" "could not start" && pass "healthcheck: only NOTRUN lines on record shows WARN" || fail "healthcheck: only NOTRUN" "$out"
mk_log "$T/dl5" 5:PASS 4:FAIL 3:PASS 2:NOTRUN 1:FAIL; out=$(hc_line drill "$T/dl5")
has "$out" "FAIL  drill" && pass "healthcheck: a PASS, a NOTRUN, then a FAIL shows FAIL" || fail "healthcheck: FAIL after NOTRUN" "$out"
mk_log "$T/dl6" 40:PASS 1:NOTRUN 0:NOTRUN;        out=$(hc_line drill "$T/dl6")
has "$out" "WARN  drill" && pass "healthcheck: an old PASS and a newer NOTRUN shows WARN" || fail "healthcheck: old PASS" "$out"
mk_log "$T/dl7" 40:PASS;                          out=$(hc_line drill "$T/dl7")
has "$out" "WARN  drill" && has "$out" "40 days ago" && pass "healthcheck: the age rule for the last PASS stays (40 days = WARN)" || fail "healthcheck: age rule" "$out"
# --- the backup line: pg_restore that cannot run is SKIP, not "cut off"
mkdir -p "$T/bk1"; echo "not a real dump" >"$T/bk1/tonightly_staging-20300101T000000Z.dump"; touch -d '3 hours ago' "$T/bk1/tonightly_staging-20300101T000000Z.dump"
out=$(hc_line backup "$T/bk1"); has "$out" "FAIL  backup" && pass "healthcheck: a dump and no nightly backup is FAIL on the backup line" || fail "healthcheck: dump only" "$out"
out=$(hc_line deletions "$T/bk1"); has "$out" "FAIL  deletions" && pass "healthcheck: no deletion list is FAIL" || fail "healthcheck: no deletion list" "$out"
out=$(hc_line backup "$T/okbk"; hc_line deletions "$T/okbk"); has "$out" "OK    backup" && has "$out" "OK    deletions" && pass "healthcheck: a whole nightly backup and a fresh deletion list are OK" || fail "healthcheck: healthy backup folder" "$out"
out=$(hc_line deploy_dump "$T/bk1")
has "$out" "SKIP  deploy_dump" && ! has "$out" "FAIL" && pass "healthcheck: with pg_restore not runnable (PG_PREFIX=false) the dump line is SKIP, not FAIL" || fail "healthcheck: backup with PG_PREFIX=false" "$out"

# a pg_restore that runs and reports damage other than "input file" (cut off) is FAIL, not "unchecked"
mkdir -p "$T/bk2"; echo "damaged" >"$T/bk2/tonightly_staging-20300101T000000Z.dump"; touch -d '3 hours ago' "$T/bk2/tonightly_staging-20300101T000000Z.dump"
printf '#!/usr/bin/env bash\necho "pg_restore: error: could not uncompress data: incorrect data check" >&2\nexit 1\n' >"$T/fake-pg.sh"
out=$(PATH="$T/shim:$PATH" CURL_RC=1 STAGING_BACKUPS="$T/bk2" PG_PREFIX="bash $T/fake-pg.sh" bash "$HERE/healthcheck.sh" 2>&1 | grep -E "^ +[A-Z]+ +deploy_dump " || true)
has "$out" "FAIL  deploy_dump" && pass "healthcheck: a damaged dump (not only a cut-off one) is FAIL" || fail "healthcheck: damaged dump" "$out"

# --- one schema list for backup, drill and deploy.sh
. "$HERE/schemas.sh"
grep -q 'SCHEMA_ARGS' "$HERE/nightly-backup.sh" && grep -q 'SCHEMA_ARGS' "$HERE/backup-drill.sh" && pass "nightly backup and drill both dump with the shared schema list (schemas.sh)" || fail "nightly backup or drill does not use SCHEMA_ARGS"
out=$(bash "$HERE/nightly-backup.sh" 2>&1); has "$out" "-n public -n private -n pseudo -n ranking -n wh_export -n staging_ops" && pass "nightly backup dry run names the app schemas only" || fail "nightly backup dry run: schema list" "$out"
DEPLOY_SH=$(git -C "$ROOT" show oracle/p2stage:infra/staging/deploy.sh 2>/dev/null || git -C "$ROOT" show origin/oracle/p2stage:infra/staging/deploy.sh 2>/dev/null || cat "$ROOT/infra/staging/deploy.sh" 2>/dev/null || true)
if [ -n "$DEPLOY_SH" ]; then
  theirs=$(grep -m1 '^APP_SCHEMAS=' <<<"$DEPLOY_SH" | sed 's/^APP_SCHEMAS=(\(.*\))/\1/')
  [ "$theirs" = "${APP_SCHEMAS[*]}" ] && pass "schemas.sh equals APP_SCHEMAS in deploy.sh ($theirs)" || fail "schema lists differ" "deploy.sh: $theirs / schemas.sh: ${APP_SCHEMAS[*]}"
else SKIP_NOTE="the deploy.sh schema comparison"; echo "  SKIP  deploy.sh not found (branch oracle/p2stage not here): schema lists not compared"; fi

echo "Part 2: throwaway Postgres"
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}
if [ -z "$PGBIN" ] || [ ! -x "$PGBIN/initdb" ] || ! command -v psql >/dev/null; then
  echo "  (no Postgres server binaries here: part 2 runs against the Supabase container in part 3)"
else
  PGDIR=$(mktemp -d /tmp/plmon-test-XXXXXX); chmod 755 "$PGDIR"; [ "$(id -u)" != 0 ] || chown nobody "$PGDIR"
  export PGHOST="$PGDIR" PGPORT=5186 PG_PREFIX=env DRILL_SCRATCH_PREP=schemas
  if run_pg_user "$PGBIN/initdb" -D "$PGDIR/data" -U postgres --auth=trust >/dev/null 2>&1 \
     && run_pg_user "$PGBIN/pg_ctl" -D "$PGDIR/data" -o "-c listen_addresses='' -c unix_socket_directories=$PGDIR -p $PGPORT" -l "$PGDIR/log" -w start >/dev/null 2>&1; then
    P="psql -X -q -U postgres"
    $P -c "create role supabase_admin superuser login" -c "create database tonightly_staging"
    # The managed schemas, as on Supabase, in the main database and in staging. The drill copies their structure (never their rows)
    # from the main database into the scratch database. public.users points at auth.users, as in schema v0.
    MANAGED="create schema auth; create schema realtime; create schema storage; create table auth.users(id uuid primary key, email text)"
    $P -d postgres -c "$MANAGED"; $P -d tonightly_staging -c "$MANAGED"
    $P -d tonightly_staging <<'SQL'
create schema ranking; create schema pseudo; create schema staging_ops;
create table public.users(id uuid primary key references auth.users (id) on delete cascade, handle text);
create table public.jobs(id serial primary key, k text); insert into public.jobs(k) select 'x' from generate_series(1,100000);
create table public.places(id serial primary key, n text); insert into public.places(n) select 'p' from generate_series(1,50);
create table ranking.scores(id serial primary key, v int); insert into ranking.scores(v) select g from generate_series(1,100) g;
create table pseudo.pseudonym_keys(id serial primary key, k text); insert into pseudo.pseudonym_keys(k) select 'k' from generate_series(1,5);
create schema private; create table private.deletion_list(person_id uuid primary key, state text, changed_at timestamptz, due_at timestamptz, keep_takes boolean);
create table private.guest_deletion_list(guest_id uuid, plan_id uuid, join_id uuid, changed_at timestamptz);
SQL
    BK="$T/backups"; export STAGING_BACKUPS="$BK" STAGING_DB=tonightly_staging BACKUP_KEY_FILE="$T/backup.key"
    ( umask 077; echo "test-key-made-up-test-key-made-up-0000" >"$BACKUP_KEY_FILE" )

    # nightly backup: own folder, prunes only itself
    mkdir -p "$BK"; echo "pre-deploy dump" >"$BK/tonightly_staging-20200101T000000Z.dump"
    for i in 1 2 3 4; do KEEP_BACKUPS=3 bash "$HERE/nightly-backup.sh" --apply >/dev/null 2>&1; sleep 1; done
    n=$(ls "$BK"/nightly/*.backup.gpg 2>/dev/null | wc -l)
    [ "$n" = 3 ] && [ -f "$BK/tonightly_staging-20200101T000000Z.dump" ] && pass "nightly backup: 4 runs keep 3 in backups/nightly/, the deploy.sh dump is untouched" || fail "nightly backup: kept $n nightly backups"
    [ "$(ls "$BK"/*.dump | wc -l)" = 1 ] && pass "nightly backup: nothing written to the folder deploy.sh reads" || fail "nightly backup wrote into the deploy.sh folder"
    rm -f "${BK:?}/tonightly_staging-20200101T000000Z.dump"

    # drill with a write that is CERTAIN to happen between the snapshot and the dump (the worker writes every minute): a pg_dump wrapper
    # inserts one row into staging just before it runs the real pg_dump of staging (whatever flags the drill gives it). Without --snapshot the dump would hold that row
    # and the counts taken inside the snapshot would not, so the drill would FAIL every time.
    mkdir -p "$T/shim3"; printf '#!/bin/sh\ncase "$*" in *"-d tonightly_staging"*) psql -X -q -U postgres -d tonightly_staging -c "insert into public.jobs(k) values (current_user)" ;; esac\nexec "%s/pg_dump" "$@"\n' "$PGBIN" >"$T/shim3/pg_dump"; chmod +x "$T/shim3/pg_dump"
    wrote_before=$($P -d tonightly_staging -tA -c "select count(*) from public.jobs where k = 'postgres'")
    out=$(PATH="$T/shim3:$PATH" bash "$HERE/backup-drill.sh" --apply 2>&1); rc=$?
    wrote_after=$($P -d tonightly_staging -tA -c "select count(*) from public.jobs where k = 'postgres'")
    last=$(tail -n 1 "$BK/drill-log.tsv" 2>/dev/null | cut -f2)
    [ "$wrote_after" = $((wrote_before + 1)) ] && [ $rc = 0 ] && [ "$last" = PASS ] && pass "drill: fresh drill PASSES although a row is written to staging after the snapshot (the write is certain, same snapshot)" || fail "drill: fresh drill with a certain concurrent write (exit $rc, log $last, wrote $wrote_before -> $wrote_after)" "$out"
    has "$out" "tables: 7 in staging, 7 in the restore" && pass "drill: the ranking and pseudo schemas are counted too (7 tables)" || fail "drill: schema coverage" "$out"
    [ -z "$(ls -A "$BK/drill" 2>/dev/null)" ] && [ -z "$($P -d postgres -tA -c "select 1 from pg_database where datname='tonightly_staging_drill'")" ] && pass "drill: drill dump deleted and scratch database dropped" || fail "drill: left something behind"

    # a pg_dump that fails: nothing left in backups/drill (the cleanup trap is set before the dump)
    mkdir -p "$T/shim2"; printf '#!/bin/sh\necho partial\nexit 1\n' >"$T/shim2/pg_dump"; chmod +x "$T/shim2/pg_dump"
    out=$(PATH="$T/shim2:$PATH" bash "$HERE/backup-drill.sh" --apply 2>&1); rc=$?
    [ $rc = 1 ] && [ -z "$(ls -A "$BK/drill" 2>/dev/null)" ] && pass "drill: a failed pg_dump leaves no file in backups/drill" || fail "drill: failed dump left a file (exit $rc)" "$(ls -A "$BK/drill")"

    # one account: a made-up id in auth.users and the matching public.users row. The scratch database starts with an empty
    # auth.users, so the restore of users_id_fkey fails unless the drill fills in the ids first. The address stays in staging.
    ACC=00000000-0000-4000-8000-000000000001
    $P -d tonightly_staging -c "insert into auth.users(id, email) values ('$ACC', 'made-up@example.invalid')" -c "insert into public.users(id, handle) values ('$ACC', 'made_up')"
    out=$(bash "$HERE/backup-drill.sh" --apply 2>&1); rc=$?
    [ $rc = 0 ] && [ "$(tail -n 1 "$BK/drill-log.tsv" | cut -f2)" = PASS ] && pass "drill: fresh drill with one account PASSES (users_id_fkey restored)" || fail "drill: fresh drill with one account (exit $rc)" "$(grep -E 'error|STOP|Drill' <<<"$out")"
    has "$out" "auth.users (id) from public.users (id): 1 row" && ! has "$out" "example.invalid" && pass "drill: only the account id is copied into the scratch auth.users" || fail "drill: account ids not filled in" "$out"

    # --from-latest: a good newest backup passes (with the account in it), a cut-off one fails
    rm -f "${BK:?}"/nightly/*; bash "$HERE/nightly-backup.sh" --apply >/dev/null 2>&1
    out=$(bash "$HERE/backup-drill.sh" --apply --from-latest 2>&1); rc=$?
    [ $rc = 0 ] && [ "$(tail -n 1 "$BK/drill-log.tsv" | cut -f2)" = PASS ] && has "$out" "restore.sh" && pass "drill --from-latest: a good nightly backup with one account PASSES" || fail "drill --from-latest good backup with one account (exit $rc)" "$(grep -E 'error|STOP|Drill' <<<"$out")"
    # A plain dump, as deploy.sh writes them.
    rm -f "${BK:?}"/nightly/*
    pg_dump -U postgres -Fc "${SCHEMA_ARGS[@]}" -d tonightly_staging >"$T/good.dump"
    n=$(stat -c %s "$T/good.dump")
    head -c $((n * 85 / 100)) "$T/good.dump" >"$BK/tonightly_staging-20300101T000000Z.dump"
    touch -d '1 hour ago' "$BK/tonightly_staging-20300101T000000Z.dump"   # older than BACKUP_FRESH_MINUTES: not "still being written"
    out=$(bash "$HERE/backup-drill.sh" --apply --from-latest 2>&1); rc=$?
    [ $rc = 1 ] && [ "$(tail -n 1 "$BK/drill-log.tsv" | cut -f2)" = FAIL ] && has "$out" "pg_restore failed" && pass "drill --from-latest: a backup cut to 85% FAILS (on the pg_restore error alone)" || fail "drill --from-latest cut-off backup passed (exit $rc)" "$out"
    out=$(PATH="$T/shim:$PATH" CURL_RC=1 bash "$HERE/healthcheck.sh" 2>&1 || true)
    has "$out" "FAIL  deploy_dump" && pass "healthcheck: the same cut-off dump (older than 10 min) shows FAIL on the dump line" || fail "healthcheck: cut-off backup not flagged" "$(grep ' deploy_dump' <<<"$out")"
    # a cut-off dump written a moment ago may still be being written: SKIP, and not remembered as verified
    touch "$BK/tonightly_staging-20300101T000000Z.dump"
    out=$(PATH="$T/shim:$PATH" CURL_RC=1 bash "$HERE/healthcheck.sh" 2>&1 || true)
    has "$out" "SKIP  deploy_dump" && ! has "$out" "FAIL  deploy_dump" && pass "healthcheck: a just-written partial dump is not FAIL (SKIP)" || fail "healthcheck: just-written partial dump" "$(grep ' deploy_dump' <<<"$out")"
    # a good old dump with pg_restore not runnable: SKIP, not FAIL
    cp "$T/good.dump" "$BK/tonightly_staging-20300103T000000Z.dump"; touch -d '3 hours ago' "$BK/tonightly_staging-20300103T000000Z.dump"
    out=$(PATH="$T/shim:$PATH" CURL_RC=1 PG_PREFIX=false bash "$HERE/healthcheck.sh" 2>&1 || true)
    has "$out" "SKIP  deploy_dump" && pass "healthcheck: a good old dump with PG_PREFIX=false is SKIP, not FAIL" || fail "healthcheck: good dump, pg_restore not runnable" "$(grep ' deploy_dump' <<<"$out")"
    rm -f "${BK:?}"/*.dump

    # a table with rows in staging that is missing in the restore
    cp "$T/good.dump" "$BK/tonightly_staging-20300102T000000Z.dump"
    $P -d tonightly_staging -c "create table public.added_after(id int); insert into public.added_after values (1)"
    out=$(bash "$HERE/backup-drill.sh" --apply --from-latest 2>&1); rc=$?
    [ $rc = 0 ] && [ "$(tail -n 1 "$BK/drill-log.tsv" | cut -f2)" = PASS ] && has "$out" "LOST" && has "$out" "public.added_after" && pass "drill --from-latest: a table with rows in staging that is missing in the restore PASSES and names the table" || fail "drill --from-latest missing table (exit $rc)" "$out"
    $P -d tonightly_staging -c "drop table public.added_after"
    rm -f "${BK:?}"/*.dump

    # a pg_restore error that is not on the allow-list (a column type from a schema that is neither dumped nor prepared)
    $P -d tonightly_staging -c "create schema other_owner; create type other_owner.mood as enum ('a'); create table public.uses_other(m other_owner.mood)"
    out=$(bash "$HERE/backup-drill.sh" --apply 2>&1); rc=$?
    [ $rc = 1 ] && [ "$(tail -n 1 "$BK/drill-log.tsv" | cut -f2)" = FAIL ] && has "$out" "pg_restore failed" && pass "drill: a pg_restore error outside the allow-list FAILS" || fail "drill: unknown pg_restore error passed (exit $rc)" "$out"
    $P -d tonightly_staging -c "drop table public.uses_other"
    # a foreign key into a table the scratch database does not have: the drill fails, it does not skip the key
    $P -d tonightly_staging -c "create table other_owner.t(id int primary key); insert into other_owner.t values (1); create table public.refs_other(id int references other_owner.t); insert into public.refs_other values (1)"
    out=$(bash "$HERE/backup-drill.sh" --apply 2>&1); rc=$?
    [ $rc = 1 ] && [ "$(tail -n 1 "$BK/drill-log.tsv" | cut -f2)" = FAIL ] && has "$out" "refs_other_id_fkey" && pass "drill: a foreign key into a table missing from the scratch database FAILS" || fail "drill: foreign key into a missing table passed (exit $rc)" "$out"
    $P -d tonightly_staging -c "set client_min_messages = warning" -c "drop table public.refs_other" -c "drop schema other_owner cascade"

    # staging stops answering at the foreign-key read (after the first steps worked): no restore was tried, so NOTRUN, not FAIL
    mkdir -p "$T/shim4"; printf '#!/bin/sh\ncase "$*" in *pg_constraint*) echo "server closed the connection" >&2; exit 2 ;; esac\nexec "%s" "$@"\n' "$(command -v psql)" >"$T/shim4/psql"; chmod +x "$T/shim4/psql"
    out=$(PATH="$T/shim4:$PATH" bash "$HERE/backup-drill.sh" --apply 2>&1); rc=$?
    [ $rc = 1 ] && [ "$(tail -n 1 "$BK/drill-log.tsv" | cut -f2)" = NOTRUN ] && has "$out" "no restore was tried" && [ -z "$($P -d postgres -tA -c "select 1 from pg_database where datname='tonightly_staging_drill'")" ] && pass "drill: the foreign-key read failing is logged NOTRUN (and the scratch database is dropped)" || fail "drill: foreign-key read failure (exit $rc)" "$out"
    # a drill that could not start is NOTRUN, not FAIL (a fresh PASS first, so the log ends PASS then NOTRUN)
    bash "$HERE/backup-drill.sh" --apply >/dev/null 2>&1
    out=$(STAGING_DB=no_such_db bash "$HERE/backup-drill.sh" --apply 2>&1); rc=$?
    [ $rc = 1 ] && [ "$(tail -n 1 "$BK/drill-log.tsv" | cut -f2)" = NOTRUN ] && pass "drill: staging database not reachable is logged NOTRUN (a warning, not a red week)" || fail "drill: NOTRUN (exit $rc)" "$out"
    out=$(PATH="$T/shim:$PATH" CURL_RC=1 bash "$HERE/healthcheck.sh" 2>&1 || true)
    has "$out" "WARN  drill" && pass "healthcheck: the drill line is WARN after a NOTRUN (the earlier line was a PASS)" || fail "healthcheck: drill after NOTRUN" "$(grep ' drill' <<<"$out")"
  else
    SKIPPED=1; echo "  SKIP  could not start a throwaway Postgres here: part 2 not run"
  fi
fi

echo "Part 3: the real Supabase image (when the container is running): throwaway database built like staging"
CT=${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}
if [ -n "$PGBIN" ] && [ -x "$PGBIN/initdb" ]; then echo "  (part 2 ran on local binaries; part 3 is for servers without them)"
elif ! docker inspect "$CT" >/dev/null 2>&1; then SKIPPED=1; echo "  SKIP  no Postgres binaries and no container $CT: parts 2 and 3 not run"
else
  unset PGHOST PGPORT DRILL_SCRATCH_PREP; export PG_PREFIX="docker exec -i $CT"
  TDB=tonightly_plmonmon$$; BK3="$T/backups3"; export STAGING_BACKUPS="$BK3" STAGING_DB=$TDB DRILL_DB=${TDB}_drill
  dropdb3() { docker exec -i "$CT" psql -X -q -U supabase_admin -d postgres -c "drop database if exists $1 with (force)" >/dev/null 2>&1; }
  trap 'dropdb3 $TDB; dropdb3 ${TDB}_drill; cleanup' EXIT
  # One made-up account, made the way the API makes one: the auth row (private.create_auth_anchor, no phone, no email), then public.users.
  ACC3=00000000-0000-4000-8000-000000000003
  add_account3() { docker exec -i "$CT" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$TDB" -c "select private.create_auth_anchor('$ACC3')" -c "insert into public.users (id) values ('$ACC3')" >/dev/null 2>"$T/acc3.err"; }
  if TEST_DB_NAME=$TDB bash "$ROOT/apps/api/scripts/test-db.sh" >"$T/tdb.out" 2>&1; then
    add_account3 && [ "$(docker exec -i "$CT" psql -X -q -tA -U postgres -d "$TDB" -c "select count(*) from public.users u join auth.users a using (id)")" = 1 ] \
      && pass "Supabase image: the throwaway database has one account (auth.users and public.users)" || fail "Supabase image: could not add the test account" "$(cat "$T/acc3.err")"
    out=$(bash "$HERE/backup-drill.sh" --apply 2>&1); rc=$?
    [ $rc = 0 ] && [ "$(tail -n 1 "$BK3/drill-log.tsv" | cut -f2)" = PASS ] && pass "drill on the Supabase image: a fresh drill with one account and the DEFAULT allow-list PASSES" || fail "drill on the Supabase image (exit $rc)" "$out"
    has "$out" "auth.users (id) from public.users (id): 1 row" && pass "drill on the Supabase image: the account id is filled into the scratch auth.users" || fail "drill on the Supabase image: account ids not filled in" "$out"
    has "$out" "tables: " && ! has "$out" "tables: 0" && pass "drill on the Supabase image: app-schema tables counted and restored identically" || fail "drill on the Supabase image: counts" "$out"
    export BACKUP_KEY_FILE="$T/backup.key"
    ( umask 077; echo "test-key-made-up-test-key-made-up-0000" >"$BACKUP_KEY_FILE" )
    out=$(bash "$HERE/nightly-backup.sh" --apply 2>&1); ls "$BK3"/nightly/*.backup.gpg >/dev/null 2>&1 && pass "nightly backup on the Supabase image: encrypted backup written and checked" || fail "nightly backup on the Supabase image" "$out"
    out=$(bash "$HERE/backup-drill.sh" --apply --from-latest 2>&1); rc=$?
    [ $rc = 0 ] && [ "$(tail -n 1 "$BK3/drill-log.tsv" | cut -f2)" = PASS ] && pass "drill --from-latest on the Supabase image: the nightly backup with one account PASSES" || fail "drill --from-latest on the Supabase image (exit $rc)" "$out"
    [ -z "$(docker exec -i "$CT" psql -X -q -tA -U postgres -d postgres -c "select 1 from pg_database where datname='${TDB}_drill'")" ] && pass "drill on the Supabase image: scratch database dropped" || fail "scratch database left behind"
  else fail "could not build the throwaway database with test-db.sh" "$(tail -3 "$T/tdb.out")"; fi
  dropdb3 $TDB; dropdb3 ${TDB}_drill
fi

echo
[ "$SKIPPED" = 0 ] || SKIP_NOTE="${SKIP_NOTE:+$SKIP_NOTE and }the database parts (2 and 3)"
echo "Result: $PASS passed, $FAIL failed$([ -z "$SKIP_NOTE" ] || echo ", skipped: $SKIP_NOTE")"
[ "$FAIL" = 0 ]
