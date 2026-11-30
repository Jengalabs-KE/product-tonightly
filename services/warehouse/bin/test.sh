#!/usr/bin/env bash
# The warehouse tests. With the local stack running: rebuild tonightly_b32 from zero, run every test
# (unit and integration), then the database tests in supabase/tests against tonightly_b32. Without the
# stack: unit tests only.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
if command -v docker >/dev/null 2>&1 \
   && docker ps --format '{{.Names}}' 2>/dev/null | grep -qx supabase_db_tonightly; then
  bash "$here/bin/rebuild-fixtures.sh" >/dev/null
  bash "$here/bin/run.sh" --pytest "$@"
  bash "$here/bin/test-db.sh" create >/dev/null
  bash "$here/bin/test-db.sh" pgtap
else
  echo "local stack not running: unit tests only" >&2
  bash "$here/bin/run.sh" --pytest -m "not integration" "$@"
fi
