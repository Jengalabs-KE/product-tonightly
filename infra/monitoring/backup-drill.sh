#!/usr/bin/env bash
# Plansy staging backup and restore drill. Proves a backup can really be restored, and times it.
# A person runs this on jenga-cloud. DRY RUN IS THE DEFAULT: without --apply it lists every step and
# touches nothing (no docker, no database, no file).
#
#   bash infra/monitoring/backup-drill.sh [--apply] [--from-latest]
#
#   (no flag)      dry run: list the steps
#   --apply        run the drill
#   --from-latest  restore the newest real backup in infra/staging/backups (made by deploy.sh) instead of
#                  a fresh dump. Row counts may differ from live staging then, so they are shown, not failed.
#
# What it does: dump staging -> restore into a scratch database -> compare the row count of every table
# -> drop the scratch database -> write a PASS or FAIL line to infra/staging/backups/drill-log.tsv.
# Staging itself is only ever READ. The scratch database is the only thing created or dropped.
# The healthcheck reads drill-log.tsv and warns if the last PASS is older than 30 days (plan/06).
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
ENV_FILE="${MONITORING_ENV_FILE:-$HERE/monitoring.env}"
if [ -f "$ENV_FILE" ]; then set -a; . "$ENV_FILE"; set +a; fi

APPLY=0; FROM_LATEST=0
for a in "$@"; do
  case "$a" in
    --apply) APPLY=1 ;;
    --from-latest) FROM_LATEST=1 ;;
    -h|--help) sed -n 2,17p "$0"; exit 0 ;;
    *) echo "Unknown argument: $a (see --help)" >&2; exit 2 ;;
  esac
done

DB=${STAGING_DB:-tonightly_staging}
SCRATCH=${DRILL_DB:-tonightly_staging_drill}
DB_CONTAINER=${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}
# How commands reach Postgres. Default: inside the Supabase container. A test can set PG_PREFIX=env.
PG_PREFIX=${PG_PREFIX:-docker exec -i $DB_CONTAINER}
BACKUPS=${STAGING_BACKUPS:-$ROOT/infra/staging/backups}
WORK=${DRILL_WORK_DIR:-$BACKUPS/drill}
LOG="$BACKUPS/drill-log.tsv"
ADMIN_USER=${DRILL_ADMIN_USER:-supabase_admin}

# Guards: the scratch database can never be staging, the main database or any other real database.
[[ "$SCRATCH" =~ ^[a-z_][a-z0-9_]{2,40}_drill$ ]] || { echo "STOP: DRILL_DB must be a plain name ending in _drill." >&2; exit 2; }
[ "$SCRATCH" != "$DB" ] || { echo "STOP: the scratch database cannot be the staging database." >&2; exit 2; }
[[ "$DB" =~ ^[a-z_][a-z0-9_]{2,40}$ ]] && [ "$DB" != postgres ] || { echo "STOP: STAGING_DB must be a plain name and not 'postgres'." >&2; exit 2; }

step_no=0
step() { step_no=$((step_no + 1)); printf '\n[%d] %s\n' "$step_no" "$1"; }
show() { printf '    $ %s\n' "$*"; }
note_dry() { [ "$APPLY" = 1 ] || printf '    (dry run: not run)\n'; }
die() { echo "STOP: $*" >&2; FAILED=1; finish FAIL "$*"; exit 1; }

