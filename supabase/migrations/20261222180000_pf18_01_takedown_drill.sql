-- pf18 (plan/24 row PF18): the takedown drill found these copies still held, or still able to come back.
-- The drill is infra/jobs/drill/test_takedown_everywhere.py; each fix below has a check there.
--
--   P1  There was no takedown for one photo. New private.photo_takedown, run from the console's item action
--       (private.admin_takedown_item, kind 'photo'): a venue upload, a linked photo or a photo on a Take.
--       Its file is queued for deletion and the same link cannot be added again.
--   P2  A removed place kept its menus and their old versions, its tags and its kind words, and the copies of
--       Take photos made for its place page. A removed place or event kept the pages its discovery sources had
--       cached, and the text of the public submissions about it. A removed event kept the title of a series made
--       only from it and of its sessions; an open review question about its sighting kept its note; and a later
--       loader could again add good-for evidence, video or Reddit counts, an event's Wikipedia link or a session.
--   P3  The discovery writer matched only live places, so the next run could publish a removed venue again as a
--       new listing, and a removed event seen under a new ID was stored or queued again. It now reads the
--       removed and held places (private.discovery_held_places) and empties its copy of a removed place or
--       event (private.discovery_forget_twin). It does so only for a clear match; an unsure one goes to a curator.
--   P4  Listings removed before this migration get the same clean-up once (private.pf18_clear_removed).
--   P5  A find that was already waiting with a curator when its listing was removed kept its open question and its
--       candidate (name and facts). Both go now (private.pf18_drop_candidates).
--   P6  The read rules for Takes did not look at the listing. A Take, its photos, comments, reactions and venue
--       reply about a place or event that is not listed are now read only by the author and by staff
--       (private.take_listed).
--
-- Not here: venue_changes.evidence (append-only; opening it is Nilay's decision, see the takedown runbook).

-- 1. Photo takedown (P1) ----------------------------------------------------------------------------

create table private.photo_takedown_blocks (
  photo_id             uuid primary key,   -- place_photos.id or take_media.id; no foreign key, the row may go
  place_id             uuid,
  url_sha256           text check (url_sha256 ~ '^[0-9a-f]{64}$'),
  takedown_request_id  uuid references public.takedown_requests (id) on delete set null,
  created_at           timestamptz not null default now()
);
create index photo_takedown_blocks_url_idx on private.photo_takedown_blocks (url_sha256) where url_sha256 is not null;
comment on table private.photo_takedown_blocks is
  'pf18: photos removed by a takedown (IDs and a hash of the link only). The same link is never added again.';
revoke all on private.photo_takedown_blocks from public, anon, authenticated;
grant select on private.photo_takedown_blocks to service_role;

-- Two links are the same picture when they differ only in the case of the scheme and host, in the part after '#',
-- or, for a link that ends in an image type, in the query (a size, say). The path keeps its case: /aB.jpg and
-- /Ab.jpg can be two pictures.
create or replace function private.photo_url_hash(p_url text) returns text
language sql immutable strict set search_path = '' as $$
  select encode(extensions.digest(
           lower(coalesce(substring(u from '^[a-zA-Z][a-zA-Z0-9+.-]*://[^/?#]*'), ''))
           || case when split_part(u, '?', 1) ~* '\.(jpe?g|png|webp|gif|avif|heic)$'
                   then regexp_replace(split_part(u, '?', 1), '^[a-zA-Z][a-zA-Z0-9+.-]*://[^/?#]*', '')
                   else regexp_replace(u, '^[a-zA-Z][a-zA-Z0-9+.-]*://[^/?#]*', '') end, 'sha256'), 'hex')
    from (select split_part(p_url, '#', 1) as u) x
$$;

create or replace function private.pf18_keep_photo_out() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  h text := private.photo_url_hash(new.outside_url);
begin
  if tg_op = 'INSERT' then
    -- A loader brings the same link back: dropped quietly, so the rest of its batch goes on.
    if h is not null and exists (select 1 from private.photo_takedown_blocks b where b.url_sha256 = h) then
      return null;
    end if;
    return new;
  end if;
  -- An update never gives a removed photo its file or link again. The row is changed, not refused, so a
  -- foreign-key update (an account deletion) still goes through.
  if exists (select 1 from private.photo_takedown_blocks b where b.photo_id = old.id or b.url_sha256 = h) then
    new.outside_url := null;
    new.storage_path := null;
    new.removed_at := coalesce(old.removed_at, new.removed_at, now());
    new.removed_reason := coalesce(old.removed_reason, new.removed_reason, 'takedown');
  end if;
  return new;
end $$;
create trigger a_pf18_keep_out before insert or update on public.place_photos
  for each row execute function private.pf18_keep_photo_out();

create or replace function private.photo_takedown(p_photo uuid, p_request uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ph public.place_photos;
  v_place uuid;
  v_hash text;
  v_name text;
  v_page text;
  v_pattern text;
  targets uuid[];
  n_removed integer := 0;
  n_deleted integer := 0;
begin
  select * into ph from public.place_photos where id = p_photo for update;
  if ph.id is not null then
    v_hash := private.photo_url_hash(ph.outside_url);
    -- A takedown is about the picture: every row that shows the same link goes, on any place.
    select array_agg(p.id) into targets from public.place_photos p
     where p.id = p_photo or (v_hash is not null and private.photo_url_hash(p.outside_url) = v_hash);
    insert into private.photo_takedown_blocks (photo_id, place_id, url_sha256, takedown_request_id)
    select p.id, p.place_id, v_hash, p_request from public.place_photos p where p.id = any (targets)
    on conflict (photo_id) do nothing;

    if ph.outside_url is not null then
      -- A Wikimedia Commons file: its credit line sits in place_sources and its loader reads url opt-outs
      -- by the file page (services/ingest/tonightly_ingest/commons_match.py).
      v_name := substring(ph.outside_url
        from '^https://upload\.wikimedia\.org/wikipedia/commons/(?:thumb/)?[0-9a-f]/[0-9a-f]{2}/([^/?#]+)');
      if v_name is not null then
        v_page := 'https://commons.wikimedia.org/wiki/File:' || v_name;
        delete from public.place_sources
         where source = 'wikimedia_commons'
           and (lower(raw_facts ->> 'file_page') = lower(v_page)
                or right(lower(attribution), length(v_page) + 2) = ', ' || lower(v_page));
      end if;
      v_pattern := coalesce(v_page, ph.outside_url);
      if length(v_pattern) between 3 and 300 then
        perform private.admin_add_optout(v_pattern, 'url', p_request);
      end if;
    end if;

    -- A venue's photo keeps a row without its file, as the record of its consent and removal (ps204).
    update public.place_photos
       set removed_at = coalesce(removed_at, now()), removed_reason = 'takedown', storage_path = null,
           outside_url = null, credit = null,
           page_url = case when consent_kind = 'venue_site_written' then page_url end
     where id = any (targets) and consent_kind is not null;
    get diagnostics n_removed = row_count;
    -- A linked photo has nothing to keep: the block row is the record.
    delete from public.place_photos where id = any (targets) and consent_kind is null;
    get diagnostics n_deleted = row_count;
    perform private.log('photo_takedown', 'place_photos', p_photo::text,
                        jsonb_build_object('request', p_request, 'removed', n_removed, 'deleted', n_deleted));
    return jsonb_build_object('photo', p_photo, 'removed', n_removed + n_deleted, 'takedown', p_request);
  end if;

  -- A photo on a Take (also the copy the place page shows). Deleting the row queues both files.
  select k.place_id into v_place from public.take_media m join public.takes k on k.id = m.take_id
   where m.id = p_photo for update of m;
  if found then
    insert into private.photo_takedown_blocks (photo_id, place_id, takedown_request_id)
    values (p_photo, v_place, p_request) on conflict (photo_id) do nothing;
    delete from public.take_media where id = p_photo;
    perform private.log('photo_takedown', 'take_media', p_photo::text, jsonb_build_object('request', p_request));
    return jsonb_build_object('photo', p_photo, 'removed', 1, 'takedown', p_request);
  end if;

  if exists (select 1 from private.photo_takedown_blocks b where b.photo_id = p_photo) then
    return jsonb_build_object('photo', p_photo, 'removed', 0, 'takedown', p_request);   -- done before
  end if;
  raise exception 'no photo %', p_photo using errcode = 'no_data_found';
end $$;

-- The console's item action (ps2013 G7), with one more kind: 'photo'. Nothing else changes.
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
  if p_kind is null or p_kind not in ('excerpt', 'take', 'buzz_place', 'buzz_event', 'photo') then
    raise exception 'kind must be excerpt, take, buzz_place, buzz_event or photo' using errcode = '22023';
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
  -- Moderators act on Takes only; reviews, listings and photos are the curators'.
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
           when 'photo' then private.photo_takedown(p_id, p_request)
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

-- 2. What else a removal clears (P2) ----------------------------------------------------------------
-- The cached pages (and their extractions) of the given discovery items' sources.
create or replace function private.pf18_forget_pages(p_items text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  urls text[];
begin
  select coalesce(array_agg(distinct s.url), '{}') into urls
    from public.discovery_item_sources s where s.item_id = any (p_items);
  if cardinality(urls) = 0 then
    return;
  end if;
  delete from public.discovery_page_state where url = any (urls);
  delete from public.discovery_extractions where url = any (urls);
end $$;

-- The candidates of these discovery items hold the find's name and facts. Their open questions in the console are
-- closed as rejected first (so nothing is left in review), then the candidates go, decided ones too.
create or replace function private.pf18_drop_candidates(p_items text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cands uuid[];
begin
  select coalesce(array_agg(distinct q.candidate_id), '{}') into cands
    from public.discovery_queue q where q.item_id = any (p_items) and q.candidate_id is not null;
  update public.verification_queue
     set state = 'decided', decision = 'reject', decided_at = now(), updated_at = now()
   where state in ('open', 'assigned') and candidate_id = any (cands);
  delete from public.candidates where id = any (cands);
end $$;

-- What a removal clears, for one place or event. The removal trigger runs it, and so does the one-time pass at the
-- end of this file over the listings that were removed before it.
create or replace function private.pf18_clear_listing(p_table text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  menu_ids uuid[];
  items text[];
  waiting text[];
  nights uuid[];
begin
  if p_table not in ('places', 'events') then
    raise exception 'places or events, not %', p_table using errcode = '22023';
  end if;
  select coalesce(array_agg(i.id), '{}') into items
    from public.discovery_items i
   where (i.listing_table = p_table and i.listing_id = p_id)
      or (p_table = 'places' and i.listing_table = 'venue_changes'
          and i.listing_id in (select v.id from public.venue_changes v where v.place_id = p_id));
  perform private.pf18_forget_pages(items);
  -- Review questions about these sightings quote them; the open ones are closed.
  update public.discovery_queue
     set reasons = '[]'::jsonb, resolved_at = coalesce(resolved_at, now()), resolution = coalesce(resolution, 'rejected'),
         updated_at = now()
   where item_id = any (items) and (reasons <> '[]'::jsonb or resolved_at is null);
  -- Finds that wait with a curator and are not linked to a listing, with this one's name (and place or time). The
  -- question goes at once, so nobody publishes it meanwhile. The find itself stays: the writer's next run matches it
  -- in full, and empties it or asks again with a warning. So a find that is something else is only asked twice.
  if p_table = 'places' then
    select array_agg(i.id) into waiting
      from public.places p
      join public.discovery_items i on i.kind in ('place', 'venue_change') and i.listing_id is null and i.visibility = 'pending'
       and lower(btrim(i.title)) = lower(btrim(p.name))
       and (i.location is null or extensions.st_dwithin(i.location, p.location, 150))
     where p.id = p_id;
  else
    select array_agg(i.id) into waiting
      from public.events e
      join public.discovery_items i on i.kind = 'event' and i.listing_id is null and i.visibility = 'pending'
       and lower(btrim(i.title)) = lower(btrim(e.title))
       and i.start_at between e.starts_at - interval '90 minutes' and e.starts_at + interval '90 minutes'
     where e.id = p_id;
  end if;
  perform private.pf18_drop_candidates(items || coalesce(waiting, '{}'));

  if p_table = 'places' then
    select coalesce(array_agg(id), '{}') into menu_ids from public.menus where place_id = p_id;
    delete from public.menus where id = any (menu_ids);              -- menu items cascade
    delete from public.menus_history where row_id = any (menu_ids);
    delete from public.place_tags where place_id = p_id;
    delete from public.place_kinds where place_id = p_id;
    -- The place page's own copies of Take photos (the Take keeps its photo); the file is queued.
    update public.take_media m set place_copy_path = null
      from public.takes k
     where k.id = m.take_id and k.place_id = p_id and m.place_copy_path is not null;
    update public.place_submissions set payload = '{}'::jsonb, extracted = null
     where place_id = p_id and (payload <> '{}'::jsonb or extracted is not null);
  else
    delete from public.event_sessions where event_id = p_id;
    -- A series no other listed event belongs to holds only this event's title (events.series_id is set to null).
    -- That writes an old version, with the title, of each removed event in it: those go too.
    select coalesce(array_agg(o.id), '{}') into nights
      from public.events e join public.events o on o.series_id = e.series_id and o.listing_status = 'removed'
     where e.id = p_id;
    delete from public.event_series s
     where s.id = (select e.series_id from public.events e where e.id = p_id)
       and not exists (select 1 from public.events e where e.series_id = s.id and e.listing_status <> 'removed');
    delete from public.events_history where row_id = any (nights);
    -- The submitted text. The sealed contact and the consent record stay (we may have to reply); the
    -- columns a site form requires are filled with a marker.
    update public.event_submissions
       set payload = '{}'::jsonb, extracted = null, details = null, ticket_link = null, price = null,
           event_name = case when event_name is not null then '[removed]' end,
           organiser = case when organiser is not null then '[removed]' end,
           venue_name = case when venue_name is not null then '[removed]' end,
           area = case when area is not null then '[removed]' end
     where event_id = p_id;
  end if;
end $$;

-- Named to run before ps2013_*_removed: that hook deletes the sightings this one reads the page links from.
create or replace function private.pf18_on_listing_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.pf18_clear_listing(tg_table_name, new.id);
  return null;
end $$;
create trigger pf18_places_removed after update of listing_status on public.places
  for each row when (new.listing_status = 'removed' and old.listing_status is distinct from 'removed')
  execute function private.pf18_on_listing_removed();
create trigger pf18_events_removed after update of listing_status on public.events
  for each row when (new.listing_status = 'removed' and old.listing_status is distinct from 'removed')
  execute function private.pf18_on_listing_removed();

-- Nothing of these is written for a removed place again (B21's rule for what hangs off a removed listing).
create trigger pf18_menus_keep_removed before insert or update on public.menus
  for each row execute function private.admin_keep_removed_children();
create trigger pf18_place_tags_keep_removed before insert or update on public.place_tags
  for each row execute function private.admin_keep_removed_children();
create trigger pf18_place_kinds_keep_removed before insert or update on public.place_kinds
  for each row execute function private.admin_keep_removed_children();

-- No new place-page copy of a Take photo for a removed place (the API makes one after consent). The file
-- it just made is queued for deletion.
create or replace function private.pf18_keep_place_copy_out() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.place_copy_path is not null
     and exists (select 1 from public.takes k join public.places p on p.id = k.place_id
                  where k.id = new.take_id and p.listing_status = 'removed') then
    insert into public.storage_deletions (path, from_table, reason)
    values (new.place_copy_path, 'take_media', 'place removed');
    new.place_copy_path := null;
  end if;
  return new;
end $$;
create trigger pf18_take_media_place_copy before insert or update of place_copy_path on public.take_media
  for each row execute function private.pf18_keep_place_copy_out();

-- A later loader adds no evidence, count or session for a removed listing. Dropped quietly, as ps2013 does for
-- buzz counts, so a batch goes on with its other rows.
create or replace function private.pf18_keep_derived_out() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- One branch per shape: NEW has only its own table's columns.
  if tg_table_name = 'event_sessions' then
    if private.ps2013_removed('event', new.event_id) then
      return null;
    end if;
  elsif tg_table_name = 'reddit_mention_counts' then
    if exists (select 1 from public.discovery_items i
                where i.id = new.item_id and private.ps2013_item_removed(i.listing_table, i.listing_id)) then
      return null;
    end if;
  elsif tg_table_name = 'wikipedia_article_links' then
    -- Places are already refused out loud by the loader's own opt-out guard; events were not.
    if new.kind = 'event' and private.ps2013_removed('event', new.event_id) then
      return null;
    end if;
  elsif private.ps2013_removed(new.kind, new.item_id) then
    return null;
  end if;
  return new;
end $$;
create trigger a_pf18_keep_out before insert or update on public.event_sessions
  for each row execute function private.pf18_keep_derived_out();
create trigger a_pf18_keep_out before insert or update on public.good_for_evidence
  for each row execute function private.pf18_keep_derived_out();
create trigger a_pf18_keep_out before insert or update on public.good_for_levels
  for each row execute function private.pf18_keep_derived_out();
create trigger a_pf18_keep_out before insert or update on public.reddit_mention_counts
  for each row execute function private.pf18_keep_derived_out();
create trigger a_pf18_keep_out before insert or update on ranking.wikipedia_article_links
  for each row execute function private.pf18_keep_derived_out();
create trigger a_pf18_keep_out before insert or update on ranking.youtube_counts
  for each row execute function private.pf18_keep_derived_out();

-- 3. The discovery writer and removed listings (P3) ---------------------------------------------------
-- Places in a box that are removed, under a takedown ('held'), or hidden by staff (the writer matches only live
-- places otherwise).
create or replace function private.discovery_held_places(p_south float8, p_west float8, p_north float8, p_east float8)
returns table (id uuid, name text, lat float8, lng float8, state text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, extensions.st_y(p.location::extensions.geometry),
         extensions.st_x(p.location::extensions.geometry),
         case when p.listing_status = 'removed' then 'removed' when h.held then 'held' else 'hidden' end
    from public.places p
    cross join lateral (
      select p.id in (select (x ->> 'id')::uuid from public.takedown_requests r
                        cross join lateral jsonb_array_elements(r.targets) x
                        where jsonb_typeof(x) = 'object' and x ->> 'table' = 'places')
             and private.admin_takedown_hold('places', p.id) is not null as held) h
   where p.location operator(extensions.&&)
         extensions.st_makeenvelope(p_west, p_south, p_east, p_north, 4326)::extensions.geography
     and (p.listing_status in ('removed', 'hidden') or h.held)
$$;

-- A new find that is a removed place or event under another ID: empty our copy of it, as ps212 does for the
-- listing's own item (no payload, title, place or sightings; no cached pages or history). A question about it that
-- waits with a curator is closed as rejected, and its candidate goes. It does not stay
-- linked to the listing: a 'taken_down' item is never written again, whatever a later run finds under the same ID.
-- The link is set only while the history is deleted: the history is append-only except for a removed listing's item.
create or replace function private.discovery_forget_twin(p_item text, p_table text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_table not in ('places', 'events') or not private.ps2013_item_removed(p_table, p_id) then
    raise exception '% % is not removed', p_table, p_id using errcode = '55000';
  end if;
  if not exists (select 1 from public.discovery_items where id = p_item and listing_id is null) then
    return;   -- an item with a listing of its own is emptied by that listing's removal
  end if;
  perform private.pf18_forget_pages(array[p_item]);
  perform private.pf18_drop_candidates(array[p_item]);
  update public.discovery_queue
     set reasons = '[]'::jsonb, resolved_at = coalesce(resolved_at, now()), resolution = coalesce(resolution, 'rejected'),
         updated_at = now()
   where item_id = p_item and (reasons <> '[]'::jsonb or resolved_at is null);
  delete from public.discovery_item_sources where item_id = p_item;
  update public.discovery_items
     set listing_table = p_table, listing_id = p_id, listing_role = 'attached',
         listing_hidden_by_discovery = false, hidden_reason = 'same as a removed listing'
   where id = p_item;
  perform set_config('tonightly.removing_listing', 'on', true);
  delete from public.discovery_history where item_id = p_item;
  perform set_config('tonightly.removing_listing', '', true);
  update public.discovery_items set listing_table = null, listing_id = null, listing_role = null where id = p_item;
end $$;

-- 3b. Questions that did not come from the discovery run --------------------------------------------
-- A person's submission, Tilly's finder or an importer can bring a removed listing back as a question. Whoever saves
-- the candidate, and whichever comes first, it carries the writer's note (TWIN_NOTE in discovery/writer.py) while it
-- waits. It is never deleted for this: that would close the person's submission as rejected.
-- Names are compared without case, accents, spaces and punctuation, as the writer does. The two indexes hold the same
-- expression, written out: whoever writes a listing need not have the right to run the function.
create or replace function private.pf18_name_key(p text) returns text
language sql immutable set search_path = '' as $$
  select nullif(regexp_replace(lower(normalize(p, NFKD)), '[^[:alnum:]]+', '', 'g'), '')
$$;

create index pf18_places_closed_name_idx on public.places
  ((regexp_replace(lower(normalize(name, NFKD)), '[^[:alnum:]]+', '', 'g'))) where listing_status in ('removed', 'hidden');
create index pf18_events_closed_name_idx on public.events
  ((regexp_replace(lower(normalize(title, NFKD)), '[^[:alnum:]]+', '', 'g'))) where listing_status in ('removed', 'hidden');

-- The start is text a person or a model wrote. Another start the same night may still be the same event. With no time
-- zone or only a date, a day either way; with no readable start, the name alone is enough for a warning.
create or replace function private.pf18_same_night(p_start text, p_at timestamptz) returns boolean
language plpgsql stable set search_path = '' as $$
begin
  if p_start is null or p_at is null then
    return true;
  end if;
  return p_start::timestamptz between p_at - x and p_at + x
    from (select case when p_start ~* '\d:\d\d.*(z|[+-]\d\d(:?\d\d)?)$' then interval '12 hours' else interval '1 day' end as x) w;
exception when data_exception then
  return true;
end $$;

-- Does this candidate have the name (and night, for an event) of a listing that is removed, or hidden by an open request?
create or replace function private.pf18_may_be_taken_down(p_kind text, p_fields jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_kind = 'event' then exists (
      select 1 from public.events e
       where e.listing_status in ('removed', 'hidden')
         and regexp_replace(lower(normalize(e.title, NFKD)), '[^[:alnum:]]+', '', 'g')
             = private.pf18_name_key(p_fields ->> 'title')
         and private.pf18_same_night(p_fields ->> 'starts_at', e.starts_at)
         and (e.listing_status = 'removed' or private.admin_takedown_hold('events', e.id) is not null))
    when p_kind in ('place', 'venue_change') then exists (
      select 1 from public.places p
       where p.listing_status in ('removed', 'hidden')
         and regexp_replace(lower(normalize(p.name, NFKD)), '[^[:alnum:]]+', '', 'g')
             = private.pf18_name_key(coalesce(p_fields ->> 'name', p_fields ->> 'venue_text'))
         and (p.listing_status = 'removed' or private.admin_takedown_hold('places', p.id) is not null))
    else false end
$$;

create or replace function private.pf18_warn_candidate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  note constant text := 'may be a removed listing: check before publishing';
  notes jsonb := coalesce(nullif(new.evidence -> 'notes', 'null'::jsonb), '[]'::jsonb);
begin
  if coalesce(new.decision, 'queued') not in ('queued', 'held') or jsonb_typeof(new.evidence) <> 'object'
     or not private.pf18_may_be_taken_down(new.kind, new.fields) then
    return new;
  end if;
  if jsonb_typeof(notes) <> 'array' then
    notes := jsonb_build_array(notes);
  end if;
  if not notes @> to_jsonb(note) then
    new.evidence := new.evidence || jsonb_build_object('notes', notes || to_jsonb(note));
  end if;
  return new;
end $$;
create trigger b_pf18_warn before insert or update on public.candidates
  for each row execute function private.pf18_warn_candidate();

-- A listing is removed, or hidden by an open request: the questions that wait get the note (the trigger above adds it).
create or replace function private.pf18_warn_waiting() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := private.pf18_name_key(case when tg_table_name = 'events' then to_jsonb(new) ->> 'title' else to_jsonb(new) ->> 'name' end);
begin
  with same_name as materialized (
    select c.id, c.kind, c.fields from public.candidates c
     where coalesce(c.decision, 'queued') in ('queued', 'held')
       and (c.kind = 'event') = (tg_table_name = 'events')
       and private.pf18_name_key(coalesce(c.fields ->> 'title', c.fields ->> 'name', c.fields ->> 'venue_text')) = v_name)
  update public.candidates c set updated_at = now()
    from same_name s where s.id = c.id and private.pf18_may_be_taken_down(s.kind, s.fields);
  return null;
end $$;
-- Named to run last, after the removal has dropped the candidates that go with the listing.
create trigger zz_pf18_warn_waiting after update of listing_status on public.places
  for each row when (new.listing_status in ('removed', 'hidden') and old.listing_status is distinct from new.listing_status)
  execute function private.pf18_warn_waiting();
create trigger zz_pf18_warn_waiting after update of listing_status on public.events
  for each row when (new.listing_status in ('removed', 'hidden') and old.listing_status is distinct from new.listing_status)
  execute function private.pf18_warn_waiting();

-- 4. Who reads a Take about a listing that is not shown (P6) ------------------------------------------
-- Is the place or event of a Take listed? A record merged into another is hidden, but its Takes stay on it: it counts
-- as listed while the record it was merged into is live.
create or replace function private.take_listed(p_place uuid, p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_place is not null then
      private.place_is_live(p_place)
      or exists (select 1 from public.places d
                   join public.merges m on m.kind = 'place' and m.merged_id = d.id and m.undone_at is null
                  where d.id = p_place and d.listing_status = 'hidden'
                    and exists (select 1 from public.places k where k.listing_status = 'live'
                                 and k.id = any (private.admin_merge_family('place', d.id))))
    when p_event is not null then
      private.event_is_live(p_event)
      or exists (select 1 from public.events d
                   join public.merges m on m.kind = 'event' and m.merged_id = d.id and m.undone_at is null
                  where d.id = p_event and d.listing_status = 'hidden'
                    and exists (select 1 from public.events k where k.listing_status = 'live'
                                 and k.id = any (private.admin_merge_family('event', d.id))))
    else false end
$$;

-- B08's two rules, with "the place or event is listed" added for everyone but the author and staff. Photos, comments,
-- reactions and venue replies ask take_visible.
create or replace function private.take_visible(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.takes k where k.id = t
    and ((k.status = 'live' and k.deleted_at is null and private.audience_allows(k.author_id, 'takes')
          and (private.take_listed(k.place_id, k.event_id) or private.is_staff(array['moderator', 'founder'])))
         or k.author_id = auth.uid()))
$$;
drop policy takes_read on public.takes;
create policy takes_read on public.takes for select to anon, authenticated
  using ((status = 'live' and deleted_at is null and private.audience_allows(author_id, 'takes')
          and private.take_listed(place_id, event_id))
         or author_id = auth.uid() or private.is_staff(array['moderator', 'founder']));

-- 5. Listings that were removed before this migration -------------------------------------------------
-- The same clean-up, once for each, plus what only a later loader could have added since. Safe to run again
-- (after a restore, say). Their sightings are gone (ps2013), so the pages discovery cached are found by title:
-- such a page is emptied, not deleted, so a site that refused us is still left alone, and is read in full next time.
create or replace function private.pf18_clear_removed() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n integer := 0;
begin
  for r in select 'places' as t, id from public.places where listing_status = 'removed'
           union all select 'events', id from public.events where listing_status = 'removed' loop
    perform private.pf18_clear_listing(r.t, r.id);
    n := n + 1;
  end loop;
  update public.candidates c set updated_at = now()   -- the note, for the questions that wait (section 3b)
   where coalesce(c.decision, 'queued') in ('queued', 'held') and private.pf18_may_be_taken_down(c.kind, c.fields);
  if n = 0 then
    return 0;
  end if;
  delete from public.good_for_evidence x where private.ps2013_removed(x.kind, x.item_id);
  delete from public.good_for_levels x where private.ps2013_removed(x.kind, x.item_id);
  delete from ranking.youtube_counts x where private.ps2013_removed(x.kind, x.item_id);
  delete from ranking.wikipedia_article_links x
   where private.ps2013_removed(x.kind, case x.kind when 'place' then x.place_id else x.event_id end);
  delete from public.reddit_mention_counts x using public.discovery_items i
   where i.id = x.item_id and private.ps2013_item_removed(i.listing_table, i.listing_id);

  create temporary table pf18_removed_names on commit drop as
    select distinct lower(btrim(name)) as name from public.places where listing_status = 'removed' and btrim(name) <> ''
    union select distinct lower(btrim(title)) from public.events where listing_status = 'removed' and btrim(title) <> '';
  update public.discovery_page_state p
     set items = '[]'::jsonb, body = null, content_hash = null, etag = null, last_modified = null, sitemap_lastmod = null
   where jsonb_typeof(p.items) = 'array'
     and exists (select 1 from jsonb_array_elements(p.items) i
                  join pg_temp.pf18_removed_names g
                    on g.name in (lower(btrim(i -> 'fields' ->> 'title')), lower(btrim(i -> 'fields' ->> 'name'))));
  delete from public.discovery_extractions x
   where jsonb_typeof(x.result -> 'events') = 'array'
     and exists (select 1 from jsonb_array_elements(x.result -> 'events') i
                  join pg_temp.pf18_removed_names g on g.name = lower(btrim(i ->> 'title')));
  drop table pg_temp.pf18_removed_names;
  return n;
end $$;
select private.pf18_clear_removed();

-- 6. Rights: the service key and the discovery writer only ------------------------------------------
revoke execute on function
  private.photo_url_hash(text), private.pf18_keep_photo_out(), private.photo_takedown(uuid, uuid),
  private.admin_takedown_item(uuid, uuid, text, uuid, text, boolean), private.pf18_forget_pages(text[]),
  private.pf18_drop_candidates(text[]), private.pf18_clear_listing(text, uuid), private.pf18_clear_removed(),
  private.take_listed(uuid, uuid), private.pf18_name_key(text), private.pf18_same_night(text, timestamptz),
  private.pf18_may_be_taken_down(text, jsonb), private.pf18_warn_candidate(), private.pf18_warn_waiting(),
  private.pf18_on_listing_removed(), private.pf18_keep_place_copy_out(), private.pf18_keep_derived_out(),
  private.discovery_held_places(float8, float8, float8, float8), private.discovery_forget_twin(text, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  private.photo_takedown(uuid, uuid), private.admin_takedown_item(uuid, uuid, text, uuid, text, boolean)
  to service_role;
-- The read rules above run as the reader.
grant execute on function private.take_listed(uuid, uuid) to anon, authenticated, service_role;
grant execute on function
  private.discovery_held_places(float8, float8, float8, float8), private.discovery_forget_twin(text, text, uuid)
  to tonightly_discovery;
