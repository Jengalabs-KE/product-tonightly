#!/usr/bin/env bash
# Backup and restore, end to end, with made-up people, on the local Supabase database container.
#
#   bash infra/monitoring/test-backup.sh
#
# It creates its own databases (all named <prefix>_..., default prefix tonightly_pt3a) from every migration,
# runs a made-up photo store on two local ports (5180-5189), and drops and stops only what it started.
# It never reads or writes the staging database or the local 'postgres' data (it copies the structure of
# Supabase's own schemas from it, as the drill does). Exit 1 if any check fails.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
CT=${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}
PREFIX=${TEST_BACKUP_PREFIX:-tonightly_pt3a}
[[ "$PREFIX" =~ ^tonightly_[a-z0-9_]{2,20}$ ]] || { echo "STOP: TEST_BACKUP_PREFIX must start with tonightly_" >&2; exit 2; }
SRC=${PREFIX}_src
docker inspect "$CT" >/dev/null 2>&1 || { echo "SKIP: no container $CT"; exit 0; }

T=$(mktemp -d); PASS=0; FAIL=0; SKIPPED=0; SERVERS=()
pass() { PASS=$((PASS + 1)); printf '  ok    %s\n' "$1"; }
fail() { FAIL=$((FAIL + 1)); printf '  FAIL  %s\n' "$1"; [ -z "${2:-}" ] || printf '%s\n' "$2" | tail -8 | sed 's/^/        /'; }
skip() { SKIPPED=$((SKIPPED + 1)); printf '  SKIP  %s\n' "$1"; }
check() { local name=$1; shift; if "$@"; then pass "$name"; else fail "$name" "${out:-}"; fi; }
has() { grep -Fq -- "$2" <<<"$1"; }

admin() { docker exec -i "$CT" psql -X -q -tA -v ON_ERROR_STOP=1 -U supabase_admin "$@"; }
q() { local db=$1; shift; docker exec -i "$CT" psql -X -q -tA -v ON_ERROR_STOP=1 -U postgres -d "$db" "$@"; }
dbs() { admin -d postgres -c "select datname from pg_database where datname like '${PREFIX//_/\\_}\_%' order by 1"; }
drop_dbs() { local d; for d in $(dbs); do admin -d postgres -c "drop database if exists $d with (force)" >/dev/null 2>&1; done; }
cleanup() {
  local p; for p in "${SERVERS[@]}"; do kill "$p" 2>/dev/null || true; done
  drop_dbs
  rm -rf -- "${T:?}"
}
trap cleanup EXIT
[ -z "$(dbs)" ] || { echo "STOP: databases named ${PREFIX}_* already exist. Look at them first." >&2; trap - EXIT; rm -rf -- "${T:?}"; exit 2; }

export MONITORING_ENV_FILE=/nonexistent
export STAGING_DB=$SRC STAGING_BACKUPS="$T/backups" BACKUP_KEY_FILE="$T/backup.key"
export BACKUP_STORAGE_KEY=test-service-key
BK="$T/backups"; N="$BK/nightly"
( umask 077; openssl rand -base64 48 | tr -d '\n' >"$BACKUP_KEY_FILE"; echo >>"$BACKUP_KEY_FILE" )

free_port() { local p; for p in 5182 5183 5184 5185 5186 5189; do ss -ltn | grep -q "127.0.0.1:$p " || [ "$p" = "${1:-}" ] || { echo "$p"; return; }; done; return 1; }
start_store() { python3 -I "$HERE/fixtures/fake-storage.py" "$1" >"$T/store-$1.log" 2>&1 & SERVERS+=($!); sleep 1; }
P1=$(free_port) && P2=$(free_port "$P1") || { echo "STOP: no free port in 5180-5189" >&2; exit 2; }
start_store "$P1"; start_store "$P2"
STORE="http://127.0.0.1:$P1"; EMPTY_STORE="http://127.0.0.1:$P2"
export BACKUP_STORAGE_URL="$STORE"

api() { curl -sS -H 'authorization: Bearer test-service-key' "$@"; }
put() { api -X POST -H 'content-type: image/jpeg' --data-binary "$3" "$1/object/$2" >/dev/null; }
get_code() { api -o /dev/null -w '%{http_code}' "$1/object/$2"; }

id() { printf '00000000-0000-4000-8000-0000000000%s' "$1"; }
ALICE=$(id a1); BOB=$(id b0); CAROL=$(id c0); DAVE=$(id d0); ERIN=$(id e0)

