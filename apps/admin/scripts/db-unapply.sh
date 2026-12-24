#!/usr/bin/env bash
# Takes this branch's b21 migration back off the shared local database (the opposite of db-apply.sh):
# drops its views, functions and guard triggers, the local second-factor row, and puts B08's own
# private.is_staff back. Run it when you stop working on B21 so other sessions see plain B08.
set -euo pipefail
CONTAINER="${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}"
docker exec -i "$CONTAINER" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 --single-transaction <<'SQL'
drop view if exists public.admin_queue, public.admin_quality_by_area, public.admin_spend_daily, public.admin_source_stats;
-- pwfix-history: its view. Its function is admin_* and goes below.
drop view if exists public.admin_place_trail;
-- pwfix-staffadd: its view. Its function is admin_* and goes below.
drop view if exists public.admin_staff_names;
-- ps2011 (Data quality by area, the hand check): its views and tables. Its two functions are admin_* and go below.
-- pu2 (Data quality by source): everything its migration (…_pu2_01_source_quality.sql) adds or changes.
--   views: admin_source_quality, admin_source_quality_areas
--   trigger and functions of the kill switch: sources_pu2_switched, pu2_source_switched, pu2_show_again,
--     place_source_off, plan_kept_place, event_source_live, source_quality_extra, pu2_purge_remembers, pu2_spot_lost
--   B27's b27_show_again, put back as b27_01 wrote it
--   table: private.source_switched_off_places (places it hid are shown again first, as the switch would)
--   changed policy and function put back as B08 wrote them: places_read, events_read, event_is_live
--   indexes on the optional trend tables: *_pu2_source_idx
drop view if exists public.admin_source_quality, public.admin_source_quality_areas;
-- The two guards go first: left in place they would block the "show again" updates below.
drop trigger if exists places_pu2_keep_off on public.places;
drop trigger if exists events_pu2_keep_off on public.events;
do $$ begin
  if to_regclass('private.source_switched_off_events') is not null then
    update public.events e set listing_status = 'live'
      from private.source_switched_off_events h
     where h.event_id = e.id and e.listing_status = 'hidden'
       and private.admin_takedown_hold('events', e.id) is null
       and not exists (select 1 from public.merges m where m.merged_id = e.id and m.undone_at is null);
  end if;
end $$;
do $$ begin
  if to_regclass('private.source_switched_off_places') is not null then
    update public.places p set listing_status = 'live'
      from private.source_switched_off_places h
     where h.place_id = p.id and p.listing_status = 'hidden'
       and private.admin_takedown_hold('places', p.id) is null
       and not exists (select 1 from public.merges m where m.merged_id = p.id and m.undone_at is null);
  end if;
end $$;
drop trigger if exists sources_pu2_switched on public.sources;
drop trigger if exists event_sources_pu2_changed on public.event_sources;
drop trigger if exists purge_runs_pu2_started on public.purge_runs;
drop trigger if exists a_pu2_purge_remembers on public.purge_runs;
-- B27's show-again as b27_01 wrote it.
create or replace function private.b27_show_again() returns integer
language plpgsql security definer set search_path = '' as $f$
declare n integer;
begin
  with back as (
    update public.places p set listing_status = 'live'
      from public.vendor_switched_off_places h
     where h.place_id = p.id and p.listing_status = 'hidden'
       and private.admin_takedown_hold('places', p.id) is null
       and not exists (select 1 from public.merges m where m.merged_id = p.id and m.undone_at is null)
       and not private.b27_needs_hiding(p.id)
    returning p.id)
  select count(*) into n from back;
  delete from public.vendor_switched_off_places h
   using public.places p
   where p.id = h.place_id
     and (p.listing_status <> 'hidden'
          or exists (select 1 from public.merges m where m.merged_id = p.id and m.undone_at is null));
  return n;
end $f$;
drop policy if exists places_read on public.places;
create policy places_read on public.places for select to anon, authenticated
  using (listing_status = 'live' or private.is_staff());
drop policy if exists events_read on public.events;
create policy events_read on public.events for select to anon, authenticated
  using (listing_status = 'live' or private.is_staff());
