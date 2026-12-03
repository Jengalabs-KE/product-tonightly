-- City pack (pex25): add a city to public.cities from one call, never launched.
-- Used by `python -m tonightly_ingest.city load`. It only inserts. A city that exists is left as it
-- is (Nairobi stays untouched), so a rerun writes nothing. Re-runnable: create or replace.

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
