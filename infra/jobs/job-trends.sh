#!/usr/bin/env bash
# The trends watch, hourly. Trends are computed by the API worker itself (public.job_schedules row
# `trending_hourly`, job kind ranking.trending_hourly, 3 tries); this job does not compute anything. It fails when
#   - the trending_hourly schedule row is missing or switched off,
#   - the newest hour in ranking.trending_runs is older than TRENDS_MAX_MINUTES (default 130), or
#   - the newest ranking.trending_hourly job failed (all its tries used).
# run-job.sh then alerts once and says "recovered" when trends are fresh again.
#
#   bash infra/jobs/job-trends.sh [--dry-run]
#
# Reads (never writes) TRENDS_DB (default: STAGING_DB or tonightly_staging) through PG_PREFIX
# (default: docker exec -i supabase_db_tonightly, as the health check does).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
MON_ENV="${MONITORING_ENV_FILE:-$ROOT/infra/monitoring/monitoring.env}"
if [ -f "$MON_ENV" ]; then set -a; . "$MON_ENV"; set +a; fi
DB=${TRENDS_DB:-${STAGING_DB:-tonightly_staging}}
PG_PREFIX=${PG_PREFIX:-docker exec -i ${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}}
MAX=${TRENDS_MAX_MINUTES:-130}
[[ "$MAX" =~ ^[0-9]+$ ]] || { echo "TRENDS_MAX_MINUTES must be a whole number" >&2; exit 2; }

SQL="select
  coalesce((select enabled::text from public.job_schedules where name = 'trending_hourly'), 'missing'),
  coalesce((select (extract(epoch from now() - max(last_run_at)) / 60)::bigint::text from ranking.trending_runs), 'none'),
  coalesce((select state from public.jobs where kind = 'ranking.trending_hourly' order by id desc limit 1), 'none')"
if [ "${1:-}" = --dry-run ]; then
  echo "  trends check: reads public.job_schedules (trending_hourly), ranking.trending_runs and public.jobs in $DB; writes nothing"
  echo "  rule:      fail if the schedule is missing or off, the newest hour is over ${MAX} min old, or the newest run failed"
  exit 0
fi
out=$($PG_PREFIX psql -X -q -tA -F '|' -v ON_ERROR_STOP=1 -U postgres -d "$DB" -c "$SQL") \
  || { echo "could not read the trends tables in $DB" >&2; exit 1; }
IFS='|' read -r enabled age last <<<"$out"
echo "trending_hourly schedule: $enabled; newest hour stored ${age} min ago; newest job: $last"
[ "$enabled" = true ] || { echo "FAIL: the trending_hourly schedule row is $([ "$enabled" = missing ] && echo missing || echo 'switched off')"; exit 1; }
[ "$age" != none ] || { echo "FAIL: no trending hour stored yet"; exit 1; }
[ "$age" -le "$MAX" ] || { echo "FAIL: trends are ${age} min old (limit ${MAX})"; exit 1; }
[ "$last" != failed ] || { echo "FAIL: the newest ranking.trending_hourly job failed (see public.jobs.last_error)"; exit 1; }
echo "trends are fresh"
