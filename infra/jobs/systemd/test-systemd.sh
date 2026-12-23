#!/usr/bin/env bash
# Tests for the systemd units, the installer, the failure alert and the leftover clean-up. Installs nothing: every
# file goes to a temporary folder, systemctl, crontab and docker are fakes, and no job or source is touched.
#
#   bash infra/jobs/systemd/test-systemd.sh
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PASS=0; FAIL=0
pass() { PASS=$((PASS + 1)); printf '  ok    %s\n' "$1"; }
fail() { FAIL=$((FAIL + 1)); printf '  FAIL  %s\n' "$1"; [ -z "${2:-}" ] || printf '%s\n' "$2" | head -12 | sed 's/^/        /'; }
check() { if eval "$2"; then pass "$1"; else fail "$1" "${3:-}"; fi; }

# A copy of what the scripts need, so the tests can add made-up settings files without touching the checkout.
C="$T/repo"
mkdir -p "$C/infra/jobs/systemd" "$C/infra/monitoring" "$T/home" "$T/bin"
cp "$HERE"/* "$C/infra/jobs/systemd/"
cp "$ROOT/infra/jobs/run-job.sh" "$ROOT/infra/jobs/sources.conf" "$ROOT/infra/jobs/install-cron.sh" "$C/infra/jobs/"
cp "$ROOT/infra/monitoring/alert.sh" "$C/infra/monitoring/"
S="$C/infra/jobs/systemd"

export HOME="$T/home" JOBS_ENV_FILE=/nonexistent MONITORING_ENV_FILE=/nonexistent
export JOBS_STATE_DIR="$T/state" ALERT_LOG="$T/alerts.log" ALERT_ROUTES=log MONITORING_STATE_DIR="$T/mon"
export JOB_BACKOFF_SECONDS=0
unset ALERT_DRY_RUN XDG_STATE_HOME XDG_CONFIG_HOME MONITOR_EXIT_STATUS MONITOR_SERVICE_RESULT

cat >"$T/bin/systemctl" <<'EOF'
#!/usr/bin/env bash
echo "$*" >>"$FAKE_DIR/systemctl.calls"
if [[ "$*" = *is-active* && -f "$FAKE_DIR/places.running" ]]; then echo activating; fi
EOF
cat >"$T/bin/crontab" <<'EOF'
#!/usr/bin/env bash
[ "${1:-}" = -l ] || { echo "fake crontab: unexpected $*" >&2; exit 9; }
[ -f "$FAKE_DIR/crontab" ] && cat "$FAKE_DIR/crontab" || exit 1
EOF
cat >"$T/bin/docker" <<'EOF'
#!/usr/bin/env bash
echo "$*" >>"$FAKE_DIR/docker.calls"
[ "${1:-}" = ps ] && echo abc123
exit 0
EOF
chmod +x "$T/bin/systemctl" "$T/bin/crontab" "$T/bin/docker"
export FAKE_DIR="$T" SYSTEMCTL="$T/bin/systemctl" CRONTAB="$T/bin/crontab" SYSTEMD_USER_DIR="$T/units"

echo "units"
U="$T/rendered"
bash "$S/install-systemd.sh" --render "$U" >"$T/render" 2>&1; rc=$?
check "the installer renders 7 units with the repo path filled in" \
  '[ $rc = 0 ] && [ "$(ls "$U" | wc -l)" = 7 ] && ! grep -rq "@ROOT@" "$U" && grep -q "$C/infra/jobs/run-job.sh places" "$U/plansy-places.service"' "$(cat "$T/render")"
for job in places events trends; do
  s="$U/plansy-$job.service"; t="$U/plansy-$job.timer"
  check "$job: oneshot, time limit, alert on failure, settings file named" \
    'grep -qx "Type=oneshot" "$s" && grep -q "^TimeoutStartSec=" "$s" && grep -qx "OnFailure=plansy-job-alert@$job.service" "$s" && grep -q "^Environment=JOBS_ENV_FILE=$C/infra/jobs/jobs.env$" "$s"' "$(cat "$s")"
  check "$job: goes through run-job.sh (its lock stops overlap)" 'grep -q "^ExecStart=.*run-job.sh $job$" "$s"' "$(cat "$s")"
  check "$job: the timer is in Nairobi time" 'grep -q "^OnCalendar=.*Africa/Nairobi$" "$t"' "$(cat "$t")"
done
check "no unit file holds a value of a secret setting" \
  '! grep -rEq "(postgres(ql)?://|DATABASE_URL=.|TOKEN=.|PASSWORD=.|PASS=.)" "$U"'

check "events: no city file is fixed in the unit (EVENTS_CITY picks it)" '! grep -q DISCOVERY_ENV_FILE= "$U/plansy-events.service"'
check "events: the timer is on time to the second" 'grep -qx "AccuracySec=1s" "$U/plansy-events.timer"'
check "places: the clean-up has time to finish" 'grep -qx "TimeoutStopSec=5min" "$U/plansy-places.service"'

echo "systemd-analyze verify"
if command -v systemd-analyze >/dev/null 2>&1; then
  cp "$U/plansy-job-alert@.service" "$U/plansy-job-alert@drill.service"
  SYSTEMD_UNIT_PATH="$U:" systemd-analyze --user verify "$U"/plansy-places.{service,timer} \
    "$U"/plansy-events.{service,timer} "$U"/plansy-trends.{service,timer} "$U/plansy-job-alert@drill.service" \
    >"$T/verify" 2>&1; rc=$?
  rm "$U/plansy-job-alert@drill.service"
  # verify also reads units of the machine that ours pull in; only lines about ours count.
  check "verify: exit 0 and nothing said about a Plansy unit" '[ $rc = 0 ] && ! grep -qi plansy "$T/verify"' "exit $rc; $(cat "$T/verify")"
  cat "$T/verify" | sed 's/^/        verify said: /'
  for job in places events trends; do
    spec=$(sed -n 's/^OnCalendar=//p' "$U/plansy-$job.timer")
    echo "  --- systemd-analyze calendar: $job ($spec)"
    TZ=Africa/Nairobi systemd-analyze calendar --iterations=2 "$spec" >"$T/cal" 2>&1; rc=$?
    sed 's/^/        /' "$T/cal"
    check "calendar: $job parses" '[ $rc = 0 ] && grep -q "Next elapse" "$T/cal"'
  done
else
  fail "systemd-analyze is not on this machine"
fi

echo "installer"
inst() { PATH="$T/bin:$PATH" bash "$S/install-systemd.sh" "$@"; }
: >"$T/systemctl.calls"
inst >"$T/i1" 2>&1; rc=$?
check "no option: prints only (no unit written, systemctl not called)" \
  '[ $rc = 0 ] && grep -q "PRINT ONLY" "$T/i1" && [ ! -e "$T/units" ] && [ ! -s "$T/systemctl.calls" ]' "$(head -20 "$T/i1")"
check "the print shows the plan, the units and what is missing" \
  'grep -q "enable --now plansy-places.timer" "$T/i1" && grep -q "^--- plansy-job-alert@.service" "$T/i1" && grep -q "MISSING:.*jobs.env" "$T/i1" && grep -q "MISSING:.*discovery-nairobi.env" "$T/i1" && grep -q "MISSING:.*.venv" "$T/i1"' "$(head -20 "$T/i1")"
inst --apply >"$T/i2" 2>&1; rc=$?
check "--apply with needed files missing changes nothing (exit 1)" '[ $rc = 1 ] && [ ! -e "$T/units" ] && [ ! -s "$T/systemctl.calls" ]' "$(cat "$T/i2")"
# made-up settings and environment
mkdir -p "$HOME/.config/plansy" "$C/services/discovery/.venv/bin"
printf "INGEST_DATABASE_URL=''\n" >"$C/infra/jobs/jobs.env"; : >"$HOME/.config/plansy/discovery-nairobi.env"
chmod 600 "$C/infra/jobs/jobs.env" "$HOME/.config/plansy/discovery-nairobi.env"
printf '#!/usr/bin/env bash\n' >"$C/services/discovery/.venv/bin/discovery"; chmod +x "$C/services/discovery/.venv/bin/discovery"
inst --apply >"$T/e1" 2>&1; rc=$?
check "--apply refuses empty database settings, naming them" \
  '[ $rc = 1 ] && grep -q "INGEST_DATABASE_URL in" "$T/e1" && grep -q "DISCOVERY_DATABASE_URL in" "$T/e1" && [ ! -e "$T/units" ]' "$(cat "$T/e1")"
printf "INGEST_DATABASE_URL='postgresql://made-up/x'\n" >"$C/infra/jobs/jobs.env"
printf "DISCOVERY_DATABASE_URL='postgresql://made-up/x'\n" >"$HOME/.config/plansy/discovery-nairobi.env"
echo 'EVENTS_CITY=mombasa' >>"$C/infra/jobs/jobs.env"
inst >"$T/e2" 2>&1
check "the installer checks the settings file of EVENTS_CITY" 'grep -q "MISSING:.*discovery-mombasa.env" "$T/e2"' "$(head -20 "$T/e2")"
sed -i '/^EVENTS_CITY=/d' "$C/infra/jobs/jobs.env"
inst --apply >"$T/e3" 2>&1; rc=$?
check "--apply refuses when no alert would reach a person" \
  '[ $rc = 1 ] && grep -q "ALERTS: log only, nobody is told" "$T/e3" && [ ! -e "$T/units" ]' "$(cat "$T/e3")"
inst --apply --accept-log-only >"$T/e4" 2>&1; rc=$?
check "--accept-log-only installs anyway" '[ $rc = 0 ] && [ "$(ls "$T/units" | wc -l)" = 7 ]' "$(cat "$T/e4")"
: >"$T/crontab"   # an empty crontab (the fake only lists; install-cron.sh must stop before it writes)
PATH="$T/bin:$PATH" bash "$C/infra/jobs/install-cron.sh" >"$T/e5" 2>&1; rc=$?
check "install-cron.sh refuses while the units are installed" '[ $rc = 1 ] && grep -q "systemd job units are installed" "$T/e5"' "$(cat "$T/e5")"
rm -rf "$T/units"; : >"$T/systemctl.calls"
echo 'ALERT_ROUTES=ntfy' >"$C/infra/monitoring/monitoring.env"
printf '# >>> plansy-jobs >>>\n# <<< plansy-jobs <<<\n' >"$T/crontab"
inst --apply >"$T/i3" 2>&1; rc=$?
check "--apply refuses while the cron schedule is installed" '[ $rc = 1 ] && grep -q CONFLICT "$T/i3" && [ ! -e "$T/units" ] && [ ! -s "$T/systemctl.calls" ]' "$(cat "$T/i3")"
rm "$T/crontab"
inst --apply >"$T/i4" 2>&1; rc=$?
check "--apply (fake systemctl, temp folder): 7 units written, reload, 3 timers enabled" \
  '[ $rc = 0 ] && [ "$(ls "$T/units" | wc -l)" = 7 ] && grep -qx -- "--user daemon-reload" "$T/systemctl.calls" && grep -qx -- "--user enable --now plansy-places.timer plansy-events.timer plansy-trends.timer" "$T/systemctl.calls"' "$(cat "$T/i4" "$T/systemctl.calls")"
: >"$T/systemctl.calls"
inst --remove >"$T/i5" 2>&1
check "--remove alone prints only" 'grep -q "PRINT ONLY" "$T/i5" && [ "$(ls "$T/units" | wc -l)" = 7 ] && [ ! -s "$T/systemctl.calls" ]' "$(cat "$T/i5")"
: >"$T/places.running"
inst --remove --apply >"$T/r1" 2>&1; rc=$?
check "--remove refuses while the places job runs" '[ $rc = 1 ] && [ "$(ls "$T/units" | wc -l)" = 7 ]' "$(cat "$T/r1")"
rm "$T/places.running"; : >"$T/systemctl.calls"
inst --remove --apply >"$T/i6" 2>&1; rc=$?
check "--remove --apply disables the timers and deletes the units" \
  '[ $rc = 0 ] && [ -z "$(ls "$T/units")" ] && grep -q -- "--user disable --now plansy-places.timer" "$T/systemctl.calls"' "$(cat "$T/i6" "$T/systemctl.calls")"
check "--remove clears the timers' last-run records and says what is kept" \
  'grep -qx -- "--user clean --what=state plansy-places.timer plansy-events.timer" "$T/systemctl.calls" && grep -q JOBS_EXPECTED "$T/i6"' "$(cat "$T/i6" "$T/systemctl.calls")"
inst --apply >/dev/null 2>&1; rm "$T/units/plansy-places.timer"; : >"$T/systemctl.calls"
inst --remove --apply >"$T/r2" 2>&1; rc=$?
check "--remove with the places timer file already gone still takes the rest out" \
  '[ $rc = 0 ] && [ -z "$(ls "$T/units")" ] && grep -qx -- "--user disable --now plansy-events.timer plansy-trends.timer" "$T/systemctl.calls"' "$(cat "$T/r2" "$T/systemctl.calls")"
inst --bogus >/dev/null 2>&1; rc=$?
check "an unknown option is refused (exit 2)" '[ $rc = 2 ]'

echo "failure alert, with a made-up failing command"
alert() { bash "$S/job-alert.sh" "$@"; }
fails() { grep -c " FAIL Plansy job $1" "$ALERT_LOG" 2>/dev/null || true; }
bash -c 'exit 7'; code=$?
alert drill "$code" exit-code >"$T/a1" 2>&1; rc=$?
check "records time, job, result and exit code" \
  '[ $rc = 0 ] && awk -F"\t" '"'"'$1 ~ /\+03:00$/ && $2=="drill" && $3=="exit-code" && $4==7 {ok=1} END {exit !ok}'"'"' "$T/state/unit-failures.tsv"' "$(cat "$T/a1" "$T/state/unit-failures.tsv")"
check "sends one alert through alert.sh, naming job and exit code" '[ "$(fails drill)" = 1 ] && grep -q "exit status 7" "$ALERT_LOG"' "$(cat "$T/a1")"
sed 's/^/        alert log: /' "$ALERT_LOG"
alert drill 7 exit-code >"$T/a2" 2>&1
check "the same failure again is recorded, not sent again" \
  '[ "$(fails drill)" = 1 ] && [ "$(wc -l <"$T/state/unit-failures.tsv")" = 2 ]' "$(cat "$T/a2")"
bash "$C/infra/jobs/run-job.sh" drill -- true >"$T/a3" 2>&1
check "the next good run says RECOVERED and clears the mark" 'grep -q " RECOVERED Plansy job drill" "$ALERT_LOG" && [ ! -e "$T/state/drill.failing" ]' "$(cat "$T/a3")"
MONITOR_EXIT_STATUS=KILL MONITOR_SERVICE_RESULT=timeout alert places >"$T/a4" 2>&1
check "the values systemd passes are used (time limit)" 'grep -q "places	timeout	KILL" "$T/state/unit-failures.tsv" && [ "$(fails places)" = 1 ]' "$(cat "$T/a4")"
bash "$C/infra/jobs/run-job.sh" demo -- false >"$T/a5" 2>&1; code=$?
alert demo "$code" exit-code >"$T/a6" 2>&1
check "a failure the runner already alerted is only recorded" '[ "$(fails demo)" = 1 ] && grep -q "already out" "$T/a6"' "$(cat "$T/a5" "$T/a6" "$ALERT_LOG")"
ALERT_ROUTES=email alert nomail 1 exit-code >"$T/a7" 2>&1; rc=$?
check "an alert that does not go out exits 1 and leaves no mark" '[ $rc = 1 ] && [ ! -e "$T/state/nomail.failing" ]' "$(cat "$T/a7")"
printf 'INGEST_DATABASE_URL=postgresql://u:s3cretpw@db.example/x\nJOBS_STATE_DIR=$HOME/elsewhere\n' >"$T/secret.env"; chmod 600 "$T/secret.env"
: >"$ALERT_LOG"
JOBS_ENV_FILE="$T/secret.env" alert places 1 exit-code >"$T/a8" 2>&1
check "it follows JOBS_STATE_DIR from jobs.env" '[ -f "$HOME/elsewhere/unit-failures.tsv" ]' "$(cat "$T/a8")"
check "nothing from jobs.env reaches the output, record or alert" \
  '! grep -rq -e s3cretpw -e db.example "$T/a8" "$ALERT_LOG" "$HOME/elsewhere"'
alert drill2 'a secret; rm' 'X Y' >"$T/a9" 2>&1
check "odd values are replaced by unknown, not repeated" 'grep -q "result unknown, exit status unknown" "$T/a9" && ! grep -q "secret;" "$T/a9" "$ALERT_LOG"' "$(cat "$T/a9")"
alert '../x' >/dev/null 2>&1; rc=$?
check "a bad job name is refused (exit 2)" '[ $rc = 2 ]'

: >"$ALERT_LOG"
printf 'JOBS_STATE_DIR=$HOME/commented  # run records\n' >"$T/c.env"; chmod 600 "$T/c.env"
JOBS_ENV_FILE="$T/c.env" bash "$C/infra/jobs/run-job.sh" drill3 -- false >"$T/c1" 2>&1
JOBS_ENV_FILE="$T/c.env" alert drill3 1 exit-code >"$T/c2" 2>&1
check "a comment after JOBS_STATE_DIR: still one alert, in one folder" \
  '[ "$(fails drill3)" = 1 ] && [ -f "$HOME/commented/drill3.failing" ] && [ "$(ls "$HOME" | grep -c commented)" = 1 ]' "$(cat "$T/c1" "$T/c2")"
alert drill4 1 timeout >/dev/null 2>&1
check "the alert names unit-failures.tsv" 'grep -q "drill4.*unit-failures.tsv" "$ALERT_LOG"' "$(cat "$ALERT_LOG")"

echo "a failed events night, through the runner and tick.sh, with a fake discovery command"
mkdir -p "$C/services/discovery/deploy"
cp "$ROOT/infra/jobs/job-events.sh" "$C/infra/jobs/"; cp "$ROOT/services/discovery/deploy/tick.sh" "$C/services/discovery/deploy/"
printf '#!/usr/bin/env bash\nexit "${FAKE_TICK_RC:-0}"\n' >"$C/services/discovery/.venv/bin/discovery"
: >"$ALERT_LOG"; rm -f "$T/state/events.failing" "$T/state/runs.tsv"
events() { FAKE_TICK_RC=$1 JOB_DISK_GUARD= bash "$C/infra/jobs/run-job.sh" events >"$T/ev" 2>&1; }
events 3; events 3
check "exit 3 is not retried, and two failed ticks give one alert" \
  '[ "$(fails events)" = 1 ] && [ "$(awk -F"\t" '"'"'$2=="events" && $4==1'"'"' "$T/state/runs.tsv" | wc -l)" = 2 ]' "$(cat "$T/ev" "$T/state/runs.tsv" "$ALERT_LOG")"
events 0; events 0
check "the first good tick says RECOVERED, once" '[ "$(grep -c " RECOVERED Plansy job events" "$ALERT_LOG")" = 1 ]' "$(cat "$ALERT_LOG")"

echo "a badly quoted settings value"
for bad in 'INGEST_DATABASE_URL=postgresql://u:pa s3cretpw@db/x' 'INGEST_DATABASE_URL=pa$s3cretpw'; do
  printf '%s\nEVENTS_CITY=nairobi\n' "$bad" >"$T/bad.env"; chmod 600 "$T/bad.env"
  JOBS_ENV_FILE="$T/bad.env" bash "$C/infra/jobs/run-job.sh" drill5 -- true >"$T/b1" 2>&1; rc=$?
  check "runner: refused, no part of the value shown" '[ $rc = 2 ] && grep -q "could not be read" "$T/b1" && ! grep -q s3cret "$T/b1"' "$(cat "$T/b1")"
  DISCOVERY_ENV_FILE="$T/bad.env" bash "$C/services/discovery/deploy/tick.sh" nairobi >"$T/b2" 2>&1; rc=$?
  check "tick.sh: refused, no part of the value shown" '[ $rc = 2 ] && grep -q "could not be read" "$T/b2" && ! grep -q s3cret "$T/b2"' "$(cat "$T/b2")"
done

echo "leftover import container"
stop() { PATH="$T/bin:$PATH" bash "$S/stop-leftovers.sh" places >"$T/s" 2>&1; }
: >"$T/docker.calls"; SERVICE_RESULT=success EXIT_CODE=exited stop; SERVICE_RESULT=exit-code EXIT_CODE=exited stop
check "a job that ended by itself: docker is not touched" '[ ! -s "$T/docker.calls" ]' "$(cat "$T/docker.calls")"
unset INVOCATION_ID
SERVICE_RESULT=timeout EXIT_CODE=killed stop
check "without systemd's run id nothing is removed" '[ ! -s "$T/docker.calls" ]' "$(cat "$T/docker.calls")"
INVOCATION_ID=abc123def SERVICE_RESULT=timeout EXIT_CODE=killed stop; rc=$?
check "a job cut off by systemd: its own run's container is removed" '[ $rc = 0 ] && grep -qF "name=^plansy-job-places-[0-9]+-[0-9]+-abc123def\$" "$T/docker.calls" && grep -qx "rm -f abc123" "$T/docker.calls"' "$(cat "$T/docker.calls" "$T/s")"
INVOCATION_ID=abc123def bash "$C/infra/jobs/run-job.sh" drill6 -- bash -c 'echo "name=$PLANSY_JOB_CONTAINER"' >/dev/null 2>&1
check "the runner puts the run id in the container name" 'grep -qE "^name=plansy-job-drill6-[0-9]+-1-abc123def$" "$T"/state/logs/drill6-*.log'

echo
echo "infra/jobs/systemd tests: $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]
