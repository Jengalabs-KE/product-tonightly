-- pxdrill: the follow-ups of the takedown drill (.review/pf18-c3.md, findings 1, 2 and 4, and the tag on events at a
-- removed venue). It changes pf18_01's functions by replacing them; that file is not edited.
--
--   1  A waiting question is warned also when its listing joins a takedown request later, or when staff hid the listing
--      before the request came.
--   2  Hiding many places at once is quick: a hidden listing with no open request stops at one look-up, the waiting
--      questions are found by index, and a question that was decided no longer counts as waiting.
--   3  A start is read only when it begins with the year. Any other (05/03/2027) is "cannot be read": the name is enough.
--   4  An event at a venue that is removed, or hidden by an open request, stays listed without the venue's name, and
--      carries a tag that only staff read (public.event_venue_tags).

-- 1 and 2. The warning on questions that wait ---------------------------------------------------------
-- Is this listing removed, or hidden with a takedown request on it? One look-up each time, on an index.
create index takedown_requests_targets_idx on public.takedown_requests using gin (targets jsonb_path_ops);
create or replace function private.pxdrill_closed(p_table text, p_id uuid, p_status text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_status when 'removed' then true
                       when 'hidden' then private.admin_takedown_hold(p_table, p_id) is not null
                       else false end
$$;

-- The expression of private.pf18_name_key, written out: whoever writes a candidate need not have the right to run it.
create index pxdrill_candidates_name_idx on public.candidates
  ((regexp_replace(lower(normalize(coalesce(fields ->> 'title', fields ->> 'name', fields ->> 'venue_text'), NFKD)), '[^[:alnum:]]+', '', 'g')))
  where decision is null or decision in ('queued', 'held');
create index if not exists verification_queue_candidate_idx on public.verification_queue (candidate_id);

-- Has a person decided this question? The candidate itself keeps the decision 'queued' when it is published.
create or replace function private.pxdrill_decided(p_candidate uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(bool_and(q.state = 'decided'), false) from public.verification_queue q where q.candidate_id = p_candidate
$$;

create or replace function private.pf18_warn_candidate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  note constant text := 'may be a removed listing: check before publishing';
  notes jsonb := coalesce(nullif(new.evidence -> 'notes', 'null'::jsonb), '[]'::jsonb);
begin
  if coalesce(new.decision, 'queued') not in ('queued', 'held') or jsonb_typeof(new.evidence) <> 'object'
     or notes @> to_jsonb(note) or not private.pf18_may_be_taken_down(new.kind, new.fields)
     or (tg_op = 'UPDATE' and private.pxdrill_decided(new.id)) then
    return new;
  end if;
  if jsonb_typeof(notes) <> 'array' then
    notes := jsonb_build_array(notes);
  end if;
  new.evidence := new.evidence || jsonb_build_object('notes', notes || to_jsonb(note));
  return new;
end $$;

-- The questions that wait and have this listing's name get the note (the trigger above adds it).
create or replace function private.pxdrill_warn_waiting(p_table text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_key constant text := private.pf18_name_key(p_name);
  ids uuid[];
begin
  -- By the name first, on its index; the slower questions only for what that finds.
  select array_agg(c.id) into ids from public.candidates c
   where (c.decision is null or c.decision in ('queued', 'held'))
     and regexp_replace(lower(normalize(coalesce(c.fields ->> 'title', c.fields ->> 'name', c.fields ->> 'venue_text'), NFKD)), '[^[:alnum:]]+', '', 'g') = v_key;
  if ids is null then
    return;
  end if;
  update public.candidates c set updated_at = now()
   where c.id = any (ids) and (c.kind = 'event') = (p_table = 'events')
     and not private.pxdrill_decided(c.id) and private.pf18_may_be_taken_down(c.kind, c.fields);
end $$;

-- 3. The start of an event --------------------------------------------------------------------------
-- As before, but only a start that begins with year-month-day is read. The database would read 05/03/2027 as 3 May,
-- and "tomorrow" as tomorrow: for those the name alone is enough for a warning, and the curator looks.
create or replace function private.pf18_same_night(p_start text, p_at timestamptz) returns boolean
language plpgsql stable set search_path = '' as $$
begin
  if p_start is null or p_at is null or p_start !~* '^\s*\d{4}-\d{1,2}-\d{1,2}(t|\s|$)' then
    return true;
  end if;
  return p_start::timestamptz between p_at - x and p_at + x
    from (select case when p_start ~* '\d:\d\d.*(z|[+-]\d\d(:?\d\d)?)$' then interval '12 hours' else interval '1 day' end as x) w;
exception when data_exception then
  return true;
end $$;

-- 4. Events at a venue that was taken down ----------------------------------------------------------
-- The tag, for staff only. The event's own columns are what every page, list, search, alert and message reads, so the
-- name is taken out there. `was` holds what stood there before, field by field, next to what stands there now: a
-- request that is rejected, or a changed decision, puts it back.
create table public.event_venue_tags (
  event_id   uuid primary key references public.events (id) on delete cascade,
  place_id   uuid not null references public.places (id) on delete cascade,
  was        jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index event_venue_tags_place_idx on public.event_venue_tags (place_id);
alter table public.event_venue_tags enable row level security;
revoke all on public.event_venue_tags from anon, authenticated;
grant select on public.event_venue_tags to authenticated;
create policy event_venue_tags_staff_read on public.event_venue_tags for select to authenticated using (private.is_staff());
comment on table public.event_venue_tags is
  'Staff only: a listed event whose venue is removed or hidden by a takedown request. The event is shown without the venue''s name.';

create index pxdrill_events_venue_name_idx on public.events
  ((regexp_replace(lower(normalize(venue_text, NFKD)), '[^[:alnum:]]+', '', 'g'))) where place_id is null and venue_text is not null;
create index pxdrill_places_live_name_idx on public.places
  ((regexp_replace(lower(normalize(name, NFKD)), '[^[:alnum:]]+', '', 'g'))) where listing_status = 'live';

-- A text without the venue's name. Case, accents, spaces and punctuation do not matter; only whole words count.
create or replace function private.pxdrill_unname(p_text text, p_name text) returns text
language sql immutable set search_path = '' as $$
  select case when p_text is null or k is null or normalize(p_text, NFKD) !~* re then p_text
              else regexp_replace(normalize(regexp_replace(normalize(p_text, NFKD), re, 'the venue', 'gi'), NFC), '^the venue', 'The venue') end
    from (select k, '(?<![[:alnum:]])(?:the[^[:alnum:]]+)?' || regexp_replace(k, '(.)(?=.)', '\1[^[:alnum:]]*', 'g') || '[\u0300-\u036f]*(?![[:alnum:]])' as re
            from (select private.pf18_name_key(p_name) as k) a) b
$$;

-- The closed venue of an event: the place it is linked to, or, with words only, a closed place of that name within
-- 500 m. With no map point to compare, the name is enough unless an open place has it too (another branch).
create or replace function private.pxdrill_closed_venue(e public.events) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid;
begin
  if e.place_id is not null then
    select p.id into v from public.places p where p.id = e.place_id and private.pxdrill_closed('places', p.id, p.listing_status);
    return v;
  end if;
  if e.venue_text is null then
    return null;
  end if;
  select p.id into v from public.places p
   where p.listing_status in ('removed', 'hidden')
     and regexp_replace(lower(normalize(p.name, NFKD)), '[^[:alnum:]]+', '', 'g') = private.pf18_name_key(e.venue_text)
     and (e.city_id is null or p.city_id is null or e.city_id = p.city_id)
     and (e.venue_location is null or p.location is null or extensions.st_dwithin(e.venue_location, p.location, 500))
     and private.pxdrill_closed('places', p.id, p.listing_status)
   order by extensions.st_distance(e.venue_location, p.location) nulls last limit 1;
  if v is not null and e.venue_location is null
     and exists (select 1 from public.places o
                  where o.listing_status = 'live'
                    and (e.city_id is null or o.city_id is null or e.city_id = o.city_id)
                    and regexp_replace(lower(normalize(o.name, NFKD)), '[^[:alnum:]]+', '', 'g') = private.pf18_name_key(e.venue_text)) then
    return null;
  end if;
  return v;
end $$;

-- Makes one event right: its closed venue's name off and the tag on; or, when the venue is open again, what stood
-- there before back and the tag off; or, when staff moved the event to another venue, only the tag off.
create or replace function private.pxdrill_tag_event(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  shown constant text := 'Venue not listed';
  keys constant text[] := array['place_id', 'venue_text', 'title', 'description', 'organiser_name', 'age_limit'];
  e public.events;
  t public.event_venue_tags;
  p public.places;
  v uuid;
  k text;
  cur jsonb;
  nxt jsonb;
  was jsonb := '{}';
begin
  select * into e from public.events where id = p_event for update;
  if not found then
    return;
  end if;
  select * into t from public.event_venue_tags where event_id = p_event;
  if e.listing_status = 'removed' then
    delete from public.event_venue_tags where event_id = p_event;
    return;
  end if;
  v := private.pxdrill_closed_venue(e);
  if v is null and t.event_id is not null and e.place_id is null and e.venue_text = shown then
    v := t.place_id;   -- the name is off already
  end if;
  if v is null then
    delete from public.event_venue_tags where event_id = p_event;
    return;
  end if;
  select * into p from public.places where id = v;
  cur := to_jsonb(e);

  if not private.pxdrill_closed('places', p.id, p.listing_status) then
    nxt := cur;
    foreach k in array keys loop
      if t.was ? k and cur -> k is not distinct from t.was -> k -> 'now' then   -- a value changed since then stays
        nxt := jsonb_set(nxt, array[k], t.was -> k -> 'was');
      end if;
    end loop;
    delete from public.event_venue_tags where event_id = p_event;
  else
    if e.listing_status <> 'live' and t.event_id is null then
      return;   -- not shown: this runs again when it is
    end if;
    nxt := cur || jsonb_build_object(
      'place_id', null, 'venue_text', shown,
      'title', private.pxdrill_unname(e.title, p.name), 'description', private.pxdrill_unname(e.description, p.name),
      'organiser_name', case when private.pf18_name_key(e.organiser_name) = private.pf18_name_key(p.name) then null
                             else private.pxdrill_unname(e.organiser_name, p.name) end,
      'age_limit', greatest(e.age_limit, p.age_limit));   -- the venue's own limit still counts
    foreach k in array keys loop
      if cur -> k is distinct from nxt -> k then
        was := was || jsonb_build_object(k, jsonb_build_object('was', cur -> k, 'now', nxt -> k));
      elsif t.was ? k and t.was -> k -> 'now' = cur -> k then
        was := was || jsonb_build_object(k, t.was -> k);
      end if;
    end loop;
    if t.event_id is null or t.place_id <> v or t.was <> was then
      insert into public.event_venue_tags (event_id, place_id, was) values (p_event, v, was)
      on conflict (event_id) do update set place_id = excluded.place_id, was = excluded.was, updated_at = now();
    end if;
  end if;
  if nxt = cur then
    return;
  end if;
  update public.events set
    place_id = (nxt ->> 'place_id')::uuid, venue_text = nxt ->> 'venue_text', title = nxt ->> 'title',
    description = nxt ->> 'description', organiser_name = nxt ->> 'organiser_name', age_limit = (nxt ->> 'age_limit')::smallint,
    -- The point has no name in it: the area, the distance and the match with a later sighting need it.
    venue_location = coalesce(venue_location, p.location)
   where id = p_event;
  delete from public.answer_cache where p_event = any (result_ids);
end $$;

create or replace function private.pxdrill_on_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.pxdrill_tag_event(new.id);
  return null;
end $$;
-- After the write, so that a source, a curator and an importer are all covered. It is the same transaction: nobody
-- outside it sees the name.
create trigger zz_pxdrill_venue after insert or update of place_id, venue_text, venue_location, title, description, organiser_name, listing_status
  on public.events for each row when (new.listing_status in ('live', 'removed'))
  execute function private.pxdrill_on_event();

-- Every event at one place.
create or replace function private.pxdrill_tag_venue(p_place uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
  i uuid;
begin
  select array_agg(id order by id) into ids from (
    select event_id as id from public.event_venue_tags where place_id = p_place
    union
    select e.id from public.events e where e.place_id = p_place and e.listing_status = 'live'
    union
    select e.id from public.places p join public.events e
        on e.place_id is null and e.venue_text is not null and e.listing_status = 'live'
       and regexp_replace(lower(normalize(e.venue_text, NFKD)), '[^[:alnum:]]+', '', 'g') = private.pf18_name_key(p.name)
     where p.id = p_place) x;
  foreach i in array coalesce(ids, '{}') loop
    perform private.pxdrill_tag_event(i);
  end loop;
  return coalesce(cardinality(ids), 0);
end $$;

-- What follows when a listing closes or opens, or joins or leaves a request ---------------------------
create or replace function private.pxdrill_listing_changed(p_table text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_status text;
begin
  if p_table = 'places' then
    select name, listing_status into v_name, v_status from public.places where id = p_id;
  else
    select title, listing_status into v_name, v_status from public.events where id = p_id;
  end if;
  if v_status is null then
    return;
  end if;
  if private.pxdrill_closed(p_table, p_id, v_status) then
    perform private.pxdrill_warn_waiting(p_table, v_name);
  elsif p_table = 'events' or not exists (select 1 from public.event_venue_tags where place_id = p_id) then
    return;
  end if;
  if p_table = 'places' then
    perform private.pxdrill_tag_venue(p_id);
  end if;
end $$;

create or replace function private.pxdrill_on_listing() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.pxdrill_listing_changed(tg_table_name, new.id);
  return null;
end $$;
drop trigger zz_pf18_warn_waiting on public.places;
drop trigger zz_pf18_warn_waiting on public.events;
drop function private.pf18_warn_waiting();
-- Named to run last, after the removal has dropped the candidates that go with the listing.
create trigger zz_pxdrill_listing after update of listing_status on public.places
  for each row when (old.listing_status is distinct from new.listing_status) execute function private.pxdrill_on_listing();
create trigger zz_pxdrill_listing after update of listing_status on public.events
  for each row when (new.listing_status in ('removed', 'hidden') and old.listing_status is distinct from new.listing_status)
  execute function private.pxdrill_on_listing();

-- The request itself: a listing is added to it or taken off it, or it is opened, closed or rejected.
create or replace function private.pxdrill_on_request() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  x record;
begin
  if tg_op = 'UPDATE' and old.targets = new.targets and old.state = new.state then
    return null;
  end if;
  for x in
    select distinct o ->> 'table' as t, lower(o ->> 'id') as id
      from jsonb_array_elements(case when jsonb_typeof(new.targets) = 'array' then new.targets else '[]' end
             || case when tg_op = 'UPDATE' and jsonb_typeof(old.targets) = 'array' then old.targets else '[]' end) o
     where jsonb_typeof(o) = 'object' and o ->> 'table' in ('places', 'events')
       and o ->> 'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  loop
    perform private.pxdrill_listing_changed(x.t, x.id::uuid);
  end loop;
  return null;
end $$;
create trigger zz_pxdrill_request after insert or update of targets, state on public.takedown_requests
  for each row execute function private.pxdrill_on_request();

-- Venues that were closed before this migration. Safe to run again (after a restore, say).
create or replace function private.pxdrill_tag_closed_venues() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n integer := 0;
begin
  for r in select id from public.places
            where listing_status = 'removed' or (listing_status = 'hidden' and private.pxdrill_closed('places', id, 'hidden')) loop
    n := n + private.pxdrill_tag_venue(r.id);
  end loop;
  return n;
end $$;
select private.pxdrill_tag_closed_venues();
-- And the questions about listings that joined a request later.
update public.candidates c set updated_at = now()
 where coalesce(c.decision, 'queued') in ('queued', 'held') and not private.pxdrill_decided(c.id)
   and private.pf18_may_be_taken_down(c.kind, c.fields);

revoke execute on function
  private.pxdrill_closed(text, uuid, text), private.pxdrill_decided(uuid), private.pxdrill_warn_waiting(text, text),
  private.pxdrill_unname(text, text), private.pxdrill_closed_venue(public.events), private.pxdrill_tag_event(uuid),
  private.pxdrill_on_event(), private.pxdrill_tag_venue(uuid), private.pxdrill_listing_changed(text, uuid),
  private.pxdrill_on_listing(), private.pxdrill_on_request(), private.pxdrill_tag_closed_venues()
  from public, anon, authenticated, service_role;
