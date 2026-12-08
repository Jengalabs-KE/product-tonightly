-- ps209 part 6: takedown of one own-source item, and forgetting an opted-out place (plan/20 S9, 6.1).
--
-- private.own_item_takedown(source, kind, id, request), kind 'place', 'event' or 'trend':
--   * place: that source's field values, rating, excerpts, rating holds, credit row and outside IDs for
--     the place are deleted; winners are recomputed; the place is hidden if the hiding rule says so;
--     its trend counts from the source go and its buzz label and trending rows are cleared now; the
--     warehouse is told. Blocked by place and by the platform's own keys.
--   * event: that source's event_sources row and discovery sightings go; an item no source still sees
--     is taken down and emptied; an event with no source left is hidden. Blocked by event and keys.
--     (B02's append-only discovery_history keeps its copies until the source's purge.)
--   * trend: the source's counts for the item go, and its label and trending rows now. Blocked for
--     counts only (item_kind 'trend').
-- One review excerpt is B27's private.vendor_excerpt_takedown, which already covers every source.
-- Service role only; every call is in the audit log.

create or replace function private.own_forget_place(p_source uuid, p_place uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  src public.sources;
  lost text[];
  n jsonb := '{}'::jsonb;
  c bigint;
begin
  select * into src from public.sources where id = p_source;
  if src.id is null or src.type <> 'own' then
    raise exception 'not an own source' using errcode = '22023';
  end if;
  with gone as (delete from public.place_field_values where source_id = p_source and place_id = p_place returning field)
  select coalesce(array_agg(distinct field), '{}') into lost from gone;
  n := n || jsonb_build_object('place_field_values', cardinality(lost));
  delete from public.place_ratings_external where source_id = p_source and place_id = p_place;
  get diagnostics c = row_count; n := n || jsonb_build_object('place_ratings_external', c);
  delete from public.place_review_excerpts where source_id = p_source and place_id = p_place;
  get diagnostics c = row_count; n := n || jsonb_build_object('place_review_excerpts', c);
  delete from public.vendor_rating_holds where source_id = p_source and place_id = p_place;
  delete from public.place_sources where source = src.key and place_id = p_place;
  get diagnostics c = row_count; n := n || jsonb_build_object('place_sources', c);
  delete from public.place_external_ids where system = src.key and place_id = p_place;
  get diagnostics c = row_count; n := n || jsonb_build_object('place_external_ids', c);
  perform set_config('tonightly.recompute', 'on', true);
  update public.places set source_ids = source_ids - src.key where id = p_place and source_ids ? src.key;
  perform set_config('tonightly.recompute', 'off', true);
  perform private.recompute_place_fields(p_place, lost, true);
  update public.places p set listing_status = 'hidden'
   where p.id = p_place and p.listing_status = 'live'
     and (private.b27_needs_hiding(p.id)
          or (not exists (select 1 from public.place_field_values v where v.place_id = p.id)
              and not exists (select 1 from public.place_sources s where s.place_id = p.id)));
  insert into public.warehouse_tombstones (kind, target_id, source_id, reason)
  values ('source_rows', p_place, p_source, 'own_item_takedown');
  return n;
end $$;

create or replace function private.own_item_takedown(p_source uuid, p_kind text, p_id uuid, p_request uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  src public.sources;
  plat text;
  exts text[];
  items text[];
  rep jsonb := jsonb_build_object('source', null, 'kind', p_kind, 'target', p_id, 'takedown', p_request);
  c bigint;
  is_place boolean;
begin
  select * into src from public.sources where id = p_source;
  select o.platform into plat from public.own_sources o where o.source_id = p_source;
  if src.id is null or src.type <> 'own' or plat is null then
    raise exception 'not an own source' using errcode = '22023';
  end if;
  if p_kind not in ('place', 'event', 'trend') then
    raise exception 'kind is place, event or trend' using errcode = '22023';
  end if;
  if p_request is not null and not exists (select 1 from public.takedown_requests where id = p_request) then
    raise exception 'takedown request not found' using errcode = 'P0002';
  end if;
  rep := rep || jsonb_build_object('source', src.key);

  if p_kind = 'place' then
    if not exists (select 1 from public.places where id = p_id) then
      raise exception 'no place %', p_id using errcode = 'P0002';
    end if;
    select coalesce(array_agg(external_id), '{}') into exts
      from public.place_external_ids where system = src.key and place_id = p_id;
    insert into public.own_import_blocks (scope, platform, place_id, item_kind, takedown_request_id, created_by)
    values ('item', plat, p_id, 'place', p_request, private.actor());
    insert into public.own_import_blocks (scope, platform, external_id, place_id, item_kind, takedown_request_id, created_by)
    select 'item', plat, x, p_id, 'place', p_request, private.actor() from unnest(exts) x;
    rep := rep || private.own_forget_place(p_source, p_id);
    delete from ranking.buzz_observations where source_id = p_source and kind = 'place' and item_id = p_id;
    get diagnostics c = row_count; rep := rep || jsonb_build_object('buzz_observations', c);
    perform ranking.clear_item_caches('place', array[p_id]);

  elsif p_kind = 'event' then
    if not exists (select 1 from public.events where id = p_id) then
      raise exception 'no event %', p_id using errcode = 'P0002';
    end if;
    select coalesce(array_agg(distinct s.member_id), '{}'), coalesce(array_agg(distinct s.item_id), '{}')
      into exts, items
      from public.discovery_item_sources s join public.discovery_items i on i.id = s.item_id
     where s.source_id = 'own:' || src.key and i.listing_table = 'events' and i.listing_id = p_id;
    insert into public.own_import_blocks (scope, platform, event_id, item_kind, takedown_request_id, created_by)
    values ('item', plat, p_id, 'event', p_request, private.actor());
    insert into public.own_import_blocks (scope, platform, external_id, event_id, item_kind, takedown_request_id, created_by)
    select 'item', plat, x, p_id, 'event', p_request, private.actor() from unnest(exts) x;
    delete from public.event_sources where source_id = p_source and event_id = p_id;
    get diagnostics c = row_count; rep := rep || jsonb_build_object('event_sources', c);
    delete from public.discovery_item_sources where source_id = 'own:' || src.key and item_id = any (items);
    get diagnostics c = row_count; rep := rep || jsonb_build_object('discovery_item_sources', c);
    update public.discovery_items i set visibility = 'taken_down', payload = '{}'::jsonb, score_parts = '{}'::jsonb,
           reasons = '[]'::jsonb, venue_name = null, hidden_reason = 'own data taken down'
     where i.id = any (items) and not exists (select 1 from public.discovery_item_sources s where s.item_id = i.id);
    -- discovery_history is append-only outside a source purge (B02's rule): its copies of this item go
    -- with the source's purge, not here (a known limit, in the hand-over).
    update public.events e set listing_status = 'hidden'
     where e.id = p_id and e.listing_status = 'live'
       and not exists (select 1 from public.event_sources s where s.event_id = e.id);
    get diagnostics c = row_count; rep := rep || jsonb_build_object('event_hidden', c);
    delete from ranking.buzz_observations where source_id = p_source and kind = 'event' and item_id = p_id;
    perform ranking.clear_item_caches('event', array[p_id]);
    insert into public.warehouse_tombstones (kind, target_id, source_id, reason)
    values ('source_rows', p_id, p_source, 'own_item_takedown');

  else
    is_place := exists (select 1 from public.places where id = p_id);
    if not is_place and not exists (select 1 from public.events where id = p_id) then
      raise exception 'no place or event %', p_id using errcode = 'P0002';
    end if;
    insert into public.own_import_blocks (scope, platform, place_id, event_id, item_kind, takedown_request_id, created_by)
    values ('item', plat, case when is_place then p_id end, case when not is_place then p_id end, 'trend',
            p_request, private.actor());
    delete from ranking.buzz_observations where source_id = p_source and item_id = p_id;
    get diagnostics c = row_count; rep := rep || jsonb_build_object('buzz_observations', c);
    perform ranking.clear_item_caches(case when is_place then 'place' else 'event' end, array[p_id]);
  end if;

  perform private.log('own_item_takedown', 'sources', p_source::text, rep);
  return rep || jsonb_build_object('blocked', true);
end $$;

revoke execute on function private.own_forget_place(uuid, uuid), private.own_item_takedown(uuid, text, uuid, uuid)
  from public, anon, authenticated;
grant execute on function private.own_forget_place(uuid, uuid), private.own_item_takedown(uuid, text, uuid, uuid)
  to service_role;
