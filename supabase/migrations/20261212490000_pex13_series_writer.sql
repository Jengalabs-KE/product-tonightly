-- pex13: the discovery writer groups weekly nights into a series and gives multi-day festivals one
-- session a day. Only the writer's own role gets anything here; anon and authenticated are unchanged.

-- What the writer made is marked, so it can only remove its own sessions and so a series it worked out
-- by itself earns no trust in ranking (below).
alter table public.event_series add column made_by_discovery boolean not null default false;
alter table public.event_sessions add column made_by_discovery boolean not null default false;

grant select, insert on public.event_series to tonightly_discovery;
grant select, insert, delete on public.event_sessions to tonightly_discovery;

create policy event_series_discovery_read on public.event_series
  for select to tonightly_discovery using (true);
create policy event_series_discovery_insert on public.event_series
  for insert to tonightly_discovery with check (made_by_discovery);
create policy event_sessions_discovery_read on public.event_sessions
  for select to tonightly_discovery using (true);
create policy event_sessions_discovery_insert on public.event_sessions
  for insert to tonightly_discovery with check (made_by_discovery);
create policy event_sessions_discovery_delete on public.event_sessions
  for delete to tonightly_discovery using (made_by_discovery);

-- Ranking: being in a series adds reliability and lets a paid listing from an unknown organiser into
-- Business this month. A series the writer made from its own listings proves nothing (a scraped listing
-- that repeats weekly would earn it), so the pool shows only series a person made. As ps25, plus that.
create or replace function ranking.event_pool(c ranking.ctx, from_t timestamptz, to_t timestamptz)
returns table (d ranking.edoc, e ranking.erow, km float8, taste real, m ranking.momentum)
language sql stable as $$
  select row(d.event_id, d.city_id, d.place_id, d.area_id, d.category, d.subcategories, d.location, d.starts_at, d.ends_at, d.name_norm, d.features, d.feat_sv, d.organiser_norm, d.organiser_events, d.source_reliability)::ranking.edoc,
         row(e.id, e.title, e.category, e.subcategories, e.place_id, e.venue_text, e.starts_at, e.ends_at, e.time_zone, e.price_from_minor, e.currency, e.ticket_url, e.status, e.label, e.confidence, e.last_checked, e.first_seen, e.age_limit, e.organiser_name,
             case when es.made_by_discovery then null else e.series_id end, e.listing_status, vp.age_limit)::ranking.erow,
         case when d.location is null then null else extensions.st_distance(d.location, c.origin) / 1000 end,
         ranking.taste_of(d.feat_sv, c), m
  from ranking.event_docs d
  join public.events e on e.id = d.event_id
  left join public.event_series es on es.id = e.series_id
  left join public.places vp on vp.id = e.place_id
  left join ranking.place_docs vd on vd.place_id = e.place_id
  left join ranking.momentum m on m.kind = 'event' and m.id = d.event_id
  where d.city_id = c.city_id and e.listing_status = 'live' and e.status <> 'cancelled'
    and d.starts_at < to_t and d.starts_at >= from_t
    -- An event at a place that is not live (taken down, purged) is not shown.
    and (e.place_id is null or vp.listing_status = 'live')
    and not ranking.event_breaks(e.age_limit, vp.age_limit, e.price_from_minor, d.features, vd.features, c)
$$;
