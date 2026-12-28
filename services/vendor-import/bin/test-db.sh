#!/usr/bin/env bash
# B27's own database inside the shared local Supabase stack (plan/05, section 4): `tonightly_b27`.
# Built exactly as the API tests build theirs (apps/api/scripts/test-db.sh): the managed schemas
# copied, then every migration in supabase/migrations in order. The shared `postgres` database is
# never touched and never reset.
#
#   bin/test-db.sh          # (re)build tonightly_b27, about 20 s
#   bin/test-db.sh pgtap    # run every supabase/tests file in it (B08's and ours), each rolled back
#   bin/test-db.sh drop     # remove it
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
repo="$(cd "$here/../.." && pwd)"
DB="${VENDOR_DB:-tonightly_b27}"
case "$DB" in tonightly_b27*) ;; *) echo "refusing: the test database must be named tonightly_b27*" >&2; exit 2 ;; esac
CONTAINER=${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}

if [ "${1:-}" = "drop" ]; then
  docker exec -i "$CONTAINER" psql -X -q -U supabase_admin -d postgres -c "drop database if exists $DB with (force)"
  echo "dropped $DB"
  exit 0
fi
psql_as() { local who=$1; shift; docker exec -i "$CONTAINER" psql -v ON_ERROR_STOP=1 -q -X -U "$who" -d "$DB" "$@"; }

if [ "${1:-}" = "pgtap" ]; then
  # Same runner as services/warehouse/bin/test-db.sh: `\ir _fixtures.psql` expanded in place,
  # because psql over stdin cannot follow \ir. Run on a freshly built database.
  psql_as supabase_admin -c "create extension if not exists pgtap with schema extensions" >/dev/null
  fails=0
  for t in "$repo"/supabase/tests/*_test.sql; do
    out=$(sed -e "/\\\\ir _fixtures.psql/{r $repo/supabase/tests/_fixtures.psql" -e 'd}' "$t" | psql_as postgres 2>&1 || true)
    ok=$(grep -c '^ *ok ' <<<"$out" || true); bad=$(grep -c 'not ok' <<<"$out" || true); err=$(grep -c 'ERROR' <<<"$out" || true)
    printf '%-44s ok %5s  not ok %s  errors %s\n' "$(basename "$t")" "$ok" "$bad" "$err"
    if [ "$bad" != 0 ] || [ "$err" != 0 ]; then fails=1; grep -E 'not ok|ERROR' -A3 <<<"$out" | head -20; fi
  done
  exit $fails
fi

TEST_DB_NAME="$DB" bash "$repo/apps/api/scripts/test-db.sh"

# The record of the steps applied, as `supabase db reset` keeps it: the terms records test reads it.
{
  echo "create schema supabase_migrations;"
  echo "create table supabase_migrations.schema_migrations (version text primary key, statements text[], name text);"
  for f in "$repo"/supabase/migrations/*.sql; do
    n=$(basename "$f" .sql)
    printf "insert into supabase_migrations.schema_migrations values ('%s', array[\$step\$" "${n%%_*}"
    cat "$f"
    printf "\$step\$], '%s');\n" "${n#*_}"
  done
} | psql_as postgres >/dev/null
