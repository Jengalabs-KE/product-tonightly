#!/usr/bin/env bash
# B27's own database inside the shared local Supabase stack (plan/05, section 4): `tonightly_b27`.
# Built exactly as the API tests build theirs (apps/api/scripts/test-db.sh): the managed schemas
# copied, then every migration in supabase/migrations in order. The shared `postgres` database is
# never touched and never reset.
#
#   bin/test-db.sh          # (re)build tonightly_b27, about 20 s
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
TEST_DB_NAME="$DB" bash "$repo/apps/api/scripts/test-db.sh"
