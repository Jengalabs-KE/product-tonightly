-- pdmeta: Instagram hashtag counts (source ig:hashtag) write buzz observations from the discovery job.
--
-- What this adds:
--   * ranking.record_hashtag_buzz(batch): the ONLY write the discovery role (tonightly_discovery) has. It forces
--     family instagram, channel hashtag, voice_key '*', voices 0, no url, no flags, no ticket signal, whatever the
--     batch says, and accepts only a source that a discovery_sources row of adapter ig_hashtag links to and that
--     discovery has not opted out. The role has no execute on ranking.record_buzz() and cannot read the table.
--   * ranking.hashtag_buzz_targets(items): which listed places and events may be searched. An item that is
--     unknown, not live, or on ranking.buzz_optouts comes back with a reason and is never searched.
--   * ranking.delete_hashtag_buzz(items): deletes the hashtag rows of the ig_hashtag source(s) for the listed
--     places and events (an item opted out, taken down or taken off the list).
--   * ranking.prune_hashtag_buzz(): deletes hashtag rows older than ranking.refresh_buzz still reads.
--   * A purge from discovery (`discovery purge-source`, which sets discovery_sources.opted_out) deletes that
--     source's buzz rows at once, in the same transaction. A staff purge already does (b46_01, purge_runs).
--     After it, record_hashtag_buzz refuses the source, so a re-send writes nothing.
--
-- (The role already has usage on schema ranking from b26_01.)

create or replace function ranking.record_hashtag_buzz(batch jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  total integer;
  clean jsonb;
  res jsonb;
begin
  if jsonb_typeof(batch) is distinct from 'array' then
    raise exception 'record_hashtag_buzz expects a JSON array';
  end if;
  total := jsonb_array_length(batch);
  select coalesce(jsonb_agg(jsonb_build_object(
           'kind', x.kind, 'item_id', x.item_id, 'source_id', x.source_id, 'family', 'instagram', 'channel', 'hashtag',
           'voice_key', '*', 'voices', 0, 'mentions', least(greatest(coalesce(x.mentions, 0), 0), 100000),
           'engagement', 0, 'is_self', false, 'is_paid', false, 'suspect', false, 'day', x.day,
           'observed_at', x.observed_at)), '[]'::jsonb)
    into clean
    from jsonb_to_recordset(batch) as x(kind text, item_id uuid, source_id uuid, mentions integer, day date, observed_at timestamptz)
   where x.kind in ('place', 'event') and x.item_id is not null and x.observed_at is not null
     and exists (select 1 from public.discovery_sources d
                  where d.source_ref = x.source_id and d.adapter = 'ig_hashtag' and not d.opted_out);
  res := ranking.record_buzz(clean);
  return jsonb_build_object('written', (res ->> 'written')::int, 'skipped', total - (res ->> 'written')::int);
end $$;
revoke execute on function ranking.record_hashtag_buzz(jsonb) from public, anon, authenticated;
grant execute on function ranking.record_hashtag_buzz(jsonb) to tonightly_discovery, service_role;
revoke execute on function ranking.record_buzz(jsonb) from tonightly_discovery;

-- Deleting one item's counts (a venue or organiser asked, or the item is off the list). Only hashtag rows of the
-- ig_hashtag source(s); other sources' rows stay. Allowed even when the source is opted out.
create or replace function ranking.delete_hashtag_buzz(items jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if jsonb_typeof(items) is distinct from 'array' then
    raise exception 'delete_hashtag_buzz expects a JSON array';
  end if;
  delete from ranking.buzz_observations o
   using jsonb_to_recordset(items) as x(kind text, id uuid)
   where o.kind = x.kind and o.item_id = x.id and o.channel = 'hashtag' and o.family = 'instagram'
     and o.source_id in (select d.source_ref from public.discovery_sources d where d.adapter = 'ig_hashtag' and d.source_ref is not null);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function ranking.delete_hashtag_buzz(jsonb) from public, anon, authenticated;
grant execute on function ranking.delete_hashtag_buzz(jsonb) to tonightly_discovery, service_role;

-- Retention: ranking.refresh_buzz reads rows with observed_at >= as_of - (7 * baseline_weeks + window_days) days
-- (config ranking.buzz; 35 days as shipped). Hashtag rows older than that, plus one day, are never read again.
create or replace function ranking.prune_hashtag_buzz() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  cfg jsonb := coalesce(private.config_value('ranking.buzz'), '{}'::jsonb);
  keep integer := 7 * greatest(coalesce((cfg ->> 'baseline_weeks')::int, 4), 1)
                  + greatest(coalesce((cfg ->> 'window_days')::int, 7), 1) + 1;
  n integer;
begin
  delete from ranking.buzz_observations o
   where o.channel = 'hashtag' and o.family = 'instagram'
     and o.observed_at < now() - make_interval(days => keep)
     and o.source_id in (select d.source_ref from public.discovery_sources d where d.adapter = 'ig_hashtag' and d.source_ref is not null);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function ranking.prune_hashtag_buzz() from public, anon, authenticated;
grant execute on function ranking.prune_hashtag_buzz() to tonightly_discovery, service_role;

create or replace function ranking.hashtag_buzz_targets(items jsonb) returns table (kind text, id uuid, why text)
language sql stable security definer set search_path = '' as $$
  select x.kind, x.id,
         case
           when x.kind not in ('place', 'event') then 'not a place or event'
           when exists (select 1 from ranking.buzz_optouts o where o.kind = x.kind and o.id = x.id) then 'opted out of buzz'
           when x.kind = 'place' and not exists (select 1 from public.places p where p.id = x.id) then 'not a known place'
           when x.kind = 'event' and not exists (select 1 from public.events e where e.id = x.id) then 'not a known event'
           when x.kind = 'place' and not exists (select 1 from public.places p where p.id = x.id and p.listing_status = 'live')
             then 'not live'
           when x.kind = 'event' and not exists (select 1 from public.events e where e.id = x.id and e.listing_status = 'live'
                                                     and e.status not in ('cancelled')) then 'not live'
         end
    from jsonb_to_recordset(case when jsonb_typeof(items) = 'array' then items else '[]'::jsonb end) as x(kind text, id uuid)
$$;
revoke execute on function ranking.hashtag_buzz_targets(jsonb) from public, anon, authenticated;
grant execute on function ranking.hashtag_buzz_targets(jsonb) to tonightly_discovery, service_role;

create or replace function ranking.on_discovery_source_purged_buzz() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.opted_out and not old.opted_out and new.source_ref is not null then
    delete from ranking.buzz_observations where source_id = new.source_ref;
  end if;
  return null;
end $$;
revoke execute on function ranking.on_discovery_source_purged_buzz() from public, anon, authenticated;
create trigger pdmeta_discovery_purge_buzz after update of opted_out on public.discovery_sources
  for each row execute function ranking.on_discovery_source_purged_buzz();
