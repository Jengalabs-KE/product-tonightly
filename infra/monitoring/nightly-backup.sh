#!/usr/bin/env bash
# Plansy staging nightly backup: the database and the photo store, encrypted, dated, checked. DRY RUN IS THE DEFAULT.
#
#   bash infra/monitoring/nightly-backup.sh [--apply]
#
# One file per run in infra/staging/backups/nightly/: plansy-<database>-<UTC time>.backup.gpg (and its .sha256).
# Inside: the database dump (our schemas, schemas.sh), the row count of every table (same snapshot as the dump), the
# rights a dump can lose (default privileges, schema rights, row policies),
# the database's own secrets (the contact key), and every file in the photo store. Encrypted with the key in
# BACKUP_KEY_FILE. The file is read back and checked in full before it takes its place.
# Old files: after a good new backup, the newest KEEP_BACKUPS (7) stay, none older than BACKUP_KEEP_DAYS (30)
# except the newest. deploy.sh's plain dumps are made owner-only, and go after DUMP_KEEP_DAYS (7). No other file is touched.
# Staging is only read. Restore with restore.sh (docs/runbooks/restore.md).
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=backup-lib.sh
. "$HERE/backup-lib.sh"

APPLY=0
for a in "$@"; do
  case "$a" in
    --apply) APPLY=1 ;;
    -h|--help) sed -n 2,14p "$0"; exit 0 ;;
    *) echo "Unknown argument: $a (see --help)" >&2; exit 2 ;;
  esac
done
check_settings

final="$NIGHTLY/plansy-$DB-$(date -u +%Y%m%dT%H%M%SZ).backup.gpg"
photos=$([ -n "$STORAGE_API" ] && echo on || echo off)
echo "Plansy staging nightly backup   Mode: $([ "$APPLY" = 1 ] && echo APPLY || echo 'DRY RUN')   Database: $DB   Photos: $photos   Keep: $KEEP, $KEEP_DAYS days"
run() { printf '    $ %s\n' "$*"; }
echo "[1] Copy the deletion list out of the database"; run "deletion-list.sh sync --apply"
echo "[2] Dump the database, count every table and note the rights, all from one snapshot"; run "$PG_PREFIX pg_dump -U postgres -Fc ${SCHEMA_ARGS[*]} --snapshot=<id> -d $DB"
echo "[3] Copy the photo store"; run "$([ "$photos" = on ] && echo "photos.py export" || echo "(not switched on: stops if the database names any file)")"
echo "[4] Pack and encrypt into a temporary file"; run "tar | gpg --symmetric --cipher-algo AES256 > ${final#"$ROOT"/}.partial"
echo "[5] Read it all back: it decrypts, every part matches, the dump reads to the end"
echo "[6] Move it into place"; run mv ".partial" "${final#"$ROOT"/}"
echo "[7] Old files: keep the newest $KEEP, drop any older than $KEEP_DAYS days (never the newest); drop deploy.sh's plain dumps older than $DUMP_KEEP_DAYS days"
if [ "$APPLY" = 0 ]; then echo "Dry run finished: 7 steps listed, nothing touched. Add --apply to run them."; exit 0; fi

need_key
command -v gpg >/dev/null || die "gpg is not installed."
[ "$photos" = off ] || { [ -n "$STORAGE_KEY" ] && command -v python3 >/dev/null; } || die "photos are switched on: set the service key (BACKUP_STORAGE_KEY) and install python3."
partial=""
cleanup() { snap_close; [ -z "$partial" ] || rm -f -- "$partial" "$partial.sha256"; drop_workdir; }
trap cleanup EXIT
make_workdir
mkdir -p "$NIGHTLY"

bash "$HERE/deletion-list.sh" sync --apply || die "the deletion list could not be copied out; no backup taken."

B="$WORKDIR/backup"; mkdir "$B"
snap_open || die "could not open a snapshot on $DB."
$PG_PREFIX pg_dump -U postgres -Fc "${SCHEMA_ARGS[@]}" --snapshot="$SNAPID" -d "$DB" >"$B/db.dump" || die "pg_dump failed."
snap_query "$COUNT_SQL" >"$B/counts.tsv" || die "could not count the rows."
echo >>"$B/counts.tsv"
snap_query "$FK_SQL" >"$B/fk.tsv" || die "could not read the foreign keys."
echo >>"$B/fk.tsv"
snap_query "set local search_path = ''" >/dev/null && snap_query "$RIGHTS_SQL" >"$B/rights.tsv" && snap_query "set local search_path to default" >/dev/null || die "could not read the rights."
echo >>"$B/rights.tsv"
# The database's own secrets (the key that seals phone numbers). Without it a restored database cannot read them.
if [ -n "$(snap_query "select to_regclass('vault.decrypted_secrets')")" ]; then
  snap_query "select translate(encode(convert_to(name, 'utf8'), 'base64'), e'\\n', '') || '|' || translate(encode(convert_to(decrypted_secret, 'utf8'), 'base64'), e'\\n', '') || '|' || translate(encode(convert_to(coalesce(description, ''), 'utf8'), 'base64'), e'\\n', '') from vault.decrypted_secrets where name is not null" >"$B/secrets.tsv" \
    || die "could not read the database's secrets."
  echo >>"$B/secrets.tsv"
