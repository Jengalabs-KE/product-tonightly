#!/usr/bin/env bash
# Run a vendor-import command inside the worker container (Python 3.12 + psycopg).
# Nothing is installed on the host. The code is mounted, so edits need no rebuild; the image is
# rebuilt only when the requirements change.
#
#   bin/run.sh import samples/apify-nairobi-500.json        # the CLI (see README.md)
#   bin/run.sh --pytest                                     # tests
#   bin/run.sh --lint                                       # ruff
#
# Database: VENDOR_DATABASE_URL if set; otherwise the stack's `tonightly_b27` test database
# (bin/test-db.sh builds it). The shared `postgres` database is never the default.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE=tonightly-vendor-import:dev
DB_CONTAINER=${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}
NET=${SUPABASE_DB_NETWORK:-supabase_network_tonightly}

hash=$(cat "$here/requirements.txt" "$here/requirements-dev.txt" "$here/Dockerfile" | sha256sum | cut -c1-12)
if [ "$(docker image inspect "$IMAGE" --format '{{index .Config.Labels "reqs"}}' 2>/dev/null || true)" != "$hash" ]; then
  echo "Building $IMAGE ..." >&2
  docker build -q --label "reqs=$hash" -t "$IMAGE" "$here" >/dev/null
fi

net_args=()
db_url="${VENDOR_DATABASE_URL:-}"
if docker ps --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; then
  # Reach Postgres on the stack's private network; no host ports needed.
  net_args=(--network "$NET")
  db_url="${db_url:-postgresql://postgres:postgres@${DB_CONTAINER}:5432/${VENDOR_DB:-tonightly_b27}}"
fi

# A Google Places key configured for this environment (the shell, or the repo's .env) is passed in,
# so the start-up check can refuse to run the vendor source alongside it (plan/10 section 12).
repo="$(cd "$here/../.." && pwd)"
for v in GOOGLE_PLACES_API_KEY GOOGLE_MAPS_API_KEY; do
  if [ -z "${!v:-}" ] && [ -f "$repo/.env" ]; then
    val=$(grep -E "^$v=" "$repo/.env" | tail -1 | cut -d= -f2- || true)
    if [ -n "$val" ]; then export "$v=$val"; fi
  fi
done

run=(docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$here:/app" -v "$here/../discovery/src:/discovery/src:ro" -w /app
  -e DATABASE_URL="$db_url" -e VENDOR_TEST_DB_URL="${db_url}" -e GOOGLE_PLACES_API_KEY -e GOOGLE_MAPS_API_KEY "${net_args[@]}")

case "${1:-}" in
  --pytest) shift; exec "${run[@]}" --entrypoint python "$IMAGE" -m pytest -q -p no:cacheprovider -rs "$@" ;;
  --lint)   shift; exec "${run[@]}" --entrypoint ruff "$IMAGE" check --no-cache tonightly_vendor tests "$@" ;;
  *)        exec "${run[@]}" "$IMAGE" "$@" ;;
esac
