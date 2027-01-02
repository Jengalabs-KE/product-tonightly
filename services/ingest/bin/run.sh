#!/usr/bin/env bash
# Run an ingest command inside the data-worker container (Python 3.12 + DuckDB).
# Nothing is installed on the host. The code is mounted, so edits need no rebuild;
# the image is rebuilt only when requirements change.
#
#   bin/run.sh overture --area nairobi      # Overture import
#   bin/run.sh osm --area nairobi           # OpenStreetMap venues, matched to the Overture places
#   bin/run.sh hours --area nairobi         # opening hours from the OpenStreetMap records we hold
#   bin/run.sh activities --area nairobi    # things to do from OpenStreetMap (run after osm)
#   bin/run.sh refresh --area nairobi       # whatever open data is due
#   bin/run.sh fsq --area nairobi           # Foursquare open places, from a local file
#   bin/run.sh py -m tonightly_ingest.going_out --area nairobi --dry-run   # hide what is no place to go out to (see README)
#   bin/run.sh google-ids --dry-run         # Google place IDs (ID only; needs GOOGLE_PLACES_API_KEY and INGEST_GOOGLE_IDS=on)
# INGEST_FSQ_PATH must be a path inside the container, so put the file under data/ (/app/data/...).
#   bin/run.sh py -m tonightly_ingest.youtube run --area nairobi   # any module of the package, no shell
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
# The URL goes in the environment, never on the command line, so the password is not in `ps`.
# (`docker inspect` still shows a container's environment to anyone who can use Docker on the host.)
export DATABASE_URL="$db_url"
# A scheduled job (infra/jobs/run-job.sh) names the container so it can stop it after a timeout.
# --init makes the import the child of a small init process, which passes SIGTERM on.
job_args=()
if [ -n "${PLANSY_JOB_CONTAINER:-}" ]; then job_args=(--name "$PLANSY_JOB_CONTAINER" --init); fi
run=(docker run --rm "${job_args[@]}" -u "$(id -u):$(id -g)" -e HOME=/tmp
  -v "$here:/app" -v "$here/../discovery/src:/discovery/src:ro" -w /app -e INGEST_DATA_DIR=/app/data
  -e DATABASE_URL -e INGEST_FSQ_PATH -e GOOGLE_PLACES_API_KEY -e INGEST_GOOGLE_IDS "${net_args[@]}")

case "${1:-}" in
  --pytest) shift; exec "${run[@]}" -v "$here/../../supabase/migrations:/supabase/migrations:ro" --entrypoint python "$IMAGE" -m pytest -q -p no:cacheprovider "$@" ;;
  --lint)   shift; exec "${run[@]}" --entrypoint ruff "$IMAGE" check --no-cache tonightly_ingest tests "$@" ;;
  # The image's entry point (python -m tonightly_ingest) knows only `overture`; these live in cli.py.
  py)       shift; exec "${run[@]}" --entrypoint python "$IMAGE" "$@" ;;
  osm|hours|refresh|fsq|google-ids|activities) exec "${run[@]}" --entrypoint python "$IMAGE" -m tonightly_ingest.cli "$@" ;;
  *)        exec "${run[@]}" "$IMAGE" "$@" ;;
esac
