#!/usr/bin/env bash
# Every own-import test. With the local stack running: rebuild tonightly_b27 from zero (B27's
# script), then lint and run the unit and database tests. Without it: unit tests only.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
if command -v docker >/dev/null 2>&1 \
   && docker ps --format '{{.Names}}' 2>/dev/null | grep -qx "${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}"; then
  if [ "${OWN_KEEP_DB:-}" != "1" ]; then bash "$here/../vendor-import/bin/test-db.sh" >/dev/null; fi
  bash "$here/bin/run.sh" --lint
  bash "$here/bin/run.sh" --pytest "$@"
else
  echo "local stack not running: unit tests only" >&2
  bash "$here/bin/run.sh" --pytest -m "not db" "$@"
fi
