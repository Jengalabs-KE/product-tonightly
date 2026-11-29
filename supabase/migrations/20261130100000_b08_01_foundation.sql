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

-- The role behind a request: the JWT role for app and service calls, else the SET ROLE, else the
-- login. (current_user inside a security-definer function is always the owner, so it is not used.)
create or replace function private.caller_role() returns text
language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
                  nullif(current_setting('role'), 'none'), session_user::text)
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
        private.actor(), private.caller_role();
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
-- Rows cannot be changed or deleted through SQL by anyone, the service key and the table owner
-- included. The only exception is the retention job, which deletes rows past their 7-year life,
-- oldest first, and writes an anchor so the chain can still be checked from the first row left.
-- The database owner can still switch triggers off; that is caught by comparing the chain with
-- the daily checkpoint kept outside the database (private.audit_checkpoint, see the README).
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

-- Append-only tables that are not chained still get the database's clock, never the caller's.
create or replace function private.force_created_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_at := now();
  return new;
end $$;

-- One head row per chain. The insert trigger locks it, so positions and parents are handed out
-- one at a time, in commit order: two writers cannot pick the same parent or leave a hole.
-- `columns` is the fixed list of hashed columns, set when the table becomes an audit table, so a
-- later migration that adds a column does not change the hash of old rows.
create table private.audit_heads (
  table_name  text primary key,
  columns     text[] not null,
  last_seq    bigint not null default 0,
  last_hash   bytea not null default '\x00'::bytea,
  updated_at  timestamptz not null default now()
);
revoke all on private.audit_heads from public, anon, authenticated, service_role;

-- The canonical text that is hashed: the fixed columns only, as JSON, with times in UTC (the
-- caller sets UTC), so it is the same in every session. Audit tables keep digests as hex text,
-- never bytea, so bytea_output cannot change it either.
create or replace function private.audit_payload(cols text[], r jsonb) returns bytea
language sql stable set search_path = '' as $$
  select convert_to(coalesce((select jsonb_object_agg(c, r -> c) from unnest(cols) c), '{}'::jsonb)::text, 'UTF8')
$$;

create or replace function private.chain_hash() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  h record;
  tz text := current_setting('TimeZone');
begin
  select * into h from private.audit_heads where table_name = tg_table_name for update;
  if not found then
    raise exception 'no chain head for %', tg_table_name;
  end if;
  new.seq := h.last_seq + 1;
  new.created_at := clock_timestamp();
  new.prev_hash := h.last_hash;
  perform set_config('TimeZone', 'UTC', true);
  new.row_hash := extensions.digest(new.prev_hash || private.audit_payload(h.columns, to_jsonb(new)), 'sha256');
  perform set_config('TimeZone', tz, true);
  update private.audit_heads set last_seq = new.seq, last_hash = new.row_hash, updated_at = now()
   where table_name = tg_table_name;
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

-- Makes a table an audit table. It needs columns seq (bigint primary key, no default: the trigger
-- sets it), created_at, prev_hash and row_hash. Every other column present now is hashed.
create or replace function private.make_audit(tbl text) returns void
language plpgsql set search_path = '' as $$
begin
  insert into private.audit_heads (table_name, columns)
  select tbl, array_agg(a.attname::text order by a.attnum)
  from pg_attribute a
  where a.attrelid = ('public.' || quote_ident(tbl))::regclass and a.attnum > 0 and not a.attisdropped
    and a.attname not in ('prev_hash', 'row_hash');
  execute format('create trigger %I before insert on public.%I
                  for each row execute function private.chain_hash()', tbl || '_chain', tbl);
  execute format('create trigger %I before update or delete on public.%I
                  for each row execute function private.block_change()', tbl || '_append_only', tbl);
  execute format('create trigger %I before truncate on public.%I
                  for each statement execute function private.block_truncate()', tbl || '_no_truncate', tbl);
end $$;

-- Checks a chain from its anchor (or the start) to its head. Returns null if whole; otherwise the
-- first seq that is missing, edited or out of place (a missing tail returns the head's seq).
create or replace function private.verify_chain(tbl text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare
  r record;
  h record;
  expected_prev bytea := '\x00'::bytea;
  expected_seq bigint := 1;
  tz text := current_setting('TimeZone');
begin
  select * into h from private.audit_heads where table_name = tbl;
  if not found then
    raise exception 'no chain head for %', tbl;
  end if;
  select last_hash, last_seq + 1 into expected_prev, expected_seq from public.audit_anchors
   where table_name = tbl order by id desc limit 1;
  expected_prev := coalesce(expected_prev, '\x00'::bytea);
  expected_seq := coalesce(expected_seq, 1);
  perform set_config('TimeZone', 'UTC', true);
  for r in execute format('select seq, prev_hash, row_hash, to_jsonb(t) as j from public.%I t order by seq', tbl) loop
    if r.seq <> expected_seq or r.prev_hash is distinct from expected_prev
       or r.row_hash is distinct from extensions.digest(r.prev_hash || private.audit_payload(h.columns, r.j), 'sha256') then
      perform set_config('TimeZone', tz, true);
      return least(r.seq, expected_seq);
    end if;
    expected_prev := r.row_hash;
    expected_seq := r.seq + 1;
  end loop;
  perform set_config('TimeZone', tz, true);
  if expected_seq - 1 <> h.last_seq or expected_prev is distinct from h.last_hash then
    return h.last_seq;
  end if;
  return null;
end $$;

-- The heads of every chain. The worker copies this daily to storage outside the database
-- (warehouse or object storage, B32/B35), so even the database owner cannot rewrite history
-- unnoticed: a later check with private.chain_contains must still find each copied head.
create or replace function private.audit_checkpoint()
returns table (table_name text, last_seq bigint, last_hash text, taken_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select h.table_name, h.last_seq, encode(h.last_hash, 'hex'), now() from private.audit_heads h order by 1
$$;

-- True when a head copied earlier (with the time it was taken) is still in the chain and the
-- chain is whole. A copied head that is no longer there counts as trimmed only if the copy itself
-- is older than the 7-year retention, so a planted anchor cannot explain recent rows away. The
-- anchors should be copied outside with the checkpoint and compared too.
create or replace function private.chain_contains(tbl text, at_seq bigint, hash_hex text, taken_at timestamptz) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  found_hash bytea;
  anchor_seq bigint;
begin
  if private.verify_chain(tbl) is not null then
    return false;
  end if;
  execute format('select row_hash from public.%I where seq = $1', tbl) into found_hash using at_seq;
  if found_hash is not null then
    return encode(found_hash, 'hex') = hash_hex;
  end if;
  select max(last_seq) into anchor_seq from public.audit_anchors where table_name = tbl;
  return anchor_seq is not null and at_seq <= anchor_seq and taken_at < now() - interval '7 years';
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.actor() to anon, authenticated;
