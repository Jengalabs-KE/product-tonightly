#!/usr/bin/env bash
# The takedown drill (plan/19 row 2.13, T5). Runs against a COPY of the database on this machine, never a
# live or staging one: it refuses any target that is not clearly a local test database, before it connects.
#
#   scripts/takedown-drill.sh postgresql://postgres:postgres@127.0.0.1:54322/postgres     # supabase start
#   DRILL_DATABASE_URL=postgresql://...@localhost:5432/tonightly_drill scripts/takedown-drill.sh
#
# What it runs:
#   1. supabase/tests/ps2013_takedown_drill_test.sql: files a notice for one place, one review excerpt, one
#      Take, one event and one item's social counts, acts on each the way the console does, checks every
#      copy in plan/20 section 6.5, loads the same items again, and purges one whole source. It runs in one
#      transaction and rolls back, so the copy is left as it was.
#   2. supabase/tests/005_purge_drill_test.sql: the older purge drill (whole source, pages still work).
#   3. The warehouse step, if the warehouse service and its database are there (WAREHOUSE_DATABASE_URL, a
#      local tonightly_b32 built by services/warehouse/bin/test.sh): a removed place leaves every lake file.
# It prints PASS or FAIL and the time from the first request to the last check.
#
# Pass line: everything but the warehouse under 1 hour; end to end (with the warehouse run) under 24 hours.
# Exit codes: 0 pass, 1 a check failed, 2 refused or set-up missing.
set -uo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
DB_URL=${1:-${DRILL_DATABASE_URL:-}}
ONE_HOUR=3600
ONE_DAY=86400

die() { echo "REFUSED: $*" >&2; exit 2; }

# Is this URL clearly a local test database? Local host only (or a local socket), and a test name or
# the local Supabase port. Anything that names production, staging or a cloud host is refused.
local_test_db() {
  local url=$1 rest userhost host port db
  case "$url" in
    postgres://*|postgresql://*) ;;
    *) echo "give a postgresql:// URL"; return 1 ;;
  esac
  if [[ "$url" =~ (prod|production|staging|stage|live|supabase\.co|supabase\.com|amazonaws|azure|render\.com|neon\.tech|pooler) ]]; then
    echo "the URL names a live, staging or hosted database"; return 1
  fi
  # libpq reads more than the URL's host: ?host=, ?hostaddr=, ?service= and the like can send psql
  # to another machine. Only sslmode and connect_timeout are allowed in the query, each once.
  # Percent-encoded names and repeated names are refused as well.
  local query=""
  if [[ "$url" == *\?* ]]; then
    query=${url#*\?}
    if [[ "$query" == *%* || "$query" == *'#'* ]]; then
      echo "the URL's query string is percent-encoded or has a fragment"; return 1
    fi
    local seen="" pair name
    local IFS='&'
    for pair in $query; do
      name=${pair%%=*}
      case "$name" in
        sslmode|connect_timeout) ;;
        *) echo "the URL has a query parameter '$name' (only sslmode and connect_timeout are allowed)"; return 1 ;;
      esac
      case " $seen " in
        *" $name "*) echo "the URL repeats the query parameter '$name'"; return 1 ;;
      esac
      seen="$seen $name"
    done
  fi
  # The same inputs can arrive from the environment.
  local v
  for v in PGHOST PGHOSTADDR PGSERVICE PGSERVICEFILE; do
    if [ -n "${!v:-}" ]; then
      echo "the environment variable $v is set (it can send psql to another host); unset it"; return 1
    fi
  done
  rest=${url#*://}
  rest=${rest%%\?*}
  userhost=${rest%%/*}
  db=${rest#*/}
  [ "$db" = "$rest" ] && db=""
  host=${userhost##*@}
  port=""
  if [[ "$host" =~ ^\[(.*)\]:([0-9]+)$ ]]; then host=${BASH_REMATCH[1]}; port=${BASH_REMATCH[2]}
  elif [[ "$host" =~ ^\[(.*)\]$ ]]; then host=${BASH_REMATCH[1]}
  elif [[ "$host" =~ ^([^:]*):([0-9]+)$ ]]; then host=${BASH_REMATCH[1]}; port=${BASH_REMATCH[2]}
  fi
  case "$host" in
    localhost|127.0.0.1|::1) ;;
    *) echo "host '$host' is not this machine"; return 1 ;;
  esac
  if [ "$port" = "54322" ] || [[ "$db" =~ (test|drill|copy|scratch|tonightly_b32) ]]; then
    return 0
  fi
  echo "database '$db' on port '${port:-5432}' does not look like a test copy (use the local Supabase port 54322, or a name with test, drill, copy or scratch)"
  return 1
}

