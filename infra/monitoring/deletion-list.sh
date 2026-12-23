#!/usr/bin/env bash
# The deletion list: who must not come back after a restore. DRY RUN IS THE DEFAULT.
#
#   bash infra/monitoring/deletion-list.sh sync  [--apply] [--db <name>]   database -> encrypted file (cron, every 5 min)
#   bash infra/monitoring/deletion-list.sh apply --db <name> [--apply]     encrypted file -> a database (after ANY restore)
#   bash infra/monitoring/deletion-list.sh show                            counts only
#   bash infra/monitoring/deletion-list.sh forget --after <UTC time> [--apply]
#                        only after a bug removed accounts nobody asked to delete: take those entries off
#
# The file (infra/staging/backups/deletion-list.gpg) holds, per account: the random account ID, deleted /
# asked to be / took it back, when, and "keep my Takes" yes or no. Per guest with only a plan link who deleted
# their own data: the guest, plan and join IDs, and when. Nothing else. Entries older than 45 days are
# dropped, from the file and the tables: no backup that old is ever restored.
# 'apply' deletes again every account and guest deleted since the backup, puts waiting requests back, and undoes
# the ones taken back. It is all or nothing, and fails if a deleted account or guest is still there at the end.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=backup-lib.sh
. "$HERE/backup-lib.sh"

CMD=""; APPLY=0; TARGET=""; AFTER=""
while [ $# -gt 0 ]; do
  case "$1" in
    sync|apply|show|forget) CMD=$1 ;;
    --apply) APPLY=1 ;;
    --db) TARGET=${2:-}; shift ;;
    --after) AFTER=${2:-}; shift ;;
    -h|--help) sed -n 2,15p "$0"; exit 0 ;;
    *) usage_die "unknown argument: $1 (see --help)" ;;
  esac
  shift
done
[ -n "$CMD" ] || usage_die "say sync, apply, show or forget (see --help)."
check_settings
[ -z "$TARGET" ] || [[ "$TARGET" =~ ^[a-z_][a-z0-9_]{2,40}$ ]] || usage_die "--db must be a plain database name."

trap drop_workdir EXIT

# Writes $1 (the account lines) and $3 (the guest lines) as the new encrypted list.
write_list() {
  { echo "#plansy-deletion-list v1"; echo "#synced_at $2"; cat "$1" "$3"; echo "#end $(cat "$1" "$3" | wc -l)"; } \
    | encrypt_to "$DELETION_FILE.partial.$$" || die "encryption failed."
  mv -- "$DELETION_FILE.partial.$$" "$DELETION_FILE"
}
TS="'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"'"
TABLE_SQL="select person_id || e'\\t' || state || e'\\t' || to_char(changed_at at time zone 'utc', $TS) || e'\\t' || coalesce(to_char(due_at at time zone 'utc', $TS), '\\N') || e'\\t' || case when keep_takes then 't' else 'f' end from private.deletion_list order by person_id"
GUEST_SQL="select concat_ws(e'\\t', 'guest', guest_id, plan_id, join_id, to_char(changed_at at time zone 'utc', $TS)) from private.guest_deletion_list"

if [ "$CMD" = show ]; then
  need_key; make_workdir
  [ -f "$DELETION_FILE" ] || die "there is no deletion list yet."
  read_deletion_list || die "the deletion list is damaged."
  echo "Copied from the database: $(sed -n 's/^#synced_at //p' "$WORKDIR/list")"
  awk -F'\t' '{n[$2]++} END {printf "deleted %d, asked %d, taken back %d\n", n["deleted"], n["requested"], n["cancelled"]}' "$WORKDIR/entries"
  echo "guests with only a plan link: deleted $(wc -l <"$WORKDIR/guests")"
  exit 0
fi