echo "Set up: $SRC from every migration, five made-up people, their photos"
TEST_DB_NAME=$SRC bash "$ROOT/apps/api/scripts/test-db.sh" >"$T/tdb.out" 2>&1 || { fail "could not build $SRC" "$(cat "$T/tdb.out")"; exit 1; }
{
  for p in "alice:$ALICE:1" "bob:$BOB:2" "carol:$CAROL:3" "dave:$DAVE:4" "erin:$ERIN:5"; do
    IFS=: read -r name uid n <<<"$p"
    echo "select private.create_auth_anchor('$uid');"
    echo "insert into public.users (id, handle, first_name, city_id) select '$uid', 'made_up_$name', 'Made Up', id from public.cities where slug = 'nairobi';"
    echo "select private.set_user_phone('$uid', '+25400000000$n');"
    echo "update public.users set photo_path = '$uid/face.jpg' where id = '$uid';"
  done
  echo "insert into public.places (id, name, category, location, listing_status, source_ids) values ('$(id f1)', 'Made Up Cafe', 'food', extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography, 'live', '{}');"
  for p in "$BOB:11" "$DAVE:14" "$ALICE:12"; do
    IFS=: read -r uid n <<<"$p"
    echo "insert into public.takes (id, place_id, author_id, overall, body) values ('$(id "$n")', '$(id f1)', '$uid', 4, 'made-up take');"
    echo "insert into public.take_media (take_id, storage_path) values ('$(id "$n")', '$uid/plate.jpg');"
  done
  # Erin asked to be deleted before the backup.
  echo "update public.users set deleted_at = now() + interval '12 days' where id = '$ERIN';"
  echo "insert into public.data_requests (user_id, type, detail) values ('$ERIN', 'delete', '{\"keep_takes\": false}');"
} | q "$SRC" >/dev/null 2>"$T/seed.err" || { fail "could not seed $SRC" "$(cat "$T/seed.err")"; exit 1; }
# Guests with only a plan link. Guest deletion (private.delete_guest) is a later part of the app: on a tree
# without it only the list's own rules can be tried, and the cases say SKIP.
GUESTS=$(q "$SRC" -c "select to_regprocedure('private.delete_guest(uuid,uuid)') is not null")
PLAN=$(id e1); PITCH=$(id e2)
ZURI=$(id 31); BARAKA=$(id 32); FREED=$(id 33); REMOVED=$(id 34); TWICE=$(id 35); STAYS=$(id 36); EARLIER=$(id 37)
tok() { printf %s "$1" | sha256sum | cut -d' ' -f1; }
{
  echo "insert into public.plans (id, organiser_id, title, status, plan_date) values ('$PLAN', '$ALICE', 'Made-up Friday', 'voting', current_date + 3);"
  echo "insert into public.pitches (id, plan_id, place_id, pitched_by) values ('$PITCH', '$PLAN', '$(id f1)', '$ALICE');"
  for g in "$ZURI:light:Zuri" "$BARAKA:named:Baraka" "$FREED:named:Freed" "$REMOVED:light:Removed" "$TWICE:named:Twice" "$STAYS:light:Stays" "$EARLIER:named:Earlier"; do
    IFS=: read -r gid kind name <<<"$g"
    echo "insert into public.plan_guests (id, plan_id, kind, first_name, token_hash, they_know, state) values ('$gid', '$PLAN', '$kind', '$name', '$(tok "$name")', $([ "$kind" = named ] && echo true || echo false), 'in');"
    echo "insert into public.votes (pitch_id, plan_id, guest_id, value) values ('$PITCH', '$PLAN', '$gid', 'in');"
    echo "insert into public.plan_guest_limits (guest_id, plan_id, allergies) values ('$gid', '$PLAN', array['made-up nuts']);"
  done
  echo "insert into public.plan_album_photos (plan_id, guest_id, path, content_type, bytes, consent_at) values ('$PLAN', '$ZURI', '$PLAN/$(id 41).jpg', 'image/jpeg', 9, now()), ('$PLAN', '$STAYS', '$PLAN/$(id 42).jpg', 'image/jpeg', 9, now());"
  # Deleted, and the name taken by the next person, both before the backup.
  [ "$GUESTS" != t ] || echo "select private.delete_guest('$PLAN', '$EARLIER'); update public.plan_guests set token_hash = '$(tok next-earlier)' where id = '$EARLIER'; insert into public.votes (pitch_id, plan_id, guest_id, value) values ('$PITCH', '$PLAN', '$EARLIER', 'pass');"
} | q "$SRC" >/dev/null 2>"$T/seed.err" || { fail "could not seed the guests" "$(cat "$T/seed.err")"; exit 1; }
api -X POST -H 'content-type: application/json' -d '{"id":"plan-albums","name":"plan-albums","public":false}' "$STORE/bucket" >/dev/null
put "$STORE" "plan-albums/$PLAN/$(id 41).jpg" "photo-of-zuri"; put "$STORE" "plan-albums/$PLAN/$(id 42).jpg" "photo-of-stays"
api -X POST -H 'content-type: application/json' -d '{"id":"avatars","name":"avatars","public":false}' "$STORE/bucket" >/dev/null
api -X POST -H 'content-type: application/json' -d '{"id":"takes","name":"takes","public":false}' "$STORE/bucket" >/dev/null
api -X POST -H 'content-type: application/json' -d '{"id":"voice-notes","name":"voice-notes","public":false}' "$STORE/bucket" >/dev/null
for u in $ALICE $BOB $CAROL $DAVE $ERIN; do put "$STORE" "avatars/$u/face.jpg" "face-of-$u"; done
for u in $ALICE $BOB $DAVE; do put "$STORE" "takes/$u/plate.jpg" "plate-of-$u"; done
put "$STORE" "voice-notes/$BOB/unsent.m4a" "voice-of-bob"

echo "The backup"
out=$(bash "$HERE/nightly-backup.sh" 2>&1); rc=$?
check "dry run touches nothing" test "$rc" = 0 -a ! -e "$BK"
out=$(bash "$HERE/nightly-backup.sh" --apply 2>&1); rc=$?
check "backup runs (exit $rc)" test "$rc" = 0
B1=$(ls "$N"/*.backup.gpg 2>/dev/null | head -1)
[[ "${B1##*/}" =~ ^plansy-$SRC-[0-9]{8}T[0-9]{6}Z\.backup\.gpg$ ]] && [ -f "$B1.sha256" ] && pass "backup is dated, with its checksum beside it" || fail "backup name" "$out"
! grep -aq -e PGDMP -e made_up -e face-of "$B1" && [ "$(stat -c %a "$B1")" = 600 ] && pass "backup is encrypted (no readable names, photos or dump header) and owner-only" || fail "backup is readable"
check "no plain work folder is left behind" test -z "$(find "$BK" -maxdepth 1 -name '.work-*')"
out=$(bash "$HERE/verify-backup.sh" 2>&1); rc=$?
check "verify: the new backup is whole" test "$rc" = 0
has "$out" "11 photo file(s)" && pass "it holds all 11 files of the photo store" || fail "photo count" "$out"
COUNT="select table_schema || '.' || table_name || '|' || (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text from information_schema.tables where table_type = 'BASE TABLE' and table_schema in ('public','private','pseudo','ranking','wh_export','staging_ops') order by 1"
q "$SRC" -c "$COUNT" >"$T/counts.at-backup"
export PHONE_ALICE; PHONE_ALICE=$(q "$SRC" -c "select private.decrypt_contact(phone_enc) from public.users where id = '$ALICE'")

