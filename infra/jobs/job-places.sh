#!/usr/bin/env bash
# The weekly places job: every place source, pulled fresh, into the database named by INGEST_DATABASE_URL.
# run-job.sh runs this (lock, retries, timeout, disk guard, alert); do not schedule it on its own.
#
#   bash infra/jobs/job-places.sh [--dry-run]
#
# Steps, in order (a step that fails stops the job, and run-job.sh tries the whole job again):
#   1. services/ingest/bin/run.sh refresh --area nairobi --force: the refresh command (refresh.py).
#      --force runs every source every week. OpenStreetMap is SKIPPED while its automatic download is off
#      (services/ingest/config/open-data.json), so it goes stale until a person loads a saved file. It writes a run record, sends places that left
#      the extract to a person as "may have closed", and loads nothing when a count is more than 5% off the last
#      run. Exit 0 well, 1 drift stop, 3 a source failed; the exit code is the job's. Never --accept-drift here:
#      only a person who has checked the pull passes it, by hand (docs/runbooks/scheduled-jobs.md).
#   2. Foursquare open places: NOT ADDED YET (plan/19 item 2.1). Its step goes in foursquare_step below.
# INGEST_DATABASE_URL must be set (jobs.env). Without it the ingest scripts would write to the shared
# development database, so this job refuses to run.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
DRY=0; [ "${1:-}" = --dry-run ] && DRY=1

refresh_step() { bash "$ROOT/services/ingest/bin/run.sh" refresh --area nairobi --force; }

# Foursquare slot (plan/19 item 2.1, another part). When its import exists, call it here, for example
#   bash "$ROOT/services/ingest/bin/run.sh" foursquare --area nairobi --refresh
# and say so in docs/runbooks/scheduled-jobs.md. Until then this step only says it is not there.
foursquare_step() { echo "Foursquare: not added yet (plan/19 item 2.1); skipped."; }

if [ "$DRY" = 1 ]; then
  echo "  places steps: 1) bash services/ingest/bin/run.sh refresh --area nairobi --force (drift stop exit 1, source failure exit 3)   2) Foursquare: not added yet (slot in job-places.sh)"
  if [ -n "${INGEST_DATABASE_URL:-}" ]; then echo "  database:  the one named by INGEST_DATABASE_URL (set)"
  else echo "  database:  INGEST_DATABASE_URL is NOT set: a real run would refuse to start"; fi
  exit 0
fi
[ -n "${INGEST_DATABASE_URL:-}" ] || { echo "INGEST_DATABASE_URL is not set (infra/jobs/jobs.env); refusing to write to the default database." >&2; exit 3; }
echo "== Open data refresh: Overture, OpenStreetMap, Wikidata (5% drift stop)"
refresh_step
echo "== Foursquare"
foursquare_step
echo "places job finished"
