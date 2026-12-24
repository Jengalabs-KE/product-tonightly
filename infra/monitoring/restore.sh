#!/usr/bin/env bash
# Restores a nightly backup into an EMPTY database. DRY RUN IS THE DEFAULT.
#
#   bash infra/monitoring/restore.sh --into <database> [--from <file>] [--photos restore|skip] [--apply]
#                                    [--confirm-deletions <n>]
#
#   --into     the database to fill. It must not exist (it is created) or hold nothing at all. Anything else is refused.
#   --from     the backup (default: the newest in infra/staging/backups/nightly).
#   --photos   restore (default): put the files back into the photo store, which must be empty.
#              skip: leave the photo store alone (it was not damaged).
#   --confirm-deletions  needed only if replaying the deletion list would delete an unusual share of the accounts:
#              give the number the script prints, after you have checked it is right.
#
# What it does: checks the backup in full -> refreshes the deletion list from the running database if it can ->
# restores into <database>_restoring -> compares every table's row count, and the rights, with the backup's own -> puts the
# contact key back -> deletes again everyone on the deletion list -> puts the photos back, without theirs -> only then
# names it <database>. So <database> is either whole or not there (or, if you made it yourself, still empty; an empty one
# is dropped at the last step). If a step fails it says RESTORE FAILED, exits non-zero and drops <database>_restoring. It
# never touches a database that holds anything: keeping the damaged one under another name is your step.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=backup-lib.sh
. "$HERE/backup-lib.sh"

INTO=""; FROM=""; PHOTOS=restore; APPLY=0; CONFIRM=""
while [ $# -gt 0 ]; do
  case "$1" in
    --into) INTO=${2:-}; shift ;;
    --from) FROM=${2:-}; shift ;;
    --photos) PHOTOS=${2:-}; shift ;;
    --confirm-deletions) CONFIRM=${2:-}; shift ;;
    --apply) APPLY=1 ;;
    -h|--help) sed -n 2,20p "$0"; exit 0 ;;
    *) usage_die "unknown argument: $1 (see --help)" ;;
  esac
  shift
done
check_settings
[[ "$INTO" =~ ^[a-z_][a-z0-9_]{2,40}$ ]] || usage_die "--into needs a plain database name."
case "$INTO" in postgres|template*|_supabase) usage_die "--into may never be $INTO." ;; esac
BUILD="${INTO}_restoring"   # the restore is built here and takes the name --into only when whole
case "$PHOTOS" in restore|skip) ;; *) usage_die "--photos must be restore or skip." ;; esac
[ -n "$FROM" ] || FROM=$(newest_backup)

