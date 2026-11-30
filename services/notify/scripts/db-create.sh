#!/usr/bin/env bash
# Builds tonightly_b24 (this workstream's own database) on the shared local Postgres server from
# every migration in supabase/migrations, using apps/api's builder. Never touches `postgres`.
#   bash services/notify/scripts/db-create.sh                 (about 7 s)
#   NOTIFY_DB_NAME=tonightly_b24_x bash services/notify/scripts/db-create.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
db="${NOTIFY_DB_NAME:-tonightly_b24}"
case "$db" in tonightly_b24|tonightly_b24_*) ;; *) echo "refusing database '$db'" >&2; exit 1;; esac
TEST_DB_NAME="$db" bash "$root/apps/api/scripts/test-db.sh"
