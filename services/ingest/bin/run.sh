#!/usr/bin/env bash
# Run an ingest command inside the data-worker container (Python 3.12 + DuckDB).
# Nothing is installed on the host. The code is mounted, so edits need no rebuild;
# the image is rebuilt only when requirements change.
#
#   bin/run.sh overture --area nairobi      # Overture import
#   bin/run.sh osm --area nairobi           # OpenStreetMap venues, matched to the Overture places
#   bin/run.sh hours --area nairobi         # opening hours from the OpenStreetMap records we hold
#   bin/run.sh refresh --area nairobi       # whatever open data is due
#   bin/run.sh --pytest                     # tests
#   bin/run.sh --lint                       # ruff
# The database is $INGEST_DATABASE_URL; without it, the LOCAL `postgres` database.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE=tonightly-ingest:dev
DB_CONTAINER=supabase_db_tonightly
NET=supabase_network_tonightly

hash=$(cat "$here/requirements.txt" "$here/requirements-dev.txt" "$here/Dockerfile" | sha256sum | cut -c1-12)
if [ "$(docker image inspect "$IMAGE" --format '{{index .Config.Labels "reqs"}}' 2>/dev/null || true)" != "$hash" ]; then
  echo "Building $IMAGE ..." >&2
  docker build -q --label "reqs=$hash" -t "$IMAGE" "$here" >/dev/null
fi

net_args=()
db_url="${INGEST_DATABASE_URL:-}"
if docker ps --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; then
  # Reach Postgres on the stack's private network; no host ports needed.
  net_args=(--network "$NET")
  db_url="${db_url:-postgresql://postgres:postgres@${DB_CONTAINER}:5432/postgres}"
fi

mkdir -p "$here/data"
run=(docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp
  -v "$here:/app" -w /app -e INGEST_DATA_DIR=/app/data
  -e DATABASE_URL="$db_url" "${net_args[@]}")

case "${1:-}" in
  --pytest) shift; exec "${run[@]}" -v "$here/../../supabase/migrations:/supabase/migrations:ro" --entrypoint python "$IMAGE" -m pytest -q -p no:cacheprovider "$@" ;;
  --lint)   shift; exec "${run[@]}" --entrypoint ruff "$IMAGE" check --no-cache tonightly_ingest tests "$@" ;;
  # The image's entry point (python -m tonightly_ingest) knows only `overture`; these live in cli.py.
  osm|hours|refresh) exec "${run[@]}" --entrypoint python "$IMAGE" -m tonightly_ingest.cli "$@" ;;
  *)        exec "${run[@]}" "$IMAGE" "$@" ;;
esac