if [ "$CMD" = sync ]; then
  src=${TARGET:-$DB}
  if [ "$APPLY" = 0 ]; then
    echo "Dry run: would read private.deletion_list and private.guest_deletion_list from $src, merge it into ${DELETION_FILE#"$ROOT"/}, and drop entries older than $LIST_DAYS days. Nothing touched."
    exit 0
  fi
  need_key; make_workdir
  exec 9>"$BACKUP_ROOT/.deletion-list.lock"
  flock -w 60 9 || die "another copy of the deletion list is running."
  [ "$(pg_owner -d "$src" -c "select to_regclass('private.deletion_list') is not null" 2>/dev/null || true)" = t ] \
    || die "cannot read private.deletion_list in $src (database down, or the pt3a migration is not applied). The file is unchanged."
  : >"$WORKDIR/entries"; : >"$WORKDIR/guests"
  if [ -f "$DELETION_FILE" ]; then
    read_deletion_list || die "the deletion list file is damaged. Do not restore until it is mended (docs/runbooks/restore.md, 'A damaged deletion list')."
  fi
  pg_owner -d "$src" -c "$TABLE_SQL" >"$WORKDIR/from-db" || die "could not read the list from $src. The file is unchanged."
  pg_owner -d "$src" -c "$GUEST_SQL" >"$WORKDIR/guests-from-db" || die "could not read the guests' list from $src. The file is unchanged."
  cutoff=$(date -u -d "$LIST_DAYS days ago" +%Y-%m-%dT%H:%M:%S)
  # One line per account: "deleted" wins over everything; otherwise the newer line wins.
  awk -F'\t' -v cutoff="$cutoff" 'BEGIN {OFS = "\t"}
    NF == 5 {
      id = $1
      if (!(id in line)) { line[id] = $0; state[id] = $2; at[id] = $3; keep[id] = $5; next }
      if ($5 == "t" && ($2 == "deleted" && state[id] == "deleted")) keep[id] = "t"
      if (($2 == "deleted" && state[id] != "deleted") || (($2 == "deleted") == (state[id] == "deleted") && $3 > at[id])) {
        k = ($2 == "deleted" && state[id] == "deleted" && keep[id] == "t") ? "t" : $5
        line[id] = $0; state[id] = $2; at[id] = $3; keep[id] = k
      }
    }
    END { for (id in line) if (at[id] >= cutoff) { split(line[id], f, "\t"); print f[1], f[2], f[3], f[4], keep[id] } }' \
    "$WORKDIR/entries" "$WORKDIR/from-db" | sort >"$WORKDIR/merged"
  # One line per guest and join, with its first date.
  sort -t "$(printf '\t')" -k5,5 "$WORKDIR/guests" "$WORKDIR/guests-from-db" \
    | awk -F'\t' -v cutoff="$cutoff" '$1 == "guest" && NF == 5 && !seen[$2, $4]++ && $5 >= cutoff' >"$WORKDIR/guests-merged"
  write_list "$WORKDIR/merged" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$WORKDIR/guests-merged"
  pg_owner -d "$src" -c "delete from private.deletion_list where changed_at < now() - interval '$LIST_DAYS days'" \
    -c "delete from private.guest_deletion_list where changed_at < now() - interval '$LIST_DAYS days'" >/dev/null || echo "WARNING: could not drop old entries in $src." >&2
  echo "Deletion list copied: $(wc -l <"$WORKDIR/merged") account(s), $(wc -l <"$WORKDIR/guests-merged") guest(s)."
  exit 0
fi