echo "A restore straight after the backup: equal counts"
out=$(bash "$HERE/restore.sh" --into "${PREFIX}_r0" 2>&1); rc=$?
check "restore dry run creates nothing" test "$rc" = 0 -a "$(dbs | grep -c r0)" = 0
out=$(BACKUP_STORAGE_URL=$EMPTY_STORE bash "$HERE/restore.sh" --into "${PREFIX}_r0" --photos skip --apply 2>&1); rc=$?
check "restore runs (exit $rc)" test "$rc" = 0
q "${PREFIX}_r0" -c "$COUNT" >"$T/counts.restored"
# The only rows a restore itself adds: the deletion list's own entries.
grep -v '^private.deletion_list|' "$T/counts.at-backup" >"$T/a"; grep -v '^private.deletion_list|' "$T/counts.restored" >"$T/b"
out=$(diff "$T/a" "$T/b"); check "every table has the same count as the source ($(wc -l <"$T/a") tables)" test -z "$out"
check "the contact key came back: a sealed phone number reads the same" test "$(q "${PREFIX}_r0" -c "select private.decrypt_contact(phone_enc) from public.users where id = '$ALICE'")" = "$PHONE_ALICE" -a -n "$PHONE_ALICE"

echo "The restored database has the source's rights"
rights() { # rights <db>: what each of the three rights allows, asked of the database itself. The made-up function is rolled back.
  q "$1" -c "begin" -c "create function public.made_up_later() returns int language sql as 'select 1'" \
    -c "select 'anon may run a new function: ' || has_function_privilege('anon', 'public.made_up_later()', 'EXECUTE')" -c "rollback" \
    -c "select 'realtime policy: ' || count(*) from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'plan_topic_members_listen'" \
    -c "set role tonightly_discovery" -c "select 'discovery may use PostGIS: ' || (extensions.st_x(extensions.st_makepoint(1, 2)) = 1)" 2>&1
}
want=$'anon may run a new function: false\nrealtime policy: 1\ndiscovery may use PostGIS: true'
out=$(rights "$SRC"); check "the source: a new function is closed to anon, the events writer can use PostGIS, the realtime policy is there" test "$out" = "$want"
out=$(rights "${PREFIX}_r0"); check "the restored database: the same three" test "$out" = "$want"
# A right this restore does not know how to put back, as a later migration could add.
admin -d "$SRC" -c "grant usage on schema realtime to tonightly_discovery" >/dev/null
cp -a "$N" "$T/nightly.keep"; sleep 1
out=$(bash "$HERE/nightly-backup.sh" --apply 2>&1) || fail "backup with an extra right" "$out"
out=$(bash "$HERE/restore.sh" --into "${PREFIX}_rt" --photos skip --apply 2>&1); rc=$?
check "a right that is missing after the restore fails it, and leaves no database" test "$rc" = 1 -a "$(dbs | grep -c _rt)" = 0
has "$out" "only in the backup:   schema|realtime|tonightly_discovery|USAGE" && pass "  and names the right" || fail "rights difference text" "$out"
admin -d "$SRC" -c "revoke usage on schema realtime from tonightly_discovery" >/dev/null
rm -rf -- "${N:?}"; mv "$T/nightly.keep" "$N"

echo "After the backup: Bob deleted, Dave deleted keeping his Takes, Carol asks, Erin takes it back"
{
  echo "insert into public.data_requests (user_id, type, detail) values ('$DAVE', 'delete', '{\"keep_takes\": true}');"
  echo "select private.delete_account('$BOB', false);"
  echo "select private.delete_account('$DAVE', true);"
  echo "begin; update public.users set deleted_at = now() + interval '12 days' where id = '$CAROL'; insert into public.data_requests (user_id, type, detail) values ('$CAROL', 'delete', '{\"keep_takes\": false}'); commit;"
  echo "update public.users set deleted_at = null where id = '$ERIN';"
  if [ "$GUESTS" = t ]; then
    # Zuri and Baraka delete their own data. The organiser frees one name and removes one guest (as guests-admin.ts does).
    # "Twice": the organiser frees the name, somebody else takes it, and THEY delete their data.
    echo "select private.delete_guest('$PLAN', '$ZURI'); select private.delete_guest('$PLAN', '$BARAKA');"
    echo "delete from public.votes where guest_id in ('$FREED', '$TWICE'); update public.plan_guests set token_hash = null, joined_via = 'added_by_organiser' where id in ('$FREED', '$TWICE');"
    echo "delete from public.plan_guests where id = '$REMOVED';"
    echo "update public.plan_guests set token_hash = '$(tok next-twice)' where id = '$TWICE'; select private.delete_guest('$PLAN', '$TWICE');"
  fi
} | q "$SRC" >/dev/null 2>"$T/del.err" || fail "could not delete the made-up people" "$(cat "$T/del.err")"
out=$(bash "$HERE/deletion-list.sh" sync --apply 2>&1); rc=$?
check "the deletion list is copied out (exit $rc)" test "$rc" = 0
out=$(bash "$HERE/deletion-list.sh" show 2>&1)
has "$out" "deleted 2, asked 1, taken back 1" && pass "it lists 2 deleted, 1 asked, 1 taken back" || fail "deletion list contents" "$out"
if [ "$GUESTS" = t ]; then
  has "$out" "guests with only a plan link: deleted 4" && pass "and the 4 guests who deleted their own data, not the 2 the organiser let go or removed" || fail "guests on the list" "$out"