name=${FROM##*/}
echo "Plansy restore   Mode: $([ "$APPLY" = 1 ] && echo APPLY || echo 'DRY RUN')   Into: $INTO   Photos: $PHOTOS   Backup: ${name:-none found}"
if [ "$APPLY" = 0 ]; then
  cat <<TXT
[1] Check the backup in full (checksum, decrypts, every part, the dump reads to the end)
[2] Refuse a backup $LIST_DAYS days old or more; refresh the deletion list from $DB; refuse without a good list
[3] Refuse if $INTO holds anything at all$([ "$PHOTOS" = restore ] && echo "; refuse if the photo store holds any file")
[4] Create and prepare $BUILD, restore tables and rows, account ids, then indexes and constraints, then the rights a dump of our schemas leaves out
[5] Compare every table's row count, and the rights, with the backup's own
[6] Put the database's secrets back (the contact key)
[7] Delete again everyone on the deletion list
[8] $([ "$PHOTOS" = restore ] && echo "Put the photos back, without those of deleted people" || echo "Leave the photo store alone")
[9] All whole: rename $BUILD to $INTO
Dry run finished: 9 steps listed, nothing touched. Add --apply to run them.
TXT
  exit 0
fi

[ -n "$FROM" ] && [ -f "$FROM" ] || die "no backup found (${NIGHTLY#"$ROOT"/}); give one with --from."
need_key
CREATED=0; WHOLE=0; DONE=0
cleanup() {
  local rc=$?
  if [ "$DONE" = 0 ]; then
    echo >&2
    echo "######## RESTORE FAILED ########" >&2
    if [ "$WHOLE" = 1 ]; then
      echo "    Every step passed, but $BUILD could not be given the name $INTO. $BUILD is whole and is kept." >&2
      echo "    If a database $INTO is there, look at it first: drop it only if it is empty. Close what is connected to $BUILD," >&2
      echo "    then, as $ADMIN_USER: alter database $BUILD rename to $INTO" >&2
    else
      echo "    Nothing was put under the name $INTO." >&2
      if [ "$CREATED" = 1 ]; then
        pg_admin -d postgres -c "drop database if exists $BUILD with (force)" >/dev/null 2>&1 \
          && echo "    $BUILD, which this run created, was dropped: nothing half-restored is left." >&2 \
          || echo "    WARNING: drop $BUILD by hand: it is half restored and may hold deleted people." >&2
      fi
    fi
    [ "$rc" != 0 ] || rc=1
  fi
  drop_workdir
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
make_workdir
B="$WORKDIR/backup"; mkdir "$B"

echo "[1] Check the backup"
check_backup "$FROM" "$B" || die "this backup is damaged: take an older one (bash infra/monitoring/verify-backup.sh --all)."
made=$(manifest "$B" created_at); made_s=$(date -u -d "$made" +%s) || die "the backup has no date."
has_photos=$(manifest "$B" photos)
echo "    whole. Taken $made, $(wc -l <"$B/counts.tsv") tables, $(manifest "$B" photo_files) photo file(s)."

echo "[2] The deletion list"
[ $(( $(date +%s) - made_s )) -lt $(( LIST_DAYS * 86400 )) ] || die "this backup is $LIST_DAYS days old or more: the deletion list no longer reaches back that far, so it could bring deleted people back."
if [ "$(pg_owner -d "$DB" -c "select to_regclass('private.deletion_list') is not null" 2>/dev/null || true)" = t ]; then
  bash "$HERE/deletion-list.sh" sync --apply || die "the deletion list could not be refreshed from $DB."
else echo "    $DB cannot be read: using the list as last copied."; fi
[ -f "$DELETION_FILE" ] || die "there is no deletion list (${DELETION_FILE#"$ROOT"/}). Restoring without it could bring deleted people back."
read_deletion_list || die "the deletion list is damaged."
synced=$(sed -n 's/^#synced_at //p' "$WORKDIR/list")
[ "$(date -u -d "$synced" +%s)" -ge "$made_s" ] || die "the deletion list (copied $synced) is older than this backup ($made)."
echo "    copied from the database $synced. Anyone deleted after that moment is not on it."

echo "[3] Check the target is empty"
# Everything of ours or anyone's outside Supabase's own schemas, and any row of a person, file or secret inside them.
EMPTY_SQL="with mine as (
    select oid, nspname from pg_namespace where nspname !~ '^pg_' and nspname not in ('information_schema', 'auth', 'realtime', 'storage', 'vault', 'extensions'))
  select 'table or view ' || n.nspname || '.' || c.relname from pg_class c join mine n on n.oid = c.relnamespace
   where c.relkind in ('r', 'p', 'v', 'm', 'f', 'S') and not exists (select 1 from pg_depend d where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e')
  union all select 'function ' || n.nspname || '.' || p.proname from pg_proc p join mine n on n.oid = p.pronamespace
   where not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  union all select 'type ' || n.nspname || '.' || t.typname from pg_type t join mine n on n.oid = t.typnamespace
   where t.typtype in ('e', 'd', 'r') and not exists (select 1 from pg_depend d where d.classid = 'pg_type'::regclass and d.objid = t.oid and d.deptype = 'e')
  union all select 'rows in ' || v.t from (values ('auth.users'), ('auth.identities'), ('storage.objects'), ('vault.secrets')) v(t)
   where case when to_regclass(v.t) is null then false
              else (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %s', v.t), false, true, '')))[1]::text <> '0' end
  limit 5"
if db_exists "$INTO"; then
  found=$(pg_admin -d "$INTO" -c "$EMPTY_SQL") || die "could not look inside $INTO."
  [ -z "$found" ] || die "$INTO is not empty; a restore only goes into an empty database. It holds, among others: $(tr '\n' ';' <<<"$found")"
  echo "    $INTO exists and is empty."
  exists=1
else echo "    $INTO does not exist yet."; exists=0; fi
! db_exists "$BUILD" || die "$BUILD already exists: another restore is running, or one was killed. It may be half restored and hold deleted people. When no restore is running, drop it (as $ADMIN_USER: drop database $BUILD with (force)) and run again."
if [ "$PHOTOS" = restore ] && [ "$has_photos" = on ]; then
  [ -n "$STORAGE_API" ] && [ -n "$STORAGE_KEY" ] || die "the backup holds photos: set BACKUP_STORAGE_URL and BACKUP_STORAGE_KEY, or pass --photos skip."
  export STORAGE_API STORAGE_KEY
  held=$(python3 -I "$HERE/photos.py" count) || die "the photo store cannot be read."
  [ "$held" = 0 ] || die "the photo store holds $held file(s); a restore only goes into an empty one. Pass --photos skip if the store is fine."
  echo "    the photo store is empty."
fi

echo "[4] Restore"
# Noted before it is made, so a run that is stopped while it is being made still drops it.
CREATED=1
pg_admin -d postgres -c "create database $BUILD owner postgres" >/dev/null || { CREATED=0; die "could not create $BUILD."; }
prepare_database "$BUILD" || die "could not prepare $BUILD."
rlog="$WORKDIR/restore.log"; : >"$rlog"; rc=0
part() { $PG_PREFIX pg_restore -U postgres --no-owner "$@" -d "$(restore_conn "$BUILD")" <"$B/db.dump" 2>>"$rlog" || rc=$?; }
bad_lines() { grep '^pg_restore: error:' "$rlog" | grep -Eiv "$ALLOWED_ERRORS" || true; }
check_part() { local b; b=$(bad_lines); [ -z "$b" ] || die "pg_restore failed: $(head -1 <<<"$b" | cut -c1-200)"; [ "$rc" = 0 ] || grep -q '^pg_restore: error:' "$rlog" || die "pg_restore exited with code $rc and printed no error line."; }
part --section=pre-data --section=data; check_part
while IFS='|' read -r fk_name fk_to fk_from fk_sql; do
  [ -n "$fk_name" ] || continue
  filled=$(pg_admin -d "$BUILD" -c "set session_replication_role = replica" -c "$fk_sql" 2>&1) || die "could not fill $fk_to for the foreign key $fk_name: $(head -1 <<<"$filled" | cut -c1-160)"
  echo "    filled $fk_to from $fk_from: $filled row(s), key column(s) only"
done <"$B/fk.tsv"
part --section=post-data; check_part
# Three rights our migrations set outside our own schemas: pg_dump leaves them out, and deploy.sh never runs those
# migrations again. Each is put back if the source had it. When a later migration adds another, step 5 stops here with
# its line: add it below.
put_back() { # put_back <how the backup's line for it starts> <statement>
  awk -v want="$1" 'index($0, want) == 1 {found = 1} END {exit !found}' "$B/rights.tsv" || return 0
  pg_owner -d "$BUILD" -c "$2" >/dev/null || die "could not put back a right: $1"
}
put_back 'default privileges|postgres|(every schema)|f|postgres=EXECUTE' \
  "alter default privileges for role postgres revoke execute on functions from public"                                   # b08_01
put_back 'schema|extensions|tonightly_discovery|USAGE' "grant usage on schema extensions to tonightly_discovery"        # b26_01
put_back 'policy|realtime|messages|plan_topic_members_listen|' \
  "create policy plan_topic_members_listen on realtime.messages for select to authenticated using (extension = 'broadcast' and private.plan_topic_member(realtime.topic()))"   # b09_01
echo "    restored."

echo "[5] Compare row counts and rights"
pg_owner -d "$BUILD" -c "$COUNT_SQL" >"$WORKDIR/after" || die "could not count rows in $BUILD."
if ! diff <(sort "$B/counts.tsv") <(sort "$WORKDIR/after") >"$WORKDIR/diff"; then
  head -10 "$WORKDIR/diff" | sed 's/^/      /'; die "row counts differ from the backup's own."
fi
echo "    every table ($(wc -l <"$WORKDIR/after")) has the same row count as in the backup."
pg_owner -d "$BUILD" -c "set search_path = ''" -c "$RIGHTS_SQL" >"$WORKDIR/rights" || die "could not read the rights in $BUILD."
if ! diff <(sort "$B/rights.tsv") <(sort "$WORKDIR/rights") >"$WORKDIR/diff"; then
  grep '^[<>]' "$WORKDIR/diff" | head -10 | sed 's/^</      only in the backup:  /; s/^>/      only in the restore: /' | cut -c1-300
  die "the rights differ from the backup's own (docs/runbooks/restore.md, 'The rights differ')."
fi
echo "    default privileges, schema rights and row policies ($(wc -l <"$WORKDIR/rights") lines) are the same as in the backup."

echo "[6] Secrets"
n=0
while IFS='|' read -r s_name s_value s_desc; do
  [ -n "$s_name" ] || continue
  # Base64 only inside the quotes, and on standard input: no secret is on a command line.
  [[ "$s_name$s_value$s_desc" =~ ^[A-Za-z0-9+/=]*$ ]] || die "a secret in the backup is malformed."
  printf "select vault.create_secret(convert_from(decode('%s','base64'),'utf8'), convert_from(decode('%s','base64'),'utf8'), convert_from(decode('%s','base64'),'utf8'));\n" "$s_value" "$s_name" "$s_desc" \
    | pg_owner -d "$BUILD" >/dev/null || die "could not put a secret back."
  n=$((n + 1))
done <"$B/secrets.tsv"
echo "    $n put back."

echo "[7] Apply the deletion list"
if [ -s "$WORKDIR/entries" ]; then
  # A bug that removed account rows would have put them on the list. Say the number before doing it again.
  ids=$(awk -F'\t' -v now="$(date -u +%Y-%m-%dT%H:%M:%S)" '$2 == "deleted" || ($2 == "requested" && $4 <= now) {print $1}' "$WORKDIR/entries")
  if [ -n "$ids" ]; then
    in_list=$(printf "'%s'," $ids); in_list=${in_list%,}
    going=$(pg_owner -d "$BUILD" -c "select count(*) from public.users where id in ($in_list)") || die "could not count accounts."
    total=$(pg_owner -d "$BUILD" -c "select count(*) from public.users") || die "could not count accounts."
    if [ "$going" -gt 5 ] && [ $((going * 4)) -gt "$total" ] && [ "$CONFIRM" != "$going" ]; then
      die "the list would delete $going of $total accounts. Check why. If people really asked, run again with --confirm-deletions $going. If a bug removed the accounts, see 'deletion-list.sh forget' in docs/runbooks/restore.md."
    fi
  fi
fi
bash "$HERE/deletion-list.sh" apply --db "$BUILD" --apply || die "the deletion list could not be applied."

echo "[8] Photos"
if [ "$PHOTOS" = restore ] && [ "$has_photos" = on ]; then
  awk -F'\t' '$2 == "deleted" {print $1}' "$WORKDIR/entries" >"$WORKDIR/deleted"
  if [ "$(pg_owner -d "$BUILD" -c "select to_regclass('public.storage_deletions') is not null")" = t ]; then
    pg_owner -d "$BUILD" -c "select path || '|' || case when is_folder then 't' else 'f' end from public.storage_deletions where done_at is null" >"$WORKDIR/pending" || die "could not read the file deletion queue."
  else : >"$WORKDIR/pending"; fi
  REF_COLS="('users','photo_path'),('take_media','storage_path'),('take_media','move_from'),('take_media','place_copy_path'),('take_drafts','audio_path'),('place_photos','storage_path'),('event_submissions','poster_path'),('plan_album_photos','path')"
  refsql=$(pg_owner -d "$BUILD" -c "select string_agg(format('select %I as p from public.%I where %I is not null', c, t, c), ' union ') from (values $REF_COLS) v(t, c) where exists (select 1 from information_schema.columns k where k.table_schema = 'public' and k.table_name = v.t and k.column_name = v.c)")
  if [ -n "$refsql" ]; then pg_owner -d "$BUILD" -c "$refsql" >"$WORKDIR/referenced" || die "could not read the file paths."; else : >"$WORKDIR/referenced"; fi
  python3 -I "$HERE/photos.py" import "$B/photos" "$WORKDIR/pending" "$WORKDIR/referenced" "$WORKDIR/deleted" || die "the photos could not be put back."
elif [ "$has_photos" = on ]; then echo "    skipped: the store is left as it is. The API's worker removes deleted people's files from it."
else echo "    the backup holds none: photos were not switched on when it was taken."; fi

WHOLE=1

echo "[9] Name it $INTO"
if [ "$exists" = 1 ]; then
  found=$(pg_admin -d "$INTO" -c "$EMPTY_SQL") || die "could not look inside $INTO."
  [ -z "$found" ] || die "$INTO is no longer empty: something wrote to it during the restore."
  # Without force: a database somebody is connected to is not taken from under them.
  pg_admin -d postgres -c "drop database $INTO" >/dev/null || die "could not drop the empty $INTO."
fi
named=0
for _ in 1 2 3 4 5; do
  pg_admin -d postgres -c "select pg_terminate_backend(pid) from pg_stat_activity where datname = '$BUILD' and pid <> pg_backend_pid()" >/dev/null || true
  if pg_admin -d postgres -c "alter database $BUILD rename to $INTO" >/dev/null; then named=1; break; fi
  sleep 1
done
[ "$named" = 1 ] || die "could not rename $BUILD to $INTO."
DONE=1
echo "    done."
echo
echo "Restored into $INTO. It is not in use yet: docs/runbooks/restore.md, 'Put the restored database in use'."
