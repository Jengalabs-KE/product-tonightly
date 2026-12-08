-- pu2 (plan/19 row U2; built on ps2011, row 2.11): the admin data-quality page per source.
--
-- ps2011 answers "how good is the data in each area". This answers "how is each source doing": for
-- every source its state, the newest row it stored, how many rows it stored, the last run the database
-- recorded, and its coverage by the same ten area rows ps2011 uses. Counts and times only; no person's
-- data, no reviewer, poster or handle.
--
-- What "last run" is here. The scraper jobs of plan/19 row 2.12 keep their run record in a file on the
-- server, which the database cannot see. So this shows only what the database really holds:
--   * the newest row the source stored, in any table that records its source ("last data received");
--   * the newest run in public.discovery_runs (started and finished), where a job writes one.
-- A time is never filled in when nothing was stored.
--
-- Rights: the same as ps2011's views. The views run as their owner and check the caller with
-- private.is_staff (curator, ops or founder; an active account; the second factor). Nothing is granted
-- to anon, and no table is written here.
--
-- The kill switch is public.sources.paused, changed through the existing source.update action (B21).
-- Read paths that honour it, and the gaps found while building this page, are listed at the end.
--
-- Idempotent (create or replace), so the admin test harness can apply it again inside its rolled-back
-- transaction.

