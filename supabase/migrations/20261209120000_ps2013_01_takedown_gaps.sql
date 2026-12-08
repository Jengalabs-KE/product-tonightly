-- ps2013 (plan/19 row 2.13, T5): gaps the takedown drill found, fixed. The drill is
-- supabase/tests/ps2013_takedown_drill_test.sql; each fix below has an assertion there.
--
--   G1  A removed place or event kept its search document (text and vector) in ranking.place_docs /
--       ranking.event_docs. Now deleted on removal, and never written again while removed.
--   G2  A removed place or event kept its outside buzz counts, its buzz label and its trending row,
--       and a loader could add new counts (ranking.record_buzz only checks the row exists). Now
--       cleared on removal and refused while removed.
--   G3  A removed listing's copy in B02's discovery store (payload, sightings, history) stayed, and
--       a later run could add sightings to it again. Now emptied and taken down on removal, with a
--       proof row in discovery_takedowns, and kept empty while the listing is removed.
--   G4  A removed place kept its deals (title and terms from outside sources) and their old
--       versions. Now deleted (our own staff deals stay, set to removed); no new deal is added
--       while the place is removed.
--   G5  There was no takedown for one Take: a moderator's "remove" sets the status but keeps the
--       text, its old versions and its photos. New private.take_takedown erases them and blocks
--       the same text from coming back on the same place or event.
--   G6  There was no takedown for one item's social counts. New private.buzz_item_takedown deletes
--       the counts, the label and the trending row, and refuses new counts for that item.
--   G7  The console had no action for a takedown of one review excerpt, one Take or one item's
--       social counts. New private.admin_takedown_item runs the item action and closes the request
--       with the same roles and the same founder rule as admin_takedown_act.
--   G8  A whole-source purge from the console (admin_source_purge) left its takedown request open,
--       so the 24-hour alert fired although the data was gone. The finished purge now closes it.
--
-- Not here (ps209's schema change S11): a purge or pause of a whole source does not yet clear
-- ranking.buzz labels and ranking.trending_lists rows. The drill marks those checks as expected
-- failures naming ps209.

-- 0. Blocks (keys and hashes only, never content) --------------------------------------------------

create table private.take_takedown_blocks (
  take_id              uuid primary key,
  place_id             uuid,
  event_id             uuid,
  body_sha256          text check (body_sha256 ~ '^[0-9a-f]{64}$'),
  takedown_request_id  uuid references public.takedown_requests (id) on delete set null,
  created_at           timestamptz not null default now()
);
create index take_takedown_blocks_place_idx on private.take_takedown_blocks (place_id, body_sha256) where place_id is not null;
create index take_takedown_blocks_event_idx on private.take_takedown_blocks (event_id, body_sha256) where event_id is not null;
comment on table private.take_takedown_blocks is
  'ps2013: Takes removed by a takedown (hash of the text only). The Take stays removed; the same text cannot be posted again on that place or event.';

create table private.buzz_takedowns (
  kind                 text not null check (kind in ('place', 'event')),
  id                   uuid not null,
  takedown_request_id  uuid references public.takedown_requests (id) on delete set null,
  created_at           timestamptz not null default now(),
  primary key (kind, id)
);
comment on table private.buzz_takedowns is
  'ps2013: items whose outside social counts were taken down. No new count is stored for them.';

revoke all on private.take_takedown_blocks, private.buzz_takedowns from public, anon, authenticated;
grant select on private.take_takedown_blocks, private.buzz_takedowns to service_role;

-- Is this listing removed? (places and events only)
create or replace function private.ps2013_removed(p_kind text, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_kind
           when 'place' then exists (select 1 from public.places where id = p_id and listing_status = 'removed')
           when 'event' then exists (select 1 from public.events where id = p_id and listing_status = 'removed')
           else false end
$$;

-- 1. Discovery history may be deleted for a removed listing ----------------------------------------
-- Same rule as before (append-only; a purge of a real source may delete history), plus one door:
-- inside the removal hook below, the history of an item linked to a removed listing may go.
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
                  and ((i.listing_table = 'places' and exists (select 1 from public.places p
                                                                where p.id = i.listing_id and p.listing_status = 'removed'))
                    or (i.listing_table = 'events' and exists (select 1 from public.events e
                                                                where e.id = i.listing_id and e.listing_status = 'removed')))) then
      return old;
    end if;
  end if;
  raise exception 'table % is append-only (% refused)', tg_table_name, lower(tg_op)
    using errcode = 'insufficient_privilege';
end $$;

-- 2. What a removal clears (G1 to G4) ----------------------------------------------------------------
create or replace function private.ps2013_on_listing_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_kind text := case tg_table_name when 'places' then 'place' else 'event' end;
  items text[];
  deal_ids uuid[];
  n integer;
begin
  -- G1: search documents (text, features and vector).
  if v_kind = 'place' then
    delete from ranking.place_docs where place_id = new.id;
  else
    delete from ranking.event_docs where event_id = new.id;
  end if;

  -- G2: outside counts, the label and the trending row.
  delete from ranking.buzz_observations where kind = v_kind and item_id = new.id;
  delete from ranking.buzz where kind = v_kind and id = new.id;
  delete from ranking.trending_lists where kind = v_kind and id = new.id;
  update ranking.trending_entries set status = 'ended', ended_at = now()
   where kind = v_kind and item_id = new.id and status in ('waiting', 'published');

  -- G3: B02's discovery store.
  select coalesce(array_agg(id), '{}') into items
    from public.discovery_items where listing_table = tg_table_name and listing_id = new.id;
  if cardinality(items) > 0 then
    delete from public.discovery_item_sources where item_id = any (items);
    update public.discovery_items set visibility = 'taken_down', payload = '{}'::jsonb, score_parts = '{}'::jsonb,
           reasons = '[]'::jsonb, venue_name = null, hidden_reason = 'listing removed by takedown'
     where id = any (items);
    update public.discovery_merges set field_winners = '{}'::jsonb where canonical_id = any (items);
    perform set_config('tonightly.removing_listing', 'on', true);
    delete from public.discovery_history where item_id = any (items);
    perform set_config('tonightly.removing_listing', '', true);
    insert into public.discovery_takedowns (target_kind, target, reason, requested_by, requested_at, completed_at, items_hidden)
    select 'item', x, 'listing removed', 'staff', now(), now(), 1 from unnest(items) x;
  end if;

  -- G4: deals at a removed place.
  if v_kind = 'place' then
    select coalesce(array_agg(d.id), '{}') into deal_ids
      from public.deals d left join public.sources s on s.id = d.source_id
     where d.place_id = new.id and s.key is distinct from 'staff';
    delete from public.deals where id = any (deal_ids);
    delete from public.deals_history where row_id = any (deal_ids);
    update public.deals set listing_status = 'removed' where place_id = new.id and listing_status <> 'removed';
    get diagnostics n = row_count;
  end if;
  return null;
end $$;

create trigger ps2013_places_removed after update of listing_status on public.places
  for each row when (new.listing_status = 'removed' and old.listing_status is distinct from 'removed')
  execute function private.ps2013_on_listing_removed();
create trigger ps2013_events_removed after update of listing_status on public.events
  for each row when (new.listing_status = 'removed' and old.listing_status is distinct from 'removed')
  execute function private.ps2013_on_listing_removed();

-- 3. A removed listing stays out (re-load guards) ----------------------------------------------------
-- Search documents: B25 rebuilds a document on every change to the row; not for a removed one.
create or replace function private.ps2013_keep_doc_out() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- One branch per table: NEW has only its own table's columns.
  if tg_table_name = 'place_docs' then
    if private.ps2013_removed('place', new.place_id) then
      return null;
    end if;
    return new;
  end if;
  if private.ps2013_removed('event', new.event_id) then
    return null;
  end if;
  return new;
end $$;
create trigger a_ps2013_keep_out before insert or update on ranking.place_docs
  for each row execute function private.ps2013_keep_doc_out();
create trigger a_ps2013_keep_out before insert or update on ranking.event_docs
  for each row execute function private.ps2013_keep_doc_out();

-- Outside counts: none for a removed listing, nor for an item whose counts were taken down.
-- Dropped quietly, so a batch goes on with its other rows (record_buzz counts them as skipped).
create or replace function private.ps2013_keep_buzz_out() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.ps2013_removed(new.kind, new.item_id)
     or exists (select 1 from private.buzz_takedowns b where b.kind = new.kind and b.id = new.item_id) then
    return null;
  end if;
  return new;
end $$;
create trigger a_ps2013_keep_out before insert or update on ranking.buzz_observations
  for each row execute function private.ps2013_keep_buzz_out();

-- Discovery store: no new sighting on an item whose listing is removed, and its record stays empty.
create or replace function private.ps2013_keep_discovery_out() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  held boolean;
begin
  if tg_table_name = 'discovery_item_sources' then
    held := exists (select 1 from public.discovery_items i
                     where i.id = new.item_id and i.listing_id is not null
                       and private.ps2013_removed(rtrim(i.listing_table, 's'), i.listing_id));
    if held then
      return null;
    end if;
    return new;
  end if;
  -- discovery_items
  if new.listing_id is not null and private.ps2013_removed(rtrim(new.listing_table, 's'), new.listing_id) then
    new.visibility := 'taken_down';
    new.payload := '{}'::jsonb;
    new.score_parts := '{}'::jsonb;
    new.reasons := '[]'::jsonb;
    new.venue_name := null;
  end if;
  return new;
end $$;
create trigger a_ps2013_keep_out before insert or update on public.discovery_item_sources
  for each row execute function private.ps2013_keep_discovery_out();
create trigger a_ps2013_keep_out before insert or update on public.discovery_items
  for each row execute function private.ps2013_keep_discovery_out();

-- Deals: none added to a removed place (staff actions excepted, as for B21's other guards).
create or replace function private.ps2013_keep_deal_out() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('tonightly.admin_listing', true) = 'on' then
    return new;
  end if;
  if private.ps2013_removed('place', new.place_id) and new.listing_status <> 'removed' then
    return null;
  end if;
  return new;
end $$;
create trigger a_ps2013_keep_out before insert on public.deals
  for each row execute function private.ps2013_keep_deal_out();

-- 4. Takedown of one Take (G5) ---------------------------------------------------------------------
-- Erases the text, tags, scores and photos, deletes the old versions, and blocks the same text on
-- the same place or event. The row stays (status removed) so links and counts do not break. The
-- warehouse never held the text (wh_export.takes exports its length only); the status reaches it
-- with the next export.
create or replace function private.take_takedown(p_take uuid, p_request uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  k public.takes;
  h text;
  media integer;
begin
  select * into k from public.takes where id = p_take for update;
  if k.id is null then
    raise exception 'no Take %', p_take using errcode = 'no_data_found';
  end if;
  h := case when k.body is not null and btrim(k.body) <> '' then private.b27_excerpt_hash(k.body) end;
  insert into private.take_takedown_blocks (take_id, place_id, event_id, body_sha256, takedown_request_id)
  values (k.id, k.place_id, k.event_id, h, p_request)
  on conflict (take_id) do nothing;
  perform set_config('tonightly.take_takedown', 'on', true);
  update public.takes set status = 'removed', body = null, tags = '{}', criteria = '{}'::jsonb,
         verification_evidence = '{}'::jsonb
   where id = k.id;
  perform set_config('tonightly.take_takedown', '', true);
  delete from public.take_media where take_id = k.id;          -- files go to the deletion queue (B08)
  get diagnostics media = row_count;
  delete from public.takes_history where row_id = k.id;        -- old versions held the text
  perform private.log('take_takedown', 'takes', k.id::text,
                      jsonb_build_object('request', p_request, 'photos', media, 'blocked', h is not null));
  return jsonb_build_object('take', k.id, 'removed', true, 'photos', media, 'blocked', h is not null,
                            'takedown', p_request);
end $$;

-- A Take removed by a takedown stays removed and empty; the same text cannot come back on the same
-- place or event (from the author or anyone).
create or replace function private.ps2013_keep_take_out() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('tonightly.take_takedown', true) = 'on' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if (new.status <> 'removed' or new.body is not null)
       and exists (select 1 from private.take_takedown_blocks b where b.take_id = old.id) then
      raise exception 'this Take was removed after a takedown and cannot be shown again'
        using errcode = 'object_not_in_prerequisite_state';
    end if;
    if new.body is not distinct from old.body and new.place_id is not distinct from old.place_id
       and new.event_id is not distinct from old.event_id then
      return new;    -- the text did not change: nothing new to check
    end if;
  end if;
  if new.body is not null and btrim(new.body) <> ''
     and exists (select 1 from private.take_takedown_blocks b
                  where b.body_sha256 = private.b27_excerpt_hash(new.body)
                    and (b.place_id = new.place_id or b.event_id = new.event_id)) then
    raise exception 'this text was removed after a takedown and cannot be posted here again'
      using errcode = 'object_not_in_prerequisite_state';
  end if;
  return new;
end $$;
create trigger a_ps2013_keep_out before insert or update on public.takes
  for each row execute function private.ps2013_keep_take_out();

-- 5. Takedown of one item's social counts (G6) -------------------------------------------------------
create or replace function private.buzz_item_takedown(p_kind text, p_id uuid, p_request uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  n_obs integer;
  n_lab integer;
  n_list integer;
begin
  if p_kind is null or p_kind not in ('place', 'event') then
    raise exception 'kind must be place or event' using errcode = 'invalid_parameter_value';
  end if;
  insert into private.buzz_takedowns (kind, id, takedown_request_id) values (p_kind, p_id, p_request)
  on conflict (kind, id) do nothing;
  -- No label from Plansy's own signals either (B46's opt-out; trending_live reads it too).
  insert into ranking.buzz_optouts (kind, id, reason) values (p_kind, p_id, 'takedown')
  on conflict (kind, id) do nothing;
  delete from ranking.buzz_observations where kind = p_kind and item_id = p_id;
  get diagnostics n_obs = row_count;
  delete from ranking.buzz where kind = p_kind and id = p_id;
  get diagnostics n_lab = row_count;
  delete from ranking.trending_lists where kind = p_kind and id = p_id;
  get diagnostics n_list = row_count;
  update ranking.trending_entries set status = 'ended', ended_at = now()
   where kind = p_kind and item_id = p_id and status in ('waiting', 'published');
  perform private.log('buzz_item_takedown', case p_kind when 'place' then 'places' else 'events' end, p_id::text,
                      jsonb_build_object('request', p_request, 'observations', n_obs, 'labels', n_lab, 'trending', n_list));
  return jsonb_build_object('kind', p_kind, 'id', p_id, 'observations', n_obs, 'labels', n_lab, 'trending', n_list,
                            'takedown', p_request);
end $$;

-- 6. The console's action for one excerpt, one Take or one item's social counts (G7) ------------------
-- Same roles and the same founder rule as admin_takedown_act (legal notices, platform and
-- whole-source requests, and escalated ones are the founder's). Closes the request as removed.
create or replace function private.admin_takedown_item(p_actor uuid, p_request uuid, p_kind text, p_id uuid,
                                                       p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'moderator', 'founder']);
  t public.takedown_requests;
  reason text;
  rep jsonb;
begin
  if p_kind is null or p_kind not in ('excerpt', 'take', 'buzz_place', 'buzz_event') then
    raise exception 'kind must be excerpt, take, buzz_place or buzz_event' using errcode = '22023';
  end if;
  if p_reason is not null then
    reason := private.admin_need_reason(p_reason);
  end if;
  select * into t from public.takedown_requests where id = p_request for update;
  if not found then
    raise exception 'takedown request not found' using errcode = 'P0002';
  end if;
  if t.state in ('removed', 'corrected', 'rejected') then
    raise exception 'this request is closed (%)', t.state using errcode = '55000';
  end if;
  if (t.legal_notice or t.channel = 'legal' or t.scope in ('source', 'all_from_domain') or t.state = 'escalated')
     and v_role <> 'founder' then
    raise exception 'only the founder can close a legal notice, a platform or whole-source request, or an escalated request'
      using errcode = '42501';
  end if;
  -- Moderators act on Takes only; reviews and listings are the curators'.
  if v_role = 'moderator' and p_kind <> 'take' then
    raise exception 'not allowed for this staff role' using errcode = '42501';
  end if;
  rep := case p_kind
           when 'excerpt' then private.vendor_excerpt_takedown(p_id, p_request)
           when 'take' then private.take_takedown(p_id, p_request)
           when 'buzz_place' then private.buzz_item_takedown('place', p_id, p_request)
           else private.buzz_item_takedown('event', p_id, p_request) end;
  update public.takedown_requests
     set state = 'removed', hidden_at = coalesce(hidden_at, now()), decided_by = p_actor,
         decision_reason = coalesce(reason, decision_reason)
   where id = p_request;
  perform private.admin_log('takedown.item', 'takedown_requests', p_request::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('kind', p_kind, 'id', p_id, 'reason', reason, 'report', rep,
                                         'hours_since_received', round(extract(epoch from now() - t.received_at) / 3600.0, 2))));
  return jsonb_build_object('id', p_request, 'state', 'removed', 'report', rep);
end $$;

-- 6b. A whole-source purge closes the request it answers (G8) ----------------------------------------
-- admin_source_purge ran the purge but left the request open, so the overdue alert went red the
-- next day although the data was gone. When a purge that names a request finishes, the request is
-- closed as removed (an already closed one is left as it is).
create or replace function private.ps2013_on_purge_finished() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.takedown_requests
     set state = 'removed', hidden_at = coalesce(hidden_at, new.finished_at),
         decided_by = coalesce(decided_by, new.requested_by),
         decision_reason = coalesce(decision_reason, 'whole source purged')
   where id = new.takedown_request_id and state in ('received', 'hidden', 'escalated');
  return null;
end $$;
create trigger ps2013_purge_closes_request after update of finished_at on public.purge_runs
  for each row when (new.finished_at is not null and old.finished_at is null and new.takedown_request_id is not null)
  execute function private.ps2013_on_purge_finished();

-- 7. Rights: the service key only (the API's admin module and the jobs) -----------------------------
revoke execute on function
  private.ps2013_removed(text, uuid), private.ps2013_on_listing_removed(), private.ps2013_keep_doc_out(),
  private.ps2013_keep_buzz_out(), private.ps2013_keep_discovery_out(), private.ps2013_keep_deal_out(),
  private.ps2013_keep_take_out(), private.ps2013_on_purge_finished(), private.take_takedown(uuid, uuid), private.buzz_item_takedown(text, uuid, uuid),
  private.admin_takedown_item(uuid, uuid, text, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function
  private.take_takedown(uuid, uuid), private.buzz_item_takedown(text, uuid, uuid),
  private.admin_takedown_item(uuid, uuid, text, uuid, text)
  to service_role;
