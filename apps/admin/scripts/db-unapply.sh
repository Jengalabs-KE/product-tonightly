#!/usr/bin/env bash
# Takes this branch's b21 migration back off the shared local database (the opposite of db-apply.sh):
# drops its views, functions and guard triggers, the local second-factor row, and puts B08's own
# private.is_staff back. Run it when you stop working on B21 so other sessions see plain B08.
set -euo pipefail
CONTAINER="${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}"
docker exec -i "$CONTAINER" psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 --single-transaction <<'SQL'
drop view if exists public.admin_queue, public.admin_quality_by_area, public.admin_spend_daily, public.admin_source_stats;
-- ps2011 (Data quality by area, the hand check): its views and tables. Its two functions are admin_* and go below.
-- pu2 (Data quality by source): its two views go first; its helper function is admin_* and goes below.
drop view if exists public.admin_source_quality, public.admin_source_quality_areas;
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
