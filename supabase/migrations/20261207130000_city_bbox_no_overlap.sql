-- City boxes never overlap, and a place always gets the same city (from pex25 fix1).
-- Every statement is create or replace / drop if exists, so the same SQL arriving again with the
-- city pack is harmless.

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
