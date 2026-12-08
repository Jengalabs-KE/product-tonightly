-- pdmeta: Instagram hashtag counts (source ig:hashtag) write buzz observations from the discovery job.
--
-- What this adds:
--   * The discovery role (tonightly_discovery) may call ranking.record_buzz(). The table itself stays closed.
--   * ranking.hashtag_buzz_targets(items): which listed places and events may be searched. An item that is
--     unknown, not live, or on ranking.buzz_optouts comes back with a reason and is never searched.
--   * A purge from discovery (`discovery purge-source`, which sets discovery_sources.opted_out) deletes that
--     source's buzz rows at once, in the same transaction. A staff purge already does (b46_01, purge_runs).

grant usage on schema ranking to tonightly_discovery;
grant execute on function ranking.record_buzz(jsonb) to tonightly_discovery;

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
