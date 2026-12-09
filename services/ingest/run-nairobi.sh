#!/usr/bin/env bash
# One command to load every Nairobi place: Overture Maps first, then OpenStreetMap venues joined
# to them. Extra arguments go to the Overture step; --dry-run and --refresh also go to the OSM step.
# The OSM step prints its counts: loaded, matched, new, unsure (unsure matches wait for review).
set -euo pipefail
cd "$(dirname "$0")"

bash bin/run.sh overture --area nairobi "$@"

osm_args=()
for a in "$@"; do
  case "$a" in --dry-run|--refresh) osm_args+=("$a") ;; esac
done

<<<<<<< HEAD
# Same container and database as bin/run.sh (it has just built the image); only the module differs.
DB_CONTAINER=supabase_db_tonightly
net_args=()
db_url="${INGEST_DATABASE_URL:-}"
if docker ps --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; then
  net_args=(--network supabase_network_tonightly)
  db_url="${db_url:-postgresql://postgres:postgres@${DB_CONTAINER}:5432/postgres}"
fi
# The URL goes in the environment, never on the command line (the password stays out of `ps`).
export DATABASE_URL="$db_url"
exec docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/app" -w /app -e INGEST_DATA_DIR=/app/data \
  -e DATABASE_URL "${net_args[@]}" --entrypoint python tonightly-ingest:dev \
  -m tonightly_ingest.cli osm --area nairobi --review-file data/osm-review-nairobi.jsonl \
  "${osm_args[@]}"
=======
exec bash bin/run.sh osm --area nairobi --review-file data/osm-review-nairobi.jsonl "${osm_args[@]}"
>>>>>>> origin/main
