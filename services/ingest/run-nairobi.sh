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

exec bash bin/run.sh osm --area nairobi --review-file data/osm-review-nairobi.jsonl "${osm_args[@]}"