fi
check "the guests' list holds three IDs and a date" test "$(q "$SRC" -c "select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema = 'private' and table_name = 'guest_deletion_list'")" = "guest_id,plan_id,join_id,changed_at"
check "the deletion list is encrypted" test "$(grep -ac "$BOB" "$BK/deletion-list.gpg")" = 0
check "the list's table holds only the ID, state, dates and the Takes choice" test "$(q "$SRC" -c "select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema = 'private' and table_name = 'deletion_list'")" = "person_id,state,changed_at,due_at,keep_takes"

echo "A restore into anything that is not empty is refused"
out=$(bash "$HERE/restore.sh" --into "$SRC" --apply 2>&1); rc=$?
check "the running database is refused" test "$rc" = 1; has "$out" "is not empty" && pass "  and says why" || fail "refusal text" "$out"
admin -d postgres -c "create database ${PREFIX}_one owner postgres" >/dev/null; q "${PREFIX}_one" -c "create table public.one(i int)" >/dev/null
out=$(bash "$HERE/restore.sh" --into "${PREFIX}_one" --apply 2>&1); rc=$?
check "a database with one empty table is refused" test "$rc" = 1 -a "$(q "${PREFIX}_one" -c "select count(*) from pg_tables where schemaname = 'public'")" = 1
admin -d postgres -c "create database ${PREFIX}_usr owner postgres" >/dev/null
docker exec "$CT" pg_dump -U supabase_admin -d "$SRC" --schema-only -n auth 2>/dev/null | admin -d "${PREFIX}_usr" >/dev/null 2>&1
admin -d "${PREFIX}_usr" -c "insert into auth.users (id) values ('$(id 99)')" >/dev/null 2>&1
out=$(bash "$HERE/restore.sh" --into "${PREFIX}_usr" --apply 2>&1); rc=$?
check "a database with only one sign-in row is refused" test "$rc" = 1; has "$out" "rows in auth.users" && pass "  and names the sign-in row" || fail "refusal text (auth)" "$out"
out=$(bash "$HERE/restore.sh" --into "${PREFIX}_r1" --apply 2>&1); rc=$?
check "a photo store that holds files is refused" test "$rc" = 1 -a "$(dbs | grep -c r1)" = 0
has "$out" "photo store holds" && pass "  and says why" || fail "refusal text (photos)" "$out"