else : >"$B/secrets.tsv"; fi
# Every file a row points at (to say when one is missing from the photo store).
REF_COLS="('users','photo_path'),('take_media','storage_path'),('take_media','move_from'),('take_media','place_copy_path'),('take_drafts','audio_path'),('place_photos','storage_path'),('event_submissions','poster_path'),('plan_album_photos','path')"
refsql=$(snap_query "select string_agg(format('select %I as p from public.%I where %I is not null', c, t, c), ' union ') from (values $REF_COLS) v(t, c) where exists (select 1 from information_schema.columns k where k.table_schema = 'public' and k.table_name = v.t and k.column_name = v.c)") || die "could not read the file columns."
if [ -n "$refsql" ]; then snap_query "$refsql" >"$WORKDIR/referenced" || die "could not read the file paths."; echo >>"$WORKDIR/referenced"; else : >"$WORKDIR/referenced"; fi
snap_close
sed -i '/^$/d' "$B/counts.tsv" "$B/fk.tsv" "$B/rights.tsv" "$B/secrets.tsv" "$WORKDIR/referenced"
[ -s "$B/db.dump" ] && [ -s "$B/counts.tsv" ] && [ -s "$B/rights.tsv" ] || die "the dump, the counts or the rights are empty."

refs=$(wc -l <"$WORKDIR/referenced"); nphotos=0; missing=0
if [ "$photos" = on ]; then
  STORAGE_API="$STORAGE_API" STORAGE_KEY="$STORAGE_KEY" python3 -I "$HERE/photos.py" export "$B/photos" || die "the photo store could not be copied."
  nphotos=$(wc -l <"$B/photos/index.jsonl")
  missing=$(python3 -I -c 'import json,sys
have={json.loads(l)["path"] for l in open(sys.argv[1]) if l.strip()}
print(sum(1 for l in open(sys.argv[2]) if l.strip() and l.rstrip("\n") not in have))' "$B/photos/index.jsonl" "$WORKDIR/referenced")
  [ "$missing" = 0 ] || echo "WARNING: $missing file(s) named in the database are not in the photo store (an upload that never finished, or a lost file)." >&2
elif [ "$refs" -gt 0 ]; then
  die "the database names $refs file(s) but no photo store is set (BACKUP_STORAGE_URL or SUPABASE_URL): a backup without them is not a backup."
fi

{ printf 'format\t1\n'; printf 'created_at\t%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"; printf 'database\t%s\n' "$DB"
  printf 'photos\t%s\n' "$photos"; printf 'photo_files\t%s\n' "$nphotos"; printf 'photo_files_missing\t%s\n' "$missing"; } >"$B/manifest.tsv"
(cd "$B" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum >"$WORKDIR/sums") && mv "$WORKDIR/sums" "$B/SHA256SUMS"

partial="$NIGHTLY/.partial-$$.backup.gpg"
tar -cf - -C "$B" . | encrypt_to "$partial" || die "encryption failed."
(cd "$NIGHTLY" && sha256sum "${partial##*/}") | sed "s/ .*/  ${final##*/}/" >"$partial.sha256"
mkdir "$WORKDIR/check"
check_backup "$partial" "$WORKDIR/check" || { rm -f -- "$partial.sha256"; die "the new backup failed its own check; the old ones are untouched."; }
mv -- "$partial.sha256" "$final.sha256"; mv -- "$partial" "$final"; partial=""

# Old files, only now that a good new one exists.
i=0; now=$(date +%s)
while IFS= read -r f; do
  [ -n "$f" ] || continue
  i=$((i + 1)); [ "$i" -gt 1 ] || continue
  t=$(backup_time "$f") || continue
  if [ "$i" -gt "$KEEP" ] || [ $((now - t)) -gt $((KEEP_DAYS * 86400)) ]; then rm -f -- "$f" "$f.sha256"; fi
done <<<"$(backup_files)"
find "$BACKUP_ROOT" -maxdepth 1 -type f \( -name '*.dump' -o -name '*.dump.partial' \) -mtime +"$((DUMP_KEEP_DAYS - 1))" -delete
find "$BACKUP_ROOT" -maxdepth 1 -type f -name '*.dump' -exec chmod 600 {} +
echo "Done: ${final#"$ROOT"/} ($(stat -c %s "$final") bytes; $(wc -l <"$WORKDIR/check/counts.tsv") tables counted, $nphotos photo file(s)); $(backup_files | wc -l | tr -d ' ') kept."
old=$(find "$NIGHTLY" -maxdepth 1 -name '*.dump' | wc -l | tr -d ' ')
[ "$old" = 0 ] || echo "Note: $old older unencrypted .dump file(s) are still in ${NIGHTLY#"$ROOT"/}. Delete them by hand once this backup has passed a restore drill."
