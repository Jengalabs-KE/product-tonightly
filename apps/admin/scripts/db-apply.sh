#!/usr/bin/env bash
# Applies this branch's b21 migrations to the shared local database without a reset. They are
# idempotent (create or replace), add functions and views only, and touch no one else's rows.
# Not recorded in supabase_migrations, so other sessions' `supabase db reset` or `migration up`
# are unaffected (a reset from another worktree simply drops them; run this again).
set -euo pipefail
cd "$(dirname "$0")/../../.."
CONTAINER="${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}"
cat supabase/migrations/*_b21_*.sql | docker exec -i "$CONTAINER" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 --single-transaction
echo "b21 migrations applied to the shared local database."