if [ "$CMD" = forget ]; then
  # Only for a bug or a bad migration that removed accounts nobody asked to delete: the trigger listed them.
  # Guests stay on the list: only their own deletion puts them there.
  src=${TARGET:-$DB}
  [[ "$AFTER" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2})?Z$ ]] || usage_die "forget needs --after <UTC time of the damage>, like 2026-12-23T09:30Z."
  if [ "$APPLY" = 0 ]; then
    echo "Dry run: would take every 'deleted' entry from $AFTER onwards off the list and out of $src. Nothing touched."
    exit 0
  fi
  need_key; make_workdir
  exec 9>"$BACKUP_ROOT/.deletion-list.lock"
  flock -w 60 9 || die "another copy of the deletion list is running."
  read_deletion_list || die "the deletion list is damaged or missing."
  from=$(date -u -d "$AFTER" +%Y-%m-%dT%H:%M:%S)
  awk -F'\t' -v from="$from" '!($2 == "deleted" && $3 >= from)' "$WORKDIR/entries" >"$WORKDIR/kept"
  if db_exists "$src" && [ "$(pg_owner -d "$src" -c "select to_regclass('private.deletion_list') is not null")" = t ]; then
    pg_owner -d "$src" -c "delete from private.deletion_list where state = 'deleted' and changed_at >= '$AFTER'" >/dev/null || die "could not remove the entries from $src. Nothing changed in the file."
  fi
  write_list "$WORKDIR/kept" "$(sed -n 's/^#synced_at //p' "$WORKDIR/list")" "$WORKDIR/guests"
  echo "Taken off the list: $(( $(wc -l <"$WORKDIR/entries") - $(wc -l <"$WORKDIR/kept") )) entr(ies). Anyone who really was deleted after $AFTER must now be deleted again by hand."
  exit 0
fi

# apply
[ -n "$TARGET" ] || usage_die "apply needs --db <name>."
if [ "$APPLY" = 0 ]; then
  echo "Dry run: would replay ${DELETION_FILE#"$ROOT"/} on $TARGET (delete again, put requests back). Nothing touched."
  exit 0
