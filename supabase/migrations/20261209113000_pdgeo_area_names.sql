-- pdgeo: GeoNames area names (names of Nairobi neighbourhoods, estates and localities, with their
-- other spellings). These help find an area. They are not venues: nothing here is a place card,
-- and nothing here changes public.areas (each name only points at the launch area its point is in).
--
-- Source rules: DECISIONS 46 (source tag, provenance, kill switch, takedown within 24 hours).
-- The loader is services/ingest/tonightly_ingest/geonames.py; its README section has the terms check.
--
-- The source ships PAUSED. On 8 Dec 2026 https://download.geonames.org/robots.txt read
-- "User-agent: * / Disallow: /", so automated download of the dumps is not allowed. Data is CC BY 4.0
-- (credit GeoNames). Unpausing is a founder decision, and the job also reads robots.txt on every run.

-- 1. The source row: dataset, open licence, paused.
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule, paused)
values ('geonames', 'dataset', 'GeoNames (area names, CC BY 4.0)', 'https://www.geonames.org', 'open', 1, 0.6,
        'weekly', true)
on conflict (key) do nothing;

-- 2. One row per GeoNames record and name.
create table public.area_names (
  id               uuid primary key default gen_random_uuid(),
  source_id        uuid not null references public.sources (id) on delete restrict,
  external_id      text not null check (external_id ~ '^[0-9]+$'),       -- the geonameid
  name             text not null check (length(name) between 1 and 200),
  name_key         text not null check (length(name_key) between 1 and 200), -- lower case, single spaces
  language         text check (language in ('en', 'sw')),                 -- null: no language, or the record's own name
  name_kind        text not null check (name_kind in ('name', 'ascii', 'alternate')),
  feature_code     text not null check (feature_code ~ '^[A-Z0-9]{2,6}$'),
  location         extensions.geography(Point, 4326) not null,
  area_id          uuid references public.areas (id) on delete restrict,  -- the launch area the point is in, or none
  url              text not null,
  licence          text not null,
  credit           text not null,
  extract_version  text not null,
  fetched_at       timestamptz not null,
  source_modified  date,                                                  -- the source's own modification date
  facts_hash       text not null,
  gone_at          timestamptz,                                           -- not in the latest dump; never deleted
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (source_id, external_id, name_key)
);
create index area_names_area_idx on public.area_names (area_id) where gone_at is null;
create index area_names_key_idx on public.area_names (name_key) where gone_at is null;
create index area_names_location_idx on public.area_names using gist (location);
select private.add_history('area_names');

comment on table public.area_names is
  'Area names from open data (GeoNames first). Names of areas, not venues. Hidden when the source is stopped, the name is gone, or a takedown covers it.';

-- 3. The kill switch refuses rows from a stopped source (b08_17), on insert and on any update, so a
-- paused source cannot add, revive or move a name.
create trigger area_names_source_switch before insert or update on public.area_names
  for each row execute function private.source_accepts_writes();

-- 4. Takedowns: a suppression record, so the next load cannot bring a name back.
-- One GeoNames ID (every name on it), one name (on every record), or one name on one ID.
create table public.area_name_takedowns (
  id            uuid primary key default gen_random_uuid(),
  geonameid     text check (geonameid ~ '^[0-9]+$'),
  name_key      text check (name_key is null or length(name_key) between 1 and 200),
  reason        text not null check (length(btrim(reason)) > 0),
  requested_by  text not null default 'operator',
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (geonameid is not null or name_key is not null)
);
select private.add_history('area_name_takedowns');

create or replace function private.area_name_taken_down(gid text, nkey text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.area_name_takedowns t
                 where (t.geonameid is null or t.geonameid = gid)
                   and (t.name_key is null or t.name_key = nkey))
$$;

-- The same normal form as the loader's name_key(): lower case, spaces trimmed and single.
create or replace function private.area_name_key(n text) returns text
language sql immutable set search_path = '' as $$
  select nullif(lower(regexp_replace(btrim(n), '\s+', ' ', 'g')), '')
$$;

-- Staff take a name down from the console or SQL. The operator can also run
-- `python -m tonightly_ingest.cli geonames-takedown` with the service connection.
create or replace function private.area_name_takedown(gid text, name text, why text, requested_by text default 'staff')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if not private.is_staff() then
    raise exception 'only staff can take down an area name' using errcode = 'insufficient_privilege';
  end if;
  if nullif(btrim(gid), '') is null and private.area_name_key(name) is null then
    raise exception 'a takedown needs a GeoNames ID, a name, or both' using errcode = 'invalid_parameter_value';
  end if;
  if coalesce(btrim(why), '') = '' then
    raise exception 'a takedown needs a reason' using errcode = 'invalid_parameter_value';
  end if;
  insert into public.area_name_takedowns (geonameid, name_key, reason, requested_by)
  values (nullif(btrim(gid), ''), private.area_name_key(name), btrim(why), coalesce(requested_by, 'staff'))
  returning id into new_id;
  return new_id;
end $$;

grant execute on function private.area_name_taken_down(text, text) to anon, authenticated;
grant execute on function private.area_name_takedown(text, text, text, text) to authenticated;

-- 5. Row level security. Everyone reads current names of a running source that no takedown covers.
-- No one but the loader (service connection) writes. Staff read takedowns and history.
alter table public.area_names enable row level security;
alter table public.area_name_takedowns enable row level security;

create policy area_names_read on public.area_names for select to anon, authenticated
  using (gone_at is null
         and private.source_readable(source_id)
         and not private.area_name_taken_down(external_id, name_key));
grant select on public.area_names to anon, authenticated;

create policy area_name_takedowns_staff_read on public.area_name_takedowns for select to authenticated
  using (private.is_staff());
grant select on public.area_name_takedowns to authenticated;

create policy area_names_history_read on public.area_names_history for select to authenticated
  using (private.is_staff());
create policy area_name_takedowns_history_read on public.area_name_takedowns_history for select to authenticated
  using (private.is_staff());
grant select on public.area_names_history, public.area_name_takedowns_history to authenticated;
