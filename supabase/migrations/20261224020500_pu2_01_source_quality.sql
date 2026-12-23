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
-- to anon. The views write nothing; the kill switch further down adds two tables, writes listing_status on
-- places and events, and replaces one console function of B21 and one of pxrep.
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

-- A purge replaces a map point no running source gives with the middle of the city (or 0, 0), and hides the place.
-- True while the place would still be shown there: the purge scrubbed it, or it stands on that point, and no
-- running source that private.recompute_place_fields would use gives a location. Nothing below shows such a place.
create or replace function private.pu2_spot_lost(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.places pl left join public.cities c on c.id = pl.city_id
     where pl.id = p
       and (exists (select 1 from public.vendor_scrubbed_places x where x.place_id = p)
            or extensions.st_equals(pl.location::extensions.geometry,
                 coalesce(extensions.st_centroid(c.bbox::extensions.geometry)::extensions.geography::extensions.geometry,
                          extensions.st_setsrid(extensions.st_makepoint(0, 0), 4326))))
       and not exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                        where v.place_id = p and v.field = 'location' and not s.paused and not s.opted_out
                          and private.own_market_on(s.id, pl.city_id, pl.country)))
$$;
revoke execute on function private.pu2_spot_lost(uuid) from public, anon, authenticated;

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
       and not private.pu2_spot_lost(p.id)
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

-- B27's show-again, copied whole; only the lines marked "pu2" are new. pu2 runs it on every switch-on, so a
-- place with no name from a running source (its values taken down or deleted while its source was paused) has
-- to stay hidden: with no vendor or own value left, b27_needs_hiding no longer says so.
create or replace function private.b27_show_again() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  with back as (
    update public.places p set listing_status = 'live'
      from public.vendor_switched_off_places h
     where h.place_id = p.id and p.listing_status = 'hidden'
       and private.admin_takedown_hold('places', p.id) is null
       and not exists (select 1 from public.merges m where m.merged_id = p.id and m.undone_at is null)
       and not private.b27_needs_hiding(p.id)
       and exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id   -- pu2
                    where v.place_id = p.id and v.field = 'name' and not s.paused and not s.opted_out)     -- pu2
       and not private.pu2_spot_lost(p.id)                                                                  -- pu2
    returning p.id)
  select count(*) into n from back;
  delete from public.vendor_switched_off_places h
   using public.places p
   where p.id = h.place_id
     and (p.listing_status <> 'hidden'
          or exists (select 1 from public.merges m where m.merged_id = p.id and m.undone_at is null));
  return n;
end $$;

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
  perform set_config('tonightly.pu2_purge', 'on', true);
  with back as (
    update public.events e set listing_status = 'live'
      from private.source_switched_off_events h
     where h.event_id = e.id and e.listing_status = 'hidden'
       and private.admin_takedown_hold('events', e.id) is null
       and exists (select 1 from public.event_sources es where es.event_id = e.id and es.source_id = new.source_id)
    returning e.id)
  delete from private.source_switched_off_events h using back where h.event_id = back.id;
  perform set_config('tonightly.pu2_purge', 'off', true);
  return null;
end $$;
revoke execute on function private.pu2_purge_started() from public, anon, authenticated;
drop trigger if exists purge_runs_pu2_started on public.purge_runs;
create trigger purge_runs_pu2_started after insert on public.purge_runs
  for each row execute function private.pu2_purge_started();

-- B27's purge trigger takes the purged vendor or own source's places off its list. A place another paused source
-- still names would then be on no list and stay hidden when that source is back, so this remembers it first.
-- The name puts it before b27_purge_started (triggers run in name order).
create or replace function private.pu2_purge_remembers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.source_switched_off_places (place_id)
  select h.place_id from public.vendor_switched_off_places h join public.places p on p.id = h.place_id
   where h.source_id = new.source_id and p.listing_status = 'hidden'
     and exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                  where v.place_id = h.place_id and v.field = 'name' and v.source_id <> new.source_id
                    and (s.paused or s.opted_out))
  on conflict (place_id) do nothing;
  return null;
end $$;
revoke execute on function private.pu2_purge_remembers() from public, anon, authenticated;
drop trigger if exists a_pu2_purge_remembers on public.purge_runs;
create trigger a_pu2_purge_remembers after insert on public.purge_runs
  for each row execute function private.pu2_purge_remembers();