create or replace function private.event_is_live(e uuid) returns boolean
language sql stable security definer set search_path = '' as $f$
  select exists (select 1 from public.events where id = e and listing_status = 'live')
$f$;
drop function if exists private.plan_kept_place(uuid), private.event_source_live(uuid), private.pu2_source_switched(),
  private.pu2_show_again(), private.place_source_off(uuid), private.source_quality_extra(uuid);
drop function if exists private.pu2_event_sources_changed(), private.pu2_sync_event(uuid), private.pu2_backfill(), private.pu2_purge_started(),
  private.pu2_purge_remembers(), private.place_open_to_plan(uuid, uuid), private.pu2_spot_lost(uuid);
drop trigger if exists sources_pu2_serialise on public.sources;
drop trigger if exists place_field_values_pu2_lost on public.place_field_values;
drop trigger if exists place_field_values_pu2_named on public.place_field_values;
drop function if exists private.pu2_one_switch_at_a_time(), private.pu2_keep_place_off(), private.pu2_keep_event_off(),
  private.pu2_place_name_changed(), private.pu2_decided(text, uuid);
drop table if exists private.source_switched_off_places, private.source_switched_off_events;
-- places_pins and place_category_counts as schema_v0 wrote them: without the listing_status line.
create or replace function public.places_pins(
  min_lng double precision, min_lat double precision, max_lng double precision, max_lat double precision, cats text[] default null
) returns jsonb language sql stable set search_path = '' as $f$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'n', p.name, 'c', p.category, 's', p.subcategory,
           'x', round(extensions.st_x(p.location::extensions.geometry)::numeric, 6),
           'y', round(extensions.st_y(p.location::extensions.geometry)::numeric, 6), 'a', p.address)), '[]'::jsonb)
  from public.places p
  where p.status <> 'closed_permanently'
    and p.location operator(extensions.&&) extensions.st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::extensions.geography
    and (cats is null or p.category = any (cats))
$f$;
create or replace function public.place_category_counts(
  min_lng double precision, min_lat double precision, max_lng double precision, max_lat double precision
) returns table (category text, count bigint) language sql stable set search_path = '' as $f$
  select p.category, count(*) from public.places p
  where p.status <> 'closed_permanently'
    and p.location operator(extensions.&&) extensions.st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::extensions.geography
  group by p.category order by count(*) desc
$f$;
drop index if exists ranking.ranking_tiktok_trend_counts_pu2_source_idx, public.public_discovery_trend_tag_days_pu2_source_idx,
  public.public_discovery_trend_venue_days_pu2_source_idx, public.public_discovery_trend_area_days_pu2_source_idx,
  public.public_discovery_trend_own_posts_pu2_source_idx;
drop view if exists public.admin_quality_coverage, public.admin_quality_area_categories, public.admin_quality_area_sources;
drop view if exists private.quality_event_area, private.quality_drawable, private.quality_place_area, private.quality_area_rows;
drop table if exists public.hand_check_items, public.hand_check_runs;
drop trigger if exists places_keep_removed on public.places;
drop trigger if exists events_keep_removed on public.events;
drop trigger if exists place_sources_keep_removed on public.place_sources;
drop trigger if exists place_photos_keep_removed on public.place_photos;
drop trigger if exists place_ratings_external_keep_removed on public.place_ratings_external;
drop trigger if exists place_review_excerpts_keep_removed on public.place_review_excerpts;
drop trigger if exists place_field_values_keep_removed on public.place_field_values;
drop trigger if exists event_sources_keep_removed on public.event_sources;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'private' and p.proname like 'admin\_%' loop
    execute 'drop function ' || f::text;
  end loop;
end $$;
delete from public.app_config where scope = 'global' and key = 'admin.require_aal2';
-- B08's own is_staff, as b21 found it (b21 adds the active-account and second-factor checks).
create or replace function private.is_staff(roles text[] default null) returns boolean
language sql stable security definer set search_path = '' as $f$
  select exists (select 1 from public.staff_roles s
                 where s.user_id = auth.uid() and (roles is null or s.role = any (roles)))
$f$;
SQL
echo "b21 migration taken off the shared local database."
