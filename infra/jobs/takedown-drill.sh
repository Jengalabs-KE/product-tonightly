#!/usr/bin/env bash
# The takedown drill (plan/19 item 2.13). Proves that a removed venue and event are gone from every source and cache
# within the 24-hour promise, and that the next refresh does not bring them back.
#
#   bash infra/jobs/takedown-drill.sh [--dry-run] [--keep]
#
# What it does:
#   1. builds a throwaway database DRILL_DB_NAME (default tonightly_ps212_drill) from supabase/migrations,
#      on the local Supabase container (apps/api/scripts/test-db.sh); never staging, never the shared database
#   2. runs the tests in infra/jobs/drill in the ingest image (tonightly-ingest:dev) with the real importers:
#      seed every store, take down the way the admin console does, check each store and cache, import again, check again
#   3. drops the database (unless --keep)
# It refuses any database whose name does not say test or drill. Made-up data only. Nothing is sent anywhere.
# Exit: 0 the drill passed; 1 it failed (a leak: the failing line names the source); 2 bad usage; 3 refused.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
DB=${DRILL_DB_NAME:-tonightly_ps212_drill}
CONTAINER=${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}
NET=${SUPABASE_NETWORK:-supabase_network_tonightly}
IMAGE=${DRILL_IMAGE:-tonightly-ingest:dev}
DRY=0; KEEP=0
for a in "$@"; do
  case "$a" in --dry-run) DRY=1 ;; --keep) KEEP=1 ;; *) echo "unknown option $a" >&2; exit 2 ;; esac
done
[[ "$DB" =~ ^[a-z_][a-z0-9_]{2,40}$ ]] || { echo "DRILL_DB_NAME must be a plain name" >&2; exit 2; }
case "$DB" in
  *test*|*drill*) ;;
  *) echo "Refusing: the database name '$DB' says neither test nor drill. The drill writes and removes rows." >&2; exit 3 ;;
esac
case "$DB" in postgres|*staging*|*prod*) echo "Refusing: '$DB' looks like a real database." >&2; exit 3 ;; esac

if [ "$DRY" = 1 ]; then
  echo "Takedown drill: DRY RUN, nothing is built or run."
  echo "  1. TEST_DB_NAME=$DB bash apps/api/scripts/test-db.sh   (throwaway database in $CONTAINER)"
  echo "  2. docker run $IMAGE -m pytest infra/jobs/drill   (network $NET, repo mounted read-only)"
  echo "  3. drop database $DB$([ "$KEEP" = 1 ] && echo ' (kept: --keep)')"
  exit 0
fi

docker image inspect "$IMAGE" >/dev/null 2>&1 \
  || { echo "The image $IMAGE is missing: build it once with  bash services/ingest/bin/run.sh --lint" >&2; exit 1; }
echo "== building $DB"
TEST_DB_NAME="$DB" bash "$ROOT/apps/api/scripts/test-db.sh"
drop() { docker exec -i "$CONTAINER" psql -X -q -U supabase_admin -d postgres -c "drop database if exists $DB with (force)" >/dev/null 2>&1 || true; }
[ "$KEEP" = 1 ] || trap drop EXIT
echo "== running the drill"
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp --network "$NET" -v "$ROOT:/repo:ro" -w /repo \
  -e PYTHONDONTWRITEBYTECODE=1 \
  -e PYTHONPATH=/repo/services/ingest:/repo/services/vendor-import:/repo/services/own-import:/repo/services/discovery/src \
  -e DRILL_REPO=/repo -e DRILL_DATABASE_URL="postgresql://postgres:postgres@$CONTAINER:5432/$DB" \
  --entrypoint python "$IMAGE" -m pytest -p no:cacheprovider --rootdir /repo/infra/jobs/drill -v infra/jobs/drill