echo "A restore after the deletions: deleted people stay gone"
out=$(BACKUP_STORAGE_URL=$EMPTY_STORE bash "$HERE/restore.sh" --into "${PREFIX}_r2" --apply 2>&1); rc=$?
check "restore runs (exit $rc)" test "$rc" = 0
R="${PREFIX}_r2"
check "Bob: no account, sign-in row, Take or photo row" test "$(q $R -c "select (select count(*) from public.users where id = '$BOB') + (select count(*) from auth.users where id = '$BOB') + (select count(*) from public.takes where author_id = '$BOB' or id = '$(id 11)') + (select count(*) from public.take_media where storage_path like '$BOB/%')")" = 0
check "Bob: his ID is in no column of any table but the lists that name deletions" test "$(q $R -c "with c as materialized (select table_schema, table_name, column_name from information_schema.columns where table_schema in ('public','pseudo') and data_type = 'uuid' and table_name not in ('audit_log')) select count(*) from c where (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I where %I = %L', c.table_schema, c.table_name, c.column_name, '$BOB'), false, true, '')))[1]::text <> '0'")" = 0
check "Bob: photos not put back (avatar, Take photo, unsent voice note)" test "$(get_code $EMPTY_STORE "avatars/$BOB/face.jpg")$(get_code $EMPTY_STORE "takes/$BOB/plate.jpg")$(get_code $EMPTY_STORE "voice-notes/$BOB/unsent.m4a")" = 400400400
check "Dave: no account or sign-in row" test "$(q $R -c "select (select count(*) from public.users where id = '$DAVE') + (select count(*) from auth.users where id = '$DAVE')")" = 0
check "Dave chose to keep his Takes: it stays as a former user's, with its photo" test "$(q $R -c "select count(*) from public.takes where id = '$(id 14)' and author_id is null and former_user")$(get_code $EMPTY_STORE "takes/$DAVE/plate.jpg")" = 1200
check "Dave: his profile photo stays gone" test "$(get_code $EMPTY_STORE "avatars/$DAVE/face.jpg")" = 400
check "Carol's waiting request is put back, with a date inside 14 days" test "$(q $R -c "select count(*) from public.users where id = '$CAROL' and deleted_at between now() and now() + interval '13 days'")" = 1
check "Erin took hers back: she is not waiting to be deleted" test "$(q $R -c "select count(*) from public.users where id = '$ERIN' and deleted_at is null")" = 1
check "Alice is whole: account, Take, both photos" test "$(q $R -c "select count(*) from public.users u join public.takes t on t.author_id = u.id where u.id = '$ALICE'")$(get_code $EMPTY_STORE "avatars/$ALICE/face.jpg")$(get_code $EMPTY_STORE "takes/$ALICE/plate.jpg")" = 1200200
check "the put-back photo is byte for byte the same" test "$(api "$EMPTY_STORE/object/takes/$ALICE/plate.jpg")" = "plate-of-$ALICE"
echo "Guests with only a plan link"
if [ "$GUESTS" = t ]; then
  guest() { q "$1" -c "select coalesce((select g.first_name || ':' || case when g.token_hash is null then 'nobody' else 'joined' end from public.plan_guests g where g.id = '$2'), 'gone') || ':' || (select count(*) from public.votes where guest_id = '$2') || ':' || (select count(*) from public.plan_guest_limits where guest_id = '$2')"; }
  is_guest() { local got; got=$(guest "$2" "$3"); [ "$got" = "$4" ] && pass "$1" || fail "$1" "want $4, got $got"; }
  is_guest "Zuri (joined by the link, deleted their data): name, vote and allergies stay gone" "$R" "$ZURI" gone:0:0
  check "Zuri: the album photo is not put back, and no row names it" test "$(get_code $EMPTY_STORE "plan-albums/$PLAN/$(id 41).jpg")$(q $R -c "select count(*) from public.plan_album_photos where path = '$PLAN/$(id 41).jpg'")" = 4000
  is_guest "Baraka (a name the organiser added): only the organiser's name is there, vote and allergies stay gone" "$R" "$BARAKA" Baraka:nobody:0:0
  is_guest "a guest the organiser let go is NOT wiped by the replay" "$R" "$FREED" Freed:joined:1:1
  is_guest "a guest the organiser removed is NOT wiped by the replay" "$R" "$REMOVED" Removed:joined:1:1
  is_guest "the first person on a name is NOT wiped because the next one deleted theirs" "$R" "$TWICE" Twice:joined:1:1
  is_guest "a person who took a name after an earlier guest deleted theirs is NOT wiped" "$R" "$EARLIER" Earlier:joined:1:0
  is_guest "another guest on the same Plan is whole" "$R" "$STAYS" Stays:joined:1:1
  check "...with their photo" test "$(get_code $EMPTY_STORE "plan-albums/$PLAN/$(id 42).jpg")" = 200
  check "the restored database notes the same 4 deletions with their first dates" test "$(q $R -c "select * from private.guest_deletion_list order by 1, 3")" = "$(q "$SRC" -c "select * from private.guest_deletion_list order by 1, 3")"
else
  skip "guest deletion after a backup: this tree has no private.delete_guest, so no guest can delete their data here. Run this on a tree that has it (main)"
  # What can be tried: a guest on the list, in a database that cannot delete them, stops the restore.
  q "$SRC" -c "insert into private.guest_deletion_list (guest_id, plan_id, join_id) values ('$ZURI', '$PLAN', md5('$(tok Zuri)')::uuid)" >/dev/null
  bash "$HERE/deletion-list.sh" sync --apply >/dev/null 2>&1; cp "$BK/deletion-list.gpg" "$T/list.guest"
  out=$(bash "$HERE/restore.sh" --into "${PREFIX}_g" --photos skip --apply 2>&1); rc=$?
  check "a listed guest this database cannot delete again: no restore" test "$rc" = 1 -a "$(dbs | grep -c _g)" = 0
  has "$out" "no private.delete_guest" && pass "  and says why" || fail "refusal text (guest)" "$out"
  q "$SRC" -c "delete from private.guest_deletion_list" >/dev/null; rm -f "$BK/deletion-list.gpg"; bash "$HERE/deletion-list.sh" sync --apply >/dev/null 2>&1
fi
check "the restored database keeps the list" test "$(q $R -c "select count(*) from private.deletion_list")" = 4
# A real restore is the next thing the list is copied from: nothing may be lost.
out=$(bash "$HERE/deletion-list.sh" sync --apply --db "$R" 2>&1; bash "$HERE/deletion-list.sh" show 2>&1)
has "$out" "deleted 2, asked 1, taken back 1" && pass "copying from the restored database keeps every entry" || fail "list after restore" "$out"

echo "A damaged or cut-short backup is caught before it is needed"
cp "$B1" "$T/good"; cp "$B1.sha256" "$T/good.sha256"; size=$(stat -c %s "$B1")
damaged() { # damaged <what> (the file at $B1 has just been changed)
  out=$(bash "$HERE/verify-backup.sh" "$B1" 2>&1); rc=$?
  [ $rc = 1 ] && has "$out" "FAIL" && pass "verify catches $1" || fail "verify passed $1" "$out"
  out=$(bash "$HERE/restore.sh" --into "${PREFIX}_bad" --photos skip --apply 2>&1); rc=$?
  [ $rc = 1 ] && [ "$(dbs | grep -c _bad)" = 0 ] && pass "  restore refuses it and leaves no database" || fail "restore took $1" "$out"
  cp "$T/good" "$B1"; cp "$T/good.sha256" "$B1.sha256"
}
head -c $((size * 85 / 100)) "$T/good" >"$B1"; damaged "a backup cut to 85%"
printf 'XXXXXXXX' | dd of="$B1" bs=1 seek=$((size / 2)) conv=notrunc status=none; damaged "8 changed bytes"
head -c $((size * 85 / 100)) "$T/good" >"$B1"; (cd "$N" && sha256sum "${B1##*/}" >"${B1##*/}.sha256"); damaged "a cut file whose checksum file matches (gpg's own check)"
rm "$B1.sha256"; damaged "a missing checksum file"
head -c $((size * 85 / 100)) "$T/good" >"$B1"; touch -d '1 hour ago' "$B1"
out=$(PG_PREFIX=false bash "$HERE/healthcheck.sh" 2>&1 | grep -E "^ +[A-Z]+ +backup " || true)
has "$out" "FAIL  backup" && pass "the 5-minute health check shows FAIL for a cut backup, with no key" || fail "health check" "$out"
cp "$T/good" "$B1"
out=$(PG_PREFIX=false bash "$HERE/healthcheck.sh" 2>&1 | grep -E "^ +[A-Z]+ +backup " || true)
has "$out" "OK    backup" && pass "and OK for the whole one" || fail "health check on a good backup" "$out"
( umask 077; echo "another-key-another-key-another-key-0" >"$T/other.key" )
out=$(BACKUP_KEY_FILE="$T/other.key" bash "$HERE/verify-backup.sh" 2>&1); rc=$?
check "a wrong key does not open it" test "$rc" = 1

echo "A newer deploy.sh dump hides nothing"
hc() { PG_PREFIX=true bash "$HERE/healthcheck.sh" 2>&1 | grep -E "^ +[A-Z]+ +(backup|deletions|deploy_dump) " || true; }
echo made-up >"$BK/$SRC-20300101T000000Z.dump"     # the newest file in the folder; the made-up pg_restore calls it readable
out=$(hc); has "$out" "OK    backup" && has "$out" "OK    deletions" && has "$out" "OK    deploy_dump" && pass "all three lines are OK to start with" || fail "health check, all good" "$out"
head -c $((size * 85 / 100)) "$T/good" >"$B1"; touch -d '1 hour ago' "$B1"; touch "$BK/$SRC-20300101T000000Z.dump"
out=$(hc); has "$out" "FAIL  backup" && has "$out" "OK    deploy_dump" && pass "a cut nightly backup is FAIL beside a newer dump" || fail "health check: cut backup, newer dump" "$out"
cp "$T/good" "$B1"; touch -d '3 days ago' "$B1"
out=$(hc); has "$out" "FAIL  backup" && has "$out" "72h old" && pass "a nightly backup 3 days old is FAIL beside a newer dump" || fail "health check: old backup, newer dump" "$out"
touch "$B1"; mkdir "$T/away"; mv "$N"/* "$T/away/"
old3="$N/plansy-$SRC-$(date -u -d '3 days ago' +%Y%m%dT%H%M%SZ).backup.gpg"; cp "$T/good" "$old3"; (cd "$N" && sha256sum "${old3##*/}" >"${old3##*/}.sha256")
out=$(hc); has "$out" "FAIL  backup" && has "$out" "72h old" && pass "...also when a copy made just now only carries the old date in its name" || fail "health check: old name, new file" "$out"
rm -f "$old3" "$old3.sha256"
out=$(hc); has "$out" "FAIL  backup" && has "$out" "no nightly backup" && pass "no nightly backup at all is FAIL beside a newer dump" || fail "health check: no backup, newer dump" "$out"
mv "$T/away"/* "$N/"
touch -d '5 hours ago' "$BK/deletion-list.gpg"
out=$(hc); has "$out" "FAIL  deletions" && has "$out" "300 min ago" && has "$out" "OK    backup" && pass "a deletion list 5 hours old is FAIL beside a newer dump" || fail "health check: stale list, newer dump" "$out"
mv "$BK/deletion-list.gpg" "$T/list.moved"
out=$(hc); has "$out" "FAIL  deletions" && has "$out" "no deletion list" && pass "no deletion list is FAIL beside a newer dump" || fail "health check: no list, newer dump" "$out"
mv "$T/list.moved" "$BK/deletion-list.gpg"; touch "$BK/deletion-list.gpg"
touch "$BK/$SRC-20300101T000000Z.dump"             # still the newest file when the drill runs

echo "The weekly drill restores the newest backup for real"
out=$(DRILL_DB="${PREFIX}_drill" bash "$HERE/backup-drill.sh" --apply --from-latest 2>&1); rc=$?
[ $rc = 0 ] && [ "$(tail -n 1 "$BK/drill-log.tsv" | cut -f2)" = PASS ] && [ "$(dbs | grep -c _drill)" = 0 ] && pass "drill --from-latest passes and drops its database" || fail "drill --from-latest (exit $rc)" "$out"
has "$out" "using " && has "$out" "${B1##*/}" && ! has "$out" ".dump" && pass "it took the nightly encrypted backup, not the newer dump" || fail "drill --from-latest took another file" "$out"
rm -f "$BK/$SRC-20300101T000000Z.dump"