fi
need_key; make_workdir
[ -f "$DELETION_FILE" ] || die "there is no deletion list at ${DELETION_FILE#"$ROOT"/}. A restored database must not be used without it."
read_deletion_list || die "the deletion list is damaged. A restored database must not be used without it."
{
  cat <<'SQL'
begin;
create temp table pt3a_list (person_id uuid primary key, state text not null, changed_at timestamptz not null, due_at timestamptz, keep_takes boolean not null) on commit drop;
copy pt3a_list from stdin;
SQL
  cat "$WORKDIR/entries"
  cat <<'SQL'
\.
create temp table pt3a_guests (guest_id uuid not null, plan_id uuid not null, join_id uuid not null, changed_at timestamptz not null, primary key (guest_id, join_id)) on commit drop;
copy pt3a_guests from stdin;
SQL
  cut -f2-5 "$WORKDIR/guests"
  cat <<'SQL'
\.
create temp table pt3a_done (deleted int, asked int, taken_back int, guests int) on commit drop;
do $pt3a$
declare
  r record;
  n_deleted int := 0;
  n_asked int := 0;
  n_back int := 0;
  n_guests int := 0;
begin
  if not exists (select 1 from pt3a_list) and not exists (select 1 from pt3a_guests) then
    insert into pt3a_done values (0, 0, 0, 0);
    return;
  end if;
  if to_regclass('public.users') is null then
    raise exception 'this database has no accounts table: the list cannot be applied';
  end if;

  for r in select * from pt3a_list where state = 'deleted' loop
    if exists (select 1 from public.users where id = r.person_id) then
      perform private.delete_account(r.person_id, r.keep_takes);
      n_deleted := n_deleted + 1;
    elsif to_regclass('auth.users') is not null then
      delete from auth.users where id = r.person_id;
    end if;
  end loop;

  for r in select * from pt3a_list where state = 'requested' loop
    continue when not exists (select 1 from public.users where id = r.person_id);
    n_asked := n_asked + 1;
    -- The backup may hold the request already. Write one only if the newest does not say the same.
    if not exists (select 1 from (select q.status, q.detail from public.data_requests q
                                   where q.user_id = r.person_id and q.type = 'delete' order by q.created_at desc limit 1) newest
                    where newest.status in ('received', 'in_progress')
                      and coalesce((newest.detail ->> 'keep_takes')::boolean, false) = r.keep_takes) then
      insert into public.data_requests (user_id, type, status, detail, due_date)
      values (r.person_id, 'delete', 'received', jsonb_build_object('keep_takes', r.keep_takes, 'after_restore', true),
              coalesce(r.due_at, now())::date + 1);
    end if;
    update public.api_sessions set revoked_at = now(), revoked_reason = 'account', updated_at = now()
     where user_id = r.person_id and revoked_at is null;
    if r.due_at <= now() then
      perform private.delete_account(r.person_id, r.keep_takes);
    else
      update public.users set deleted_at = least(r.due_at, now() + interval '13 days'), updated_at = now()
       where id = r.person_id and (deleted_at is null or deleted_at > r.due_at);
    end if;
  end loop;

  for r in select * from pt3a_list where state = 'cancelled' loop
    continue when not exists (select 1 from public.users where id = r.person_id and deleted_at is not null);
    update public.users set deleted_at = null, updated_at = now() where id = r.person_id;
    update public.data_requests set status = 'rejected', done_date = current_date, updated_at = now()
     where user_id = r.person_id and type = 'delete' and status in ('received', 'in_progress');
    n_back := n_back + 1;
  end loop;

  if exists (select 1 from pt3a_list l join public.users u on u.id = l.person_id where l.state = 'deleted') then
    raise exception 'a deleted account is still there';
  end if;
  if to_regclass('auth.users') is not null then
    if exists (select 1 from pt3a_list l join auth.users a on a.id = l.person_id where l.state = 'deleted') then
      raise exception 'a deleted account still has its sign-in row';
    end if;
  end if;

  -- The restored database keeps the whole list too (an older backup has no table yet: the file is enough).
  if to_regclass('private.deletion_list') is not null then
    insert into private.deletion_list as d (person_id, state, changed_at, due_at, keep_takes)
    select person_id, state, changed_at, due_at, keep_takes from pt3a_list
    on conflict (person_id) do update
      set state = excluded.state, changed_at = excluded.changed_at, due_at = excluded.due_at, keep_takes = excluded.keep_takes;
  end if;

  -- Guests with only a plan link. Only the very person who deleted their data (join_id): somebody else who
  -- had joined with the same name, and was let go by the organiser, never asked for this.
  if to_regclass('private.guest_deletion_list') is not null then
    insert into private.guest_deletion_list (guest_id, plan_id, join_id, changed_at)
    select guest_id, plan_id, join_id, changed_at from pt3a_guests on conflict (guest_id, join_id) do nothing;
  end if;
  if to_regclass('public.plan_guests') is not null then
    for r in select l.guest_id, l.plan_id from pt3a_guests l
               join public.plan_guests g on g.id = l.guest_id and g.plan_id = l.plan_id and md5(g.token_hash)::uuid = l.join_id loop
      if to_regprocedure('private.delete_guest(uuid, uuid)') is null then
        raise exception 'a guest who deleted their data is in this database, and it has no private.delete_guest to delete them again';
      end if;
      perform private.delete_guest(r.plan_id, r.guest_id);
      n_guests := n_guests + 1;
    end loop;
    if exists (select 1 from pt3a_guests l join public.plan_guests g on g.id = l.guest_id and md5(g.token_hash)::uuid = l.join_id) then
      raise exception 'a guest who deleted their data is still there';
    end if;
  end if;
  insert into pt3a_done values (n_deleted, n_asked, n_back, n_guests);
end $pt3a$;
select 'Deletion list applied: ' || deleted || ' account(s) deleted again, ' || asked || ' waiting request(s) put back, ' || taken_back || ' taken back, ' || guests || ' guest(s) deleted again.' from pt3a_done;
commit;
SQL
} | pg_owner -d "$TARGET" || die "the deletion list could not be applied to $TARGET. Do not use that database."
