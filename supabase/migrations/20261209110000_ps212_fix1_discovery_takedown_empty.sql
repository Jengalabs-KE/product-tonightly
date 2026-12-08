-- ps212 fix1 (review round 1, finding 4): a listing takedown empties the discovery store's copy too.
--
-- Before this, removing a place or event cleared the listing and its caches but left the discovery item
-- `live` with its full payload (title, organiser, ticket link), and its sightings and history with their
-- text and no end date. Plan/19 2.13 says "removed from every source and cache within 24 hours". A source
-- purge (private.purge_discovery_source) already empties these rows; a listing removal now does the same
-- for the items linked to the listing:
--   discovery_items          taken_down, payload / score_parts / reasons / title / venue / location emptied
--   discovery_item_sources   the item's sightings deleted
--   discovery_merges         field winners emptied
--   discovery_history        the item's rows deleted (the append-only guard lets this through, one item at a time)
-- Kept: the item id and its link to the listing (listing_table, listing_id). The writer's hold
-- (private.discovery_listing_held) and its listing guards read only the link, so a re-import still revives nothing.
-- Items whose listing was removed before this migration are emptied at the end.

-- 1. The append-only guard: one more way to delete history rows, scoped to one item ------------------------
-- Same body as 20261130101100_b08_12_b02_discovery.sql, plus the second branch.
create or replace function private.discovery_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Only discovery_history, and only inside a purge of a real source.
  if tg_op = 'DELETE' and tg_table_name = 'discovery_history'
     and exists (select 1 from public.purge_runs r
                 where r.source_id::text = current_setting('tonightly.purging_source', true) and r.finished_at is null) then
    return old;
  end if;
  -- Or inside a listing takedown, and only for the one item the takedown names.
  if tg_op = 'DELETE' and tg_table_name = 'discovery_history'
     and old.item_id = nullif(current_setting('tonightly.takedown_item', true), '') then
    return old;
  end if;
  raise exception 'table % is append-only (% refused)', tg_table_name, lower(tg_op)
    using errcode = 'insufficient_privilege';
end $$;

-- 2. Empty the discovery items linked to a listing -----------------------------------------------------------
create or replace function private.discovery_empty_for_listing(p_table text, p_id uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  item text;
  n bigint := 0;
begin
  for item in select i.id from public.discovery_items i where i.listing_table = p_table and i.listing_id = p_id loop
    update public.discovery_items
       set visibility = 'taken_down', payload = '{}'::jsonb, score_parts = '{}'::jsonb, reasons = '[]'::jsonb,
           title = '', venue_name = null, location = null, hidden_reason = 'listing removed'
     where id = item;
    delete from public.discovery_item_sources where item_id = item;
    update public.discovery_merges set field_winners = '{}'::jsonb where canonical_id = item;
    perform set_config('tonightly.takedown_item', item, true);
    delete from public.discovery_history where item_id = item;
    perform set_config('tonightly.takedown_item', '', true);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function private.discovery_empty_for_listing(text, uuid) from public, anon, authenticated;

-- 3. "Remove" calls it. Same body as 20261202170000_b21_01_admin_actions.sql, plus one line. Grants stay. ------
create or replace function private.admin_remove_listing(p_table text, p_id uuid, p_why text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  was text := current_setting('tonightly.admin_listing', true);
begin
  perform set_config('tonightly.admin_listing', 'on', true);
  if p_table = 'places' then
    update public.places set listing_status = 'removed', embedding = null where id = p_id;
    delete from public.place_field_values v using public.sources s
     where v.place_id = p_id and s.id = v.source_id and s.key <> 'staff';
    delete from public.place_ratings_external where place_id = p_id;
    delete from public.place_review_excerpts where place_id = p_id;
    delete from public.place_photos where place_id = p_id;
    delete from public.place_sources where place_id = p_id;
    -- Columns whose values came only from those sources are emptied (name, category and location
    -- stay so the row stays valid; the listing is removed and shown nowhere).
    perform private.recompute_place_fields(p_id, private.place_field_columns(), false);
    -- The outside IDs stay: they are links, not content, and they let the next bulk load find this
    -- row (and leave it alone, see admin_keep_removed) instead of adding the venue again as new.
    -- Old versions hold the outside values too (the removal's own updates included).
    delete from public.places_history where row_id = p_id;
    insert into public.warehouse_tombstones (kind, target_id, reason) values ('place', p_id, p_why);
  elsif p_table = 'events' then
    delete from public.event_sources where event_id = p_id;
    -- What is left is the bare row that keeps links working, like a purge leaves it.
    update public.events set listing_status = 'removed', embedding = null, description = null, ticket_url = null,
           affiliate_tag = null, organiser_name = null, performers = '{}', dress_code = null, price_tiers = '[]'::jsonb,
           price_from_minor = null
     where id = p_id;
    update public.event_submissions set poster_path = null where event_id = p_id and poster_path is not null;
    delete from public.events_history where row_id = p_id;
    insert into public.warehouse_tombstones (kind, target_id, reason) values ('event', p_id, p_why);
  else
    raise exception 'only places and events can be removed' using errcode = '22023';
  end if;
  -- The discovery store's copy of the listing (items, sightings, merge winners, history) is emptied too.
  perform private.discovery_empty_for_listing(p_table, p_id);
  delete from public.answer_cache where p_id = any (result_ids);
  perform set_config('tonightly.admin_listing', coalesce(was, 'off'), true);
end $$;

-- 4. Items whose listing was removed before this migration --------------------------------------------------
do $$
declare
  l record;
begin
  for l in select distinct i.listing_table as t, i.listing_id as id
             from public.discovery_items i
            where i.listing_table in ('places', 'events')
              and ((i.listing_table = 'places' and exists (select 1 from public.places p where p.id = i.listing_id and p.listing_status = 'removed'))
                or (i.listing_table = 'events' and exists (select 1 from public.events e where e.id = i.listing_id and e.listing_status = 'removed')))
  loop
    perform private.discovery_empty_for_listing(l.t, l.id);
  end loop;
end $$;
