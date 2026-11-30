#!/usr/bin/env bash
# Creates (or re-creates) this workstream's own database, tonightly_b25, inside the shared local
# Supabase stack, and applies every migration in supabase/migrations to it. The shared `postgres`
# database is never touched (plan/05 section 4: one database per workstream).
#
#   bash packages/ranking/scripts/db-create.sh            # create if missing, then migrate
#   bash packages/ranking/scripts/db-create.sh --fresh    # drop and create again
#
# Needs: the stack running (pnpm db:start) and the container supabase_db_tonightly.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
db="${RANKING_DB_NAME:-tonightly_b25}"
container="${RANKING_DB_CONTAINER:-supabase_db_tonightly}"
case "$db" in tonightly_b25|tonightly_b25_*) ;; *) echo "refusing to touch database '$db' (must be tonightly_b25*)" >&2; exit 1;; esac
psqlc() { docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 -q "$@"; }

if [[ "${1:-}" == "--fresh" ]]; then
  psqlc -d postgres -c "drop database if exists $db with (force)"
fi
exists="$(psqlc -d postgres -Atc "select 1 from pg_database where datname = '$db'")"
if [[ "$exists" != "1" ]]; then
  psqlc -d postgres -c "create database $db"
  # The Supabase pieces the migrations rely on, in their smallest form: the extensions schema,
  # Vault, and an auth schema with users and the three claim readers. Roles are cluster-wide.
  psqlc -d "$db" <<'SQL'
create schema if not exists extensions;
grant usage on schema extensions to anon, authenticated, service_role;
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists vault;
create extension if not exists supabase_vault with schema vault cascade;
create extension if not exists pgtap with schema extensions;
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;
create table if not exists auth.users (
  id uuid primary key,
  email text,
  phone text,
  created_at timestamptz not null default now()
);
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
create or replace function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'))::text $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant execute on function auth.uid(), auth.role(), auth.jwt() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant all on functions to service_role;
-- A stand-in for the realtime schema (B09's migration sends broadcasts and adds a policy on it).
create schema if not exists realtime;
create table if not exists realtime.messages (id bigserial primary key, topic text not null, extension text not null default 'broadcast', payload jsonb, event text, private boolean default false, updated_at timestamp not null default clock_timestamp(), inserted_at timestamp not null default clock_timestamp());
alter table realtime.messages enable row level security;
create or replace function realtime.topic() returns text language sql stable as $f$ select current_setting('realtime.topic', true) $f$;
create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql security definer as $f$
  insert into realtime.messages (topic, extension, payload, event, private) values (topic, 'broadcast', payload, event, private) $f$;
grant usage on schema realtime to anon, authenticated, service_role;
grant select on realtime.messages to authenticated;
grant execute on function realtime.send(jsonb, text, text, boolean) to public;
create schema if not exists b25_meta;
create table if not exists b25_meta.migrations (name text primary key, applied_at timestamptz not null default now());
SQL
fi

applied="$(psqlc -d "$db" -Atc "select name from b25_meta.migrations")"
for f in "$root"/supabase/migrations/*.sql; do
  name="$(basename "$f")"
  if grep -qxF "$name" <<<"$applied"; then continue; fi
  echo "applying $name"
  { echo "begin;"; cat "$f"; echo; echo "insert into b25_meta.migrations(name) values ('$name');"; echo "commit;"; } | psqlc -d "$db"
done
echo "database $db is up to date"
