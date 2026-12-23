#!/usr/bin/env bash
# Runs B08's pgTAP suite (supabase/tests) against the shared local database twice: as it is, and
# with this branch's b21 migrations applied first. Each run is one transaction per test file that
# is rolled back (pgTAP is created inside it), so nothing is left behind and nothing is reset.
# Prints the checks that fail only with the b21 migrations. Exit 1 if there are any.
#
# The shared database is not empty (Nairobi places, other sessions' rows), so a few B08 checks may
# fail in both runs; only the difference matters here. On a fresh `supabase db reset` use
# `supabase test db` instead.
set -euo pipefail
cd "$(dirname "$0")/../../.."
CONTAINER="${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}"
WORK="/tmp/b21-suite-$$"

docker exec "$CONTAINER" mkdir -p "$WORK"
docker cp supabase/tests/. "$CONTAINER:$WORK/tests"
docker exec -i "$CONTAINER" sh -c "cat > $WORK/b21.sql" < <(cat supabase/migrations/*_b21_*.sql supabase/migrations/*_ps2011_*.sql supabase/migrations/*_pu2_*.sql)
# "Without b21" must really be without it, even when db-apply.sh has put it on the shared database:
# its views, functions and the local second-factor row are dropped inside the rolled-back transaction.
docker exec -i "$CONTAINER" sh -c "cat > $WORK/drop-b21.sql" <<'SQL'
drop view if exists public.admin_queue, public.admin_quality_by_area, public.admin_spend_daily, public.admin_source_stats;
drop view if exists public.admin_source_quality, public.admin_source_quality_areas;
-- pu2: its trigger, functions, table and indexes go; B08's own places_read, events_read and event_is_live come back.
-- (Same list as db-unapply.sh. Places it hid need no un-hiding here: the whole run is rolled back.)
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
drop trigger if exists places_pu2_keep_off on public.places;
drop trigger if exists events_pu2_keep_off on public.events;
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

run() {
  local with="$1" file="$2"
  # Short timeouts: this is the shared database; never hold or wait on other sessions' locks for long.
  local pre="begin; set client_min_messages = error; set local statement_timeout = '90s'; set local lock_timeout = '5s'; create extension if not exists pgtap with schema extensions;"
  if [ "$with" = yes ]; then pre="$pre \\i $WORK/b21.sql"; else pre="$pre \\i $WORK/drop-b21.sql"; fi
  docker exec -i "$CONTAINER" sh -c "cd $WORK/tests && { printf '%s\n' \"$pre\"; cat $file; } | psql -U postgres -d postgres -X -q -At -v ON_ERROR_STOP=0 2>&1" \
    | grep -E '^(not ok|ok) ' | sed -E 's/^(not ok|ok) [0-9]+ - /\1 /' || true
}

status=0
# 005 purges the whole Overture source (57,837 places on the shared database): minutes of locks on
# every place. It needs an empty database; run it with `supabase test db` after a reset.
SKIP="${B21_SUITE_SKIP:-005_purge_drill_test.sql}"
for f in $(docker exec "$CONTAINER" sh -c "ls $WORK/tests" | grep -E '^[0-9].*_test\.sql$' | grep -v -x -F -f <(tr ' ' '\n' <<<"$SKIP")); do
  base=$(run no "$f")
  with=$(run yes "$f")
  nb=$(grep -c '^ok ' <<<"$base" || true); fb=$(grep -c '^not ok ' <<<"$base" || true)
  nw=$(grep -c '^ok ' <<<"$with" || true); fw=$(grep -c '^not ok ' <<<"$with" || true)
  new=$(comm -13 <(grep '^not ok ' <<<"$base" | sort) <(grep '^not ok ' <<<"$with" | sort) || true)
  printf '%-40s without b21: %4s ok %3s failed | with b21: %4s ok %3s failed\n' "$f" "$nb" "$fb" "$nw" "$fw"
  if [ -n "$new" ]; then
    status=1
    echo "  fails only with b21:"; sed 's/^/    /' <<<"$new"
  fi
done
# The copies stay in the container's /tmp (made-up test data only); a container restart clears them.
exit $status
