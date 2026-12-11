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

-- 2. The one rule that says two spellings are the same name for a takedown. It is used when a takedown
-- is recorded, by the read policy (area_names.takedown_key) and by the loader. Nothing else may
-- normalise a name to match takedowns.
--
-- Counted as the same: capitals; composed or combining marks; full-width and other compatibility forms;
-- every kind of space; invisible characters; apostrophe variants; dash variants; and Cyrillic or Greek
-- look-alikes inside a word that also has Latin letters.
-- Kept different: accents and tildes (Gĩthũrai is not Githurai), apostrophe or none (Ng'ando is not
-- Ngando), hyphen or space, and words written wholly in another script.
-- Not caught: a word spelt entirely in look-alikes. Take that record down by its GeoNames ID.
create or replace function private.area_name_key(n text) returns text
language sql immutable set search_path = '' as $$
  with
  -- Characters that show nothing (Unicode's default ignorables).
  c(unseen) as (select E'[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFF8\U0001BCA0-\U0001BCA3\U0001D173-\U0001D17A\U000E0000-\U000E0FFF]'),
  -- Apostrophes go first: the compatibility form of U+00B4 is a space and an accent.
  a(t) as (
    select normalize(translate(regexp_replace(n, c.unseen, '', 'g'),
                               E'`\u00B4\u02B9\u02BB\u02BC\u02BD\u02C8\u02CA\u02CB\u055A\u2018\u2019\u201B\u2032\u2035\uA78B\uA78C\uFF07\uFF40',
                               repeat('''', 19)), NFKD)
    from c),
  -- Dashes to '-', then every space or control character to one space.
  b(t) as (
    select btrim(regexp_replace(
             regexp_replace(regexp_replace(a.t, c.unseen, '', 'g'),
                            E'[\u02D7\u058A\u2010-\u2015\u2043\u2212\u2E17\u2E3A\u2E3B\uFE58\uFE63\uFF0D]', '-', 'g'),
             E'[\u0001- \u007F-\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u2800\u3000]+', ' ', 'g'), ' ')
    from a, c),
  -- Look-alikes, word by word and only beside Latin letters, before the capitals are folded
  -- (Cyrillic capital Ve looks like B, the small one does not look like b).
  w(t) as (
    select string_agg(case when word ~ '[A-Za-z]' then translate(word,
             -- Cyrillic capitals, Cyrillic small, Greek capitals, Greek small
             E'\u0410\u0412\u0415\u0405\u0406\u04C0\u0408\u041A\u041C\u041D\u041E\u0420\u0421\u0422\u0423\u0425\u04BA\u0500\u051A\u051C'
             '\u0430\u0435\u0455\u0456\u04CF\u0458\u043E\u0440\u0441\u0443\u0445\u04BB\u0501\u051B\u051D'
             '\u0391\u0392\u0395\u0396\u0397\u0399\u039A\u039C\u039D\u039F\u03A1\u03A4\u03A5\u03A7'
             '\u03B1\u03B9\u03BD\u03BF\u03C1\u03C5',
             'ABESIIJKMHOPCTYXHDQWaesiljopcyxhdqwABEZHIKMNOPTYXaivopu')
           else word end, ' ' order by i)
    from b, regexp_split_to_table(b.t, ' ') with ordinality as s(word, i))
  select nullif(normalize(replace(replace(lower(w.t collate "und-x-icu"), E'\u00DF', 'ss'), E'\u03C2', E'\u03C3'), NFC), '')
  from w
$$;

-- 3. One row per GeoNames record and name.
create table public.area_names (
  id               uuid primary key default gen_random_uuid(),
  source_id        uuid not null references public.sources (id) on delete restrict,
  external_id      text not null check (external_id ~ '^[0-9]+$'),       -- the geonameid
  name             text not null check (length(name) between 1 and 200),
  name_key         text not null check (length(name_key) between 1 and 200), -- the row's identity (lower case, single spaces)
  takedown_key     text generated always as (private.area_name_key(name)) stored, -- what takedowns match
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

-- 4. The kill switch refuses rows from a stopped source (b08_17), on insert and on any update, so a
-- paused source cannot add, revive or move a name.
create trigger area_names_source_switch before insert or update on public.area_names
  for each row execute function private.source_accepts_writes();

-- 5. Takedowns: a suppression record, so the next load cannot bring a name back.
-- One GeoNames ID (every name on it), one name (on every record), or one name on one ID.
create table public.area_name_takedowns (
  id            uuid primary key default gen_random_uuid(),
  geonameid     text check (geonameid ~ '^[0-9]+$'),
  name_key      text check (name_key is null or length(name_key) between 1 and 2000), -- private.area_name_key
  reason        text not null check (length(btrim(reason)) > 0),
  requested_by  text not null default 'operator',
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (geonameid is not null or name_key is not null)
);
select private.add_history('area_name_takedowns');

-- However a takedown is written down, its name is stored in the one form.
create or replace function private.area_name_takedown_key() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.name_key is not null then
    new.name_key := private.area_name_key(new.name_key);
    -- An empty result must not turn "this name on this ID" into "every name on this ID".
    if new.name_key is null then
      raise exception 'the name to take down has no visible characters' using errcode = 'invalid_parameter_value';
    end if;
  end if;
  return new;
end $$;
create trigger area_name_takedowns_key before insert or update on public.area_name_takedowns
  for each row execute function private.area_name_takedown_key();

create or replace function private.area_name_taken_down(gid text, nkey text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.area_name_takedowns t
                 where (t.geonameid is null or t.geonameid = gid)
                   and (t.name_key is null or t.name_key = nkey))
$$;

-- A takedown runs with the service key (the admin API acting for staff, or the operator's
-- `python -m tonightly_ingest.cli geonames-takedown` on the service connection), like
-- private.activity_takedown. App users cannot call it (the grants below).
create or replace function private.area_name_takedown(gid text, name text, why text, requested_by text default 'staff')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if private.caller_role() not in ('service_role', 'postgres') and not private.is_staff() then
    raise exception 'only the service key can take down an area name' using errcode = 'insufficient_privilege';
  end if;
  if nullif(btrim(gid), '') is null and private.area_name_key(name) is null then
    raise exception 'a takedown needs a GeoNames ID, a name, or both' using errcode = 'invalid_parameter_value';
  end if;
  if coalesce(name, '') !~ E'^[ \t\r\n]*$' and private.area_name_key(name) is null then
    raise exception 'the name to take down has no visible characters' using errcode = 'invalid_parameter_value';
  end if;
  if coalesce(btrim(why), '') = '' then
    raise exception 'a takedown needs a reason' using errcode = 'invalid_parameter_value';
  end if;
  insert into public.area_name_takedowns (geonameid, name_key, reason, requested_by)
  values (nullif(btrim(gid), ''), private.area_name_key(name), btrim(why), coalesce(requested_by, 'staff'))
  returning id into new_id;
  return new_id;
end $$;

revoke execute on function private.area_name_taken_down(text, text), private.area_name_key(text),
  private.area_name_takedown(text, text, text, text), private.area_name_takedown_key()
  from public, anon, authenticated, service_role;
-- The read policy on area_names asks it whether a name is taken down (a yes/no policy helper).
grant execute on function private.area_name_taken_down(text, text) to anon, authenticated, service_role;
-- Takedown and purge functions are for the service key only (001_coverage_test checks it).
grant execute on function private.area_name_takedown(text, text, text, text) to service_role;

-- 6. Row level security. Everyone reads current names of a running source that no takedown covers.
-- No one but the loader (service connection) writes. Staff read takedowns and history.
alter table public.area_names enable row level security;
alter table public.area_name_takedowns enable row level security;

create policy area_names_read on public.area_names for select to anon, authenticated
  using (gone_at is null
         and private.source_readable(source_id)
         and not private.area_name_taken_down(external_id, takedown_key));
grant select on public.area_names to anon, authenticated;

create policy area_name_takedowns_staff_read on public.area_name_takedowns for select to authenticated
  using (private.is_staff());
grant select on public.area_name_takedowns to authenticated;

create policy area_names_history_read on public.area_names_history for select to authenticated
  using (private.is_staff());
create policy area_name_takedowns_history_read on public.area_name_takedowns_history for select to authenticated
  using (private.is_staff());
grant select on public.area_names_history, public.area_name_takedowns_history to authenticated;

-- 7. A purge of the geonames source (private.purge_source writes its purge_runs row after pausing the
-- source) deletes its names and every old version of them, in the same transaction, so unpausing
-- later cannot serve purged names. Takedown records stay: a taken-down name stays hidden on any
-- later load. The counts go into the purge's report.
create or replace function private.area_names_on_purge_started() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
  n_names int;
  n_history int;
begin
  with gone as (delete from public.area_names where source_id = new.source_id returning id)
  select coalesce(array_agg(id), '{}'), count(*) into ids, n_names from gone;
  -- The delete above wrote its own history rows; those and every older version go too.
  delete from public.area_names_history h
   where h.row_id = any (ids) or (h.row_data ->> 'source_id')::uuid = new.source_id;
  get diagnostics n_history = row_count;
  if n_names > 0 or n_history > 0 then
    perform set_config('tonightly.area_names_purge_report',
                       jsonb_build_object('area_names', n_names, 'area_names_history', n_history)::text, true);
  end if;
  return null;
end $$;
create trigger pdgeo_purge_started after insert on public.purge_runs
  for each row execute function private.area_names_on_purge_started();

create or replace function private.area_names_on_purge_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rep text := nullif(current_setting('tonightly.area_names_purge_report', true), '');
begin
  if rep is not null and new.finished_at is not null and old.finished_at is null then
    new.report := coalesce(new.report, '{}'::jsonb) || rep::jsonb;
    perform set_config('tonightly.area_names_purge_report', '', true);
  end if;
  return new;
end $$;
create trigger pdgeo_purge_report before update of finished_at, report on public.purge_runs
  for each row execute function private.area_names_on_purge_report();

revoke execute on function private.area_names_on_purge_started(), private.area_names_on_purge_report()
  from public, anon, authenticated, service_role;
