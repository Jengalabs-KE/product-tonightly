-- pr1d: close the takedown gaps the takedown drill found (pr1c).
--
-- After a place takedown, two outside-source tables still served the place, and a third took it back on a re-import:
--   * public.discovery_trend_venue_days (Instagram posts per venue and day): rows are keyed by a place_id with no
--     foreign key, and nothing removed them when the place was removed.
--   * ranking.wikipedia_article_links and ranking.wikipedia_views: the links cascade only when the place row is
--     DELETED; a takedown sets listing_status = 'removed', so the article link and its daily views stayed, and the
--     link trigger did not refuse a removed place.
--   * ranking.youtube_counts: already deleted on removal (pdytb). Its real writer (YoutubeDb.save) already refuses a
--     blocked item (where not ranking.youtube_item_blocked(...)), so nothing changes there; the drill now calls the
--     real writer instead of a plain insert.
--
-- One rule for "this place may not be read": private.pr1d_place_blocked (removed, or under an open or removed takedown
-- hold: the same rule as ranking.youtube_item_blocked for a place). Three paths use it:
--   1. a place moved to removed deletes the place's rows (links first, their views go with them);
--   2. a takedown request that holds a place (received, hidden, escalated, removed) deletes the rows of the places it
--      names (only those; anyone can file a request from the site, so a request must not sweep whole tables);
--   3. writes are refused: an Instagram venue-day row is skipped, a Wikipedia link raises (hint wikiviews_opted_out,
--      as for an opt-out).
-- A purge of the source already empties both tables (pdig_01_purge_trends, pdwpv_purge_wikipedia); not changed.

create or replace function private.pr1d_place_blocked(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_id is not null
     and (exists (select 1 from public.places p where p.id = p_id and p.listing_status = 'removed')
          or private.admin_takedown_hold('places', p_id) is not null)
$$;

-- Both tables are read by place here; neither had an index on it.
create index if not exists discovery_trend_venue_days_place_idx on public.discovery_trend_venue_days (place_id)
  where place_id is not null;
create index if not exists wikipedia_article_links_place_idx on ranking.wikipedia_article_links (place_id)
  where place_id is not null;

-- Deletes the outside-source rows of one place.
create or replace function private.pr1d_forget_place(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.discovery_trend_venue_days where place_id = p_id;
  delete from ranking.wikipedia_article_links where kind = 'place' and place_id = p_id;   -- views cascade
end $$;

-- Deletes the rows of every blocked place: a full sweep, for a job or a person to run (no trigger calls it).
create or replace function private.pr1d_forget_blocked_places() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.discovery_trend_venue_days d
   where d.place_id is not null and private.pr1d_place_blocked(d.place_id);
  delete from ranking.wikipedia_article_links l
   where l.kind = 'place' and private.pr1d_place_blocked(l.place_id);
end $$;

create or replace function private.pr1d_on_place_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.pr1d_forget_place(new.id);
  return null;
end $$;
create trigger pr1d_places_removed after insert or update of listing_status on public.places
  for each row when (new.listing_status = 'removed') execute function private.pr1d_on_place_removed();

-- A takedown request (opened, or its targets or state changed): the places it names that are now blocked lose
-- their rows. Scoped to the request's own targets (as pdttc), so a request without place targets costs nothing.
create or replace function private.pr1d_on_takedown_hold() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  pid uuid;
begin
  if jsonb_typeof(new.targets) is distinct from 'array' then
    return null;
  end if;
  for pid in
    select distinct (t ->> 'id')::uuid
      from jsonb_array_elements(new.targets) t
     where jsonb_typeof(t) = 'object' and t ->> 'table' = 'places'
       and t ->> 'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  loop
    if private.pr1d_place_blocked(pid) then
      perform private.pr1d_forget_place(pid);
    end if;
  end loop;
  return null;
end $$;
create trigger pr1d_takedown_sweep after insert or update of state, targets on public.takedown_requests
  for each row execute function private.pr1d_on_takedown_hold();

-- Instagram venue days: a blocked place is skipped (the writer upserts a batch; one place must not fail the rest).
create or replace function private.pr1d_trend_venue_day_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.place_id is not null and private.pr1d_place_blocked(new.place_id) then
    return null;
  end if;
  return new;
end $$;
create trigger pr1d_trend_venue_days_guard before insert or update of place_id on public.discovery_trend_venue_days
  for each row execute function private.pr1d_trend_venue_day_guard();

-- Wikipedia links: the existing rule (ranking.wikipedia_link_allowed, pdwpv) plus a blocked place.
create or replace function ranking.wikipedia_link_allowed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  url text := lower('https://' || new.lang || '.wikipedia.org/wiki/' || replace(new.title, ' ', '_'));
  item uuid := coalesce(new.place_id, new.event_id);   -- generated columns are not yet set in a before trigger
begin
  if exists (select 1 from ranking.wikipedia_optouts o where o.kind = new.kind and o.item_id = item)
     or exists (select 1 from ranking.buzz_optouts b where b.kind = new.kind and b.id = item)
     or exists (select 1 from ranking.wikipedia_optouts o where o.kind = 'article' and o.lang = new.lang
                  and o.title = new.title)
     or exists (select 1 from public.source_optouts s where s.scope = 'url' and s.pattern = url)
     or exists (select 1 from public.source_optouts s where s.scope = 'domain'
                  and s.pattern in ('wikipedia.org', new.lang || '.wikipedia.org', 'wikimedia.org'))
     or (new.kind = 'place' and private.pr1d_place_blocked(new.place_id)) then
    raise exception 'wikipedia link for % % (%:%) is opted out', new.kind, item, new.lang, new.title
      using errcode = 'P0001', hint = 'wikiviews_opted_out';
  end if;
  return new;
end $$;

revoke execute on function private.pr1d_place_blocked(uuid), private.pr1d_forget_place(uuid),
  private.pr1d_forget_blocked_places(), private.pr1d_on_place_removed(), private.pr1d_on_takedown_hold(),
  private.pr1d_trend_venue_day_guard() from public, anon, authenticated, service_role;
revoke execute on function ranking.wikipedia_link_allowed() from public, anon, authenticated, service_role;