create or replace function private.pu2_source_switched() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.paused or new.opted_out) is distinct from (old.paused or old.opted_out) then
    perform private.pu2_sync_event(es.event_id)
       from (select distinct event_id from public.event_sources where source_id = new.id) es;
  end if;
  if (new.paused or new.opted_out) and not (old.paused or old.opted_out) then
    if new.type = 'vendor' then
      return null;  -- B27's trigger hides vendor places
    end if;
    with hid as (
      update public.places p set listing_status = 'hidden'
       where p.id in (select v.place_id from public.place_field_values v where v.source_id = new.id and v.field = 'name')
         and p.listing_status = 'live' and private.place_source_off(p.id)
      returning p.id)
    insert into private.source_switched_off_places (place_id, source_id) select id, new.id from hid
    on conflict (place_id) do nothing;
  elsif not (new.paused or new.opted_out) and (old.paused or old.opted_out) then
    -- Both lists, whatever the source's type: a place one rule hid can be named by the other's source.
    perform private.pu2_show_again();
    perform private.b27_show_again();
  end if;
  return null;
end $$;
revoke execute on function private.pu2_source_switched() from public, anon, authenticated;
drop trigger if exists sources_pu2_switched on public.sources;
create trigger sources_pu2_switched after update of paused, opted_out on public.sources
  for each row when (old.paused is distinct from new.paused or old.opted_out is distinct from new.opted_out)
  execute function private.pu2_source_switched();

-- One switch at a time (pu2 fix round 1) ---------------------------------------------------------------------
-- Each switch decides from the state of the other sources. Two at once would each see the other as it was, so
-- they queue: the lock is taken before any row is locked and held until commit.
create or replace function private.pu2_one_switch_at_a_time() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('pu2_source_switch'));
  return null;
end $$;
revoke execute on function private.pu2_one_switch_at_a_time() from public, anon, authenticated;
drop trigger if exists sources_pu2_serialise on public.sources;
create trigger sources_pu2_serialise before update of paused, opted_out on public.sources
  for each statement execute function private.pu2_one_switch_at_a_time();

-- Nothing puts a listing live while every source that names it is off (pu2 fix round 1) -----------------------
-- A rejected takedown, an undone merge, a lost value or a staff action keeps the old status and is noted. A
-- listing that was hidden is shown when the source comes back. Any other (a candidate set live by staff) keeps
-- its status then too, and has to be set live again. B27's guard on places runs first for vendor data.
create or replace function private.pu2_keep_place_off() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.place_source_off(new.id) then
    new.listing_status := old.listing_status;
    insert into private.source_switched_off_places (place_id) values (new.id) on conflict (place_id) do nothing;
  end if;
  return new;
end $$;
revoke execute on function private.pu2_keep_place_off() from public, anon, authenticated;
drop trigger if exists places_pu2_keep_off on public.places;
create trigger places_pu2_keep_off before update of listing_status on public.places
  for each row when (new.listing_status = 'live' and old.listing_status <> 'live')
  execute function private.pu2_keep_place_off();

create or replace function private.pu2_keep_event_off() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- A purge puts back what the switch hid so that it can hide and count it itself (pu2_purge_started).
  if coalesce(current_setting('tonightly.pu2_purge', true), '') <> 'on' and not private.event_source_live(new.id) then
    new.listing_status := old.listing_status;
    insert into private.source_switched_off_events (event_id) values (new.id) on conflict (event_id) do nothing;
  end if;
  return new;
end $$;
revoke execute on function private.pu2_keep_event_off() from public, anon, authenticated;
drop trigger if exists events_pu2_keep_off on public.events;
create trigger events_pu2_keep_off before update of listing_status on public.events
  for each row when (new.listing_status = 'live' and old.listing_status <> 'live')
  execute function private.pu2_keep_event_off();

