-- City pack (pex25): add a city to public.cities from one call, never launched.
-- Used by `python -m tonightly_ingest.city load`. It only inserts. A city that exists is left as it
-- is (Nairobi stays untouched), so a rerun writes nothing. Re-runnable: create or replace.

-- One point, one city. Two city boxes may not overlap or touch, so the place trigger can never
-- have two cities to pick from. Checked on every insert and every change of a box, even for a
-- draft city. A lock makes two registrations at once take turns.
create or replace function private.city_bbox_no_overlap() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_other text;
begin
  if new.bbox is null then
    return new;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('public.cities.bbox'));
  -- The row itself (same id) and a row with the same slug (an insert that "on conflict do nothing"
  -- will skip) are left out, so registering the same city twice is not an error.
  select c.slug into v_other from public.cities c
   where c.bbox is not null and c.id <> new.id and c.slug <> new.slug
     and extensions.st_intersects(c.bbox, new.bbox)
   order by c.slug limit 1;
  if v_other is not null then
    raise exception 'city box for % overlaps or touches the box of city %', new.slug, v_other
      using errcode = '23P01';
  end if;
  return new;
end $$;

revoke execute on function private.city_bbox_no_overlap() from public, anon, authenticated;

drop trigger if exists cities_bbox_no_overlap on public.cities;
create trigger cities_bbox_no_overlap before insert or update of bbox on public.cities
  for each row execute function private.city_bbox_no_overlap();

-- The place trigger (from 20261130101200_b08_13_b11_areas.sql), with one change: when more than one
-- city box covers a point, the city whose slug sorts first wins, every time.
create or replace function private.place_set_city_area() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.city_id is null then
    select c.id into new.city_id from public.cities c
     where c.bbox is not null and extensions.st_covers(c.bbox, new.location)
     order by c.slug limit 1;
  end if;
  if new.area_id is null and new.city_id is not null then
    select a.id into new.area_id from public.areas a
     where a.city_id = new.city_id and a.polygon is not null and extensions.st_covers(a.polygon, new.location)
     order by a.priority limit 1;
  end if;
  return new;
end $$;

create or replace function private.city_pack_register(
  p_slug text, p_name text, p_country text, p_time_zone text, p_currency text,
  p_south double precision, p_west double precision, p_north double precision, p_east double precision
) returns table (city_id uuid, created boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  -- The same rules as the city file check in services/ingest (tonightly_ingest/city.py).
  if p_slug is null or p_slug !~ '^[a-z0-9-]+$' then
    raise exception 'city_pack_register: slug may only hold lower-case letters, digits and -' using errcode = '22023';
  end if;
  if p_name is null or btrim(p_name) = '' then
    raise exception 'city_pack_register: name is empty' using errcode = '22023';
  end if;
  if p_country is null or p_country !~ '^[A-Z]{2}$' then
    raise exception 'city_pack_register: country must be two capital letters' using errcode = '22023';
  end if;
  if p_currency is null or p_currency !~ '^[A-Z]{3}$' then
    raise exception 'city_pack_register: currency must be three capital letters' using errcode = '22023';
  end if;
  if p_time_zone is null or not exists (select 1 from pg_catalog.pg_timezone_names n where n.name = p_time_zone) then
    raise exception 'city_pack_register: unknown time zone %', p_time_zone using errcode = '22023';
  end if;
  if p_south is null or p_west is null or p_north is null or p_east is null
     or p_south < -90 or p_north > 90 or p_west < -180 or p_east > 180 then
    raise exception 'city_pack_register: box is missing or outside the world' using errcode = '22023';
  end if;
  if not p_south < p_north then
    raise exception 'city_pack_register: box needs south below north' using errcode = '22023';
  end if;
  if not p_west < p_east then
    raise exception 'city_pack_register: box needs west below east' using errcode = '22023';
  end if;

  insert into public.cities (slug, name, country, time_zone, currency, bbox, centre, launched)
  values (
    p_slug, btrim(p_name), p_country, p_time_zone, p_currency,
    extensions.st_makeenvelope(p_west, p_south, p_east, p_north, 4326)::extensions.geography,
    extensions.st_centroid(
      extensions.st_makeenvelope(p_west, p_south, p_east, p_north, 4326))::extensions.geography,
    false)
  on conflict (slug) do nothing
  returning id into v_id;

  if v_id is not null then
    return query select v_id, true;
  else
    return query select c.id, false from public.cities c where c.slug = p_slug;
  end if;
end $$;

revoke execute on function private.city_pack_register(
  text, text, text, text, text, double precision, double precision, double precision, double precision
) from public, anon, authenticated;
grant execute on function private.city_pack_register(
  text, text, text, text, text, double precision, double precision, double precision, double precision
) to service_role;
