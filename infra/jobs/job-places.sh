#!/usr/bin/env bash
# The weekly places job: every place source, pulled fresh, into the database named by INGEST_DATABASE_URL.
# run-job.sh runs this (lock, retries, timeout, disk guard, alert); do not schedule it on its own.
#
#   bash infra/jobs/job-places.sh [--dry-run]
#
# Steps, in order (a step that fails stops the job, and run-job.sh tries the whole job again):
#   1. services/ingest/bin/run.sh refresh --area nairobi --force --osm-fetch overpass: refresh.py.
#      --force checks every source every week. Overture is downloaded and loaded only when its release has
#      changed (--reload, by hand, loads it again). OpenStreetMap is one Overpass request: --osm-fetch overpass
#      until the founder picks a route (the code's default is the Geofabrik download, which is off in
#      services/ingest/config/open-data.json). It writes a run record, sends places that left
#      the extract to a person as "may have closed", and loads nothing when a count is more than 5% off the last
#      run. Exit 0 well, 1 drift stop, 3 a source failed; the exit code is the job's. Never --accept-drift here:
#      only a person who has checked the pull passes it, by hand (docs/runbooks/scheduled-jobs.md).
#      Foursquare open places is part of the same command. It reads only the file named by INGEST_FSQ_PATH
#      (nothing is downloaded), and does nothing while that is unset or the 'fsq' source is paused.
# INGEST_DATABASE_URL must be set (jobs.env). Without it the ingest scripts would write to the shared
# development database, so this job refuses to run.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
DRY=0; [ "${1:-}" = --dry-run ] && DRY=1

# --require-load: exit 4 when no source loaded or was confirmed current (all paused, skipped): a silent stop must alert.
# The command prints one "RESULT <source> <state>" line per source. A source that was loaded or confirmed current
# gets its own mark places-<source>.last_ok, so the health check judges each source, not just the group.
refresh_step() {
  local out rc=0 src state now
  out=$(mktemp); trap 'rm -f "$out"' RETURN
  if bash "$ROOT/services/ingest/bin/run.sh" refresh --area nairobi --force --osm-fetch overpass --require-load 2>&1 | tee "$out"; then rc=0
  else rc=${PIPESTATUS[0]}; fi
  now=$(date +%s)
  if [ -n "${JOBS_STATE_DIR:-}" ] && [ -d "$JOBS_STATE_DIR" ]; then
    while read -r _ src state; do
      case "$state" in ok|accepted|unchanged) printf '%s\t%s\n' "$now" "$(date -Iseconds)" >"$JOBS_STATE_DIR/places-$src.last_ok" ;; esac
    done < <(grep -E '^RESULT [a-z0-9_]+ [a-z_]+$' "$out")
  fi
  return "$rc"
}

if [ "$DRY" = 1 ]; then
  echo "  places steps: 1) bash services/ingest/bin/run.sh refresh --area nairobi --force --osm-fetch overpass --require-load (drift stop exit 1, source failure exit 3, nothing loaded exit 4; Foursquare only with INGEST_FSQ_PATH and its source on)"
  if [ -n "${INGEST_DATABASE_URL:-}" ]; then echo "  database:  the one named by INGEST_DATABASE_URL (set)"
  else echo "  database:  INGEST_DATABASE_URL is NOT set: a real run would refuse to start"; fi
  exit 0
fi
[ -n "${INGEST_DATABASE_URL:-}" ] || { echo "INGEST_DATABASE_URL is not set (infra/jobs/jobs.env); refusing to write to the default database." >&2; exit 3; }
echo "== Open data refresh: Overture, OpenStreetMap, Foursquare, Wikidata (5% drift stop)"
refresh_step
echo "places job finished"
