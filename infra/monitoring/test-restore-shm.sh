#!/usr/bin/env bash
# A restore of a database big enough for parallel index builds, on a database container with 64 MB of shared memory
# (Docker's default, and what the Supabase container has). Made-up places only.
#
#   bash infra/monitoring/test-restore-shm.sh
#
# Creates and drops only databases named <prefix>_... (default tonightly_pxshm). Never reads or writes staging.
# Exit 1 if any check fails.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
CT=${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}
PREFIX=${TEST_SHM_PREFIX:-tonightly_pxshm}
[[ "$PREFIX" =~ ^tonightly_[a-z0-9_]{2,20}$ ]] || { echo "STOP: TEST_SHM_PREFIX must start with tonightly_" >&2; exit 2; }
SRC=${PREFIX}_src
docker inspect "$CT" >/dev/null 2>&1 || { echo "SKIP: no container $CT"; exit 0; }
shm=$(docker inspect "$CT" --format '{{.HostConfig.ShmSize}}')
[ "$shm" -le 67108864 ] || { echo "STOP: $CT has $shm bytes of shared memory; this test proves nothing above 64 MB." >&2; exit 1; }

T=$(mktemp -d); PASS=0; FAIL=0
pass() { PASS=$((PASS + 1)); printf '  ok    %s\n' "$1"; }
fail() { FAIL=$((FAIL + 1)); printf '  FAIL  %s\n' "$1"; [ -z "${2:-}" ] || printf '%s\n' "$2" | tail -12 | sed 's/^/        /'; }
check() { local name=$1; shift; if "$@"; then pass "$name"; else fail "$name" "${out:-}"; fi; }
has() { grep -Fq -- "$2" <<<"$1"; }
admin() { docker exec -i "$CT" psql -X -q -tA -v ON_ERROR_STOP=1 -U supabase_admin "$@"; }
q() { local db=$1; shift; docker exec -i "$CT" psql -X -q -tA -v ON_ERROR_STOP=1 -U postgres -d "$db" "$@"; }
dbs() { admin -d postgres -c "select datname from pg_database where datname like '${PREFIX//_/\\_}\_%' order by 1"; }
there() { [ "$(dbs | grep -cx "$1")" = 1 ]; }
drop_dbs() { local d; for d in $(dbs); do admin -d postgres -c "drop database if exists $d with (force)" >/dev/null 2>&1; done; }
[ -z "$(dbs)" ] || { echo "STOP: databases named ${PREFIX}_* already exist. Look at them first." >&2; rm -rf -- "${T:?}"; exit 2; }
trap 'drop_dbs; rm -rf -- "${T:?}"' EXIT

export MONITORING_ENV_FILE=/nonexistent STAGING_DB=$SRC STAGING_BACKUPS="$T/backups" BACKUP_KEY_FILE="$T/backup.key" BACKUP_STORAGE_URL=
( umask 077; openssl rand -base64 48 | tr -d '\n' >"$BACKUP_KEY_FILE"; echo >>"$BACKUP_KEY_FILE" )

echo "Set up: $SRC from every migration, 6000 made-up places with search vectors (about a minute)"
TEST_DB_NAME=$SRC bash "$ROOT/apps/api/scripts/test-db.sh" >"$T/tdb.out" 2>&1 || { fail "could not build $SRC" "$(cat "$T/tdb.out")"; exit 1; }
q "$SRC" >/dev/null 2>"$T/seed.err" <<'SQL' || { fail "could not seed $SRC" "$(cat "$T/seed.err")"; exit 1; }
insert into public.places (id, name, category, location, listing_status, source_ids)
select gen_random_uuid(), 'Made Up Place ' || g, 'food', extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography, 'live', '{}'
  from generate_series(1, 6000) g;
insert into ranking.place_docs (place_id, category, location, name_norm, doc, quality, embed_text, text_hash, embedding)
select p.id, p.category, p.location, lower(p.name), to_tsvector('simple', p.name), 0.5,
       (select string_agg(md5(p.id::text || i), '') from generate_series(1, 50) i), md5(p.name),
       (select ('[' || string_agg(random()::real::text, ',') || ']')::extensions.vector from generate_series(1, 1024) n where p.id is not null)
  from public.places p
    on conflict (place_id) do nothing;
