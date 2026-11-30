#!/usr/bin/env bash
# Runs pgTAP files against tonightly_b25 and prints a summary. Each file rolls itself back.
#   bash packages/ranking/scripts/run-sql-tests.sh                 # this package's sql-tests/
#   bash packages/ranking/scripts/run-sql-tests.sh supabase/tests  # B08's tests, to prove nothing broke
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
dir="${1:-packages/ranking/sql-tests}"
db="${RANKING_DB_NAME:-tonightly_b25}"
container="${RANKING_DB_CONTAINER:-supabase_db_tonightly}"
case "$db" in tonightly_b25|tonightly_b25_*) ;; *) echo "refusing database '$db'" >&2; exit 1;; esac
tmp="/tmp/b25-sqltests-$$"
docker exec "$container" rm -rf "$tmp"
docker cp "$root/$dir" "$container:$tmp" >/dev/null
# B08's fixtures file is shared by its tests; ours include it too.
docker cp "$root/supabase/tests/_fixtures.psql" "$container:$tmp/_b08_fixtures.psql" >/dev/null
total=0; failed=0; bad_files=()
for f in $(cd "$root/$dir" && ls *_test.sql | sort); do
  out="$(docker exec "$container" psql -U postgres -d "$db" -X -q -v ON_ERROR_STOP=1 -f "$tmp/$f" 2>&1 || true)"
  ok="$(grep -cE '^\s*ok [0-9]+' <<<"$out" || true)"
  nok="$(grep -cE '^\s*not ok [0-9]+' <<<"$out" || true)"
  err="$(grep -E '^psql:.*ERROR' <<<"$out" | head -3 || true)"
  total=$((total + ok + nok)); failed=$((failed + nok))
  if [[ "$nok" != "0" || -n "$err" ]]; then
    bad_files+=("$f"); echo "FAIL $f: $ok ok, $nok not ok"; grep -E '^\s*not ok|^#' <<<"$out" | head -40; [[ -n "$err" ]] && echo "$err"
  else
    echo "pass $f: $ok checks"
  fi
done
docker exec "$container" rm -rf "$tmp"
echo "total $total checks, $failed failed, ${#bad_files[@]} files with problems"
[[ "$failed" == "0" && "${#bad_files[@]}" == "0" ]]
