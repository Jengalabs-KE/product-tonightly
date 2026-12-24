-- pxanyage2: casinos, betting shops and strip clubs are not in the app (docs/product/27-store-age-rating.md).
-- The importers skip them. This is the second line: whoever writes one (an importer, a curator, a venue, a
-- member), it is never listed, and no read gives it. Nothing is deleted.
--
-- A place that was filed as one by mistake: put its kind right, then list it again in the console.
--
-- Safe to run twice.

-- The one list. packages/core/src/categories.ts and services/ingest/tonightly_ingest/categories.py have the
-- same one, and tests keep the three in step.
create or replace function private.is_kept_out(subcategory text) returns boolean
language sql immutable parallel safe as $$
  select btrim(regexp_replace(lower(coalesce(subcategory, '')), '[^a-z0-9]+', '_', 'g'), '_')
         in ('casino', 'casinos', 'gambling', 'adult_gaming_centre',
             'betting', 'betting_center', 'betting_centre', 'betting_shop', 'off_track_betting', 'bookmaker', 'bookmakers',
             'lottery', 'lottery_vendor', 'lottery_retailer',
             'adult_entertainment', 'adult_entertainment_venue', 'strip_club', 'strip_clubs', 'stripclub', 'gentlemens_club')
$$;
revoke all on function private.is_kept_out(text) from public;
-- The read rules below run as the caller, signed out too.
grant execute on function private.is_kept_out(text) to anon, authenticated, service_role;

-- Never a going-out place: feeds, search and lists. As in ps13, plus the last line.
create or replace function private.is_going_out(category text, subcategory text) returns boolean
language sql immutable parallel safe as $$
  select coalesce(category in ('food', 'drinks', 'nightlife', 'events', 'hospitality', 'business', 'family', 'culture',
                               'wellness', 'getaways'), false)
     and btrim(regexp_replace(lower(coalesce(subcategory, '')), '[^a-z0-9]+', '_', 'g'), '_')
         not in ('coworking', 'coworking_space', 'business_center', 'business_centre')
     and not private.is_kept_out(subcategory)
$$;

-- Read ---------------------------------------------------------------------------------------------------
create or replace function private.place_is_live(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.places where id = p and listing_status = 'live' and not private.is_kept_out(subcategory))
$$;

-- As in pu2, plus the kind. A plan that already chose one does not see it either. Staff do, to put it right.
drop policy if exists places_read on public.places;
create policy places_read on public.places for select to anon, authenticated
  using (((listing_status = 'live' or private.plan_kept_place(id)) and not private.is_kept_out(subcategory)) or private.is_staff());

-- Write --------------------------------------------------------------------------------------------------
-- Many reads ask only whether a listing is live, so one of these is never live. Named to run last, after
-- every other rule that may set a listing live.
create or replace function private.pxanyage2_place_kept_out() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.listing_status := 'hidden';
  return new;
end $$;
drop trigger if exists places_zzz_kept_out on public.places;
create trigger places_zzz_kept_out before insert or update on public.places
  for each row when (new.listing_status = 'live' and private.is_kept_out(new.subcategory))
  execute function private.pxanyage2_place_kept_out();

-- An event at one, or that is one, is not listed either.
create or replace function private.pxanyage2_event_kept_out() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from unnest(new.subcategories) s where private.is_kept_out(s))
     or exists (select 1 from public.places p where p.id = new.place_id and private.is_kept_out(p.subcategory)) then
    new.listing_status := 'hidden';
  end if;
  return new;
end $$;
drop trigger if exists events_zzz_kept_out on public.events;
create trigger events_zzz_kept_out before insert or update of listing_status, place_id, subcategories on public.events
  for each row when (new.listing_status = 'live') execute function private.pxanyage2_event_kept_out();

-- A listed place that turns out to be one takes its events with it.
create or replace function private.pxanyage2_place_events_off() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.events set listing_status = 'hidden' where place_id = new.id and listing_status = 'live';
  return null;
end $$;
drop trigger if exists places_zzz_kept_out_events on public.places;
create trigger places_zzz_kept_out_events after update of subcategory on public.places
  for each row when (private.is_kept_out(new.subcategory) and not private.is_kept_out(old.subcategory))
  execute function private.pxanyage2_place_events_off();

revoke execute on function private.pxanyage2_place_kept_out(), private.pxanyage2_event_kept_out(), private.pxanyage2_place_events_off()
  from public, anon, authenticated;

-- What is there already ----------------------------------------------------------------------------------
update public.places set listing_status = 'hidden' where listing_status = 'live' and private.is_kept_out(subcategory);
update public.events e set listing_status = 'hidden'
 where e.listing_status = 'live'
   and (exists (select 1 from unnest(e.subcategories) s where private.is_kept_out(s))
        or exists (select 1 from public.places p where p.id = e.place_id and private.is_kept_out(p.subcategory)));
