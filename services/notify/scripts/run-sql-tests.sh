#!/usr/bin/env bash
# Runs pgTAP files against tonightly_b24 and prints a summary. Each file rolls itself back.
#   bash services/notify/scripts/run-sql-tests.sh                 # this package's sql-tests/
#   bash services/notify/scripts/run-sql-tests.sh supabase/tests  # B08's and B09's tests, to prove nothing broke
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
dir="${1:-services/notify/sql-tests}"
db="${NOTIFY_DB_NAME:-tonightly_b24}"
container="${NOTIFY_DB_CONTAINER:-supabase_db_tonightly}"
case "$db" in tonightly_b24|tonightly_b24_*) ;; *) echo "refusing database '$db'" >&2; exit 1;; esac
tmp="/tmp/b24-sqltests-$$"
docker exec "$container" rm -rf "$tmp"
docker cp "$root/$dir" "$container:$tmp" >/dev/null
docker cp "$root/supabase/tests/_fixtures.psql" "$container:$tmp/_fixtures.psql" >/dev/null 2>&1 || true
docker exec "$container" psql -U postgres -d "$db" -X -q -c "create extension if not exists pgtap with schema extensions" >/dev/null
total=0; failed=0; bad_files=()
for f in $(cd "$root/$dir" && ls *_test.sql | sort); do
  out="$(docker exec "$container" psql -U postgres -d "$db" -X -q -v ON_ERROR_STOP=1 -c "set search_path = public, extensions" -f "$tmp/$f" 2>&1 || true)"
  ok="$(grep -cE '^\s*ok [0-9]+' <<<"$out" || true)"
  nok="$(grep -cE '^\s*not ok [0-9]+' <<<"$out" || true)"
  err="$(grep -E '^psql:.*ERROR' <<<"$out" | head -3 || true)"
  total=$((total + ok + nok)); failed=$((failed + nok))
  if [[ "$nok" != "0" || -n "$err" ]]; then
    bad_files+=("$f"); echo "FAIL $f: $ok ok, $nok not ok"; grep -E '^\s*not ok|^#' <<<"$out" | head -30; [[ -n "$err" ]] && echo "$err"
  else
    echo "pass $f: $ok checks"
  fi
done
docker exec "$container" rm -rf "$tmp"
echo "total $total checks, $failed failed, ${#bad_files[@]} files with problems"
[[ "$failed" == "0" && "${#bad_files[@]}" == "0" ]]