pg_admin() { $PG_PREFIX psql -X -q -tA -v ON_ERROR_STOP=1 -U "$ADMIN_USER" "$@"; }
pg_owner() { $PG_PREFIX psql -X -q -tA -v ON_ERROR_STOP=1 -U postgres "$@"; }
# One line per table: schema.table|row count. Exact counts, public and private schemas of ours.
COUNT_SQL="select table_schema || '.' || table_name || '|' ||
  (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text
  from information_schema.tables where table_type = 'BASE TABLE' and table_schema in ('public', 'private', 'staging_ops')
  order by 1"

T0=$(date +%s); LAST=$T0
STEP_TIMES=()
lap() { local n; n=$(date +%s); STEP_TIMES+=("$1 $((n - LAST))s"); LAST=$n; }
STATUS_NOTE=""; FAILED=0
finish() { # finish PASS|FAIL "note"
  local total=$(( $(date +%s) - T0 )) mode=fresh; [ "$FROM_LATEST" = 1 ] && mode=latest
  [ "$APPLY" = 1 ] || return 0
  mkdir -p "$BACKUPS"
  printf '%s\t%s\t%ss\t%s\t%s\t%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$total" "$mode" "${DUMP_BYTES:-0}B" "$2" >>"$LOG"
  echo; echo "Drill $1 in ${total}s (restore step: $([ -n "${RESTORE_SECS:-}" ] && echo "${RESTORE_SECS}s" || echo "not reached")). Logged to ${LOG#"$ROOT"/}."
  [ ${#STEP_TIMES[@]} -eq 0 ] || printf '  %s\n' "${STEP_TIMES[@]}"
}

mode_txt=$([ "$APPLY" = 1 ] && echo "APPLY" || echo "DRY RUN")
src_txt=$([ "$FROM_LATEST" = 1 ] && echo "the newest backup in infra/staging/backups" || echo "a fresh dump of $DB")
echo "Plansy backup and restore drill   Mode: $mode_txt   Source: $src_txt   Scratch database: $SCRATCH"
[ "$APPLY" = 1 ] || echo "Staging is only read. The only database created and dropped is $SCRATCH. Nothing runs without --apply."

step "Check the Supabase container and the staging database are there (read-only)"
show "$PG_PREFIX psql -U $ADMIN_USER -d postgres -c \"select 1 from pg_database where datname = '$DB'\""
if [ "$APPLY" = 1 ]; then
  [ "$(pg_admin -d postgres -c "select 1 from pg_database where datname = '$DB'" 2>/dev/null || true)" = 1 ] || die "database $DB not found (is the Supabase stack up? has staging been set up?)"
else note_dry; fi

step "Refuse if the scratch database $SCRATCH already exists (a drill never reuses or overwrites one)"
show "$PG_PREFIX psql -U $ADMIN_USER -d postgres -c \"select 1 from pg_database where datname = '$SCRATCH'\""
if [ "$APPLY" = 1 ]; then
  [ -z "$(pg_admin -d postgres -c "select 1 from pg_database where datname = '$SCRATCH'")" ] || die "$SCRATCH already exists. A person must look at it and drop it by hand: it is not ours to delete blind."
else note_dry; fi

DUMP=""
if [ "$FROM_LATEST" = 1 ]; then
  step "Pick the newest real backup (read-only)"
  show "ls -1t ${BACKUPS#"$ROOT"/}/*.dump | head -1"
  if [ "$APPLY" = 1 ]; then
    DUMP=$(ls -1t "$BACKUPS"/*.dump 2>/dev/null | head -1 || true)
    [ -n "$DUMP" ] || die "no backup in ${BACKUPS#"$ROOT"/}"
    echo "    using ${DUMP#"$ROOT"/}"
  else note_dry; fi
else
  step "Dump $DB to a drill file (custom format, same command deploy.sh uses; the dump file is deleted at the end)"
  show "mkdir -p ${WORK#"$ROOT"/}"
  show "$PG_PREFIX pg_dump -U postgres -Fc -d $DB > ${WORK#"$ROOT"/}/drill-<UTC time>.dump"
  if [ "$APPLY" = 1 ]; then
    mkdir -p "$WORK"; chmod 700 "$WORK"
    DUMP="$WORK/drill-$(date -u +%Y%m%dT%H%M%SZ).dump"
    $PG_PREFIX pg_dump -U postgres -Fc -d "$DB" >"$DUMP" || die "pg_dump failed"
  else note_dry; fi
fi
if [ "$APPLY" = 1 ]; then
  DUMP_BYTES=$(stat -c %s "$DUMP"); [ "$DUMP_BYTES" -gt 0 ] || die "the dump file is empty"
  echo "    dump: $DUMP_BYTES bytes, sha256 $(sha256sum "$DUMP" | cut -c1-16)…"
  lap "dump/pick"
fi

step "Read the staging row counts before the restore (read-only)"
show "$PG_PREFIX psql -U postgres -d $DB -c \"<one exact count(*) per table in public, private, staging_ops>\""
if [ "$APPLY" = 1 ]; then
  BEFORE=$(pg_owner -d "$DB" -c "$COUNT_SQL") || die "could not count rows in $DB"
  echo "    $(grep -c . <<<"$BEFORE" || true) tables counted"; lap "count-before"
else note_dry; fi

step "Create the scratch database $SCRATCH"
show "$PG_PREFIX psql -U $ADMIN_USER -d postgres -c \"create database $SCRATCH owner postgres\""
if [ "$APPLY" = 1 ]; then
  CREATED=1; pg_admin -d postgres -c "create database $SCRATCH owner postgres" >/dev/null || die "could not create $SCRATCH"
  lap "create-scratch"
else note_dry; fi

# From here on, always try to drop the scratch database and the dump, even on failure.
cleanup() {
  if [ "$APPLY" = 1 ] && [ "${CREATED:-0}" = 1 ]; then
    pg_admin -d postgres -c "drop database if exists $SCRATCH with (force)" >/dev/null 2>&1 && echo "    scratch database $SCRATCH dropped" || echo "    WARNING: could not drop $SCRATCH; drop it by hand" >&2
    CREATED=0
  fi
  [ "$APPLY" = 1 ] && [ "$FROM_LATEST" = 0 ] && [ -n "${DUMP:-}" ] && rm -f -- "$DUMP"
  return 0
}
trap cleanup EXIT

step "Restore the dump into $SCRATCH (the timed step: this is how long a real restore takes)"
show "$PG_PREFIX pg_restore -U postgres --no-owner -d $SCRATCH < <dump>"
if [ "$APPLY" = 1 ]; then
  rs=$(date +%s); rlog=$(mktemp)
  # pg_restore may report harmless errors (for example about extensions the owner cannot create); count them, then judge by the row counts.
  $PG_PREFIX pg_restore -U postgres --no-owner -d "$SCRATCH" <"$DUMP" 2>"$rlog" || true
  RESTORE_SECS=$(( $(date +%s) - rs )); errs=$(grep -c 'error' "$rlog" || true)
  echo "    restore took ${RESTORE_SECS}s, pg_restore reported ${errs} error line(s)"
  [ "$errs" = 0 ] || { echo "    first errors:"; grep 'error' "$rlog" | head -3 | sed 's/^/      /'; }
  rm -f "$rlog"; lap "restore"
else note_dry; fi

step "Read the restored row counts and compare table by table"
show "$PG_PREFIX psql -U postgres -d $SCRATCH -c \"<the same count query>\""
show "diff <counts of $DB before> <counts of $SCRATCH>"
if [ "$APPLY" = 1 ]; then
  AFTER=$(pg_owner -d "$SCRATCH" -c "$COUNT_SQL") || die "could not count rows in $SCRATCH"
  tables_before=$(grep -c . <<<"$BEFORE" || true); tables_after=$(grep -c . <<<"$AFTER" || true)
  echo "    tables: $tables_before in staging, $tables_after in the restore"
  diff_out=$(diff <(echo "$BEFORE") <(echo "$AFTER") || true)
  lap "compare"
  if [ "$FROM_LATEST" = 1 ]; then
    [ "$tables_after" -gt 0 ] || die "the restore has no tables"
    if [ -n "$diff_out" ]; then echo "    row counts differ from live staging (expected: the backup is older):"; echo "$diff_out" | head -10 | sed 's/^/      /'; else echo "    row counts match live staging exactly"; fi
    RESULT=PASS; NOTE="restored newest backup; $tables_after tables; $errs pg_restore error line(s)"
  else
    if [ -n "$diff_out" ]; then echo "    MISMATCH:"; echo "$diff_out" | head -10 | sed 's/^/      /'; die "restored row counts differ from staging ($(grep -c '^[<>]' <<<"$diff_out") lines)"; fi
    [ "$tables_after" -gt 0 ] || die "no tables to compare"
    echo "    every table has the same row count"; RESULT=PASS; NOTE="fresh dump restored; $tables_after tables identical; $errs pg_restore error line(s)"
  fi
else note_dry; fi

step "Drop the scratch database and delete the drill dump"
show "$PG_PREFIX psql -U $ADMIN_USER -d postgres -c \"drop database if exists $SCRATCH with (force)\""
[ "$FROM_LATEST" = 1 ] || show "rm ${WORK#"$ROOT"/}/drill-<UTC time>.dump"
[ "$FROM_LATEST" = 1 ] && show "(the real backup in infra/staging/backups is kept)"
if [ "$APPLY" = 1 ]; then cleanup; trap - EXIT; lap "cleanup"; else note_dry; fi

step "Write the result to infra/staging/backups/drill-log.tsv (time, PASS/FAIL, seconds, mode, dump size, note)"
show "printf '<UTC time>\\tPASS|FAIL\\t<seconds>\\t<mode>\\t<bytes>\\t<note>\\n' >> ${LOG#"$ROOT"/}"
if [ "$APPLY" = 1 ]; then finish "$RESULT" "$NOTE"; else note_dry; fi

echo
if [ "$APPLY" = 1 ]; then echo "Done."; else echo "Dry run finished: $step_no steps listed, nothing touched. Add --apply to run the drill."; fi
