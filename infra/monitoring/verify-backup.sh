#!/usr/bin/env bash
# Checks that a backup is whole, so a damaged or cut-short one is found before it is needed. Changes nothing.
#
#   bash infra/monitoring/verify-backup.sh [--all | <file>]     (default: the newest backup)
#
# For each file: it matches its checksum, decrypts with the key, every part inside matches the backup's own list,
# and the database dump reads to the end. Exit 1 if any file fails. Needs no database (only the pg_restore program).
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
# shellcheck source=backup-lib.sh
. "$HERE/backup-lib.sh"

case "${1:-}" in
  -h|--help) sed -n 2,7p "$0"; exit 0 ;;
  --all) files=$(backup_files) ;;
  "") files=$(newest_backup) ;;
  -*) usage_die "unknown argument: $1" ;;
  *) files=$1 ;;
esac
[ -n "$files" ] || die "no backup in ${NIGHTLY#"$ROOT"/}."
need_key
trap drop_workdir EXIT
make_workdir

bad=0; n=0
while IFS= read -r f; do
  n=$((n + 1)); d="$WORKDIR/check-$n"; mkdir "$d"
  if reason=$(check_backup "$f" "$d" 2>&1); then
    echo "OK    ${f##*/}: $(wc -l <"$d/counts.tsv") tables counted, $(manifest "$d" photo_files) photo file(s), photos $(manifest "$d" photos)"
  else echo "FAIL  ${f##*/}: $reason"; bad=$((bad + 1)); fi
  rm -rf -- "${d:?}"
done <<<"$files"
echo "$n checked, $bad failed."
[ "$bad" = 0 ]