echo "The deletion list itself"
AGED=$(id 98); FRESH=$(id 97)
q "$SRC" -c "insert into private.guest_deletion_list (guest_id, plan_id, join_id, changed_at) values ('$AGED', '$PLAN', '$AGED', now() - interval '46 days'), ('$FRESH', '$PLAN', '$FRESH', now() - interval '44 days')" >/dev/null
before=$(bash "$HERE/deletion-list.sh" show 2>&1 | sed -n 's/^guests.*deleted //p')
out=$(bash "$HERE/deletion-list.sh" sync --apply 2>&1; bash "$HERE/deletion-list.sh" show 2>&1)
check "a guest's entry goes after 45 days, from the file and the table, and one of 44 days stays" test "$(sed -n 's/^guests.*deleted //p' <<<"$out")" = "$((before + 1))" -a "$(q "$SRC" -c "select string_agg(guest_id::text, ',') from private.guest_deletion_list where guest_id in ('$AGED', '$FRESH')")" = "$FRESH"
cp "$BK/deletion-list.gpg" "$T/list.good"
mv "$BK/deletion-list.gpg" "$T/list.away"
out=$(STAGING_DB=${PREFIX}_nodb bash "$HERE/restore.sh" --into "${PREFIX}_nl" --photos skip --apply 2>&1); rc=$?
check "no list, no restore" test "$rc" = 1 -a "$(dbs | grep -c _nl)" = 0; has "$out" "no deletion list" && pass "  and says why" || fail "refusal (no list)" "$out"
head -c 40 "$T/list.good" >"$BK/deletion-list.gpg"
out=$(STAGING_DB=${PREFIX}_nodb bash "$HERE/restore.sh" --into "${PREFIX}_nl" --photos skip --apply 2>&1); rc=$?
check "a cut list, no restore" test "$rc" = 1 -a "$(dbs | grep -c _nl)" = 0
out=$(bash "$HERE/deletion-list.sh" sync --apply 2>&1); rc=$?
check "a cut list is never silently replaced" test "$rc" = 1 -a "$(stat -c %s "$BK/deletion-list.gpg")" = 40
cp "$T/list.good" "$BK/deletion-list.gpg"
old="$N/plansy-$SRC-$(date -u -d '46 days ago' +%Y%m%dT%H%M%SZ).backup.gpg"; mkdir "$T/aged"
# The age rule reads the date inside the backup: pack a copy that says it is 46 days old.
( umask 077; G="$T/aged/g"; mkdir "$G" "$T/aged/x"
  gpg --homedir "$G" --batch --quiet --pinentry-mode loopback --passphrase-file "$BACKUP_KEY_FILE" --decrypt "$B1" | tar -xf - -C "$T/aged/x"
  sed -i "s/^created_at\t.*/created_at\t$(date -u -d '46 days ago' +%Y-%m-%dT%H:%M:%SZ)/" "$T/aged/x/manifest.tsv"
  cd "$T/aged/x" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum >../sums && mv ../sums SHA256SUMS
  tar -cf - . | gpg --homedir "$G" --batch --quiet --pinentry-mode loopback --passphrase-file "$BACKUP_KEY_FILE" --symmetric --cipher-algo AES256 --output "$old"
  gpgconf --homedir "$G" --kill gpg-agent )
