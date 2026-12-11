-- ps209 part 6: takedown of one own-source item, and forgetting an opted-out place (plan/20 S9, 6.1).
--
-- private.own_item_takedown(source, kind, id, request), kind 'place', 'event' or 'trend':
--   * place: that source's field values, rating, excerpts, rating holds, credit row and outside IDs for
--     the place are deleted; winners are recomputed; the place is hidden if the hiding rule says so;
--     its trend counts from the source go and its buzz label and trending rows are cleared now; the
--     warehouse is told. Blocked by place and by the platform's own keys.
--   * event: that source's event_sources row and discovery sightings go; an item no source still sees
--     is taken down and emptied (title, venue and place set to "Listing removed"), its queue rows are
--     closed and its history and re-check copies go; the events row, if any, is scrubbed the same
--     way and hidden. An event another source also lists keeps its text. Blocked by event and keys.
--     private.own_event_item_takedown names a discovery item by its text ID, so an event still
--     waiting in the discovery queue (no events row yet) can be taken down too.
--   * discovery_history is append-only (B02). This file replaces that guard so that one more delete
--     is allowed: the history of an item that own_item_takedown has just taken down, set by that
--     function in its own transaction and checked against the item's state.
--   * trend: the source's counts for the item go, and its label and trending rows now. Blocked for
--     counts only (item_kind 'trend').
-- One review excerpt is B27's private.vendor_excerpt_takedown, which already covers every source.
-- Service role only; every call is in the audit log.

-- The guard for discovery_history (latest: ps2013_01_takedown_gaps.sql), with one more narrow path:
-- inside an own takedown, the history
-- of an item that the takedown has just emptied may go. Nothing else changes.
create or replace function private.discovery_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and tg_table_name = 'discovery_history'
     and exists (select 1 from public.purge_runs r
                 where r.source_id::text = current_setting('tonightly.purging_source', true) and r.finished_at is null) then
    return old;
  end if;
  if tg_op = 'DELETE' and tg_table_name = 'discovery_history'
     and coalesce(current_setting('tonightly.removing_listing', true), '') = 'on' then
    if exists (select 1 from public.discovery_items i
                where i.id = old.item_id and i.listing_id is not null
                  and private.ps2013_item_removed(i.listing_table, i.listing_id)) then
      return old;
    end if;
  end if;
  if tg_op = 'DELETE' and tg_table_name = 'discovery_history' then                       -- ps209
    -- Nested: old.item_id may only be read for discovery_history (the other tables have no such column).
    if old.item_id = any (string_to_array(coalesce(current_setting('tonightly.own_takedown_items', true), ''), ','))
       and exists (select 1 from public.discovery_items i
                    where i.id = old.item_id and i.visibility = 'taken_down' and i.hidden_reason = 'own data taken down') then
      return old;
    end if;
  end if;
  raise exception 'table % is append-only (% refused)', tg_table_name, lower(tg_op)
    using errcode = 'insufficient_privilege';
end $$;

