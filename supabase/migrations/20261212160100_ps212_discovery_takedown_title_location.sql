-- ps212 (plan/19 item 2.13). A removed listing's copy in B02's discovery store holds no title and no location.
--
-- ps2013 (20261209120000, gap G3) already empties that copy on removal: payload, scores, reasons, venue name,
-- sightings, history and merge winners, and it keeps the record empty. Two things are added here:
--   1. the item's title and location are emptied too (they are the source's own words and point);
--      only the id and the link to the listing stay, which the hold needs;
--   2. listings removed before ps2013 are emptied once, the same way its removal hook does it.

-- 1. ps2013's keep-out rule, plus title and location. Its removal hook updates the item, so this covers both
-- the removal itself and a later reload.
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
    new.title := '';
    new.venue_name := null;
    new.location := null;
  end if;
  return new;
end $$;

-- 2. Items of listings that are removed already.
do $$
declare
  items text[];
begin
  select coalesce(array_agg(i.id), '{}') into items
    from public.discovery_items i
   where i.listing_id is not null
     and private.ps2013_item_removed(i.listing_table, i.listing_id)
     and (i.visibility <> 'taken_down' or i.payload <> '{}'::jsonb or i.title <> '' or i.venue_name is not null
          or i.location is not null
          or exists (select 1 from public.discovery_item_sources s where s.item_id = i.id)
          or exists (select 1 from public.discovery_history h where h.item_id = i.id));
  if cardinality(items) = 0 then
    return;
  end if;
  delete from public.discovery_item_sources where item_id = any (items);
  -- The keep-out rule above empties the record on this update.
  update public.discovery_items set visibility = 'taken_down', hidden_reason = 'listing removed by takedown'
   where id = any (items);
  update public.discovery_merges set field_winners = '{}'::jsonb where canonical_id = any (items);
  perform set_config('tonightly.removing_listing', 'on', true);
  delete from public.discovery_history where item_id = any (items);
  perform set_config('tonightly.removing_listing', '', true);
  insert into public.discovery_takedowns (target_kind, target, reason, requested_by, requested_at, completed_at, items_hidden)
  select 'item', x, 'listing removed', 'staff', now(), now(), 1 from unnest(items) x;
end $$;