(cd "$N" && sha256sum "${old##*/}" >"${old##*/}.sha256")
out=$(bash "$HERE/restore.sh" --into "${PREFIX}_old" --from "$old" --photos skip --apply 2>&1); rc=$?
check "a backup older than the list reaches back is refused" test "$rc" = 1 -a "$(dbs | grep -c _old)" = 0; has "$out" "45 days old or more" && pass "  and says why" || fail "refusal (old)" "$out"

echo "A bug that removes accounts: the restore stops and asks"
admin -d postgres -c "create database ${PREFIX}_bug owner postgres template $SRC" >/dev/null 2>&1 || { sleep 2; admin -d postgres -c "create database ${PREFIX}_bug owner postgres template $SRC" >/dev/null; }
for i in $(seq 21 28); do q "${PREFIX}_bug" -c "select private.create_auth_anchor('$(id "$i")')" -c "insert into public.users (id, handle) values ('$(id "$i")', 'made_up_$i')" >/dev/null; done
export STAGING_DB=${PREFIX}_bug
bash "$HERE/nightly-backup.sh" --apply >"$T/bug.out" 2>&1 || fail "backup of the bug database" "$(cat "$T/bug.out")"
mark=$(date -u +%Y-%m-%dT%H:%M:%SZ)
q "${PREFIX}_bug" -c "delete from public.users where handle like 'made_up_2%'" >/dev/null
out=$(bash "$HERE/restore.sh" --into "${PREFIX}_r3" --photos skip --apply 2>&1); rc=$?
check "a restore that would delete most accounts stops, and leaves no database" test "$rc" = 1 -a "$(dbs | grep -c _r3)" = 0
has "$out" "--confirm-deletions" && pass "  and says how to go on" || fail "guard text" "$out"
out=$(bash "$HERE/deletion-list.sh" forget --after "$mark" --apply 2>&1); rc=$?
check "forget takes the bug's entries off (exit $rc)" test "$rc" = 0
out=$(bash "$HERE/restore.sh" --into "${PREFIX}_r3" --photos skip --apply 2>&1); rc=$?
check "then the restore brings the 8 accounts back" test "$rc" = 0 -a "$(q "${PREFIX}_r3" -c "select count(*) from public.users where handle like 'made_up_2%'" 2>/dev/null)" = 8
export STAGING_DB=$SRC

echo "deploy.sh: no restore over live data, and no plain dump left lying about"
DEPLOY="$ROOT/infra/staging/deploy.sh"
# A made-up docker: it writes down each call, says yes, and prints a made-up dump. Nothing real is built, started or read.
mkdir -p "$T/fake" "$T/dep"; chmod 755 "$T/dep"
cat >"$T/fake/docker" <<'SH'
#!/usr/bin/env bash
echo "docker $*" >>"$FAKE_LOG"
case "$*" in
  *pg_dump*) echo "made-up dump" ;;
  *"select 1 from pg_database"*) echo 1 ;;
  *"select name from staging_ops.applied"*) ls "$FAKE_MIGRATIONS" | grep -v pt3a_01 ;;
  *psql*" -c "*) : ;;
  *psql*) cat >/dev/null; exit "${FAKE_MIGRATE_RC:-0}" ;;
esac
SH
chmod +x "$T/fake/docker"
printf 'DATABASE_URL=made-up\nSUPABASE_JWT_SECRET=%s\nAPI_HASH_KEY=%s\n' "made-up-made-up-made-up-made-up-1" "made-up-made-up-made-up-made-up-2" >"$T/dep.env"
dep() { : >"$T/fake.log"; PATH="$T/fake:$PATH" FAKE_LOG="$T/fake.log" FAKE_MIGRATIONS="$ROOT/supabase/migrations" STAGING_ENV_FILE="$T/dep.env" STAGING_BACKUPS="$T/dep" bash "$DEPLOY" "$@" 2>&1; }
for how in "rollback --restore-db" "rollback --restore-db --apply" "--apply --restore-db rollback" "deploy --restore-db --apply"; do
  # shellcheck disable=SC2086
  out=$(dep $how); rc=$?
  [ "$rc" = 2 ] && [ ! -s "$T/fake.log" ] && has "$out" "infra/monitoring/restore.sh" && has "$out" "docs/runbooks/restore.md" && pass "deploy.sh $how: refused before anything runs, and names restore.sh" || fail "deploy.sh $how (exit $rc)" "$out $(cat "$T/fake.log")"