-- Tables that other branches add (the TikTok trend counts of pdttc, the Instagram trend counts of pdig)
-- may not exist yet where this runs, and a view cannot name a table that is missing. This reads them
-- only when they are there. The table names are a fixed list, never input.
create or replace function private.admin_source_extra_newest(p_source uuid)
returns table (extra_rows bigint, extra_newest timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  t record;
  n bigint;
  newest timestamptz;
begin
  extra_rows := 0;
  extra_newest := null;
  -- Tables with source_id uuid.
  for t in select * from (values ('ranking.tiktok_trend_counts', 'fetched_at')) as x(tbl, col) loop
    if to_regclass(t.tbl) is not null then
      execute format('select count(*), max(%I) from %s where source_id = $1', t.col, t.tbl) into n, newest using p_source;
      extra_rows := extra_rows + coalesce(n, 0);
      extra_newest := greatest(extra_newest, newest);
    end if;
  end loop;
  -- The Instagram trend tables name their source by the discovery source's text ID, which points at
  -- public.sources through discovery_sources.source_ref.
  for t in select * from (values ('public.discovery_trend_tag_days', 'fetched_at'), ('public.discovery_trend_venue_days', 'fetched_at'),
                                 ('public.discovery_trend_area_days', 'fetched_at'), ('public.discovery_trend_own_posts', 'fetched_at')) as x(tbl, col) loop
    if to_regclass(t.tbl) is not null then
      execute format('select count(*), max(c.%I) from %s c join public.discovery_sources d on d.id = c.source_id where d.source_ref = $1', t.col, t.tbl)
        into n, newest using p_source;
      extra_rows := extra_rows + coalesce(n, 0);
      extra_newest := greatest(extra_newest, newest);
    end if;
  end loop;
  return next;
end $$;

revoke execute on function private.admin_source_extra_newest(uuid) from public, anon, authenticated, service_role;

-- One row per source: its switches, rows stored, newest stored time and last recorded run ---------------
create or replace view public.admin_source_quality with (security_barrier = true) as
  with t as (
    select source_id, count(*) as n, max(fetched_at) as newest from public.place_field_values group by source_id
    union all
    select s.id, count(*), max(p.fetched_at) from public.place_sources p join public.sources s on s.key = p.source group by s.id
    union all
    select s.id, count(*), max(x.updated_at) from public.place_external_ids x join public.sources s on s.key = x.system group by s.id
    union all
    select source_id, count(*), max(updated_at) from public.place_ratings_external group by source_id
    union all
    select source_id, count(*), max(created_at) from public.place_review_excerpts group by source_id
    union all
    select source_id, count(*), max(created_at) from public.place_photos where source_id is not null group by source_id
    union all
    select source_id, count(*), max(greatest(last_checked, created_at)) from public.event_sources group by source_id
    union all
    select source_id, count(*), max(observed_at) from ranking.buzz_observations group by source_id
    union all
    select source_id, count(*), max(created_at) from public.venue_changes where source_id is not null group by source_id
    union all
    select source_id, count(*), max(fetched_at) from public.candidates group by source_id
  ), tot as (
    select source_id, sum(n)::bigint as stored_rows, max(newest) as newest_stored_at from t group by source_id
  ), run as (
    select source_id, count(*) as runs, max(started_at) as last_run_started_at, max(finished_at) as last_run_finished_at
      from public.discovery_runs group by source_id
  )
  select s.id as source_id, s.key, s.name, s.type, s.licence_class, s.risk_tier, s.schedule,
         s.paused, s.opted_out, s.human_only,
         coalesce(tot.stored_rows, 0) + coalesce(x.extra_rows, 0) as stored_rows,
         greatest(tot.newest_stored_at, x.extra_newest)           as newest_stored_at,
         coalesce(run.runs, 0)                                    as runs_recorded,
         run.last_run_started_at, run.last_run_finished_at
    from public.sources s
    left join tot on tot.source_id = s.id
    left join run on run.source_id = s.id
    left join lateral private.admin_source_extra_newest(s.id) x on true
   where private.is_staff(array['curator', 'ops', 'founder']) and true /* active account and second factor: checked inside private.is_staff */;

-- Coverage by area, beside ps2011's live places per area and source (admin_quality_area_sources) ----------
-- Live events the source gave (event_sources), and the places and events it gave buzz counts for in the
-- last seven days, by the same area rows. Only rows with something in them; the page fills in zeros for
-- every area row, so an area with nothing is "none", not a missing row.
create or replace view public.admin_source_quality_areas with (security_barrier = true) as
  with ev as (
    select e.city_id, e.area_key, so.key as source, count(distinct e.event_id) as events
      from public.event_sources es
      join public.sources so on so.id = es.source_id
      join private.quality_event_area e on e.event_id = es.event_id
     where e.listing_status = 'live'
     group by e.city_id, e.area_key, so.key
  ), tr as (
    select coalesce(pa.city_id, ea.city_id) as city_id, coalesce(pa.area_key, ea.area_key) as area_key,
           so.key as source, count(distinct o.item_id) as trend_items
      from ranking.buzz_observations o
      join public.sources so on so.id = o.source_id
      left join private.quality_place_area pa on o.kind = 'place' and pa.place_id = o.item_id
      left join private.quality_event_area ea on o.kind = 'event' and ea.event_id = o.item_id
     where o.observed_at > now() - interval '7 days'
       and coalesce(pa.city_id, ea.city_id) is not null
     group by 1, 2, 3
  )
  select coalesce(ev.city_id, tr.city_id) as city_id,
         coalesce(ev.area_key, tr.area_key) as area_key,
         coalesce(ev.source, tr.source) as source,
         coalesce(ev.events, 0) as events,
         coalesce(tr.trend_items, 0) as trend_items
    from ev
    full outer join tr on tr.city_id = ev.city_id and tr.area_key = ev.area_key and tr.source = ev.source
   where private.is_staff(array['curator', 'ops', 'founder']) and true /* active account and second factor: checked inside private.is_staff */;

revoke all on public.admin_source_quality, public.admin_source_quality_areas from public, anon, authenticated;
grant select on public.admin_source_quality, public.admin_source_quality_areas to authenticated;

comment on view public.admin_source_quality is
  'pu2: one row per source with its switches, rows stored, the newest stored time and the last run recorded in discovery_runs. Staff only.';
comment on view public.admin_source_quality_areas is
  'pu2: live events and recent buzz items per source and area row (beside admin_quality_area_sources, which has places). Staff only.';

-- Read paths and the kill switch (public.sources.paused; opted_out is read the same way) -----------------
-- Checked while building this page (apps/admin/test/db/sourcequality.test.ts has one test for each):
--   * Field values of places: private.recompute_place_fields takes winners only from sources that are not
--     paused or opted out, and pausing runs it at once. A field only the paused source gave is cleared.
--     GAP: name, category and location are required and stay as they were, so a place only a paused
--     source gave stays live with its name and point (a vendor source is the exception: b27 hides those).
--   * Ratings, review excerpts and photos: their read policies call private.source_readable. Honoured.
--     (A photo with no source is the venue's or a user's own and is not tied to a source.)
--   * Events: the events_read policy checks listing_status only. GAP: pausing a source does not hide the
--     events it found; only a purge does. A policy change is outside what this migration changes.
--   * Trend counts: ranking.record_buzz skips rows from a paused source, and the hourly ranking.refresh_buzz
--     and the trending reads join sources that are not paused. Honoured; a label already computed
--     disappears at the next hourly refresh, not at once.
--   * The TikTok trend counts (pdttc) and the Instagram trend counts (pdig) are service-key tables that no
--     public read path serves.
