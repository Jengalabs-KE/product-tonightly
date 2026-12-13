-- pdgmp: the Google Maps public place pages source (DECISIONS 46, plan/19 item 2.14 b).
-- services/gmaps is the job. Its clearance record (services/gmaps/clearance.json, 8 Dec 2026) says
-- Google's Maps terms forbid this use, so the job makes no request. This migration gives it what any
-- source needs before it may ever run: a source row that starts paused (the kill switch), a takedown
-- list that no write from this source can get round, a one-place takedown step, and read rules that
-- keep this source's rows off the public API (plan/18: Google content never on a non-Google map).
-- Removing the whole source: private.purge_source(<this source's id>), as for every source.

-- 1. The source row, paused. Fixed id so the read rules below need no lookup a visitor cannot make.
insert into public.sources (id, key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule, paused)
values ('5e0d0000-0000-4000-8000-0000000000a1', 'google_maps_web', 'site',
        'Google Maps public place pages (credit: Google Maps)', 'https://www.google.com/maps/place/',
        'public_page', 4, 0.6, 'nightly, at most 40 pages, one page every 15 s', true)
on conflict (key) do nothing;

-- 2. Takedowns: a place on this list never gets a value from this source again, under any Google ID.
create table public.gmaps_web_takedowns (
  id                   uuid primary key default gen_random_uuid(),
  place_id             uuid references public.places (id) on delete set null,
  google_place_id      text,
  name_key             text,              -- lower-case name at takedown time, for the new-ID check
  lat                  double precision,
  lng                  double precision,
  takedown_request_id  uuid references public.takedown_requests (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  -- name_key keeps the row valid when a listed place with no known Google ID is later deleted.
  check (place_id is not null or google_place_id is not null or name_key is not null)
);
create index gmaps_web_takedowns_place_idx on public.gmaps_web_takedowns (place_id);
create index gmaps_web_takedowns_gid_idx on public.gmaps_web_takedowns (google_place_id);
create trigger gmaps_web_takedowns_touch before update on public.gmaps_web_takedowns
  for each row execute function public.touch_updated_at();
alter table public.gmaps_web_takedowns enable row level security;
create policy gmaps_web_takedowns_staff_read on public.gmaps_web_takedowns for select to authenticated
  using (private.is_staff(array['ops', 'curator', 'founder']));
revoke all on public.gmaps_web_takedowns from anon, authenticated;
grant select on public.gmaps_web_takedowns to authenticated;
grant all on public.gmaps_web_takedowns to service_role;

-- 3. No row from this source for a taken-down place, in any table that records where a row came
-- from. Error 55000, like a stopped source, so the job reads it as "skip", never as bad data.
create or replace function private.gmaps_web_refuse_taken_down() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  j jsonb := to_jsonb(new);
  ours boolean;
  ext text;
begin
  ours := case tg_table_name
            when 'place_sources' then j ->> 'source' = 'google_maps_web'
            when 'place_external_ids' then j ->> 'system' = 'google_maps_web'
            else j ->> 'source_id' = '5e0d0000-0000-4000-8000-0000000000a1' end;
  if not ours then
    return new;
  end if;
  ext := case tg_table_name when 'place_sources' then j ->> 'source_id'
                            when 'place_external_ids' then j ->> 'external_id' end;
  if exists (select 1 from public.gmaps_web_takedowns t
             where t.place_id = (j ->> 'place_id')::uuid or (ext is not null and t.google_place_id = ext)) then
    raise exception 'place % was taken down: nothing from google_maps_web is stored for it in %', j ->> 'place_id', tg_table_name
      using errcode = 'object_not_in_prerequisite_state';
  end if;
  return new;
end $$;

-- On field values, only a new value or a move counts: recompute flips is_current on existing rows.
-- The WHEN clauses keep every other source's rows (the bulk loads) out of the function.
create trigger place_field_values_gmaps_web_takedown before insert or update of place_id, value, source_id on public.place_field_values
  for each row when (new.source_id = '5e0d0000-0000-4000-8000-0000000000a1'::uuid)
  execute function private.gmaps_web_refuse_taken_down();
create trigger place_ratings_external_gmaps_web_takedown before insert or update on public.place_ratings_external
  for each row when (new.source_id = '5e0d0000-0000-4000-8000-0000000000a1'::uuid)
  execute function private.gmaps_web_refuse_taken_down();
create trigger place_sources_gmaps_web_takedown before insert or update on public.place_sources
  for each row when (new.source = 'google_maps_web')
  execute function private.gmaps_web_refuse_taken_down();
create trigger place_external_ids_gmaps_web_takedown before insert or update on public.place_external_ids
  for each row when (new.system = 'google_maps_web')
  execute function private.gmaps_web_refuse_taken_down();

-- 4. Take one place down: list it, delete every row this source gave it, recompute what is shown.
-- Other sources' values stay. Returns what was removed (kept in the audit log too).
create or replace function private.gmaps_web_takedown(p_place uuid, p_google_id text default null,
                                                     p_request uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  src constant uuid := '5e0d0000-0000-4000-8000-0000000000a1';
  fields text[];
  n bigint;
  rep jsonb := '{}'::jsonb;
begin
  if p_place is null and p_google_id is null then
    raise exception 'name a place or a Google place ID';
  end if;
  if p_place is null then
    select place_id into p_place from public.place_external_ids
     where system in ('google_maps_web', 'google') and external_id = p_google_id limit 1;
  end if;
  if p_google_id is null then
    select external_id into p_google_id from public.place_external_ids
     where place_id = p_place and system in ('google_maps_web', 'google')
     order by (system = 'google_maps_web') desc limit 1;
  end if;
  insert into public.gmaps_web_takedowns (place_id, google_place_id, name_key, lat, lng, takedown_request_id)
  select p_place, p_google_id, lower(p.name), extensions.st_y(p.location::extensions.geometry),
         extensions.st_x(p.location::extensions.geometry), p_request
    from (select 1) one left join public.places p on p.id = p_place;

  if p_place is not null then
    select coalesce(array_agg(distinct field), '{}') into fields
      from public.place_field_values where place_id = p_place and source_id = src;
    delete from public.place_field_values where place_id = p_place and source_id = src;
    get diagnostics n = row_count; rep := rep || jsonb_build_object('place_field_values', n);
    delete from public.place_ratings_external where place_id = p_place and source_id = src;
    get diagnostics n = row_count; rep := rep || jsonb_build_object('place_ratings_external', n);
    delete from public.place_sources where place_id = p_place and source = 'google_maps_web';
    get diagnostics n = row_count; rep := rep || jsonb_build_object('place_sources', n);
    delete from public.place_external_ids where place_id = p_place and system = 'google_maps_web';
    get diagnostics n = row_count; rep := rep || jsonb_build_object('place_external_ids', n);
    if cardinality(fields) > 0 then
      perform private.recompute_place_fields(p_place, fields);
    end if;
  end if;
  rep := rep || jsonb_build_object('place', p_place, 'google_place_id', p_google_id);
  perform private.log('gmaps_web_takedown', 'places', coalesce(p_place::text, p_google_id), rep);
  return rep;
end $$;

-- 5. plan/18: this source's ratings and outside IDs are never read by visitors or app users.
create policy place_ratings_external_no_gmaps_web on public.place_ratings_external as restrictive
  for select to anon, authenticated
  using (source_id <> '5e0d0000-0000-4000-8000-0000000000a1'::uuid);
create policy place_external_ids_no_gmaps_web on public.place_external_ids as restrictive
  for select to anon, authenticated
  using (system <> 'google_maps_web');

revoke execute on function private.gmaps_web_refuse_taken_down(),
  private.gmaps_web_takedown(uuid, text, uuid) from public, anon, authenticated, service_role;
grant execute on function private.gmaps_web_takedown(uuid, text, uuid) to service_role;
