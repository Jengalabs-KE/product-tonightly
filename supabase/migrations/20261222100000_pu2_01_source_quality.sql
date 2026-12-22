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
drop function if exists private.admin_source_extra_newest(uuid);
create or replace function private.source_quality_extra(p_source uuid)
returns table (extra_rows bigint, extra_newest timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  t record;
  n bigint;
  newest timestamptz;
begin
  extra_rows := 0;
  extra_newest := null;
  -- The view below calls this as the reader (a function's execute right is the caller's, not the view
  -- owner's), so it is granted to signed-in users and answers zero to anyone who is not staff.
  if not private.is_staff(array['curator', 'ops', 'founder']) then
    return next;
    return;
  end if;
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

revoke execute on function private.source_quality_extra(uuid) from public, anon, service_role;
grant execute on function private.source_quality_extra(uuid) to authenticated;

-- One row per source: its switches, rows stored, newest stored time and last recorded run ---------------
create or replace view public.admin_source_quality with (security_barrier = true) as
  -- Freshness takes only times a fetch wrote (pu2 fix1): a merge or hand edit that touches a row must not
  -- make a stopped scraper look fresh. The other tables count towards rows stored only (newest is null).
  with t as (
    select source_id, count(*) as n, max(fetched_at) as newest from public.place_field_values group by source_id
    union all
    select s.id, count(*), max(p.fetched_at) from public.place_sources p join public.sources s on s.key = p.source group by s.id
    union all
    select s.id, count(*), null::timestamptz from public.place_external_ids x join public.sources s on s.key = x.system group by s.id
    union all
    select source_id, count(*), null::timestamptz from public.place_ratings_external group by source_id
    union all
    select source_id, count(*), null::timestamptz from public.place_review_excerpts group by source_id
    union all
    select source_id, count(*), null::timestamptz from public.place_photos where source_id is not null group by source_id
    union all
    select source_id, count(*), max(last_checked) from public.event_sources group by source_id
    union all
    select source_id, count(*), max(observed_at) from ranking.buzz_observations group by source_id
    union all
    select source_id, count(*), null::timestamptz from public.venue_changes where source_id is not null group by source_id
    union all
    select source_id, count(*), null::timestamptz from public.candidates group by source_id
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
    left join lateral private.source_quality_extra(s.id) x on true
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

-- Index the optional trend tables by source where they exist, so the per-source counts above stay cheap on
-- the full load (pu2 fix1, review finding 6). A table another branch adds later gets no index from here.
do $$
declare t text;
begin
  foreach t in array array['ranking.tiktok_trend_counts', 'public.discovery_trend_tag_days', 'public.discovery_trend_venue_days',
                           'public.discovery_trend_area_days', 'public.discovery_trend_own_posts'] loop
    if to_regclass(t) is not null then
      execute format('create index if not exists %I on %s (source_id)', replace(t, '.', '_') || '_pu2_source_idx', t);
    end if;
  end loop;
end $$;

-- The kill switch for events (pu2 fix1, review finding 1) ----------------------------------------------
-- An event is shown only while at least one source that found it is neither paused nor opted out. An event
-- with no source row (a venue's own or a member's submission) is not tied to a source and is unchanged.
create or replace function private.event_source_live(e uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.event_sources es where es.event_id = e)
      or exists (select 1 from public.event_sources es join public.sources s on s.id = es.source_id
                  where es.event_id = e and not s.paused and not s.opted_out)
$$;
revoke execute on function private.event_source_live(uuid) from public;
grant execute on function private.event_source_live(uuid) to anon, authenticated;
-- The API's service key reads events too (Tilly) and skips row-level security, so it calls the helper itself.
-- B08's "grant ... on all functions in schema private" ran before this function existed.
grant execute on function private.event_source_live(uuid) to service_role;

create or replace function private.event_is_live(e uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events where id = e and listing_status = 'live') and private.event_source_live(e)
$$;

drop policy if exists events_read on public.events;
create policy events_read on public.events for select to anon, authenticated
  using ((listing_status = 'live' and private.event_source_live(id)) or private.is_staff());

-- The kill switch for places (pu2 fix1, review finding 2) ----------------------------------------------
-- A place whose name only paused or opted-out sources gave is hidden when the switch goes off, and shown
-- again when a switch comes back on and a live source names it. Vendor sources keep B27's own rule
-- (private.b27_source_switched); this covers every other source, Google Maps public pages included.
create table if not exists private.source_switched_off_places (
  place_id  uuid primary key references public.places (id) on delete cascade,
  source_id uuid references public.sources (id) on delete set null,
  hidden_at timestamptz not null default now()
);
create index if not exists source_switched_off_places_source_idx on private.source_switched_off_places (source_id);

create or replace function private.place_source_off(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                  where v.place_id = p and v.field = 'name' and (s.paused or s.opted_out))
     and not exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                      where v.place_id = p and v.field = 'name' and not s.paused and not s.opted_out)
$$;
revoke execute on function private.place_source_off(uuid) from public, anon, authenticated;

-- Shows again every place this switch hid that now has a live source, unless a takedown holds it or staff
-- merged it away (B27's guard still keeps a vendor-only place hidden). Rows go once the place is not hidden.
create or replace function private.pu2_show_again() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  with back as (
    update public.places p set listing_status = 'live'
      from private.source_switched_off_places h
     where h.place_id = p.id and p.listing_status = 'hidden'
       and private.admin_takedown_hold('places', p.id) is null
       and not exists (select 1 from public.merges m where m.merged_id = p.id and m.undone_at is null)
       and not private.place_source_off(p.id)
    returning p.id)
  select count(*) into n from back;
  delete from private.source_switched_off_places h
   using public.places p
   where p.id = h.place_id
     and (p.listing_status <> 'hidden'
          or exists (select 1 from public.merges m where m.merged_id = p.id and m.undone_at is null));
  return n;
end $$;
revoke execute on function private.pu2_show_again() from public, anon, authenticated;

-- Events a switch hid (pu2 fix3) -----------------------------------------------------------------------------
-- Many reads check only events.listing_status (the feeds and search, trending, notifications, "make a plan from
-- this", alerts). So the switch also writes the status, as it does for places, and remembers what it hid.
create table if not exists private.source_switched_off_events (
  event_id  uuid primary key references public.events (id) on delete cascade,
  hidden_at timestamptz not null default now()
);

-- Hides the event when no live source is left, and shows one this switch hid when a live source has it again,
-- unless a takedown holds it or staff merged it away. An event with no source row is never hidden here, and a
-- hidden one is not shown just because its source rows were removed.
create or replace function private.pu2_sync_event(e uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.event_sources es where es.event_id = e) then
    -- No source row left: the switch no longer speaks for this event, and its status stays as it is.
    delete from private.source_switched_off_events where event_id = e;
  elsif not private.event_source_live(e) then
    with hid as (
      update public.events set listing_status = 'hidden' where id = e and listing_status = 'live' returning id)
    insert into private.source_switched_off_events (event_id) select id from hid on conflict (event_id) do nothing;
  elsif exists (select 1 from private.source_switched_off_events h where h.event_id = e)
    and exists (select 1 from public.event_sources es join public.sources s on s.id = es.source_id
                 where es.event_id = e and not s.paused and not s.opted_out)
    and private.admin_takedown_hold('events', e) is null
    and not exists (select 1 from public.merges m where m.merged_id = e and m.undone_at is null) then
    update public.events set listing_status = 'live' where id = e and listing_status = 'hidden';
    delete from private.source_switched_off_events where event_id = e;
  end if;
end $$;
revoke execute on function private.pu2_sync_event(uuid) from public, anon, authenticated;

create or replace function private.pu2_event_sources_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then perform private.pu2_sync_event(old.event_id); end if;
  if tg_op <> 'DELETE' then perform private.pu2_sync_event(new.event_id); end if;
  return null;
end $$;
revoke execute on function private.pu2_event_sources_changed() from public, anon, authenticated;
drop trigger if exists event_sources_pu2_changed on public.event_sources;
create trigger event_sources_pu2_changed after insert or delete or update of event_id, source_id on public.event_sources
  for each row execute function private.pu2_event_sources_changed();

-- A purge (B08) pauses its source and then removes the rows. It does its own hiding and reports the count, so
-- what the switch has just hidden for this source is put back for the purge to judge: the purge hides what is
-- left with no source, and the trigger above hides again what only other switched-off sources still have.
create or replace function private.pu2_purge_started() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with back as (
    update public.events e set listing_status = 'live'
      from private.source_switched_off_events h
     where h.event_id = e.id and e.listing_status = 'hidden'
       and private.admin_takedown_hold('events', e.id) is null
       and exists (select 1 from public.event_sources es where es.event_id = e.id and es.source_id = new.source_id)
    returning e.id)
  delete from private.source_switched_off_events h using back where h.event_id = back.id;
  return null;
end $$;
revoke execute on function private.pu2_purge_started() from public, anon, authenticated;
drop trigger if exists purge_runs_pu2_started on public.purge_runs;
create trigger purge_runs_pu2_started after insert on public.purge_runs
  for each row execute function private.pu2_purge_started();

create or replace function private.pu2_source_switched() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.paused or new.opted_out) is distinct from (old.paused or old.opted_out) then
    perform private.pu2_sync_event(es.event_id)
       from (select distinct event_id from public.event_sources where source_id = new.id) es;
  end if;
  if new.type = 'vendor' then
    return null;  -- B27's trigger handles vendor places
  end if;
  if (new.paused or new.opted_out) and not (old.paused or old.opted_out) then
    with hid as (
      update public.places p set listing_status = 'hidden'
       where p.id in (select v.place_id from public.place_field_values v where v.source_id = new.id and v.field = 'name')
         and p.listing_status = 'live' and private.place_source_off(p.id)
      returning p.id)
    insert into private.source_switched_off_places (place_id, source_id) select id, new.id from hid
    on conflict (place_id) do nothing;
  elsif not (new.paused or new.opted_out) and (old.paused or old.opted_out) then
    perform private.pu2_show_again();
  end if;
  return null;
end $$;
revoke execute on function private.pu2_source_switched() from public, anon, authenticated;
drop trigger if exists sources_pu2_switched on public.sources;
create trigger sources_pu2_switched after update of paused, opted_out on public.sources
  for each row when (old.paused is distinct from new.paused or old.opted_out is distinct from new.opted_out)
  execute function private.pu2_source_switched();

-- Plans keep the places they chose (pu2 fix1a; narrowed in pu2 fix2, review finding 2) -----------------------
-- A place this switch hid stays readable to the members of a plan that is still running and chose it. The
-- plan must not be happened, cancelled or expired, and not more than 12 hours past its night (the end of its
-- agreed or proposed window, else the end of its plan date; a plan with no date has no time limit). The
-- place counts only through the plan's winning pitch (plans.decided_pitch_id, which the lock writes and a
-- re-pick clears) or, before any winner, an active pitch; or through a booking that is still live. The reader
-- must be an approved member who has not said "out". Nobody else new can read it. A place staff hid, a
-- takedown holds, or a merge removed is not covered: it must still be in the switched-off list and hidden.
create or replace function private.plan_kept_place(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.source_switched_off_places h
                  join public.places pl on pl.id = h.place_id
                 where h.place_id = p and pl.listing_status = 'hidden'
                   and private.admin_takedown_hold('places', p) is null
                   and not exists (select 1 from public.merges m where m.merged_id = p and m.undone_at is null))
     and exists (
       select 1 from public.plans pn
        where pn.status not in ('happened', 'cancelled', 'expired')
          and (coalesce(upper(pn.agreed_window), upper(pn.proposed_window), (pn.plan_date + 1)::timestamptz) is null
               or coalesce(upper(pn.agreed_window), upper(pn.proposed_window), (pn.plan_date + 1)::timestamptz)
                  + interval '12 hours' > now())
          and private.is_plan_member(pn.id)
          and not exists (select 1 from public.plan_members m
                           where m.plan_id = pn.id and m.user_id = auth.uid() and m.state = 'out')
          and (exists (select 1 from public.pitches pi
                        where pi.plan_id = pn.id and pi.place_id = p and pi.status = 'active'
                          and (pn.decided_pitch_id is null or pn.decided_pitch_id = pi.id))
               or exists (select 1 from public.bookings b
                           where b.plan_id = pn.id and b.place_id = p
                             and b.state not in ('declined', 'no_reply', 'expired', 'send_failed', 'withdrawn', 'cancelled_by_user',
                                                 'cancelled_by_venue', 'venue_opted_out', 'completed', 'no_show', 'released'))))
$$;
revoke execute on function private.plan_kept_place(uuid) from public;
grant execute on function private.plan_kept_place(uuid) to anon, authenticated;

drop policy if exists places_read on public.places;
create policy places_read on public.places for select to anon, authenticated
  using (listing_status = 'live' or private.is_staff() or private.plan_kept_place(id));

-- Sources switched off before this migration ----------------------------------------------------------------
-- The triggers see only new switches, so hide what an already paused or opted-out source alone gave. Safe to
-- run again.
create or replace function private.pu2_backfill() returns void
language plpgsql security definer set search_path = '' as $$
begin
  with hid as (
    update public.places p set listing_status = 'hidden'
     where p.listing_status = 'live'
       and p.id in (select v.place_id from public.place_field_values v join public.sources s on s.id = v.source_id
                     where v.field = 'name' and (s.paused or s.opted_out) and s.type <> 'vendor')
       and private.place_source_off(p.id)
    returning p.id)
  insert into private.source_switched_off_places (place_id) select id from hid on conflict (place_id) do nothing;
  perform private.pu2_sync_event(es.event_id)
     from (select distinct x.event_id from public.event_sources x join public.sources s on s.id = x.source_id
            where s.paused or s.opted_out) es;
end $$;
revoke execute on function private.pu2_backfill() from public, anon, authenticated;
select private.pu2_backfill();

-- The map and its counts show only listed places (pu2 fix3) -------------------------------------------------
-- They run as the reader, so without this a plan's member would see a kept place on the map for everyone's
-- areas, outside that plan. Same definitions as schema_v0, plus the listing_status line.
create or replace function public.places_pins(
  min_lng double precision, min_lat double precision,
  max_lng double precision, max_lat double precision,
  cats text[] default null
) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id,
           'n',  p.name,
           'c',  p.category,
           's',  p.subcategory,
           'x',  round(extensions.st_x(p.location::extensions.geometry)::numeric, 6),
           'y',  round(extensions.st_y(p.location::extensions.geometry)::numeric, 6),
           'a',  p.address)), '[]'::jsonb)
  from public.places p
  where p.listing_status = 'live'
    and p.status <> 'closed_permanently'
    and p.location operator(extensions.&&)
        extensions.st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::extensions.geography
    and (cats is null or p.category = any (cats))
