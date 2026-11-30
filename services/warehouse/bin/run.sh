#!/usr/bin/env bash
# Run a warehouse command inside the worker container (Python 3.12 + DuckDB).
# Nothing is installed on the host. The code is mounted; the image is rebuilt only when requirements change.
#
#   bin/run.sh nightly                 # export, build, publish (the nightly job)
#   bin/run.sh build --from-zero       # rebuild the model from the landing files only
#   bin/run.sh --pytest                # tests (use the tonightly_b32 database; skip without the stack)
#   bin/run.sh --lint                  # ruff
#
# WAREHOUSE_DATABASE_URL picks the database (default: tonightly_b32 on the local stack, never `postgres`
# unless you name it). WAREHOUSE_LAKE picks the lake folder (default services/warehouse/lake, git-ignored).
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE=tonightly-warehouse:dev
DB_CONTAINER=supabase_db_tonightly
NET=supabase_network_tonightly

# No Docker (the founder's Mac): lint and tests need the worker image, so they are skipped here and run in CI
# (the `warehouse` job sets WAREHOUSE_REQUIRE_DOCKER=1 so a missing Docker there is an error).
if ! command -v docker >/dev/null 2>&1 && [ -z "${WAREHOUSE_REQUIRE_DOCKER:-}" ]; then
  case "${1:-}" in
    --pytest|--lint) echo "docker not installed: warehouse ${1#--} skipped (runs in CI)" >&2; exit 0 ;;
  esac
fi

hash=$(cat "$here/requirements.txt" "$here/requirements-dev.txt" "$here/Dockerfile" | sha256sum | cut -c1-12)
if [ "$(docker image inspect "$IMAGE" --format '{{index .Config.Labels "reqs"}}' 2>/dev/null || true)" != "$hash" ]; then
  echo "Building $IMAGE ..." >&2
  docker build -q --label "reqs=$hash" -t "$IMAGE" "$here" >/dev/null
fi

net_args=()
db_url="${WAREHOUSE_DATABASE_URL:-}"
if docker ps --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; then
  net_args=(--network "$NET")
  db_url="${db_url:-postgresql://postgres:postgres@${DB_CONTAINER}:5432/tonightly_b32}"
fi

lake="${WAREHOUSE_LAKE:-$here/lake}"
mkdir -p "$lake"
run=(docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp
  -v "$here:/app" -w /app -v "$lake:/lake" -e WAREHOUSE_LAKE=/lake
  -e WAREHOUSE_DATABASE_URL="$db_url" -e WAREHOUSE_ROLE="${WAREHOUSE_ROLE:-tonightly_warehouse}"
  -e WAREHOUSE_NOW="${WAREHOUSE_NOW:-}" "${net_args[@]}")

case "${1:-}" in
  --pytest) shift; exec "${run[@]}" --entrypoint python "$IMAGE" -m pytest -q -p no:cacheprovider "$@" ;;
  --lint)   shift; exec "${run[@]}" --entrypoint ruff "$IMAGE" check --no-cache tonightly_warehouse fixtures tests "$@" ;;
  --python) shift; exec "${run[@]}" --entrypoint python "$IMAGE" "$@" ;;
  *)        exec "${run[@]}" "$IMAGE" "$@" ;;
esac
