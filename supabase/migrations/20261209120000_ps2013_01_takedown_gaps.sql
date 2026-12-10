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
--       social counts. New private.admin_takedown_item runs the item action with the same roles and
--       the same founder rule as admin_takedown_act. A request can name several items ("item:<kind>:<id>"
--       text targets); each acted item is recorded ("done:..."), an unnamed item is refused, and the
--       request closes only when none is left (so its 24-hour alert stays on until then).
--   G9  A removed place or event kept B08's candidates matched to it (fields, evidence), their open
--       queue items, and a place's venue_change discovery items. Now the queue items are closed, the
--       candidates deleted, the venue_change items taken down and emptied, and none comes back.
--       venue_changes.evidence is NOT cleared: the table is append-only and a door is Nilay's decision.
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

-- Is the listing a discovery item became removed? A venue_change item follows the place its change is about.
create or replace function private.ps2013_item_removed(p_table text, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_table
           when 'places' then private.ps2013_removed('place', p_id)
           when 'events' then private.ps2013_removed('event', p_id)
           when 'venue_changes' then exists (select 1 from public.venue_changes v
                                              join public.places p on p.id = v.place_id
                                             where v.id = p_id and p.listing_status = 'removed')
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
                  and private.ps2013_item_removed(i.listing_table, i.listing_id)) then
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

  -- G3: B02's discovery store. A place's venue_change items go too (they name the place, and
  -- their payload holds the evidence).
  select coalesce(array_agg(id), '{}') into items
    from public.discovery_items
   where (listing_table = tg_table_name and listing_id = new.id)
      or (v_kind = 'place' and listing_table = 'venue_changes'
          and listing_id in (select v.id from public.venue_changes v where v.place_id = new.id));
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

  -- G9: B08's candidates matched to this listing keep the outside record (fields, evidence). Their
  -- open queue items are closed as rejected first (so a submission is closed, not left in review),
  -- then the candidates go. venue_changes.evidence is not touched here: that table is append-only
  -- and a door for it is Nilay's decision (see the runbook's copy table).
  update public.verification_queue
     set state = 'decided', decision = 'reject', decided_at = now(), updated_at = now()
   where state in ('open', 'assigned')
     and candidate_id in (select c.id from public.candidates c where c.match_id = new.id);
  delete from public.candidates where match_id = new.id;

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
                       and private.ps2013_item_removed(i.listing_table, i.listing_id));
    if held then
      return null;
    end if;
    return new;
  end if;
  -- discovery_items
  if new.listing_id is not null and private.ps2013_item_removed(new.listing_table, new.listing_id) then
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