$$;

create or replace function public.place_category_counts(
  min_lng double precision, min_lat double precision,
  max_lng double precision, max_lat double precision
) returns table (category text, count bigint)
language sql stable set search_path = '' as $$
  select p.category, count(*)
  from public.places p
  where p.listing_status = 'live'
    and p.status <> 'closed_permanently'
    and p.location operator(extensions.&&)
        extensions.st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::extensions.geography
  group by p.category
  order by count(*) desc
$$;

-- Booking a kept place (pu2 fix3) ---------------------------------------------------------------------------
-- The API books with the service key. A place a switch hid can be booked or looked up only for a plan that
-- already chose it (the winning pitch, an active pitch before any winner, or a booking of that plan). Every
-- other place is left to the caller's own rule.
create or replace function private.place_open_to_plan(p uuid, plan uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from private.source_switched_off_places h join public.places pl on pl.id = h.place_id
                      where h.place_id = p and pl.listing_status = 'hidden')
      or exists (select 1 from public.pitches pi join public.plans pn on pn.id = pi.plan_id
                  where pn.id = plan and pi.place_id = p and pi.status = 'active'
                    and (pn.decided_pitch_id is null or pn.decided_pitch_id = pi.id))
      or exists (select 1 from public.bookings b where b.plan_id = plan and b.place_id = p)
