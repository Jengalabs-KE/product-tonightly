-- ps209 part 3: blocked own-data items never come back (plan/20 S9, section 6.4).
--
-- A row from an own source is dropped at the door (the trigger returns null, so a bulk load goes on
-- with the other rows) when an `own_import_blocks` row matches its platform and its item: the whole
-- platform, or the place, the event or the platform's own key for the item. Rows from every other
-- source pass untouched. The importer checks the same blocks before it writes; this trigger is the
-- backstop for any other door.

create or replace function private.own_blocked() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := to_jsonb(new);
  src uuid;
  plat text;
  pid uuid;
  eid uuid;
  ext text;
begin
  if tg_table_name = 'place_sources' then
    select s.id into src from public.sources s where s.key = r ->> 'source' and s.type = 'own';
    pid := (r ->> 'place_id')::uuid;
    ext := r ->> 'source_id';
  elsif tg_table_name = 'place_external_ids' then
    select s.id into src from public.sources s where s.key = r ->> 'system' and s.type = 'own';
    pid := (r ->> 'place_id')::uuid;
    ext := r ->> 'external_id';
  elsif tg_table_name = 'discovery_item_sources' then
    select d.source_ref into src from public.discovery_sources d where d.id = r ->> 'source_id';
    ext := r ->> 'member_id';
    select i.listing_id into eid from public.discovery_items i
     where i.id = r ->> 'item_id' and i.listing_table = 'events';
  elsif tg_table_name = 'event_sources' then
    src := (r ->> 'source_id')::uuid;
    eid := (r ->> 'event_id')::uuid;
    ext := r -> 'evidence' ->> 'external_id';
  elsif tg_table_name = 'buzz_observations' then
    src := (r ->> 'source_id')::uuid;
    if r ->> 'kind' = 'place' then pid := (r ->> 'item_id')::uuid; else eid := (r ->> 'item_id')::uuid; end if;
  else
    src := (r ->> 'source_id')::uuid;
    pid := (r ->> 'place_id')::uuid;
  end if;
  if src is null then
    return new;
  end if;
  select o.platform into plat from public.own_sources o where o.source_id = src;
  if plat is null then
    return new;   -- not an own source
  end if;
  -- A trend-only takedown (item_kind 'trend') blocks the item's counts, not its facts.
  if exists (select 1 from public.own_import_blocks b
              where b.platform = plat
                and (b.item_kind is distinct from 'trend' or tg_table_name = 'buzz_observations')
                and (b.scope = 'platform'
                     or (pid is not null and b.place_id = pid)
                     or (eid is not null and b.event_id = eid)
                     or (ext is not null and b.external_id = ext))) then
    return null;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['place_field_values', 'place_sources', 'place_external_ids', 'place_ratings_external',
                           'place_review_excerpts', 'event_sources', 'discovery_item_sources'] loop
    execute format('create trigger %I before insert on public.%I for each row execute function private.own_blocked()',
                   t || '_own_blocked', t);
  end loop;
end $$;
create trigger buzz_observations_own_blocked before insert on ranking.buzz_observations
  for each row execute function private.own_blocked();

revoke execute on function private.own_blocked() from public, anon, authenticated, service_role;
