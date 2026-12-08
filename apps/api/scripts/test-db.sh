#!/usr/bin/env bash
# Builds an isolated database for the API tests on the shared local Postgres server.
#
# Several workstreams share one local Supabase stack, and any of them may run `supabase db reset`
# on the main `postgres` database at any time. The API tests therefore use their own database
# (default `tonightly_api_test`) on the same server: the Supabase-managed schemas the migrations
# expect (auth, realtime, storage, vault) are copied from `postgres`, then every file in
# supabase/migrations is applied in order, exactly as `supabase db reset` would.
#
# Usage: bash apps/api/scripts/test-db.sh            (rebuilds from zero, about 20 s)
#        TEST_DB_NAME=other bash apps/api/scripts/test-db.sh
set -euo pipefail

DB=${TEST_DB_NAME:-tonightly_api_test}
CONTAINER=${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)

if [[ ! "$DB" =~ ^[a-z_][a-z0-9_]{2,40}$ ]] || [[ "$DB" == "postgres" ]]; then
  echo "TEST_DB_NAME must be a plain name and not 'postgres'" >&2
  exit 1
fi
docker inspect "$CONTAINER" >/dev/null 2>&1 || { echo "Container $CONTAINER is not running. Run pnpm db:start." >&2; exit 1; }

admin() { docker exec -i "$CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U supabase_admin "$@"; }
owner() { docker exec -i "$CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U postgres "$@"; }

# CI: `supabase start` has already applied every migration to `postgres` and nothing else uses it,
# so copy that database as it is.
if [[ "${TEST_DB_FROM_TEMPLATE:-}" == "1" ]]; then
  # A template database may have no other sessions; the stack's own background workers hold some.
  admin -d template1 -c "set client_min_messages = warning" -c "drop database if exists $DB with (force)" >/dev/null
  for _ in 1 2 3 4 5; do
    admin -d template1 -c "select pg_terminate_backend(pid) from pg_stat_activity where datname = 'postgres' and pid <> pg_backend_pid()" >/dev/null
    admin -d template1 -c "create database $DB owner postgres template postgres" >/dev/null 2>&1 && break
    sleep 1
  done
  admin -d template1 -c "select 1 from pg_database where datname = '$DB'" -tA | grep -q 1 || { echo "Could not copy postgres" >&2; exit 1; }
  echo "Built $DB as a copy of postgres."
  exit 0
fi

admin -d postgres -c "set client_min_messages = warning" -c "drop database if exists $DB with (force)" -c "create database $DB owner postgres" >/dev/null

# Extensions and schema rights that Supabase sets up in every project database.
admin -d "$DB" >/dev/null <<'SQL'
create schema if not exists extensions;
grant usage on schema extensions to postgres, anon, authenticated, service_role;
grant all on schema extensions to postgres with grant option;
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists vault;
create extension if not exists supabase_vault with schema vault;
grant usage on schema vault to postgres with grant option;
grant usage on schema vault to service_role;
grant usage on schema public to postgres, anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on tables to postgres, anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to postgres, anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on functions to postgres, anon, authenticated, service_role;
alter default privileges for role supabase_admin in schema public grant all on tables to postgres, anon, authenticated, service_role;
alter default privileges for role supabase_admin in schema public grant all on sequences to postgres, anon, authenticated, service_role;
alter default privileges for role supabase_admin in schema public grant all on functions to postgres, anon, authenticated, service_role;
SQL

# The managed schemas, structure only, from the live project database.
# Realtime policies are left out: they come from our migrations and call functions (schema `private`)
# that do not exist yet. pg_dump starts every object with a "-- Name: ...; Type: ...; Schema: ..."
# header, so a policy or its comment is skipped whole, up to the next header or the end of the dump.
without_realtime_policies() {
  awk '
    /^-- Name: .*; Type: POLICY; Schema: realtime;/ || /^-- Name: POLICY .*; Type: COMMENT; Schema: realtime;/ { skip = 1; next }
    /^-- (Name|Data for Name): / || /^-- PostgreSQL database dump complete/ || /^\\unrestrict / { skip = 0 }
    !skip
  '
}
docker exec "$CONTAINER" pg_dump -U supabase_admin -d postgres --schema-only --no-publications --no-subscriptions \
  -n auth -n realtime -n storage | without_realtime_policies | admin -d "$DB" >/dev/null 2>"$ROOT/apps/api/.test-db.log" || {
  echo "Copying the managed schemas failed; see apps/api/.test-db.log" >&2; exit 1; }
# vault grants that live with the extension in the project database.
admin -d "$DB" >/dev/null <<'SQL'
grant select on vault.decrypted_secrets to postgres with grant option;
grant select, insert, update, delete on vault.secrets to postgres with grant option;
grant execute on all functions in schema vault to postgres with grant option;
-- Realtime keeps one partition per day; a default partition catches any day in the tests.
create table if not exists realtime.messages_default partition of realtime.messages default;
SQL

for f in "$ROOT"/supabase/migrations/*.sql; do
  if ! owner -d "$DB" < "$f" >/dev/null 2>>"$ROOT/apps/api/.test-db.log"; then
    echo "Migration failed: $(basename "$f") (see apps/api/.test-db.log)" >&2
    exit 1
  fi
done
echo "Built $DB from $(find "$ROOT"/supabase/migrations -maxdepth 1 -name '*.sql' | wc -l) migrations."