-- A place's names changing (pu2 fix round 1) ------------------------------------------------------------------
-- A name value lost can leave only switched-off names: hide. Losing the last name value: the switch forgets the
-- place, so switching another source on does not show it (pu2 fix round 2). A name value gained can bring a running source to
-- a place a switch hid: show it, under the same conditions as a switch coming back on.
-- A map point gained does the same, for a place a purge left without one (pu2 last fix).
create or replace function private.pu2_place_name_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p uuid;
begin
  if tg_op = 'DELETE' then
    p := old.place_id;
    -- No name value left (a purge, or the value removed): no source can bring the place back, so the switch
    -- forgets it. It stays hidden, and a plan no longer keeps it.
    if not exists (select 1 from public.place_field_values v where v.place_id = p and v.field = 'name') then
      delete from private.source_switched_off_places where place_id = p;
    elsif private.place_source_off(p) then
      with hid as (
        update public.places set listing_status = 'hidden' where id = p and listing_status = 'live' returning id)
      insert into private.source_switched_off_places (place_id) select id from hid on conflict (place_id) do nothing;
    end if;
    return null;
  end if;
  p := new.place_id;
  if not exists (select 1 from private.source_switched_off_places h where h.place_id = p)
     and not exists (select 1 from public.vendor_switched_off_places h where h.place_id = p) then
    return null;
  end if;
  update public.places set listing_status = 'live'
   where id = p and listing_status = 'hidden'
     and private.admin_takedown_hold('places', p) is null
     and not exists (select 1 from public.merges m where m.merged_id = p and m.undone_at is null)
     and not private.place_source_off(p) and not private.b27_needs_hiding(p)
     and not private.pu2_spot_lost(p)
     and exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                  where v.place_id = p and v.field = 'name' and not s.paused and not s.opted_out);
  if exists (select 1 from public.places where id = p and listing_status <> 'hidden') then
    delete from private.source_switched_off_places where place_id = p;
    delete from public.vendor_switched_off_places where place_id = p;
  end if;
  return null;
end $$;
revoke execute on function private.pu2_place_name_changed() from public, anon, authenticated;
drop trigger if exists place_field_values_pu2_lost on public.place_field_values;
create trigger place_field_values_pu2_lost after delete on public.place_field_values
  for each row when (old.field = 'name') execute function private.pu2_place_name_changed();
drop trigger if exists place_field_values_pu2_named on public.place_field_values;
create trigger place_field_values_pu2_named after insert on public.place_field_values
  for each row when (new.field in ('name', 'location')) execute function private.pu2_place_name_changed();

