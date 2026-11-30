#!/usr/bin/env bash
# Runs B08's pgTAP suite (supabase/tests) against the shared local database twice: as it is, and
# with this branch's b21 migrations applied first. Each run is one transaction per test file that
# is rolled back (pgTAP is created inside it), so nothing is left behind and nothing is reset.
# Prints the checks that fail only with the b21 migrations. Exit 1 if there are any.
#
# The shared database is not empty (Nairobi places, other sessions' rows), so a few B08 checks may
# fail in both runs; only the difference matters here. On a fresh `supabase db reset` use
# `supabase test db` instead.
set -euo pipefail
cd "$(dirname "$0")/../../.."
CONTAINER="${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}"
WORK="/tmp/b21-suite-$$"

docker exec "$CONTAINER" mkdir -p "$WORK"
docker cp supabase/tests/. "$CONTAINER:$WORK/tests"
docker exec -i "$CONTAINER" sh -c "cat > $WORK/b21.sql" < <(cat supabase/migrations/*_b21_*.sql)

run() {
  local with="$1" file="$2"
  # Short timeouts: this is the shared database; never hold or wait on other sessions' locks for long.
  local pre="begin; set client_min_messages = error; set local statement_timeout = '90s'; set local lock_timeout = '5s'; create extension if not exists pgtap with schema extensions;"
  if [ "$with" = yes ]; then pre="$pre \\i $WORK/b21.sql"; fi
  docker exec -i "$CONTAINER" sh -c "cd $WORK/tests && { printf '%s\n' \"$pre\"; cat $file; } | psql -U postgres -d postgres -X -q -At -v ON_ERROR_STOP=0 2>&1" \
    | grep -E '^(not ok|ok) ' | sed -E 's/^(not ok|ok) [0-9]+ - /\1 /' || true
}

status=0
# 005 purges the whole Overture source (57,837 places on the shared database): minutes of locks on
# every place. It needs an empty database; run it with `supabase test db` after a reset.
SKIP="${B21_SUITE_SKIP:-005_purge_drill_test.sql}"
for f in $(docker exec "$CONTAINER" sh -c "ls $WORK/tests" | grep -E '^[0-9].*_test\.sql$' | grep -v -x -F -f <(tr ' ' '\n' <<<"$SKIP")); do
  base=$(run no "$f")
  with=$(run yes "$f")
  nb=$(grep -c '^ok ' <<<"$base" || true); fb=$(grep -c '^not ok ' <<<"$base" || true)
  nw=$(grep -c '^ok ' <<<"$with" || true); fw=$(grep -c '^not ok ' <<<"$with" || true)
  new=$(comm -13 <(grep '^not ok ' <<<"$base" | sort) <(grep '^not ok ' <<<"$with" | sort) || true)
  printf '%-40s without b21: %4s ok %3s failed | with b21: %4s ok %3s failed\n' "$f" "$nb" "$fb" "$nw" "$fw"
  if [ -n "$new" ]; then
    status=1
    echo "  fails only with b21:"; sed 's/^/    /' <<<"$new"
  fi
done
# The copies stay in the container's /tmp (made-up test data only); a container restart clears them.
exit $status