-- Candidates: none matched to a removed place or event (the matcher's write is dropped quietly).
create or replace function private.ps2013_keep_candidate_out() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.match_id is not null
     and (private.ps2013_removed('place', new.match_id) or private.ps2013_removed('event', new.match_id)) then
    return null;
  end if;
  return new;
end $$;
create trigger a_ps2013_keep_out before insert or update on public.candidates
  for each row execute function private.ps2013_keep_candidate_out();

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
--
-- A notice can name several items. Each is named on the request first, as a text target
-- "item:<kind>:<id>" (admin_takedown_targets keeps text targets as given). Acting on one turns its
-- entry into "done:<kind>:<id>". An item the request does not name is refused. The request closes
-- (removed) only when no named item is left and no listing it covers is still up, so the default
-- call is safe: it never closes a request that still has something to remove. p_close true closes
-- it anyway (staff decide that nothing else is needed); p_close false never closes it.
create or replace function private.admin_takedown_item(p_actor uuid, p_request uuid, p_kind text, p_id uuid,
                                                       p_reason text default null, p_close boolean default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'moderator', 'founder']);
  t public.takedown_requests;
  reason text;
  rep jsonb;
  v_item jsonb;
  v_done jsonb;
  new_targets jsonb;
  pending boolean;
  v_close boolean;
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
  -- The item must be named by this request (or already done under it: acting again is harmless).
  v_item := to_jsonb('item:' || p_kind || ':' || lower(p_id::text));
  v_done := to_jsonb('done:' || p_kind || ':' || lower(p_id::text));
  if not (t.targets @> v_item or t.targets @> v_done) then
    raise exception 'this item is not named by the request (set it first as a target: %)', 'item:' || p_kind || ':' || lower(p_id::text)
      using errcode = '22023';
  end if;
  rep := case p_kind
           when 'excerpt' then private.vendor_excerpt_takedown(p_id, p_request)
           when 'take' then private.take_takedown(p_id, p_request)
           when 'buzz_place' then private.buzz_item_takedown('place', p_id, p_request)
           else private.buzz_item_takedown('event', p_id, p_request) end;
  -- Record it: the pending entry becomes a done entry.
  new_targets := coalesce((select jsonb_agg(x) from jsonb_array_elements(t.targets) x where x <> v_item), '[]'::jsonb);
  if not new_targets @> v_done then
    new_targets := new_targets || jsonb_build_array(v_done);
  end if;
  pending := exists (select 1 from jsonb_array_elements(new_targets) x
                      where jsonb_typeof(x) = 'string' and (x #>> '{}') like 'item:%')
          or exists (select 1 from jsonb_array_elements(new_targets) x
                      where jsonb_typeof(x) = 'object'
                        and ((x ->> 'table' = 'places' and exists (select 1 from public.places l
                                where l.id = (x ->> 'id')::uuid and l.listing_status <> 'removed'))
                          or (x ->> 'table' = 'events' and exists (select 1 from public.events l
                                where l.id = (x ->> 'id')::uuid and l.listing_status <> 'removed'))
                          or (x ->> 'table' = 'activities' and exists (select 1 from public.activities l
                                where l.id = (x ->> 'id')::uuid and l.listing_status <> 'removed'))
                          or (x ->> 'table' = 'plan_album_photos' and exists (select 1 from public.plan_album_photos a
                                where a.id = (x ->> 'id')::uuid and a.removed_at is null))));
  v_close := coalesce(p_close, not pending);
  if v_close then
    update public.takedown_requests
       set targets = new_targets, state = 'removed', hidden_at = coalesce(hidden_at, now()), decided_by = p_actor,
           decision_reason = coalesce(reason, decision_reason)
     where id = p_request;
  else
    update public.takedown_requests set targets = new_targets where id = p_request;
  end if;
  perform private.admin_log('takedown.item', 'takedown_requests', p_request::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('kind', p_kind, 'id', p_id, 'reason', reason, 'report', rep, 'closed', v_close,
                                         'hours_since_received', round(extract(epoch from now() - t.received_at) / 3600.0, 2))));
  return jsonb_build_object('id', p_request, 'state', case when v_close then 'removed' else t.state end,
                            'closed', v_close, 'items_left', pending, 'report', rep);
end $$;

-- 6a. "Remove" keeps the request open while a named item is left (round 2, finding 1) ------------------
-- A notice can name a listing and an item (an event and the review excerpt that names it). Pressing
-- remove took the listing down and closed the request as removed, although "item:<kind>:<id>" was
-- still up: the 24-hour alert went quiet and admin_takedown_item was then refused (55000). Now a
-- remove that finds a named item left still removes the listing, but leaves the request open (state
-- hidden, hidden_at set, still due). admin_takedown_item on the last item then closes it. This is
-- the pex_01 definition with that one change (new_state, and items_left in the answer).
create or replace function private.admin_takedown_act(p_actor uuid, p_request uuid, p_action text, p_reason text default null,
                                                      p_optout_pattern text default null, p_optout_scope text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  t public.takedown_requests;
  item jsonb;
  new_state text;
  n integer := 0;
  hit uuid;
  hid jsonb := '[]'::jsonb;
  shown jsonb := '[]'::jsonb;
  reason text;
  founders_call boolean;
  dom text;
  why text;
  items_left boolean;
begin
  if p_action is null or p_action not in ('hide', 'remove', 'correct', 'reject', 'escalate') then
    raise exception 'unknown action' using errcode = '22023';
  end if;
  select * into t from public.takedown_requests where id = p_request for update;
  if not found then
    raise exception 'takedown request not found' using errcode = 'P0002';
  end if;
  if t.state in ('removed', 'corrected', 'rejected') then
    raise exception 'this request is closed (%)', t.state using errcode = '55000';
  end if;
  if p_action = 'hide' and (t.state not in ('received', 'escalated') or t.hidden_at is not null) then
    raise exception 'this request is already %', t.state using errcode = '55000';
  end if;
  -- Legal notices, platform requests and whole-source requests are the founder's the same day
  -- (plan/03 section 11.2). Others may hide them first and escalate; only the founder closes them.
  founders_call := t.legal_notice or t.channel = 'legal' or t.scope in ('source', 'all_from_domain') or t.state = 'escalated';
  if founders_call and v_role <> 'founder' and p_action not in ('hide', 'escalate') then
    raise exception 'only the founder can close a legal notice, a platform or whole-source request, or an escalated request'
      using errcode = '42501';
  end if;
  if p_action in ('reject', 'escalate') then
    reason := private.admin_need_reason(p_reason);
  elsif p_reason is not null then
    reason := private.admin_need_reason(p_reason);
  end if;
  if p_action = 'reject' and p_optout_pattern is not null then
    raise exception 'a rejected request adds no opt-out' using errcode = '22023';
  end if;
  if (p_optout_pattern is null) <> (p_optout_scope is null) then
    raise exception 'give the opt-out pattern and its scope together' using errcode = '22023';
  end if;
  if p_optout_scope = 'domain' and v_role <> 'founder' and private.activity_is_public_suffix(p_optout_pattern) then
    raise exception 'only the founder can opt out a whole public suffix such as co.ke' using errcode = '42501';
  end if;

  new_state := case p_action when 'hide' then 'hidden' when 'remove' then 'removed' when 'correct' then 'corrected'
                             when 'reject' then 'rejected' else 'escalated' end;
  if p_action in ('hide', 'remove')
     and not exists (select 1 from jsonb_array_elements(t.targets) x where jsonb_typeof(x) = 'object') then
    raise exception 'set the listings this request covers first' using errcode = '22023';
  end if;
  if p_action = 'hide' and t.state = 'escalated' then
    new_state := 'escalated';
  end if;
  -- A named item still up keeps the request open: the listings go, the request stays hidden and due.
  items_left := exists (select 1 from jsonb_array_elements(t.targets) x
                         where jsonb_typeof(x) = 'string' and (x #>> '{}') like 'item:%');
  if p_action = 'remove' and items_left then
    new_state := 'hidden';
  end if;
  update public.takedown_requests
     set state = new_state,
         hidden_at = case when p_action in ('hide', 'remove') then coalesce(hidden_at, now()) else hidden_at end,
         decided_by = case when p_action in ('remove', 'correct', 'reject') then p_actor else decided_by end,
         decision_reason = coalesce(reason, decision_reason)
   where id = p_request;

  for item in select * from jsonb_array_elements(t.targets) loop
    continue when jsonb_typeof(item) <> 'object';
    if item ->> 'table' not in ('places', 'events', 'activities', 'plan_album_photos') then
      raise exception 'a target must be a place, an event, a thing to do or an album photo' using errcode = '22023';
    end if;
    if p_action = 'hide' then
      if item ->> 'table' = 'plan_album_photos' then
        update public.plan_album_photos set held_at = now()
         where id = (item ->> 'id')::uuid and removed_at is null and held_at is null returning id into hit;
      elsif item ->> 'table' = 'activities' then
        update public.activities set listing_status = 'hidden', review_reason = 'takedown'
         where id = (item ->> 'id')::uuid
           and (listing_status = 'live' or (listing_status = 'hidden' and review_reason = 'source_paused')) returning id into hit;
      else
        execute format('update public.%I set listing_status = ''hidden'' where id = $1 and listing_status in (''live'', ''candidate'') returning id',
                       item ->> 'table') into hit using (item ->> 'id')::uuid;
      end if;
      if hit is not null then
        hid := hid || jsonb_build_array(item);
        n := n + 1;
      end if;
      hit := null;
    elsif p_action = 'remove' then
      if item ->> 'table' = 'plan_album_photos' then
        perform private.album_photo_remove((item ->> 'id')::uuid);
      elsif item ->> 'table' = 'activities' then
        perform private.admin_remove_activity((item ->> 'id')::uuid, 'takedown');
      else
        perform private.admin_remove_listing(item ->> 'table', (item ->> 'id')::uuid, 'takedown');
      end if;
      n := n + 1;
    end if;
  end loop;

  if p_action in ('reject', 'correct') then
    -- Show again what this request hid (plan/03 section 11.4: a real, open business stays listed),
    -- unless another open request still covers it.
    for item in
      select distinct x from public.audit_log a, jsonb_array_elements(coalesce(a.detail -> 'hid', '[]')) x
       where a.action in ('admin.takedown.hide', 'admin.takedown.targets') and a.target_table = 'takedown_requests'
         and a.target_id = p_request::text
    loop
      continue when item ->> 'table' not in ('places', 'events', 'activities', 'plan_album_photos');
      continue when private.admin_takedown_hold(item ->> 'table', (item ->> 'id')::uuid) = 'open';
      continue when item ->> 'table' not in ('activities', 'plan_album_photos')
                    and exists (select 1 from public.merges mg where mg.merged_id = (item ->> 'id')::uuid and mg.undone_at is null);
      if item ->> 'table' = 'plan_album_photos' then
        update public.plan_album_photos set held_at = null
         where id = (item ->> 'id')::uuid and removed_at is null and held_at is not null returning id into hit;
      elsif item ->> 'table' = 'activities' then
        -- Shown only if its title, kind, area and point are still held by a readable source. If a
        -- paused or opted-out source took one, the card stays hidden under that reason (a person, or
        -- the unpause of the source, decides), and it is not counted as shown.
        why := private.activity_unreadable_facts((item ->> 'id')::uuid);
        if why is not null then
          update public.activities set review_reason = why
           where id = (item ->> 'id')::uuid and listing_status = 'hidden' and review_reason = 'takedown';
        else
          update public.activities set listing_status = 'live', review_reason = null
           where id = (item ->> 'id')::uuid and listing_status = 'hidden' and review_reason = 'takedown' returning id into hit;
        end if;
      else
        execute format('update public.%I set listing_status = ''live'' where id = $1 and listing_status = ''hidden'' returning id',
                       item ->> 'table') into hit using (item ->> 'id')::uuid;
      end if;
      if hit is not null then
        shown := shown || jsonb_build_array(item);
        n := n + 1;
      end if;
      hit := null;
    end loop;
  end if;

  if p_optout_pattern is not null then
    perform private.admin_add_optout(p_optout_pattern, p_optout_scope, p_request);
  end if;
  -- A whole-domain removal also takes the domain's links off every thing to do. It pauses sources that
  -- places and events share, so it is the founder's call and only on `remove`. A curator's domain
  -- opt-out deletes nothing: the opt-out list (source_optouts) already refuses new links.
  if p_action = 'remove' and v_role = 'founder' then
    for dom in
      select x from (
        select p_optout_pattern as x where p_optout_scope = 'domain'
        union
        select x #>> '{}' from jsonb_array_elements(t.targets) x where t.scope = 'all_from_domain' and p_action = 'remove'
                                                                       and jsonb_typeof(x) = 'string') s
       where x is not null
    loop
      dom := regexp_replace(regexp_replace(lower(btrim(dom)), '^(https?://)?(www\.)?', ''), '[/:?#].*$', '');
      if dom ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' then
        perform private.activity_remove_by_domain(dom, p_request);
      end if;
    end loop;
  end if;
  perform private.admin_log('takedown.' || p_action, 'takedown_requests', p_request::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('from', t.state, 'to', new_state, 'listings_changed', n, 'reason', reason,
                                         'hid', case when jsonb_array_length(hid) > 0 then hid end,
                                         'shown_again', case when jsonb_array_length(shown) > 0 then shown end,
                                         'optout', p_optout_pattern, 'legal_notice', t.legal_notice,
                                         'items_left', case when p_action = 'remove' and items_left then true end,
                                         'hours_since_received', round(extract(epoch from now() - t.received_at) / 3600.0, 2))));
  return jsonb_build_object('id', p_request, 'state', new_state, 'listings_changed', n)
         || case when p_action = 'remove' and items_left then jsonb_build_object('items_left', true) else '{}'::jsonb end;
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
  private.ps2013_removed(text, uuid), private.ps2013_item_removed(text, uuid), private.ps2013_keep_candidate_out(), private.ps2013_on_listing_removed(), private.ps2013_keep_doc_out(),
  private.ps2013_keep_buzz_out(), private.ps2013_keep_discovery_out(), private.ps2013_keep_deal_out(),
  private.ps2013_keep_take_out(), private.ps2013_on_purge_finished(), private.take_takedown(uuid, uuid), private.buzz_item_takedown(text, uuid, uuid),
  private.admin_takedown_item(uuid, uuid, text, uuid, text, boolean)
  from public, anon, authenticated, service_role;
grant execute on function
  private.take_takedown(uuid, uuid), private.buzz_item_takedown(text, uuid, uuid),
  private.admin_takedown_item(uuid, uuid, text, uuid, text, boolean)
  to service_role;