-- A decision to hide stands (pu2 fix round 1) ------------------------------------------------------------------
-- When a person or a job other than the switch decides on a listing, the switches forget they hid it, so none
-- of them shows it again. True when a switch had hidden it and it is still hidden.
create or replace function private.pu2_decided(p_table text, p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  listed integer := 0;
  n integer;
  hidden boolean := false;
begin
  if p_table = 'places' then
    delete from private.source_switched_off_places where place_id = p_id;
    get diagnostics listed = row_count;
    delete from public.vendor_switched_off_places where place_id = p_id;
    get diagnostics n = row_count;
    listed := listed + n;
    hidden := exists (select 1 from public.places where id = p_id and listing_status = 'hidden');
  elsif p_table = 'events' then
    delete from private.source_switched_off_events where event_id = p_id;
    get diagnostics listed = row_count;
    hidden := exists (select 1 from public.events where id = p_id and listing_status = 'hidden');
  end if;
  return listed > 0 and hidden;
end $$;
revoke execute on function private.pu2_decided(text, uuid) from public, anon, authenticated;
-- Discovery hides listings too (services/discovery writer and store), as its own narrow role.
grant execute on function private.pu2_decided(text, uuid) to tonightly_discovery;

-- Two console decisions on a listing, copied whole (admin_listing_status from b21, admin_report_decide from
-- idecide_phone_01, with its version check and its lines on a guest's words); only the lines marked "pu2" change.
-- If pxrep_01 or idecide_phone_01 is run again, run this file again after it.
create or replace function private.admin_listing_status(p_actor uuid, p_table text, p_id uuid, p_status text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  was text;
begin
  if p_table not in ('places', 'events') then
    raise exception 'only places and events have a listing status here' using errcode = '22023';
  end if;
  if p_status not in ('live', 'hidden', 'removed') then
    raise exception 'unknown listing status' using errcode = '22023';
  end if;
  execute format('select listing_status from public.%I where id = $1 for update', p_table) into was using p_id;
  if was is null then
    raise exception 'listing not found' using errcode = 'P0002';
  end if;
  -- pu2: a listing only a source switch hid can still be hidden by staff, so the switch does not show it again.
  if was = p_status and not (p_status = 'hidden' and private.pu2_decided(p_table, p_id)) then
    raise exception 'the listing is already %', p_status using errcode = '55000';
  end if;
  if was = 'removed' then
    -- A removal is final: its source rows are gone. Only the founder may show the row again.
    if v_role <> 'founder' then
      raise exception 'only the founder can bring back a removed listing' using errcode = '42501';
    end if;
  end if;
  if p_status = 'live' and private.admin_takedown_hold(p_table, p_id) = 'open' then
    raise exception 'an open takedown covers this listing; decide it on Takedowns' using errcode = '55000';
  end if;
  if p_status = 'live' and private.admin_takedown_hold(p_table, p_id) = 'removed' and v_role <> 'founder' then
    raise exception 'a takedown removed this listing; only the founder can bring it back' using errcode = '42501';
  end if;
  if p_status = 'removed' then
    perform private.admin_remove_listing(p_table, p_id, 'admin_removed');
  else
    perform private.pu2_decided(p_table, p_id);                                                     -- pu2
    perform set_config('tonightly.admin_listing', 'on', true);
    execute format('update public.%I set listing_status = $1 where id = $2', p_table) using p_status, p_id;
    perform set_config('tonightly.admin_listing', 'off', true);
    -- pu2: a listing whose sources are all off stays as it was; answer what it really is.
    execute format('select listing_status from public.%I where id = $1', p_table) into p_status using p_id;
  end if;
  perform private.admin_log('listing.status', p_table, p_id::text, v_role,
    jsonb_build_object('from', was, 'to', p_status, 'reason', reason));
  return jsonb_build_object('id', p_id, 'listing_status', p_status);
end $$;

create or replace function private.admin_report_decide(p_actor uuid, p_report uuid, p_action text, p_reason text, p_seen timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['moderator', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  r public.reports;
  new_status text;
  words_out boolean := false;
begin
  select * into r from public.reports where id = p_report for update;
  if not found then
    raise exception 'report not found' using errcode = 'P0002';
  end if;
  if r.status in ('actioned', 'dismissed') then
    raise exception 'this report is already %', r.status using errcode = '55000';
  end if;
  -- The row is locked: words added after this line wait, then file a new report (the API's listing and party routes).
  if p_seen is null or r.updated_at is distinct from p_seen then
    raise exception 'This report has changed since you opened it. Reload the page and read it again before you decide.'
      using errcode = '55000';
  end if;
  if r.target_table = 'plan_guest_words' then
    perform private.admin_words_not_in_reason(p_report, reason);
    words_out := r.reason = 'personal_data' or p_action = 'remove';
  end if;
  if p_action = 'dismiss' or p_action = 'warn' or (r.target_table = 'plan_guest_words' and p_action = 'remove') then
    null;
  elsif r.target_table in ('takes', 'take_comments') and p_action in ('hide', 'remove', 'restore') then
    new_status := case p_action when 'hide' then 'hidden_pending' when 'remove' then 'removed' else 'live' end;
    execute format('update public.%I set status = $1 where id = $2', r.target_table) using new_status, r.target_id;
    if not found then
      raise exception 'the reported item is gone' using errcode = 'P0002';
    end if;
  elsif r.target_table = 'users' and p_action in ('suspend', 'restore') then
    if exists (select 1 from public.staff_roles where user_id = r.target_id) and v_role <> 'founder' then
      raise exception 'only the founder can suspend a staff account' using errcode = '42501';
    end if;
    update public.users set status = case p_action when 'suspend' then 'suspended' else 'active' end
     where id = r.target_id and status <> 'deletion_pending';
    if not found then
      raise exception 'the reported account is gone or being deleted' using errcode = 'P0002';
    end if;
  elsif r.target_table in ('places', 'events') and p_action in ('hide', 'restore') then
    if p_action = 'restore' and private.admin_takedown_hold(r.target_table, r.target_id) is not null then
      raise exception 'a takedown covers this listing; it cannot be restored from a report' using errcode = '55000';
    end if;
    perform private.pu2_decided(r.target_table, r.target_id);                                        -- pu2
    execute format('update public.%I set listing_status = $1 where id = $2 and listing_status in (''live'', ''hidden'')',
                   r.target_table) using case p_action when 'hide' then 'hidden' else 'live' end, r.target_id;
    if not found then
      raise exception 'the reported listing is gone or removed' using errcode = 'P0002';
    end if;
  else
    raise exception 'action % does not apply to a report on %', p_action, r.target_table using errcode = '22023';
  end if;
  update public.reports set status = case when p_action = 'dismiss' then 'dismissed' else 'actioned' end,
         decided_by = p_actor, decision = p_action
   where id = p_report;
  if words_out then
    update public.plan_guest_word_reports set text = null, text_removed_at = now() where report_id = p_report and text is not null;
    words_out := found;
  end if;
  insert into public.moderation_actions (target_table, target_id, action, reason, staff_id, notice_sent)
  values (r.target_table, r.target_id, p_action, reason, p_actor, false);
  perform private.admin_log('report.decide', 'reports', p_report::text, v_role,
    jsonb_build_object('action', p_action, 'target_table', r.target_table, 'target_id', r.target_id, 'reason', reason)
    || case when words_out then '{"words_removed": true}'::jsonb else '{}'::jsonb end);
  return jsonb_build_object('id', p_report, 'action', p_action);
end $$;

-- Plans keep the places they chose (pu2 fix1a; narrowed in pu2 fix2 and fix round 1) --------------------------
-- A place this switch hid stays readable to the members of a plan that is still running and chose it. The
-- plan must not be happened, cancelled or expired, and not more than 12 hours past its night (the end of its
-- agreed or proposed window, else the end of its plan date; a plan with no date has no time limit). The
-- place counts only through the plan's winning pitch (plans.decided_pitch_id, which the lock writes and a
-- re-pick clears) or through a booking that is still live. Before there is a winner, members see it is no
-- longer listed and cannot vote for it. The reader must be an approved member who has not said "out". Nobody
-- else new can read it. A place staff hid, a takedown holds, or a merge removed is not covered: it must still
-- be in the switched-off list and hidden. Nor is a place a purge left without a map point: the plan page gives
-- directions to the point it reads, and that would be the middle of the city.
create or replace function private.plan_kept_place(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.source_switched_off_places h
                  join public.places pl on pl.id = h.place_id
                 where h.place_id = p and pl.listing_status = 'hidden'
                   and private.admin_takedown_hold('places', p) is null
                   and not exists (select 1 from public.merges m where m.merged_id = p and m.undone_at is null)
                   and not private.pu2_spot_lost(p))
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
                          and pi.id = pn.decided_pitch_id)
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
-- already chose it (the winning pitch or a booking of that plan). The same holds for a hidden place with no name
-- value left (purged, or its values taken down): the switch has forgotten it. Every other place is left to the
-- caller's own rule.
create or replace function private.place_open_to_plan(p uuid, plan uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from private.source_switched_off_places h join public.places pl on pl.id = h.place_id
                      where h.place_id = p and pl.listing_status = 'hidden')
     and not exists (select 1 from public.places pl
                      where pl.id = p and pl.listing_status = 'hidden'
                        and not exists (select 1 from public.place_field_values v
                                         where v.place_id = p and v.field = 'name'))
      or exists (select 1 from public.pitches pi join public.plans pn on pn.id = pi.plan_id
                  where pn.id = plan and pi.place_id = p and pi.status = 'active'
                    and pi.id = pn.decided_pitch_id)
      or exists (select 1 from public.bookings b where b.plan_id = plan and b.place_id = p)
$$;
revoke execute on function private.place_open_to_plan(uuid, uuid) from public, anon, authenticated;
grant execute on function private.place_open_to_plan(uuid, uuid) to service_role;

-- Read paths and the kill switch (public.sources.paused; opted_out is read the same way) -----------------
-- apps/admin/test/db/sourcequality.test.ts has one test for each:
--   * Field values of places: private.recompute_place_fields takes winners only from sources that are not
--     paused or opted out, and pausing runs it at once. A field only the paused source gave is cleared.
--   * Places: a place only paused or opted-out sources named is hidden at once and shown again when a
--     source that names it is back on (above; B27 does the same for vendor sources). Nothing puts it live
--     meanwhile, and a decision to hide it stands. A plan that already
--     chose the place (winning pitch or booking) keeps it: private.plan_kept_place lets that plan's approved
--     members read it through places_read, and nobody else. Other read paths that use private.place_is_live
--     (ratings, external ids and similar) still treat the place as hidden.
--   * Ratings, review excerpts and photos: their read policies call private.source_readable. Honoured.
--     (A photo with no source is the venue's or a user's own and is not tied to a source.)
--   * Events: hidden at once when no live source is left and shown again when one is back (above), so every
--     read that checks listing_status honours it. events_read and private.event_is_live check the sources too.
--   * The map (places_pins, place_category_counts) and places search list only live places, kept ones too.
--   * Booking routes refuse a hidden-by-switch place, and a hidden place with no name value, for a plan that did
--     not choose it (place_open_to_plan).
--   * Trend counts: ranking.record_buzz skips rows from a paused source, and the hourly ranking.refresh_buzz
--     and the trending reads join sources that are not paused. Honoured; a label already computed
--     disappears at the next hourly refresh, not at once.
--   * The TikTok trend counts (pdttc) and the Instagram trend counts (pdig) are service-key tables that no
--     public read path serves.
