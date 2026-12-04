#!/usr/bin/env bash
# Plansy staging backup and restore drill. Proves a backup can really be restored, and times it.
# A person runs this on jenga-cloud. DRY RUN IS THE DEFAULT: without --apply it lists every step and
# touches nothing (no docker, no database, no file).
#
#   bash infra/monitoring/backup-drill.sh [--apply] [--from-latest]
#
#   (no flag)      dry run: list the steps
#   --apply        run the drill
#   --from-latest  restore the newest real backup (the newest .dump in infra/staging/backups, made by deploy.sh,
#                  or in infra/staging/backups/nightly, made by nightly-backup.sh) instead of a fresh dump.
#                  Row counts may differ from live staging then, so they are shown, not failed. A table that has rows
#                  in staging but is empty or missing in the restore is printed as a note (LOST), not failed: the backup
#                  may be older than the table. It still FAILS on a pg_restore error that is not on the allow-list (this is
#                  what catches a cut-off backup) and when the restore has no tables.
#
# What it does: dump staging -> restore into a scratch database -> compare the row count of every table
# -> drop the scratch database -> write a PASS, FAIL or NOTRUN line to infra/staging/backups/drill-log.tsv.
# The restore runs in three parts: tables and rows, then the account ids (the id only) are copied into the scratch
# auth.users so that the foreign key public.users -> auth.users can be restored, then indexes and constraints.
# The fresh dump and the "before" row counts are taken from ONE snapshot, so a write to staging while the
# drill runs (the worker writes every minute) can not cause a false FAIL.
# NOTRUN means the drill could not start (stack down, scratch database already there): not a failed restore.
# Staging itself is only ever READ. The scratch database is the only thing created or dropped.
# The healthcheck reads drill-log.tsv and warns if the last PASS is older than 30 days (plan/06).
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
ENV_FILE="${MONITORING_ENV_FILE:-$HERE/monitoring.env}"
if [ -f "$ENV_FILE" ]; then set -a; . "$ENV_FILE"; set +a; fi
# shellcheck source=schemas.sh
. "$HERE/schemas.sh"

APPLY=0; FROM_LATEST=0
for a in "$@"; do
  case "$a" in
    --apply) APPLY=1 ;;
    --from-latest) FROM_LATEST=1 ;;
    -h|--help) sed -n 2,25p "$0"; exit 0 ;;
    *) echo "Unknown argument: $a (see --help)" >&2; exit 2 ;;
  esac
done

DB=${STAGING_DB:-tonightly_staging}
SCRATCH=${DRILL_DB:-tonightly_staging_drill}
DB_CONTAINER=${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}
# How commands reach Postgres. Default: inside the Supabase container. A test can set PG_PREFIX=env.
PG_PREFIX=${PG_PREFIX:-docker exec -i $DB_CONTAINER}
BACKUPS=${STAGING_BACKUPS:-$ROOT/infra/staging/backups}
NIGHTLY="$BACKUPS/nightly"
WORK=${DRILL_WORK_DIR:-$BACKUPS/drill}
LOG="$BACKUPS/drill-log.tsv"
ADMIN_USER=${DRILL_ADMIN_USER:-supabase_admin}
# pg_restore errors that do not fail the drill. Measured on the Supabase image (17.x) on jenga-cloud with the prepared scratch database
# and the app-schema dump: exactly 4 error lines, all harmless: 'schema "public" already exists' (x1) and 'permission denied to change
# default privileges' (x3, ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin, which postgres may not run). Anything else fails the drill.
# A regular expression; can be changed in monitoring.env.
ALLOWED_ERRORS=${DRILL_ALLOWED_ERRORS:-'schema "public" already exists|permission denied to change default privileges'}
# How the scratch database is prepared: 'supabase' (default: extensions, vault and the managed schemas auth, realtime, storage),
# 'schemas' (the managed schemas only: a plain Postgres that has them, used by test.sh part 2) or 'none' (nothing).
PREP=${DRILL_SCRATCH_PREP:-supabase}
case "$PREP" in supabase|schemas|none) ;; *) echo "STOP: DRILL_SCRATCH_PREP must be supabase, schemas or none." >&2; exit 2 ;; esac

