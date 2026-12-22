#!/usr/bin/env bash
# The whole journey on an empty local database, with test senders only.
#   pnpm db:start            once, for the local database
#   pnpm --filter @tonightly/tests journey
# JOURNEY_SKIP_BUILD=1 reuses the last build made by this script. Extra arguments go to Playwright.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(cd .. && pwd)
CONTAINER=supabase_db_tonightly
DB=tonightly_journey_test
API_URL=http://127.0.0.1:5186
WEB_URL=http://127.0.0.1:5188

docker inspect "$CONTAINER" >/dev/null 2>&1 || { echo "The local database is not running. Run pnpm db:start first." >&2; exit 1; }
TEST_DB_NAME=$DB bash "$ROOT/apps/api/scripts/test-db.sh"
docker exec -i "$CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$DB" < journey/seed.sql
rm -rf journey/.out && mkdir -p journey/.out

if [ -z "${JOURNEY_SKIP_BUILD:-}" ]; then
  (cd "$ROOT" && pnpm --filter '@tonightly/api^...' --filter '@tonightly/web^...' run build)
  (cd "$ROOT/apps/web" && NEXT_PUBLIC_API_URL=$API_URL NEXT_PUBLIC_SITE_URL=$WEB_URL NEXT_TELEMETRY_DISABLED=1 pnpm run build)
fi

exec node_modules/.bin/playwright test -c journey/playwright.config.ts "$@"
