#!/usr/bin/env bash
# The warehouse's own database inside the shared local Supabase stack (plan/05, section 4):
# `tonightly_b32`. It never touches the shared `postgres` database.
#
#   bin/test-db.sh create   # (re)build tonightly_b32 from supabase/migrations
#   bin/test-db.sh pgtap    # run every supabase/tests file in it
#   bin/test-db.sh drop     # remove it
#
# A new database lacks what the Supabase image sets up only in `postgres`: the auth schema, Vault,
# the base extensions and the default grants. They are copied first (schema only, no rows), then
# every migration in supabase/migrations is applied in name order, as `supabase db reset` would.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
repo="$(cd "$here/../.." && pwd)"
DB_CONTAINER=supabase_db_tonightly
DB="${WAREHOUSE_TEST_DB:-tonightly_b32}"
case "$DB" in tonightly_b32*) ;; *) echo "refusing: test database must be named tonightly_b32*" >&2; exit 2 ;; esac

psql_as() { local who=$1 db=$2; shift 2; docker exec -i "$DB_CONTAINER" psql -v ON_ERROR_STOP=1 -q -X -U "$who" -d "$db" "$@"; }

if ! docker ps --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; then
  echo "the local stack is not running (pnpm db:start)" >&2; exit 1
fi

case "${1:-create}" in
  drop)
    psql_as postgres postgres -c "drop database if exists $DB with (force)"
    echo "dropped $DB" ;;
  create)
    psql_as postgres postgres -c "drop database if exists $DB with (force)" -c "create database $DB"
    psql_as supabase_admin "$DB" <<'SQL'
create schema if not exists extensions;
grant usage on schema extensions to postgres, anon, authenticated, service_role;
grant all on schema extensions to postgres with grant option;  -- or the migrations' own grants on it do nothing
grant usage on schema public to postgres, anon, authenticated, service_role;
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists supabase_vault;
create extension if not exists pgtap with schema extensions;
alter default privileges for role postgres in schema public grant all on tables to service_role;
alter default privileges for role postgres in schema public grant all on sequences to service_role;
alter default privileges for role postgres in schema public grant all on functions to service_role;
alter default privileges for role postgres revoke execute on functions from public;
SQL
    psql_as supabase_admin "$DB" -c "alter database $DB set search_path = \"\$user\", public, extensions"
    docker exec "$DB_CONTAINER" pg_dump -U supabase_admin -d postgres -s -n auth | psql_as supabase_admin "$DB" >/dev/null
    # A stand-in for the realtime schema (the real one is dumped with B09's own policies, which need `private`).
    psql_as supabase_admin "$DB" >/dev/null <<'SQL'
create schema if not exists realtime;
create table if not exists realtime.messages (id bigserial primary key, topic text not null, extension text not null default 'broadcast', payload jsonb, event text, private boolean default false, updated_at timestamp not null default clock_timestamp(), inserted_at timestamp not null default clock_timestamp());
alter table realtime.messages enable row level security;
create or replace function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql security definer as $$
  insert into realtime.messages (topic, extension, payload, event, private) values (topic, 'broadcast', payload, event, private) $$;
grant usage on schema realtime to postgres, anon, authenticated, service_role;
grant select on realtime.messages to authenticated;
grant all on schema realtime to postgres;
grant all on realtime.messages to postgres;
grant all on sequence realtime.messages_id_seq to postgres, authenticated, service_role;
grant execute on function realtime.send(jsonb, text, text, boolean) to public;
SQL
    # The record of the steps applied, as `supabase db reset` keeps it: the terms records test reads it.
    psql_as postgres "$DB" >/dev/null <<'SQL'
create schema supabase_migrations;
create table supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
SQL
    for f in "$repo"/supabase/migrations/*.sql; do
      psql_as postgres "$DB" < "$f" >/dev/null || { echo "migration failed: $(basename "$f")" >&2; exit 1; }
      n=$(basename "$f" .sql)
      { printf "insert into supabase_migrations.schema_migrations values ('%s', array[\$step\$" "${n%%_*}"; cat "$f"; printf "\$step\$], '%s');\n" "${n#*_}"; } |
        psql_as postgres "$DB" >/dev/null
    done
    echo "built $DB from $(ls "$repo"/supabase/migrations/*.sql | wc -l) migrations" ;;
  pgtap)
    # Every pgTAP file in supabase/tests (B08's and ours), each in its own rolled-back transaction,
    # with `\ir _fixtures.psql` expanded in place (psql over stdin cannot follow \ir).
    fails=0
    for t in "$repo"/supabase/tests/*_test.sql; do
      out=$(sed -e "/\\\\ir _fixtures.psql/{r $repo/supabase/tests/_fixtures.psql" -e 'd}' "$t" | psql_as postgres "$DB" 2>&1 || true)
      ok=$(grep -c '^ *ok ' <<<"$out" || true); bad=$(grep -c 'not ok' <<<"$out" || true); err=$(grep -c 'ERROR' <<<"$out" || true)
      printf '%-44s ok %5s  not ok %s  errors %s\n' "$(basename "$t")" "$ok" "$bad" "$err"
      if [ "$bad" != 0 ] || [ "$err" != 0 ]; then fails=1; grep -E 'not ok|ERROR' -A3 <<<"$out" | head -20; fi
    done
    exit $fails ;;
  *) echo "usage: $0 create|drop|pgtap" >&2; exit 2 ;;
esac
