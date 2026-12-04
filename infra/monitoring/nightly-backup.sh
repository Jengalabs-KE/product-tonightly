#!/usr/bin/env bash
# Plansy staging nightly backup. Same dump format and same schema list (schemas.sh) as infra/staging/deploy.sh, but its own folder
# (infra/staging/backups/nightly/) and file prefix, so it never counts as deploy.sh's pre-deploy backup
# (`deploy.sh rollback --restore-db` reads only infra/staging/backups/*.dump) and never prunes those. DRY RUN IS THE DEFAULT.
#
#   bash infra/monitoring/nightly-backup.sh [--apply]
#
# Dumps to a temporary file, checks it is a readable archive, and only then moves it into place, so a
# half-written dump can never become "the newest backup". Keeps the newest KEEP_BACKUPS (default 7) nightly dumps and touches no other file.
# Staging is only read. Backups hold test data only and stay in infra/staging/backups/nightly (git-ignored).
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
ENV_FILE="${MONITORING_ENV_FILE:-$HERE/monitoring.env}"
if [ -f "$ENV_FILE" ]; then set -a; . "$ENV_FILE"; set +a; fi
# shellcheck source=schemas.sh
. "$HERE/schemas.sh"

APPLY=0
for a in "$@"; do
  case "$a" in
    --apply) APPLY=1 ;;
    -h|--help) sed -n 2,11p "$0"; exit 0 ;;
    *) echo "Unknown argument: $a (see --help)" >&2; exit 2 ;;
  esac
done
DB=${STAGING_DB:-tonightly_staging}
DB_CONTAINER=${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}
PG_PREFIX=${PG_PREFIX:-docker exec -i $DB_CONTAINER}
BACKUP_ROOT=${STAGING_BACKUPS:-$ROOT/infra/staging/backups}
BACKUPS="$BACKUP_ROOT/nightly"
KEEP=${KEEP_BACKUPS:-7}
[[ "$KEEP" =~ ^[0-9]+$ ]] && [ "$KEEP" -ge 3 ] || { echo "STOP: KEEP_BACKUPS must be a number, 3 or more." >&2; exit 2; }
[[ "$DB" =~ ^[a-z_][a-z0-9_]{2,40}$ ]] && [ "$DB" != postgres ] || { echo "STOP: STAGING_DB must be a plain name and not 'postgres'." >&2; exit 2; }

final="$BACKUPS/$DB-nightly-$(date -u +%Y%m%dT%H%M%SZ).dump"
tmp="$BACKUPS/.partial-$$.dump"
echo "Plansy staging nightly backup   Mode: $([ "$APPLY" = 1 ] && echo APPLY || echo 'DRY RUN')   Database: $DB   Keep: $KEEP"
run() { printf '    $ %s\n' "$*"; }
echo "[1] Make the folder"; run mkdir -p "${BACKUPS#"$ROOT"/}"
echo "[2] Dump to a temporary file"; run "$PG_PREFIX pg_dump -U postgres -Fc ${SCHEMA_ARGS[*]} -d $DB > ${tmp#"$ROOT"/}"
echo "[3] Check the whole dump can be read (a cut-off dump fails here) and is not empty"; run "$PG_PREFIX pg_restore -f /dev/null < ${tmp#"$ROOT"/}"
echo "[4] Move it into place"; run mv "${tmp#"$ROOT"/}" "${final#"$ROOT"/}"
echo "[5] Keep only the newest $KEEP dumps"; run "ls -1t ${BACKUPS#"$ROOT"/}/*.dump | tail -n +$((KEEP + 1)) | xargs -r rm --"
if [ "$APPLY" = 0 ]; then echo "Dry run finished: 5 steps listed, nothing touched. Add --apply to run them."; exit 0; fi

mkdir -p "$BACKUPS"; trap 'rm -f -- "$tmp"' EXIT
$PG_PREFIX pg_dump -U postgres -Fc "${SCHEMA_ARGS[@]}" -d "$DB" >"$tmp" || { echo "STOP: pg_dump failed." >&2; exit 1; }
[ -s "$tmp" ] || { echo "STOP: the dump is empty." >&2; exit 1; }
$PG_PREFIX pg_restore -f /dev/null <"$tmp" >/dev/null 2>&1 || { echo "STOP: the dump is not a readable archive." >&2; exit 1; }
mv -- "$tmp" "$final"
ls -1t "$BACKUPS"/*.dump 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm --
echo "Done: ${final#"$ROOT"/} ($(stat -c %s "$final") bytes); $(ls -1 "$BACKUPS"/*.dump | wc -l | tr -d ' ') kept."
