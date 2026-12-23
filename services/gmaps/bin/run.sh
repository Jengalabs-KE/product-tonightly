#!/usr/bin/env bash
# The Google Maps job in its container (README.md). Arguments go to `python -m tonightly_gmaps`.
#   services/gmaps/bin/run.sh check
#   services/gmaps/bin/run.sh run --dry-run
# The browser keeps its sandbox: not root, with the seccomp profile that lets it make its namespaces.
# Settings (names only): DATABASE_URL, GMAPS_DOCKER_NETWORK, GMAPS_STATE_DIR, GMAPS_IMAGE.
set -euo pipefail

service="$(cd "$(dirname "$0")/.." && pwd)"
repo="$(cd "$service/../.." && pwd)"
state="${GMAPS_STATE_DIR:-$HOME/.local/state/plansy-gmaps}"
mkdir -p -m 700 "$state"

args=(--rm --init --user "$(id -u):$(id -g)" --shm-size 512m
  --security-opt "seccomp=$service/seccomp-chromium.json"
  -e HOME=/tmp -e GMAPS_STATE_DIR=/state
  -v "$repo:/repo:ro" -v "$state:/state")
# By name only, so the value never appears in the command line.
[ -n "${DATABASE_URL:-}" ] && args+=(-e DATABASE_URL)
[ -n "${GMAPS_DOCKER_NETWORK:-}" ] && args+=(--network "$GMAPS_DOCKER_NETWORK")

exec docker run "${args[@]}" "${GMAPS_IMAGE:-tonightly-gmaps:dev}" "$@"
