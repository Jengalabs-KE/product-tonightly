-- B08 schema v1, part 1: shared helpers.
--
-- Rules every later file follows:
--   * Deny by default. Row-level security is on for every table and the app roles (anon,
--     authenticated) get no table or function rights unless a file grants them on purpose.
--   * Clients never hold power (plan/01, section 1). Almost every write goes through the API with
--     the service key. The few tables a user may write directly are listed in the README.
--   * Helpers live in schema `private`, which PostgREST does not expose.
--   * From here on other workstreams add NEW migration files only, named with their ID.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- Deny by default ------------------------------------------------------------------------------
-- Supabase grants every new table and function in `public` to anon and authenticated. Turn that
-- off for objects created by migrations, and take back what schema v0 got automatically. Each
-- later file grants exactly what its policies need.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from anon, authenticated, public;
-- The two map read functions from v0 stay public.
grant execute on function public.places_pins(double precision, double precision, double precision, double precision, text[]) to anon, authenticated;
grant execute on function public.place_category_counts(double precision, double precision, double precision, double precision) to anon, authenticated;

-- Who is acting --------------------------------------------------------------------------------
-- A signed-in user acts as auth.uid(). The API and worker use the service key and say on whose
-- behalf they act with:  select set_config('tonightly.actor', '<user uuid>', true);
create or replace function private.actor() returns uuid
language sql stable set search_path = '' as $$
  select coalesce(auth.uid(), nullif(current_setting('tonightly.actor', true), '')::uuid)
$$;

-- History (tables marked H in plan/02) -----------------------------------------------------------
-- The twin table stores the old row as JSON, so later migrations can add columns to the main
-- table without breaking the trigger. The warehouse unpacks row_data into dim_* versions.
create or replace function private.write_history() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  old_row jsonb := to_jsonb(old);
begin
  execute format(
    'insert into public.%I (row_id, op, row_data, valid_from, valid_to, changed_by, changed_role)
     values ($1, $2, $3, $4, now(), $5, $6)', tg_table_name || '_history')
  using (old_row ->> 'id')::uuid, lower(tg_op), old_row,
        coalesce((old_row ->> 'updated_at')::timestamptz, (old_row ->> 'created_at')::timestamptz),
        private.actor(), current_user::text;
  return null;
end $$;

-- Creates <table>_history, its trigger and its staff-only read policy.
create or replace function private.add_history(tbl text) returns void
language plpgsql set search_path = '' as $$
declare
  h text := tbl || '_history';
begin
  execute format($f$
    create table public.%1$I (
      history_id   bigint generated always as identity primary key,
      row_id       uuid not null,
      op           text not null check (op in ('update', 'delete')),
      row_data     jsonb not null,
      valid_from   timestamptz,
      valid_to     timestamptz not null default now(),
      changed_by   uuid,
      changed_role text,
      created_at   timestamptz not null default now(),
      updated_at   timestamptz not null default now()
    )$f$, h);
  execute format('create index %I on public.%I (row_id, valid_to)', h || '_row_idx', h);
  execute format('alter table public.%I enable row level security', h);
  execute format('create trigger %I after update or delete on public.%I
                  for each row execute function private.write_history()', tbl || '_history', tbl);
  execute format('comment on table public.%I is %L', h,
                 'Old versions of ' || tbl || ', written by trigger. Staff read only.');
end $$;

-- Append-only and hash-chained audit tables ----------------------------------------------------
-- Rows cannot be changed or deleted by anyone, the service key and the table owner included.
-- The only exception is the retention job, which deletes rows past their 7-year life, oldest
-- first, and writes an anchor so the chain can still be checked from the first row left.
create or replace function private.block_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE'
     and current_setting('tonightly.audit_retention', true) = 'on'
     and old.created_at < now() - interval '7 years' then
    return old;
  end if;
  raise exception 'table % is append-only (% refused)', tg_table_name, lower(tg_op)
    using errcode = 'insufficient_privilege';
end $$;

create or replace function private.block_truncate() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'table % is append-only (truncate refused)', tg_table_name
    using errcode = 'insufficient_privilege';
end $$;

-- Hashes cover the row's JSON without the two hash columns, with times written in UTC so the
-- hash does not depend on the session's time zone. Audit tables keep other digests as hex text,
-- never bytea, so bytea_output cannot change the hash either.
create or replace function private.chain_hash() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  prev bytea;
  tz text := current_setting('TimeZone');
begin
  -- One writer at a time per audit table, so two inserts cannot claim the same parent.
  perform pg_advisory_xact_lock(hashtext('audit_chain:' || tg_table_name));
  new.created_at := clock_timestamp();
  execute format('select row_hash from public.%I order by seq desc limit 1', tg_table_name) into prev;
  if prev is null then
    execute 'select last_hash from public.audit_anchors where table_name = $1
             order by id desc limit 1' into prev using tg_table_name;
  end if;
  new.prev_hash := coalesce(prev, '\x00'::bytea);
  -- Times are written in UTC so the hash is the same in every session.
  perform set_config('TimeZone', 'UTC', true);
  new.row_hash := extensions.digest(
    new.prev_hash || convert_to((to_jsonb(new) - 'row_hash' - 'prev_hash')::text, 'UTF8'), 'sha256');
  perform set_config('TimeZone', tz, true);
  return new;
end $$;

-- Retention leaves an anchor: the hash of the last row it removed from each chain.
create table public.audit_anchors (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  last_seq    bigint not null,
  last_hash   bytea not null,
  rows_removed bigint not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.audit_anchors enable row level security;
create trigger audit_anchors_no_update before update on public.audit_anchors
  for each row execute function private.block_change();
create trigger audit_anchors_no_truncate before truncate on public.audit_anchors
  for each statement execute function private.block_truncate();
create or replace function private.block_any_delete() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'table % is append-only (delete refused)', tg_table_name
    using errcode = 'insufficient_privilege';
end $$;
create trigger audit_anchors_no_delete before delete on public.audit_anchors
  for each row execute function private.block_any_delete();

-- Makes a table an audit table: needs columns seq, created_at, prev_hash, row_hash.
create or replace function private.make_audit(tbl text) returns void
language plpgsql set search_path = '' as $$
begin
  execute format('create trigger %I before insert on public.%I
                  for each row execute function private.chain_hash()', tbl || '_chain', tbl);
  execute format('create trigger %I before update or delete on public.%I
                  for each row execute function private.block_change()', tbl || '_append_only', tbl);
  execute format('create trigger %I before truncate on public.%I
                  for each statement execute function private.block_truncate()', tbl || '_no_truncate', tbl);
end $$;

-- Checks a chain from its first remaining row. Returns the first broken seq, or null if whole.
create or replace function private.verify_chain(tbl text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare
  r record;
  expected_prev bytea;
  tz text := current_setting('TimeZone');
begin
  select last_hash into expected_prev from public.audit_anchors
   where table_name = tbl order by id desc limit 1;
  expected_prev := coalesce(expected_prev, '\x00'::bytea);
  perform set_config('TimeZone', 'UTC', true);
  for r in execute format('select seq, prev_hash, row_hash, to_jsonb(t) as j from public.%I t order by seq', tbl) loop
    if r.prev_hash is distinct from expected_prev
       or r.row_hash is distinct from extensions.digest(
            r.prev_hash || convert_to((r.j - 'row_hash' - 'prev_hash')::text, 'UTF8'), 'sha256') then
      perform set_config('TimeZone', tz, true);
      return r.seq;
    end if;
    expected_prev := r.row_hash;
  end loop;
  perform set_config('TimeZone', tz, true);
  return null;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.actor() to anon, authenticated;
