#!/usr/bin/env bash
# Applies this branch's b21 migrations to the shared local database without a reset. They are
# idempotent (create or replace), add functions and views only, and touch no one else's rows.
# pf25 redefines B21's admin_booking_resolve (and adds its own table) and pxrep its admin_report_decide (idecide_phone again), so they go after it.
# pu2 redefines idecide_phone's admin_report_decide again, so it goes after those.
# pwfix_history redefines B21's admin_event_edit and adds a view, so it goes after B21 too.
# pwfix_takedowns replaces B21's two takedown functions, so it goes after it.
# pxread1 redefines B21's publish and merge of a find, and pwfix_history's admin_event_edit, so it goes after both.
# pwfix_staffadd adds staff by work email and the staff names view.
# Not recorded in supabase_migrations, so other sessions' `supabase db reset` or `migration up`
# are unaffected (a reset from another worktree simply drops them; run this again).
set -euo pipefail
cd "$(dirname "$0")/../../.."
CONTAINER="${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}"
cat supabase/migrations/*_b21_*.sql supabase/migrations/*_ps2011_*.sql supabase/migrations/*_ps30_advisory.sql supabase/migrations/*_pf25_*.sql supabase/migrations/*_pxrep_*.sql supabase/migrations/*_pwfix_claims_*.sql supabase/migrations/*_idecide_phone_*.sql supabase/migrations/*_pu2_*.sql supabase/migrations/*_pwfix_history_*.sql supabase/migrations/*_pwfix_takedowns_*.sql supabase/migrations/*_pwfix_staffadd_*.sql supabase/migrations/*_pxread1_*.sql | docker exec -i "$CONTAINER" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 --single-transaction
# Local stacks only: TOTP is off in supabase/config.jsonc, so allow staff tokens without a second
# factor. Staging and production never get this row, so the second factor is required there.
docker exec -i "$CONTAINER" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 -c \
  "insert into public.app_config (scope, key, value, is_public, note) values ('global', 'admin.require_aal2', 'false', false, 'LOCAL ONLY: never set in staging or production') on conflict (scope, key) do nothing"
echo "b21 migrations applied to the shared local database."