[ -n "$DB_URL" ] || die "give the copy's URL as the first argument or DRILL_DATABASE_URL"
why=$(local_test_db "$DB_URL") || die "$why. The drill runs only against a local copy, never a live or staging database."
if [ -n "${WAREHOUSE_DATABASE_URL:-}" ]; then
  why=$(local_test_db "$WAREHOUSE_DATABASE_URL") || die "WAREHOUSE_DATABASE_URL: $why."
fi
command -v psql >/dev/null || die "psql is not installed"

started=$(date +%s)
echo "Takedown drill   database: local copy   started: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
fail=0
db_seconds=""

run_sql_test() {
  local file=$1 out
  echo "--- $file"
  out=$(cd "$ROOT/supabase/tests" && PGOPTIONS='--client-min-messages=warning' env -u PGHOST -u PGHOSTADDR -u PGSERVICE -u PGSERVICEFILE psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -At -f "$file" 2>&1)
  local rc=$?
  # Expected failures (pgTAP todo, waiting for ps209's S11) do not fail the drill.
  local bad
  bad=$(printf '%s\n' "$out" | grep -E '^not ok' | grep -v '# TODO' || true)
  printf '%s\n' "$out" | grep -E '^(ok|not ok) ' | grep -c '^ok' | sed 's/^/  passed: /'
  printf '%s\n' "$out" | grep -E '^not ok .*# TODO' | sed 's/^/  expected failure: /'
  if [ $rc -ne 0 ] || [ -n "$bad" ] || printf '%s\n' "$out" | grep -q 'Looks like you failed'; then
    printf '%s\n' "$bad" | sed 's/^/  FAILED: /'
    [ $rc -ne 0 ] && printf '%s\n' "$out" | tail -n 5 | sed 's/^/  /'
    fail=1
  fi
  local s
  s=$(printf '%s\n' "$out" | sed -n 's/^# drill seconds: \([0-9.]*\)$/\1/p' | tail -n 1)
  [ -n "$s" ] && db_seconds=$s
}

run_sql_test ps2013_takedown_drill_test.sql
run_sql_test 005_purge_drill_test.sql

wh_seconds=""
if [ -d "$ROOT/services/warehouse/tonightly_warehouse" ] && [ -n "${WAREHOUSE_DATABASE_URL:-}" ]; then
  echo "--- warehouse step"
  py=${WAREHOUSE_PYTHON:-python3}
  out=$(cd "$ROOT/services/warehouse" && "$py" -m pytest tests/test_takedown_drill.py -q -s 2>&1)
  rc=$?
  printf '%s\n' "$out" | tail -n 3 | sed 's/^/  /'
  if printf '%s\n' "$out" | grep -q 'skipped' && ! printf '%s\n' "$out" | grep -q 'passed'; then
    echo "  the warehouse step was skipped (no tonightly_b32 with fixture data): end-to-end time not proven"
    fail=1
  elif [ $rc -ne 0 ]; then
    fail=1
  fi
  wh_seconds=$(printf '%s\n' "$out" | sed -n 's/.*drill warehouse seconds: \([0-9.]*\).*/\1/p' | tail -n 1)
else
  echo "--- warehouse step: not run (set WAREHOUSE_DATABASE_URL to a local tonightly_b32 to include it)"
fi

ended=$(date +%s)
total=$((ended - started))
echo
echo "Request to last database check: ${db_seconds:-unknown} s (pass line: under $ONE_HOUR s)"
[ -n "$wh_seconds" ] && echo "Warehouse removal to clean lake: ${wh_seconds} s (pass line: end to end under $ONE_DAY s)"
echo "Whole drill, wall clock: ${total} s"
if [ -z "$db_seconds" ]; then
  fail=1
elif ! awk -v s="$db_seconds" -v lim="$ONE_HOUR" 'BEGIN { exit !(s < lim) }'; then
  echo "  over the 1-hour line"; fail=1
fi
if [ -n "$wh_seconds" ] && ! awk -v s="$wh_seconds" -v d="${db_seconds:-0}" -v lim="$ONE_DAY" 'BEGIN { exit !(s + d < lim) }'; then
  echo "  over the 24-hour line"; fail=1
fi

if [ $fail -eq 0 ]; then
  echo "PASS"
  exit 0
fi
echo "FAIL"
exit 1