$$;
revoke execute on function private.place_open_to_plan(uuid, uuid) from public, anon, authenticated;
grant execute on function private.place_open_to_plan(uuid, uuid) to service_role;

-- Read paths and the kill switch (public.sources.paused; opted_out is read the same way) -----------------
-- apps/admin/test/db/sourcequality.test.ts has one test for each:
--   * Field values of places: private.recompute_place_fields takes winners only from sources that are not
--     paused or opted out, and pausing runs it at once. A field only the paused source gave is cleared.
--   * Places: a place only paused or opted-out sources named is hidden at once and shown again when a
--     source that names it is back on (above; B27 does the same for vendor sources). A plan that already
--     chose the place (active pitch or booking) keeps it: private.plan_kept_place lets that plan's approved
--     members read it through places_read, and nobody else. Other read paths that use private.place_is_live
--     (ratings, external ids and similar) still treat the place as hidden.
--   * Ratings, review excerpts and photos: their read policies call private.source_readable. Honoured.
--     (A photo with no source is the venue's or a user's own and is not tied to a source.)
--   * Events: hidden at once when no live source is left and shown again when one is back (above), so every
--     read that checks listing_status honours it. events_read and private.event_is_live check the sources too.
--   * The map (places_pins, place_category_counts) and places search list only live places, kept ones too.
--   * Booking routes refuse a hidden-by-switch place for a plan that did not choose it (place_open_to_plan).
--   * Trend counts: ranking.record_buzz skips rows from a paused source, and the hourly ranking.refresh_buzz
--     and the trending reads join sources that are not paused. Honoured; a label already computed
--     disappears at the next hourly refresh, not at once.
--   * The TikTok trend counts (pdttc) and the Instagram trend counts (pdig) are service-key tables that no
--     public read path serves.