done
out=$(dep rollback --apply); rc=$?
[ "$rc" = 0 ] && grep -q 'image tag plansy-staging-api:previous plansy-staging-api:current' "$T/fake.log" && grep -q 'up -d --no-build' "$T/fake.log" && ! grep -Eq 'pg_restore|psql' "$T/fake.log" \
  && pass "plain rollback still works: previous images, no rebuild, the database is not touched" || fail "deploy.sh rollback --apply (exit $rc)" "$out"
out=$(dep rollback); rc=$?
[ "$rc" = 0 ] && ! grep -Eq 'image tag| up ' "$T/fake.log" && pass "plain rollback dry run changes nothing" || fail "deploy.sh rollback dry run (exit $rc)" "$out"
echo old >"$T/dep/$SRC-old.dump"; touch -d '8 days ago' "$T/dep/$SRC-old.dump"
echo cut >"$T/dep/$SRC-cut.dump.partial"; touch -d '8 days ago' "$T/dep/$SRC-cut.dump.partial"
echo recent >"$T/dep/$SRC-recent.dump"; touch -d '6 days ago' "$T/dep/$SRC-recent.dump"; chmod 644 "$T/dep/$SRC-recent.dump"
out=$(umask 022; dep deploy --apply); rc=$?
check "deploy.sh writes its dump and goes on (exit $rc)" test "$rc" = 0 -a "$(ls "$T/dep"/tonightly_staging-*.dump | wc -l)" = 1
check "dumps older than 7 days are gone, a newer one stays" test ! -e "$T/dep/$SRC-old.dump" -a ! -e "$T/dep/$SRC-cut.dump.partial" -a -e "$T/dep/$SRC-recent.dump"
check "no dump, and not the folder, is readable by others" test -z "$(find "$T/dep" -perm /077)"
out=$(FAKE_MIGRATE_RC=1 dep deploy --apply); rc=$?
[ "$rc" = 1 ] && has "$out" "pt3a_01" && has "$out" "infra/monitoring/restore.sh" && ! has "$out" "restore-db" && pass "a failed migration points at restore.sh, not at the old way" || fail "failed migration text (exit $rc)" "$out"
out=$(grep -nE 'restore-db|--clean' "$DEPLOY" "$ROOT/docs/ops/STAGING.md" "$ROOT/docs/runbooks/restore.md" "$HERE"/README.md "$HERE"/*.env.example "$HERE"/crontab.example | grep -vE 'restore-db\)$|--restore-db is gone|it now refuses' || true)
check "no script or page here still offers a restore over the live database" test -z "$out"

echo "Old files go by the rule"
rm -f "$N"/*
fake() { local f="$N/plansy-$SRC-$(date -u -d "$1 days ago" +%Y%m%dT%H%M%SZ).backup.gpg"; echo old >"$f"; echo x >"$f.sha256"; }
for d in 1 2 3 4 5 6 7 8 9 31 40; do fake "$d"; done
echo legacy >"$N/old.dump"; echo mine >"$BK/$SRC-20200101T000000Z.dump"; chmod 644 "$BK/$SRC-20200101T000000Z.dump"
echo aged >"$BK/$SRC-aged.dump"; touch -d '8 days ago' "$BK/$SRC-aged.dump"; echo note >"$BK/note.txt"; touch -d '90 days ago' "$BK/note.txt"
out=$(bash "$HERE/nightly-backup.sh" --apply 2>&1); rc=$?
check "after a new backup: the newest 7 stay (exit $rc)" test "$rc" = 0 -a "$(ls "$N"/*.backup.gpg | wc -l)" = 7 -a "$(ls "$N"/*.sha256 | wc -l)" = 7
check "other files are not touched" test -f "$N/old.dump" -a -f "$BK/$SRC-20200101T000000Z.dump" -a -f "$BK/note.txt"
check "deploy.sh's plain dumps: one 8 days old is gone, a new one is owner-only" test ! -e "$BK/$SRC-aged.dump" -a "$(stat -c %a "$BK/$SRC-20200101T000000Z.dump")" = 600
rm -f "$N"/*; for d in 31 40; do fake "$d"; done
out=$(bash "$HERE/nightly-backup.sh" --apply 2>&1); rc=$?
check "none older than 30 days stays once there is a newer one" test "$rc" = 0 -a "$(ls "$N"/*.backup.gpg | wc -l)" = 1
rm -f "$N"/*; fake 40
out=$(BACKUP_STORAGE_URL=http://127.0.0.1:1 bash "$HERE/nightly-backup.sh" --apply 2>&1); rc=$?
check "a failed backup removes nothing and leaves nothing behind" test "$rc" = 1 -a "$(ls -A "$N" | wc -l)" = 2 -a -z "$(find "$BK" -maxdepth 1 -name '.work-*')"
out=$(BACKUP_STORAGE_URL= bash "$HERE/nightly-backup.sh" --apply 2>&1); rc=$?
check "no photo store set, but rows name files: refused" test "$rc" = 1
has "$out" "is not a backup" && pass "  and says why" || fail "refusal (photos off)" "$out"

echo
echo "Result: $PASS passed, $FAIL failed$([ "$SKIPPED" = 0 ] || echo ", $SKIPPED group(s) of cases SKIPPED (read the SKIP lines: not tested here)")"
[ "$FAIL" = 0 ]