SQL
out=$(q "$SRC" -c "begin" -c "reindex index ranking.place_docs_embedding_idx" -c "rollback" 2>&1)
has "$out" "could not resize shared memory segment" && pass "the fault is there: a parallel build of this index does not fit in $((shm / 1048576)) MB" \
  || { fail "this database does not hit the fault, so the rest would prove nothing" "$out"; exit 1; }
out=$(bash "$HERE/nightly-backup.sh" --apply 2>&1); rc=$?
check "backup runs (exit $rc)" test "$rc" = 0

whole() { # whole <db>: all 6000 rows and the vector index, valid
  [ "$(q "$1" -c "select (select count(*) from ranking.place_docs) || ':' || (select indisvalid from pg_index where indexrelid = to_regclass('ranking.place_docs_embedding_idx'))" 2>&1)" = 6000:true ]
}
echo "With the fix"
out=$(bash "$HERE/restore.sh" --into "${PREFIX}_new" --photos skip --apply 2>&1); rc=$?
check "restore.sh restores it (exit $rc)" test "$rc" = 0
check "  whole, under the name asked for" whole "${PREFIX}_new"
check "  and no _restoring database is left" test "$(dbs | grep -c _restoring)" = 0
admin -d postgres -c "create database ${PREFIX}_empty owner postgres" >/dev/null
out=$(bash "$HERE/restore.sh" --into "${PREFIX}_empty" --photos skip --apply 2>&1); rc=$?
check "into an existing empty database too (exit $rc)" test "$rc" = 0
check "  whole, under its name" whole "${PREFIX}_empty"
out=$(DRILL_DB="${PREFIX}_drill" bash "$HERE/backup-drill.sh" --apply --from-latest 2>&1); rc=$?
check "the weekly proof passes on the newest backup (exit $rc)" test "$rc" = 0 -a "$(dbs | grep -c _drill)" = 0
out=$(DRILL_DB="${PREFIX}_drill" bash "$HERE/backup-drill.sh" --apply 2>&1); rc=$?
check "the drill passes on a fresh dump (exit $rc)" test "$rc" = 0 -a "$(dbs | grep -c _drill)" = 0

echo "With the setting taken out of a copy of the scripts: the restore stops, and says so"
mkdir -p "$T/repo/infra"; cp -a "$HERE" "$T/repo/infra/monitoring"; OLD="$T/repo/infra/monitoring"
sed -i "s/^RESTORE_OPTIONS=.*/RESTORE_OPTIONS=''/" "$OLD/backup-lib.sh"
check "the copy has no setting" grep -qx "RESTORE_OPTIONS=''" "$OLD/backup-lib.sh"
out=$(bash "$OLD/restore.sh" --into "${PREFIX}_bad" --photos skip --apply 2>&1); rc=$?
check "exit is not zero (exit $rc)" test "$rc" != 0
has "$out" "could not resize shared memory segment" && has "$out" "RESTORE FAILED" && pass "  it says RESTORE FAILED and why" || fail "failure text" "$out"
check "  nothing under the real name, nothing half-restored" test "$(dbs | grep -c _bad)" = 0
admin -d postgres -c "create database ${PREFIX}_bad2 owner postgres" >/dev/null
out=$(bash "$OLD/restore.sh" --into "${PREFIX}_bad2" --photos skip --apply 2>&1); rc=$?
check "an empty database given to it stays empty (exit $rc)" test "$rc" != 0 -a "$(q "${PREFIX}_bad2" -c "select count(*) from pg_namespace where nspname in ('ranking', 'private')")" = 0 -a "$(dbs | grep -c _restoring)" = 0
out=$(DRILL_DB="${PREFIX}_drill" bash "$OLD/backup-drill.sh" --apply --from-latest 2>&1); rc=$?
check "the weekly proof fails loudly (exit $rc)" test "$rc" != 0 -a "$(dbs | grep -c _drill)" = 0

echo "A database left by a killed run is not reused"
admin -d postgres -c "create database ${PREFIX}_cut_restoring owner postgres" >/dev/null
out=$(bash "$HERE/restore.sh" --into "${PREFIX}_cut" --photos skip --apply 2>&1); rc=$?
check "refused, and left for a person to look at (exit $rc)" test "$rc" = 1 -a "$(dbs | grep -c _cut)" = 1
check "  the real name is not made" test "$(dbs | grep -cx "${PREFIX}_cut")" = 0

echo
echo "Result: $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ]