create or replace function private.own_forget_place(p_source uuid, p_place uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  src public.sources;
  lost text[];
  n jsonb := '{}'::jsonb;
  c bigint;
  exts text[];
  cands uuid[];
begin
  select * into src from public.sources where id = p_source;
  if src.id is null or src.type <> 'own' then
    raise exception 'not an own source' using errcode = '22023';
  end if;
  select coalesce(array_agg(external_id), '{}') into exts
    from public.place_external_ids where system = src.key and place_id = p_place;
  -- This source's candidates for the place hold the full delivered record (candidates.fields): they
  -- are closed in the queue and deleted (as a purge does).
  select coalesce(array_agg(c2.id), '{}') into cands from public.candidates c2
   where c2.source_id = p_source and (c2.match_id = p_place or c2.fields ->> 'external_id' = any (exts));
  update public.verification_queue q set state = 'decided', decision = 'reject', decided_at = now()
   where q.candidate_id = any (cands) and q.state <> 'decided';
  delete from public.candidates where id = any (cands);
  get diagnostics c = row_count; n := n || jsonb_build_object('candidates', c);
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
  -- Old versions of the place may hold this source's values, and the changes above wrote new ones
  -- holding them as "before": they go (as B08's purge and B27's scrub do).
  delete from public.places_history where row_id = p_place;
  get diagnostics c = row_count; n := n || jsonb_build_object('places_history', c);
  update public.places p set listing_status = 'hidden'
   where p.id = p_place and p.listing_status = 'live'
     and (private.b27_needs_hiding(p.id)
          or (not exists (select 1 from public.place_field_values v where v.place_id = p.id)
              and not exists (select 1 from public.place_sources s where s.place_id = p.id)));
  insert into public.warehouse_tombstones (kind, target_id, source_id, reason)
  values ('source_rows', p_place, p_source, 'own_item_takedown');
  return n;
end $$;

-- The shared part of an event takedown. `p_event` is the events row (null for an item still waiting
-- in the discovery queue); `p_items` are the discovery items this source's sightings point at.
create or replace function private.own_takedown_event(p_source uuid, p_plat text, p_event uuid, p_items text[],
                                                      p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  src_key text;
  did text;
  exts text[];
  gone text[];
  cands uuid[];
  rep jsonb := '{}'::jsonb;
  c bigint;
begin
  select key into src_key from public.sources where id = p_source;
  did := 'own:' || src_key;
  select coalesce(array_agg(distinct s.member_id), '{}') into exts
    from public.discovery_item_sources s where s.source_id = did and s.item_id = any (p_items);
  if p_event is not null then
    insert into public.own_import_blocks (scope, platform, event_id, item_kind, takedown_request_id, created_by)
    values ('item', p_plat, p_event, 'event', p_request, private.actor());
  end if;
  insert into public.own_import_blocks (scope, platform, external_id, event_id, item_kind, takedown_request_id, created_by)
  select 'item', p_plat, x, p_event, 'event', p_request, private.actor() from unnest(exts) x;
  if p_event is not null then
    delete from public.event_sources where source_id = p_source and event_id = p_event;
    get diagnostics c = row_count; rep := rep || jsonb_build_object('event_sources', c);
  end if;
  delete from public.discovery_item_sources where source_id = did and item_id = any (p_items);
  get diagnostics c = row_count; rep := rep || jsonb_build_object('discovery_item_sources', c);
  -- Items no source still sees: emptied, with a fixed text where a title is needed (S15).
  with t as (
    update public.discovery_items i set visibility = 'taken_down', payload = '{}'::jsonb, score_parts = '{}'::jsonb,
           reasons = '[]'::jsonb, title = 'Listing removed', venue_name = null, location = null,
           hidden_reason = 'own data taken down'
     where i.id = any (p_items) and not exists (select 1 from public.discovery_item_sources s where s.item_id = i.id)
    returning i.id)
  select coalesce(array_agg(id), '{}') into gone from t;
  rep := rep || jsonb_build_object('discovery_items_emptied', cardinality(gone));
  -- Items another source also lists keep their text, minus this source's sighting in the record.
  update public.discovery_items i
     set payload = jsonb_set(i.payload, '{sources}',
           coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(i.payload -> 'sources', '[]'::jsonb)) x
                      where x ->> 'source' is distinct from did), '[]'::jsonb))
   where i.id = any (p_items) and not (i.id = any (gone)) and jsonb_typeof(i.payload -> 'sources') = 'array';
  -- A waiting item leaves the discovery queue.
  -- The candidate B26's writer filed for it (this source's, linked to these items only) is emptied and
  -- rejected, and its console item closed, so nobody can publish the own text from there.
  select coalesce(array_agg(q.candidate_id), '{}') into cands from public.discovery_queue q
   where q.item_id = any (gone) and q.candidate_id is not null;
  update public.candidates cd set fields = '{}'::jsonb, evidence = '{"notes": ["own data taken down"]}'::jsonb, decision = 'rejected'
   where cd.id = any (cands) and cd.source_id = p_source;
  update public.verification_queue v set state = 'decided', decision = 'reject', decided_at = now()
   where v.candidate_id = any (cands) and v.state <> 'decided'
     and exists (select 1 from public.candidates cd where cd.id = v.candidate_id and cd.source_id = p_source);
  get diagnostics c = row_count; rep := rep || jsonb_build_object('console_items_closed', c);
  update public.discovery_queue q set resolved_at = now(), resolution = 'rejected', reviewer = 'own takedown'
   where q.item_id = any (gone) and q.resolved_at is null;
  delete from public.discovery_rechecks where item_id = any (gone);
  -- Its history goes too: the only delete of discovery_history outside a purge, for these items only.
  perform set_config('tonightly.own_takedown_items', array_to_string(gone, ','), true);
  delete from public.discovery_history h where h.item_id = any (gone);
  get diagnostics c = row_count; rep := rep || jsonb_build_object('discovery_history', c);
  perform set_config('tonightly.own_takedown_items', '', true);
  if p_event is not null then
    -- The listing: an event no source lists any more shows a fixed text, is hidden, and its old
    -- versions (which hold the own text, the scrub's own update included) go.
    update public.events e set title = 'Listing removed', venue_text = 'Listing removed', ticket_url = null,
           description = null, embedding = null,
           listing_status = case when e.listing_status = 'live' then 'hidden' else e.listing_status end
     where e.id = p_event and not exists (select 1 from public.event_sources s where s.event_id = e.id);
    get diagnostics c = row_count; rep := rep || jsonb_build_object('event_scrubbed', c);
    if c > 0 then
      delete from public.events_history where row_id = p_event;
      get diagnostics c = row_count; rep := rep || jsonb_build_object('events_history', c);
    end if;
  end if;
  return rep;
end $$;

-- An own event by its discovery item ID (text), including one still waiting for a person: it has
-- no events row, so own_item_takedown (which names a uuid) cannot reach it.
create or replace function private.own_event_item_takedown(p_source uuid, p_item text, p_request uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  src public.sources;
  plat text;
  ev uuid;
  rep jsonb := jsonb_build_object('kind', 'event_item', 'target', p_item, 'takedown', p_request);
begin
  select * into src from public.sources where id = p_source;
  select o.platform into plat from public.own_sources o where o.source_id = p_source;
  if src.id is null or src.type <> 'own' or plat is null then
    raise exception 'not an own source' using errcode = '22023';
  end if;
  if p_request is not null and not exists (select 1 from public.takedown_requests where id = p_request) then
    raise exception 'takedown request not found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.discovery_item_sources s join public.discovery_items i on i.id = s.item_id
                  where s.source_id = 'own:' || src.key and s.item_id = p_item and i.kind = 'event') then
    raise exception 'this source has no event item %', p_item using errcode = 'P0002';
  end if;
  select i.listing_id into ev from public.discovery_items i where i.id = p_item and i.listing_table = 'events';
  rep := rep || jsonb_build_object('source', src.key) || private.own_takedown_event(p_source, plat, ev, array[p_item], p_request);
  if ev is not null then
    delete from ranking.buzz_observations where source_id = p_source and kind = 'event' and item_id = ev;
    perform ranking.clear_item_caches('event', array[ev]);
    insert into public.warehouse_tombstones (kind, target_id, source_id, reason)
    values ('source_rows', ev, p_source, 'own_item_takedown');
  end if;
  perform private.log('own_item_takedown', 'sources', p_source::text, rep);
  return rep || jsonb_build_object('blocked', true);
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
    select coalesce(array_agg(distinct s.item_id), '{}') into items
      from public.discovery_item_sources s join public.discovery_items i on i.id = s.item_id
     where s.source_id = 'own:' || src.key and i.listing_table = 'events' and i.listing_id = p_id;
    rep := rep || private.own_takedown_event(p_source, plat, p_id, items, p_request);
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

revoke execute on function private.own_forget_place(uuid, uuid), private.own_item_takedown(uuid, text, uuid, uuid),
  private.own_takedown_event(uuid, text, uuid, text[], uuid), private.own_event_item_takedown(uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function private.own_forget_place(uuid, uuid), private.own_item_takedown(uuid, text, uuid, uuid),
  private.own_takedown_event(uuid, text, uuid, text[], uuid), private.own_event_item_takedown(uuid, text, uuid)
  to service_role;