# Guards: the scratch database can never be staging, the main database or any other real database.
[[ "$SCRATCH" =~ ^[a-z_][a-z0-9_]{2,40}_drill$ ]] || { echo "STOP: DRILL_DB must be a plain name ending in _drill." >&2; exit 2; }
[ "$SCRATCH" != "$DB" ] || { echo "STOP: the scratch database cannot be the staging database." >&2; exit 2; }
[[ "$DB" =~ ^[a-z_][a-z0-9_]{2,40}$ ]] && [ "$DB" != postgres ] || { echo "STOP: STAGING_DB must be a plain name and not 'postgres'." >&2; exit 2; }

step_no=0
step() { step_no=$((step_no + 1)); printf '\n[%d] %s\n' "$step_no" "$1"; }
show() { printf '    $ %s\n' "$*"; }
note_dry() { [ "$APPLY" = 1 ] || printf '    (dry run: not run)\n'; }
die() { echo "STOP: $*" >&2; FAILED=1; finish FAIL "$*"; exit 1; }
# The drill could not start, so nothing was proved either way: logged as NOTRUN, which the health check shows as a warning, not a failed drill.
die_norun() { echo "STOP: $*" >&2; FAILED=1; finish NOTRUN "$*"; exit 1; }

pg_admin() { $PG_PREFIX psql -X -q -tA -v ON_ERROR_STOP=1 -U "$ADMIN_USER" "$@"; }
pg_owner() { $PG_PREFIX psql -X -q -tA -v ON_ERROR_STOP=1 -U postgres "$@"; }
# One line per table: schema.table|row count. Exact counts, only the schemas in schemas.sh (the ones that are backed up and restored).
SCHEMA_LIST=$(printf "'%s'," "${APP_SCHEMAS[@]}"); SCHEMA_LIST=${SCHEMA_LIST%,}
COUNT_SQL="select table_schema || '.' || table_name || '|' ||
  (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text
  from information_schema.tables where table_type = 'BASE TABLE'
  and table_schema in ($SCHEMA_LIST)
  order by 1"
# Foreign keys from the backed-up schemas into a table outside them. Today there is one: public.users.id -> auth.users.id.
# The dump does not hold those tables' rows, so in the scratch database they are empty and the key could not be restored once
# an account exists. The drill restores tables and rows first, copies ONLY the key column(s) from the restored table into the
# outside table, and then restores the constraints. No other column of auth.users (phone, email) is read or copied.
# One line per key: schema.table.constraint|outside table (columns)|restored table (columns)|the statement, which returns the rows added.
FK_SQL="select n.nspname || '.' || r.relname || '.' || c.conname
    || '|' || fn.nspname || '.' || f.relname || ' (' || k.refcols || ')'
    || '|' || n.nspname || '.' || r.relname || ' (' || k.cols || ')'
    || '|' || format('with added as (insert into %I.%I (%s) select distinct %s from %I.%I where %s on conflict do nothing returning 1) select count(*) from added',
                     fn.nspname, f.relname, k.refcols, k.cols, n.nspname, r.relname, k.notnull)
  from pg_constraint c
  join pg_class r on r.oid = c.conrelid join pg_namespace n on n.oid = r.relnamespace
  join pg_class f on f.oid = c.confrelid join pg_namespace fn on fn.oid = f.relnamespace
  cross join lateral (
    select string_agg(quote_ident(fa.attname), ', ' order by u.ord) as refcols,
           string_agg(quote_ident(a.attname), ', ' order by u.ord) as cols,
           string_agg(quote_ident(a.attname) || ' is not null', ' and ' order by u.ord) as notnull
    from unnest(c.conkey, c.confkey) with ordinality u(att, fatt, ord)
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.att
    join pg_attribute fa on fa.attrelid = c.confrelid and fa.attnum = u.fatt) k
  where c.contype = 'f' and c.conparentid = 0
    and n.nspname in ($SCHEMA_LIST) and fn.nspname not in ($SCHEMA_LIST)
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
  [ "$(pg_admin -d postgres -c "select 1 from pg_database where datname = '$DB'" 2>/dev/null || true)" = 1 ] || die_norun "database $DB not found (is the Supabase stack up? has staging been set up?)"
else note_dry; fi

step "Refuse if the scratch database $SCRATCH already exists (a drill never reuses or overwrites one)"
show "$PG_PREFIX psql -U $ADMIN_USER -d postgres -c \"select 1 from pg_database where datname = '$SCRATCH'\""
if [ "$APPLY" = 1 ]; then
  [ -z "$(pg_admin -d postgres -c "select 1 from pg_database where datname = '$SCRATCH'")" ] || die_norun "$SCRATCH already exists. A person must look at it and drop it by hand: it is not ours to delete blind."
else note_dry; fi

DUMP=""; CREATED=0; SW=""; SR=""; SNAPID=""
# Close the snapshot session (if open), drop the scratch database, delete the drill dump. Runs on every exit, so a failed
# dump or count never leaves a drill file in backups/drill/ or a scratch database behind.
snap_close() { if [ -n "$SW" ]; then { printf 'commit;\n' >&"$SW"; } 2>/dev/null || true; eval "exec $SW>&-"; SW=""; fi; }
cleanup() {
  snap_close
  if [ "$APPLY" = 1 ] && [ "${CREATED:-0}" = 1 ]; then
    pg_admin -d postgres -c "drop database if exists $SCRATCH with (force)" >/dev/null 2>&1 && echo "    scratch database $SCRATCH dropped" || echo "    WARNING: could not drop $SCRATCH; drop it by hand" >&2
    CREATED=0
  fi
  [ "$APPLY" = 1 ] && [ "$FROM_LATEST" = 0 ] && [ -n "${DUMP:-}" ] && rm -f -- "$DUMP"
  return 0
}
trap cleanup EXIT

# One psql session that stays open: it opens a repeatable-read transaction and exports its snapshot. The dump and the
# "before" row counts both use that snapshot, so they describe exactly the same moment.
snap_open() {
  coproc SNAPC { $PG_PREFIX psql -X -q -tA -v ON_ERROR_STOP=1 -U postgres -d "$DB"; }
  SR=${SNAPC[0]}; SW=${SNAPC[1]}
  printf "begin isolation level repeatable read;\nselect 'SNAP=' || pg_export_snapshot();\n" >&"$SW"
  local line
  while read -r -t 30 -u "$SR" line; do case "$line" in SNAP=*) SNAPID=${line#SNAP=}; return 0 ;; esac; done
  return 1
}
snap_counts() { # read the row counts inside the open snapshot session
  printf '%s;\nselect %s;\n' "$(tr '\n' ' ' <<<"$COUNT_SQL")" "'END'" >&"$SW"
  local line out=""
  while read -r -t 300 -u "$SR" line; do [ "$line" = END ] && { printf '%s' "$out"; return 0; }; out+="${out:+$'\n'}$line"; done
  return 1
}

if [ "$FROM_LATEST" = 1 ]; then
  step "Pick the newest real backup, from infra/staging/backups or its nightly folder (read-only)"
  show "ls -1t ${BACKUPS#"$ROOT"/}/*.dump ${NIGHTLY#"$ROOT"/}/*.dump | head -1"
  if [ "$APPLY" = 1 ]; then
    DUMP=$(ls -1t "$BACKUPS"/*.dump "$NIGHTLY"/*.dump 2>/dev/null | head -1 || true)
    [ -n "$DUMP" ] || die_norun "no backup in ${BACKUPS#"$ROOT"/} or its nightly folder"
    echo "    using ${DUMP#"$ROOT"/}"
  else note_dry; fi
else
  step "Open a repeatable-read snapshot of $DB, then dump from it (custom format, same command and schema list as deploy.sh, plus --snapshot; the dump file is deleted at the end)"
  show "$PG_PREFIX psql -U postgres -d $DB   # begin isolation level repeatable read; select pg_export_snapshot();  (stays open until the counts are read)"
  show "mkdir -p ${WORK#"$ROOT"/}"
  show "$PG_PREFIX pg_dump -U postgres -Fc ${SCHEMA_ARGS[*]} --snapshot=<id> -d $DB > ${WORK#"$ROOT"/}/drill-<UTC time>.dump"
  if [ "$APPLY" = 1 ]; then
    mkdir -p "$WORK"; chmod 700 "$WORK"
    DUMP="$WORK/drill-$(date -u +%Y%m%dT%H%M%SZ).dump"
    snap_open || die_norun "could not open a snapshot on $DB"
    $PG_PREFIX pg_dump -U postgres -Fc "${SCHEMA_ARGS[@]}" --snapshot="$SNAPID" -d "$DB" >"$DUMP" || die "pg_dump failed"
  else note_dry; fi
fi
if [ "$APPLY" = 1 ]; then
  DUMP_BYTES=$(stat -c %s "$DUMP"); [ "$DUMP_BYTES" -gt 0 ] || die "the dump file is empty"
  echo "    dump: $DUMP_BYTES bytes, sha256 $(sha256sum "$DUMP" | cut -c1-16)…"
  lap "dump/pick"
fi

step "Read the staging row counts ($([ "$FROM_LATEST" = 1 ] && echo "live, read-only" || echo "inside the same snapshot as the dump"))"
show "$PG_PREFIX psql -U postgres -d $DB -c \"<one exact count(*) per table in each schema in schemas.sh>\""
if [ "$APPLY" = 1 ]; then
  if [ "$FROM_LATEST" = 1 ]; then BEFORE=$(pg_owner -d "$DB" -c "$COUNT_SQL") || die "could not count rows in $DB"
  else BEFORE=$(snap_counts) || die "could not count rows in $DB (snapshot)"; snap_close; fi
  echo "    $(grep -c . <<<"$BEFORE" || true) tables counted"; lap "count-before"
else note_dry; fi

step "Create the scratch database $SCRATCH and prepare it the way staging is built (no migration, no data)"
show "$PG_PREFIX psql -U $ADMIN_USER -d postgres -c \"create database $SCRATCH owner postgres\""
show "$PG_PREFIX psql -U $ADMIN_USER -d $SCRATCH < ${HERE#"$ROOT"/}/drill-scratch.sql   # extensions, vault, grants"
show "$PG_PREFIX pg_dump -U $ADMIN_USER -d postgres --schema-only -n auth -n realtime -n storage | $PG_PREFIX psql -U $ADMIN_USER -d $SCRATCH   # Supabase's own schemas, structure only"
if [ "$APPLY" = 1 ]; then
  pg_admin -d postgres -c "create database $SCRATCH owner postgres" >/dev/null || die_norun "could not create $SCRATCH"
  CREATED=1
  if [ "$PREP" = supabase ]; then
    pg_admin -d "$SCRATCH" <"$HERE/drill-scratch.sql" >/dev/null || die_norun "could not prepare $SCRATCH (extensions, vault)"
  fi
  if [ "$PREP" = supabase ] || [ "$PREP" = schemas ]; then
    # Any error in the copy stops it (ON_ERROR_STOP, pipefail): a half-copied auth schema must not look like a prepared database.
    clog=$(mktemp)
    $PG_PREFIX pg_dump -U "$ADMIN_USER" -d postgres --schema-only --no-publications --no-subscriptions -n auth -n realtime -n storage \
      | pg_admin -d "$SCRATCH" >/dev/null 2>"$clog" || { head -3 "$clog" | sed 's/^/      /' >&2; rm -f "$clog"; die_norun "could not copy the managed schemas into $SCRATCH"; }
    rm -f "$clog"
  fi
  lap "create-scratch"
else note_dry; fi

step "Restore the dump into $SCRATCH in three parts (the timed step: this is how long a real restore takes)"
show "$PG_PREFIX pg_restore -U postgres --no-owner --section=pre-data --section=data -d $SCRATCH < <dump>   # tables and rows"
show "$PG_PREFIX psql -U $ADMIN_USER -d $SCRATCH -c \"set session_replication_role = replica\" -c \"insert into auth.users (id) select distinct id from public.users where id is not null on conflict do nothing\"   # the same for every foreign key into a schema that is not in the dump: key columns only"
show "$PG_PREFIX pg_restore -U postgres --no-owner --section=post-data -d $SCRATCH < <dump>   # indexes, constraints, foreign keys"
if [ "$APPLY" = 1 ]; then
  # Staging stopped answering before any restore was tried: nothing was proved either way, so NOTRUN, not FAIL.
  FKS=$(pg_owner -d "$DB" -c "$FK_SQL") || die_norun "could not read the foreign keys of $DB (no restore was tried)"
  rs=$(date +%s); rlog=$(mktemp); rc=0; fill_err=""
  restore_part() { $PG_PREFIX pg_restore -U postgres --no-owner "$@" -d "$SCRATCH" <"$DUMP" 2>>"$rlog" || rc=$?; }
  # Harmless errors (see DRILL_ALLOWED_ERRORS) are counted; any other error, or a non-zero exit with no error line, fails the drill.
  bad_lines() { grep '^pg_restore: error:' "$rlog" | grep -Eiv "$ALLOWED_ERRORS" || true; }
  restore_part --section=pre-data --section=data
  if [ -z "$(bad_lines)" ]; then
    # Triggers are off for the fill (session_replication_role), so nothing but the key columns is written.
    while IFS='|' read -r fk_name fk_to fk_from fk_sql; do
      [ -n "$fk_name" ] || continue
      filled=$(pg_admin -d "$SCRATCH" -c "set session_replication_role = replica" -c "$fk_sql" 2>&1) \
        || { fill_err="could not fill $fk_to for the foreign key $fk_name: $(head -1 <<<"$filled" | cut -c1-160)"; break; }
      echo "    filled $fk_to from $fk_from: $filled row(s), key column(s) only ($fk_name)"
    done <<<"$FKS"
    [ -n "$fill_err" ] || restore_part --section=post-data
  fi
  RESTORE_SECS=$(( $(date +%s) - rs ))
  errs=$(grep -c '^pg_restore: error:' "$rlog" || true)
  bad_errs=$(bad_lines)
  [ "$rc" = 0 ] || [ "$errs" != 0 ] || bad_errs="pg_restore exited with code $rc and printed no error line"
  echo "    restore took ${RESTORE_SECS}s, pg_restore exit code $rc, ${errs} error line(s)"
  [ "$errs" = 0 ] || { echo "    first errors:"; grep '^pg_restore: error:' "$rlog" | head -3 | sed 's/^/      /'; }
  rm -f "$rlog"; lap "restore"
  [ -z "$bad_errs" ] || die "pg_restore failed: $(head -1 <<<"$bad_errs" | cut -c1-200)"
  [ -z "$fill_err" ] || die "$fill_err"
else note_dry; fi

step "Read the restored row counts and compare table by table"
show "$PG_PREFIX psql -U postgres -d $SCRATCH -c \"<the same count query>\""
show "diff <counts of $DB before> <counts of $SCRATCH>; fresh drill: fail on any difference. --from-latest: fail only if the restore has no tables (a table lost since the backup is a note)"
if [ "$APPLY" = 1 ]; then
  AFTER=$(pg_owner -d "$SCRATCH" -c "$COUNT_SQL") || die "could not count rows in $SCRATCH"
  tables_before=$(grep -c . <<<"$BEFORE" || true); tables_after=$(grep -c . <<<"$AFTER" || true)
  echo "    tables: $tables_before in staging, $tables_after in the restore"
  diff_out=$(diff <(echo "$BEFORE") <(echo "$AFTER") || true)
  # A table that has rows in staging but is missing or empty in the restore. A cut-off dump is caught by the pg_restore error rule above, so
  # for --from-latest this is only a note (the table may be newer than the backup, or empty when it was taken).
  lost=$(awk -F'|' 'NR==FNR {a[$1]=$2; next} $2+0 > 0 && !(($1 in a) && a[$1]+0 > 0) {print $1 ": staging " $2 ", restore " (($1 in a) ? a[$1] : "missing")}' <(echo "$AFTER") <(echo "$BEFORE"))
  lap "compare"
  [ "$tables_after" -gt 0 ] || die "the restore has no tables"
  if [ "$FROM_LATEST" = 1 ]; then
    [ -z "$lost" ] || { echo "    note: LOST (rows in live staging, none in this backup; expected if the table is newer than the backup or was empty then):"; echo "$lost" | head -10 | sed 's/^/      /'; }
    if [ -n "$diff_out" ]; then echo "    row counts differ from live staging (expected: the backup is older):"; echo "$diff_out" | head -10 | sed 's/^/      /'; else echo "    row counts match live staging exactly"; fi
    RESULT=PASS; NOTE="restored newest backup ${DUMP##*/}; $tables_after tables; $errs allowed pg_restore error line(s)$([ -z "$lost" ] || echo "; note: $(grep -c . <<<"$lost") table(s) newer or emptier than the backup")"
  else
    if [ -n "$diff_out" ]; then echo "    MISMATCH:"; echo "$diff_out" | head -10 | sed 's/^/      /'; die "restored row counts differ from staging ($(grep -c '^[<>]' <<<"$diff_out") lines)"; fi
    echo "    every table has the same row count (same snapshot)"; RESULT=PASS; NOTE="fresh dump restored; $tables_after tables identical; $errs allowed pg_restore error line(s)"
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
