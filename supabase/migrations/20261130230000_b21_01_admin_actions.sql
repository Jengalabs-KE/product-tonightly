-- B21 admin console, part 1: staff actions and the console's read views.
--
-- Every write the admin console makes is one of the functions below. They live in `private`, are
-- callable by the service key only (the API's admin module, B09), and each one:
--   1. checks that the named staff member holds a role allowed to do it (and is an active account);
--   2. sets `tonightly.actor`, so history rows and the audit log name that staff member;
--   3. locks the row it changes and checks its state, so two staff members cannot both decide it;
--   4. writes one `audit_log` row (`admin.<area>.<verb>`) in the same transaction as the change.
-- The console never holds the service key and never writes a table itself.
--
-- Errors: 42501 not allowed, P0002 not found, 55000 wrong state (already decided, closed, or a
-- stopped source), 22023 bad input. The API maps them to forbidden, not_found, conflict, invalid.
--
-- This file is idempotent (create or replace), so it can be applied to the shared local database
-- with apps/admin/scripts/db-apply.sh without a reset.

-- Helpers -----------------------------------------------------------------------------------------

-- Checks the staff member and returns the strongest of their roles that is allowed here.
create or replace function private.admin_begin(p_actor uuid, p_roles text[] default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  r text;
begin
  if p_actor is null then
    raise exception 'a staff member is required' using errcode = '42501';
  end if;
  -- A request that carries a signed-in user must act as that user, never as someone else.
  if auth.uid() is not null and auth.uid() <> p_actor then
    raise exception 'the actor does not match the signed-in user' using errcode = '42501';
  end if;
  select s.role into r
    from public.staff_roles s join public.users u on u.id = s.user_id
   where s.user_id = p_actor and u.status = 'active'
     and (p_roles is null or s.role = any (p_roles))
   order by case s.role when 'founder' then 0 when 'ops' then 1 when 'curator' then 2 else 3 end
   limit 1;
  if r is null then
    raise exception 'not allowed for this staff role' using errcode = '42501';
  end if;
  perform set_config('tonightly.actor', p_actor::text, true);
  return r;
end $$;

create or replace function private.admin_log(p_action text, p_table text, p_id text, p_role text,
                                             p_detail jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  select private.log('admin.' || p_action, p_table, p_id,
                     coalesce(p_detail, '{}'::jsonb) || jsonb_build_object('staff_role', p_role))
$$;

create or replace function private.admin_need_reason(p_reason text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if p_reason is null or length(btrim(p_reason)) < 3 then
    raise exception 'a reason is required' using errcode = '22023';
  end if;
  if length(p_reason) > 500 then
    raise exception 'the reason is too long (500 characters at most)' using errcode = '22023';
  end if;
  return btrim(p_reason);
end $$;

create or replace function private.admin_point(p_fields jsonb) returns extensions.geography
language plpgsql immutable set search_path = '' as $$
declare
  lat double precision := (p_fields ->> 'lat')::double precision;
  lng double precision := (p_fields ->> 'lng')::double precision;
begin
  if lat is null or lng is null then
    return null;
  end if;
  if lat not between -90 and 90 or lng not between -180 and 180 then
    raise exception 'lat or lng is out of range' using errcode = '22023';
  end if;
  return extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography;
end $$;

-- Is a listing held by a takedown? 'open' while a request that covers it is open, 'removed' when
-- a closed request removed it, null otherwise. Staff cannot bring such a listing back by another
-- door (the listing switch, a report, an appeal).
create or replace function private.admin_takedown_hold(p_table text, p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when bool_or(t.state in ('received', 'hidden', 'escalated')) then 'open'
              when bool_or(t.state = 'removed') then 'removed' end
    from public.takedown_requests t
   where t.targets @> jsonb_build_array(jsonb_build_object('table', p_table, 'id', p_id::text))
$$;

-- Every record joined to this one by merges that are not undone, in both directions (A into B into
-- C: each of the three gives all three). Takedowns and splits act on the whole family.
create or replace function private.admin_merge_family(p_kind text, p_id uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  with recursive fam(id) as (
    select p_id
    union
    select case when m.kept_id = fam.id then m.merged_id else m.kept_id end
      from fam join public.merges m on (m.kept_id = fam.id or m.merged_id = fam.id)
     where m.undone_at is null and m.kind = p_kind
  )
  select array_agg(id) from fam
$$;

-- "Remove" (plan/03 section 11.3): the listing is set to removed and loses what it holds from
-- outside sources (field values, ratings, excerpts, photos, raw facts, sightings, the poster), its
-- embedding and cached answers; the warehouse is told. Our own checks stay. Files go to the
-- deletion queue through B08's triggers. Never a hard delete (bookings and venue changes point here).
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
  delete from public.answer_cache where p_id = any (result_ids);
  perform set_config('tonightly.admin_listing', coalesce(was, 'off'), true);
end $$;

-- A removed listing stays removed (B21 review round 3). Bulk loaders match removed rows by their
-- outside ID and would fill them again; a report or a job could set them live. Only the staff
-- actions here (which check the founder's role) may change a removed row's status or listing
-- fields. Other columns (claimed_by for account deletion, embeddings) still change as usual.
create or replace function private.admin_keep_removed() returns trigger
language plpgsql set search_path = '' as $$
declare
  cols text[];
  kept jsonb;
begin
  if old.listing_status <> 'removed' or current_setting('tonightly.admin_listing', true) = 'on' then
    return new;
  end if;
  cols := case tg_table_name
            when 'places' then private.place_field_columns() || array['listing_status']
            else array['listing_status', 'title', 'description', 'ticket_url', 'affiliate_tag', 'organiser_name',
                       'performers', 'dress_code', 'price_tiers', 'price_from_minor'] end;
  select jsonb_object_agg(k, to_jsonb(old) -> k) into kept from unnest(cols) k;
  new := jsonb_populate_record(new, kept);
  return new;
end $$;
-- The same for what hangs off a removed listing: no new raw facts, photos, ratings, excerpts, field
-- values or sightings from loaders (the outside IDs kept on the row would otherwise lead them back).
create or replace function private.admin_keep_removed_children() returns trigger
language plpgsql set search_path = '' as $$
declare
  removed boolean;
begin
  if current_setting('tonightly.admin_listing', true) = 'on' then
    return new;
  end if;
  if tg_table_name = 'event_sources' then
    removed := exists (select 1 from public.events where id = new.event_id and listing_status = 'removed');
  else
    removed := exists (select 1 from public.places where id = new.place_id and listing_status = 'removed');
  end if;
  if removed then
    return null;   -- silently skipped: a bulk load goes on with the other rows
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['place_sources', 'place_photos', 'place_ratings_external', 'place_review_excerpts',
                           'place_field_values', 'event_sources'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_keep_removed', t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function private.admin_keep_removed_children()',
                   t || '_keep_removed', t);
  end loop;
end $$;

drop trigger if exists places_keep_removed on public.places;
create trigger places_keep_removed before update on public.places
  for each row execute function private.admin_keep_removed();
drop trigger if exists events_keep_removed on public.events;
create trigger events_keep_removed before update on public.events
  for each row execute function private.admin_keep_removed();

-- An opt-out ("never read me") goes on both lists: plan/02's source_optouts and B02's
-- discovery_optouts, which the discovery service checks before every fetch and publish.
create or replace function private.admin_add_optout(p_pattern text, p_scope text, p_request uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  pat text := lower(btrim(p_pattern));
  oid uuid;
begin
  if pat is null or length(pat) < 3 or length(pat) > 300 then
    raise exception 'give a pattern of 3 to 300 characters' using errcode = '22023';
  end if;
  if p_scope is null or p_scope not in ('domain', 'handle', 'venue', 'url') then
    raise exception 'opt-out scope must be domain, handle, venue or url' using errcode = '22023';
  end if;
  insert into public.source_optouts (pattern, scope, request_id) values (pat, p_scope, p_request)
  on conflict (pattern) do nothing returning id into oid;
  if p_scope in ('domain', 'url', 'venue') then
    insert into public.discovery_optouts (kind, value, reason)
    values (case p_scope when 'domain' then 'domains' when 'url' then 'urls' else 'venues' end, pat,
            coalesce('takedown ' || p_request::text, 'admin console'))
    on conflict (kind, value) do nothing;
  end if;
  return oid;
end $$;

-- Keys staff may set on a place: the listing columns, with `location` given as lat and lng.
create or replace function private.admin_place_keys() returns text[]
language sql immutable set search_path = '' as $$
  select array_remove(private.place_field_columns(), 'location') || array['lat', 'lng']
$$;

create or replace function private.admin_event_keys() returns text[]
language sql immutable set search_path = '' as $$
  select array['title', 'category', 'subcategories', 'description', 'starts_at', 'ends_at', 'place_id', 'venue_text',
               'lat', 'lng', 'ticket_url', 'price_from_minor', 'currency', 'organiser_name', 'performers', 'age_limit',
               'dress_code', 'status', 'label', 'series_id', 'city_id']
$$;

create or replace function private.admin_check_keys(p_changes jsonb, p_allowed text[]) returns void
language plpgsql immutable set search_path = '' as $$
declare
  bad text;
begin
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' then
    raise exception 'changes must be an object' using errcode = '22023';
  end if;
  select string_agg(k, ', ') into bad from jsonb_object_keys(p_changes) k where k <> all (p_allowed);
  if bad is not null then
    raise exception 'these fields cannot be set here: %', bad using errcode = '22023';
  end if;
end $$;

-- Staff values on a place: written as "our own checks" (source `staff`, licence `ours`), which beat
-- every source except the venue's own answer; then the winners are put back into the row.
create or replace function private.admin_write_place_values(p_place uuid, p_changes jsonb) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  staff_src uuid := (select id from public.sources where key = 'staff');
  k text;
  fields text[] := '{}';
  loc extensions.geography;
begin
  perform private.admin_check_keys(p_changes, private.admin_place_keys());
  if staff_src is null then
    raise exception 'the staff source is missing' using errcode = 'P0002';
  end if;
  if (p_changes ? 'lat') <> (p_changes ? 'lng') then
    raise exception 'give lat and lng together' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(p_changes) loop
    continue when k in ('lat', 'lng');
    if jsonb_typeof(p_changes -> k) = 'null' then
      raise exception 'a staff edit cannot empty %; correct it instead', k using errcode = '22023';
    end if;
    -- Check the value fits the column before it is stored as a winner.
    perform (jsonb_populate_record(null::public.places, jsonb_build_object(k, p_changes -> k)));
    insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence, is_current)
    values (p_place, k, p_changes -> k, staff_src, 'ours', 1, false);
    fields := fields || k;
  end loop;
  if p_changes ? 'lat' then
    loc := private.admin_point(p_changes);
    insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence, is_current)
    values (p_place, 'location', to_jsonb(loc), staff_src, 'ours', 1, false);
    fields := fields || 'location'::text;
  end if;
  perform private.recompute_place_fields(p_place, '{}', false);
  update public.places set last_verified = now() where id = p_place;
  return fields;
end $$;

-- 1. Verification queue (X1) -----------------------------------------------------------------------

-- Take an item, so two curators do not work the same one. Taking an item someone else holds is
-- allowed (they may have gone home); it is logged with who held it.
create or replace function private.admin_queue_take(p_actor uuid, p_item uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  q public.verification_queue;
begin
  select * into q from public.verification_queue where id = p_item for update;
  if not found then
    raise exception 'queue item not found' using errcode = 'P0002';
  end if;
  if q.state = 'decided' then
    raise exception 'this item is already decided' using errcode = '55000';
  end if;
  update public.verification_queue set assigned_to = p_actor, state = 'assigned' where id = p_item;
  perform private.admin_log('queue.take', 'verification_queue', p_item::text, v_role,
                            jsonb_build_object('held_by_before', q.assigned_to));
  return jsonb_build_object('id', p_item, 'state', 'assigned');
end $$;

create or replace function private.admin_queue_release(p_actor uuid, p_item uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  q public.verification_queue;
begin
  select * into q from public.verification_queue where id = p_item for update;
  if not found then
    raise exception 'queue item not found' using errcode = 'P0002';
  end if;
  if q.state <> 'assigned' then
    raise exception 'this item is not taken' using errcode = '55000';
  end if;
  update public.verification_queue set assigned_to = null, state = 'open' where id = p_item;
  perform private.admin_log('queue.release', 'verification_queue', p_item::text, v_role, '{}');
  return jsonb_build_object('id', p_item, 'state', 'open');
end $$;

-- Publishes a candidate as a live place, event, venue change or deal. `edits` are the curator's
-- corrections, stored as our own values (places) or applied to the row (events, the others).
create or replace function private.admin_publish_candidate(p_cand public.candidates, p_edits jsonb, p_actor uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  src public.sources;
  f jsonb := p_cand.fields;
  m jsonb := p_cand.fields || coalesce(p_edits, '{}'::jsonb);
  new_id uuid;
  city uuid;
begin
  select * into src from public.sources where id = p_cand.source_id;
  city := coalesce((m ->> 'city_id')::uuid, (select id from public.cities where slug = 'nairobi'));
  if m ->> 'place_id' is not null and (
       (select listing_status from public.places where id = (m ->> 'place_id')::uuid) = 'removed'
       or private.admin_takedown_hold('places', (m ->> 'place_id')::uuid) is not null) then
    raise exception 'that place is removed or under a takedown; nothing is published there' using errcode = '55000';
  end if;

  if p_cand.kind = 'place' then
    perform private.admin_check_keys(coalesce(p_edits, '{}'::jsonb), private.admin_place_keys());
    if m ->> 'name' is null or m ->> 'category' is null or private.admin_point(m) is null then
      raise exception 'a place needs name, category, lat and lng' using errcode = '22023';
    end if;
    -- The source's own values are recorded as that source's (so a purge reaches them).
    perform set_config('tonightly.source', src.key, true);
    -- Required columns may come from the curator's edits when the source left them out; the edits
    -- are also written as our own values below, so they win either way.
    insert into public.places (name, category, subcategory, location, address, locality, country, phone, whatsapp,
                               website, instagram,
                               hours, status, opens_on, price_band, price_per_head_minor, currency, booking_method,
                               group_capacity, age_limit, description, city_id, confidence, listing_status,
                               first_seen, last_seen, source_ids)
    values (coalesce(f ->> 'name', m ->> 'name'), coalesce(f ->> 'category', m ->> 'category'), f ->> 'subcategory',
            coalesce(private.admin_point(f), private.admin_point(m)), f ->> 'address', f ->> 'locality', f ->> 'country',
            f ->> 'phone', f ->> 'whatsapp',
            f ->> 'website', f ->> 'instagram', f -> 'hours',
            coalesce(f ->> 'status', 'open'), (f ->> 'opens_on')::date, (f ->> 'price_band')::smallint,
            (f ->> 'price_per_head_minor')::bigint, coalesce(f ->> 'currency', 'KES'), f ->> 'booking_method',
            (f ->> 'group_capacity')::integer, (f ->> 'age_limit')::smallint, f ->> 'description', city,
            p_cand.confidence, 'live', p_cand.fetched_at, p_cand.fetched_at, '{}'::jsonb)
    returning id into new_id;
    perform set_config('tonightly.source', '', true);
    if p_edits is not null and p_edits <> '{}'::jsonb then
      perform private.admin_write_place_values(new_id, p_edits);
    else
      update public.places set last_verified = now() where id = new_id;
    end if;
    return jsonb_build_object('table', 'places', 'id', new_id);

  elsif p_cand.kind = 'event' then
    perform private.admin_check_keys(coalesce(p_edits, '{}'::jsonb), private.admin_event_keys());
    if m ->> 'title' is null or m ->> 'category' is null or m ->> 'starts_at' is null then
      raise exception 'an event needs title, category and starts_at' using errcode = '22023';
    end if;
    if m ->> 'place_id' is null and m ->> 'venue_text' is null and private.admin_point(m) is null then
      raise exception 'an event needs a venue (place_id, venue_text or lat and lng)' using errcode = '22023';
    end if;
    insert into public.events (title, category, subcategories, description, starts_at, ends_at, place_id, venue_text,
                               venue_location, ticket_url, price_from_minor, currency, organiser_name, performers,
                               age_limit, dress_code, status, label, series_id, city_id, time_zone, confidence,
                               listing_status, first_seen, last_seen, last_checked)
    values (m ->> 'title', m ->> 'category',
            coalesce((select array_agg(x) from jsonb_array_elements_text(m -> 'subcategories') x), '{}'),
            m ->> 'description', (m ->> 'starts_at')::timestamptz, (m ->> 'ends_at')::timestamptz,
            (m ->> 'place_id')::uuid, m ->> 'venue_text', private.admin_point(m), m ->> 'ticket_url',
            (m ->> 'price_from_minor')::bigint, coalesce(m ->> 'currency', 'KES'), m ->> 'organiser_name',
            coalesce((select array_agg(x) from jsonb_array_elements_text(m -> 'performers') x), '{}'),
            (m ->> 'age_limit')::smallint, m ->> 'dress_code', coalesce(m ->> 'status', 'scheduled'),
            -- A person checked it: Verified (plan/03 section 10.3).
            coalesce(m ->> 'label', 'verified'), (m ->> 'series_id')::uuid, city,
            coalesce((select time_zone from public.cities where id = city), 'Africa/Nairobi'),
            p_cand.confidence, 'live', p_cand.fetched_at, p_cand.fetched_at, now())
    returning id into new_id;
    insert into public.event_sources (event_id, source_id, url, first_seen, last_checked, evidence, confidence)
    values (new_id, p_cand.source_id, coalesce(f ->> 'source_url', f ->> 'ticket_url', 'candidate:' || p_cand.id),
            p_cand.fetched_at, p_cand.fetched_at, p_cand.evidence, p_cand.confidence);
    return jsonb_build_object('table', 'events', 'id', new_id);

  elsif p_cand.kind = 'venue_change' then
    perform private.admin_check_keys(coalesce(p_edits, '{}'::jsonb), array['type', 'effective_date', 'opens_on']);
    if m ->> 'place_id' is null or m ->> 'type' is null then
      raise exception 'a venue change needs place_id and type' using errcode = '22023';
    end if;
    insert into public.venue_changes (place_id, city_id, type, effective_date, source_id, evidence, confidence, checked_by)
    values ((m ->> 'place_id')::uuid, city, m ->> 'type', (m ->> 'effective_date')::date, p_cand.source_id,
            p_cand.evidence, p_cand.confidence, p_actor)
    returning id into new_id;
    -- A checked opening, closure or move changes the place, as our own check.
    if m ->> 'type' in ('closure_permanent', 'closure_temporary', 'opening_soon', 'opening') then
      perform private.admin_write_place_values((m ->> 'place_id')::uuid,
        case m ->> 'type'
          when 'closure_permanent' then jsonb_build_object('status', 'closed_permanently')
          when 'closure_temporary' then jsonb_build_object('status', 'closed_temporarily')
          when 'opening' then jsonb_build_object('status', 'open')
          else jsonb_strip_nulls(jsonb_build_object('status', 'opening_soon', 'opens_on', m -> 'opens_on'))
        end);
    end if;
    return jsonb_build_object('table', 'venue_changes', 'id', new_id);

  else -- deal
    perform private.admin_check_keys(coalesce(p_edits, '{}'::jsonb), array['title', 'terms', 'days', 'valid_from', 'valid_to']);
    if m ->> 'place_id' is null or m ->> 'title' is null or m ->> 'terms' is null then
      raise exception 'a deal needs place_id, title and terms' using errcode = '22023';
    end if;
    insert into public.deals (place_id, title, terms, days, valid_from, valid_to, source_id, listing_status)
    values ((m ->> 'place_id')::uuid, m ->> 'title', m ->> 'terms',
            coalesce((select array_agg(x::smallint) from jsonb_array_elements_text(m -> 'days') x), '{}'),
            (m ->> 'valid_from')::date, (m ->> 'valid_to')::date, p_cand.source_id, 'live')
    returning id into new_id;
    return jsonb_build_object('table', 'deals', 'id', new_id);
  end if;
end $$;

-- Adds a candidate to a record we already have: its values become that source's values on the
-- place (not current unless they win), or a new sighting of the event.
create or replace function private.admin_merge_candidate(p_cand public.candidates, p_into uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  src public.sources;
  k text;
  f jsonb := p_cand.fields;
begin
  select * into src from public.sources where id = p_cand.source_id;
  if p_cand.kind = 'place' then
    if not exists (select 1 from public.places where id = p_into) then
      raise exception 'the place to merge into was not found' using errcode = 'P0002';
    end if;
    if (select listing_status from public.places where id = p_into) = 'removed'
       or private.admin_takedown_hold('places', p_into) is not null then
      raise exception 'that place is removed or under a takedown; nothing is added to it' using errcode = '55000';
    end if;
    for k in select jsonb_object_keys(f) loop
      continue when k <> all (private.place_field_columns()) or jsonb_typeof(f -> k) = 'null';
      insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, confidence, is_current)
      values (p_into, k, f -> k, src.id, src.licence_class, p_cand.fetched_at, p_cand.confidence, false);
    end loop;
    if private.admin_point(f) is not null then
      insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, confidence, is_current)
      values (p_into, 'location', to_jsonb(private.admin_point(f)), src.id, src.licence_class, p_cand.fetched_at,
              p_cand.confidence, false);
    end if;
    perform private.recompute_place_fields(p_into, '{}', false);
    update public.places set last_seen = greatest(last_seen, p_cand.fetched_at) where id = p_into;
    return jsonb_build_object('table', 'places', 'id', p_into);
  elsif p_cand.kind = 'event' then
    if not exists (select 1 from public.events where id = p_into) then
      raise exception 'the event to merge into was not found' using errcode = 'P0002';
    end if;
    if (select listing_status from public.events where id = p_into) = 'removed'
       or private.admin_takedown_hold('events', p_into) is not null then
      raise exception 'that event is removed or under a takedown; nothing is added to it' using errcode = '55000';
    end if;
    insert into public.event_sources (event_id, source_id, url, first_seen, last_checked, evidence, confidence)
    values (p_into, src.id, coalesce(f ->> 'source_url', f ->> 'ticket_url', 'candidate:' || p_cand.id),
            p_cand.fetched_at, p_cand.fetched_at, p_cand.evidence, p_cand.confidence)
    on conflict (event_id, url) do update set last_checked = excluded.last_checked, evidence = excluded.evidence,
                                              confidence = excluded.confidence;
    update public.events set last_seen = greatest(last_seen, p_cand.fetched_at), last_checked = now() where id = p_into;
    return jsonb_build_object('table', 'events', 'id', p_into);
  else
    raise exception 'only places and events can be merged' using errcode = '22023';
  end if;
end $$;

-- The curator's decision on a queue item: publish, edit_publish, merge, reject (with a reason) or
-- hold (dropped after 7 days unless a second source lifts it). One decision per item.
create or replace function private.admin_queue_decide(p_actor uuid, p_item uuid, p_decision text,
                                                      p_edits jsonb default null, p_merge_into uuid default null,
                                                      p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  q public.verification_queue;
  c public.candidates;
  result jsonb := '{}'::jsonb;
  reason text;
begin
  if p_decision is null or p_decision not in ('publish', 'edit_publish', 'merge', 'reject', 'hold') then
    raise exception 'unknown decision' using errcode = '22023';
  end if;
  select * into q from public.verification_queue where id = p_item for update;
  if not found then
    raise exception 'queue item not found' using errcode = 'P0002';
  end if;
  if q.state = 'decided' then
    raise exception 'this item is already decided' using errcode = '55000';
  end if;
  if q.assigned_to is not null and q.assigned_to <> p_actor and q.updated_at > now() - interval '30 minutes' then
    raise exception 'another staff member took this item; take it first if they have left it' using errcode = '55000';
  end if;
  select * into c from public.candidates where id = q.candidate_id for update;
  if not found then
    raise exception 'the candidate behind this item is gone (purged or expired)' using errcode = 'P0002';
  end if;
  if p_decision = 'edit_publish' and (p_edits is null or p_edits = '{}'::jsonb) then
    raise exception 'edit and publish needs at least one edit' using errcode = '22023';
  end if;
  if p_decision <> 'edit_publish' and p_edits is not null and p_edits <> '{}'::jsonb then
    raise exception 'edits are only taken with edit_publish' using errcode = '22023';
  end if;
  if p_decision = 'merge' and p_merge_into is null then
    raise exception 'merge needs the record to merge into' using errcode = '22023';
  end if;
  if p_decision = 'reject' then
    reason := private.admin_need_reason(p_reason);
  elsif p_reason is not null then
    reason := private.admin_need_reason(p_reason);
  end if;

  if p_decision in ('publish', 'edit_publish') then
    result := private.admin_publish_candidate(c, p_edits, p_actor);
  elsif p_decision = 'merge' then
    result := private.admin_merge_candidate(c, p_merge_into);
    update public.candidates set decision = 'merged', match_id = p_merge_into where id = c.id;
  elsif p_decision = 'reject' then
    update public.candidates set decision = 'rejected' where id = c.id;
  else
    update public.candidates set decision = 'held' where id = c.id;
  end if;

  update public.verification_queue
     set state = 'decided', decision = p_decision, decided_by = p_actor, decided_at = now(),
         assigned_to = coalesce(assigned_to, p_actor), edit_diff = nullif(coalesce(p_edits, '{}'::jsonb), '{}'::jsonb)
   where id = p_item;
  perform private.admin_log('queue.decide', 'verification_queue', p_item::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('decision', p_decision, 'reason', reason, 'edits', p_edits,
      'candidate_id', c.id, 'source_id', c.source_id, 'published', result, 'merge_into', p_merge_into,
      'reason_codes', to_jsonb(q.reason_codes))));
  return jsonb_build_object('id', p_item, 'decision', p_decision, 'record', result);
end $$;

-- Daily spot check of an auto-published item (plan/03 section 10.2). Trips the source breaker when
-- the source's sampled error rate over the last 7 days passes the line in app_config.
create or replace function private.admin_spot_check(p_actor uuid, p_check uuid, p_correct boolean,
                                                    p_error_type text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  s public.spot_checks;
  rule jsonb := coalesce(private.config_value('verification.source_breaker',
                         (select id from public.cities where slug = 'nairobi')),
                         '{"days": 7, "error_rate": 0.03, "min_samples": 20}'::jsonb);
  samples integer;
  wrong integer;
  tripped boolean := false;
begin
  if p_correct is null then
    raise exception 'say whether the item was correct' using errcode = '22023';
  end if;
  select * into s from public.spot_checks where id = p_check for update;
  if not found then
    raise exception 'spot check not found' using errcode = 'P0002';
  end if;
  if s.correct is not null then
    raise exception 'this spot check is already recorded' using errcode = '55000';
  end if;
  if not p_correct and (p_error_type is null or length(btrim(p_error_type)) = 0) then
    raise exception 'say what was wrong' using errcode = '22023';
  end if;
  update public.spot_checks set correct = p_correct, error_type = case when p_correct then null else btrim(p_error_type) end,
         checked_by = p_actor where id = p_check;
  if s.source_id is not null then
    select count(*), count(*) filter (where not correct) into samples, wrong
      from public.spot_checks
     where source_id = s.source_id and correct is not null
       and sampled_at > now() - make_interval(days => (rule ->> 'days')::integer);
    if samples >= (rule ->> 'min_samples')::integer and wrong::real / samples > (rule ->> 'error_rate')::real then
      update public.sources set human_only = true where id = s.source_id and not human_only;
      tripped := found;
    end if;
  end if;
  perform private.admin_log('queue.spot_check', 'spot_checks', p_check::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('correct', p_correct, 'error_type', p_error_type,
                                         'source_breaker_tripped', case when tripped then true end)));
  return jsonb_build_object('id', p_check, 'source_breaker_tripped', tripped);
end $$;

-- 2. Places, merges and splits (X2) ---------------------------------------------------------------

create or replace function private.admin_place_edit(p_actor uuid, p_place uuid, p_changes jsonb, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  fields text[];
begin
  perform 1 from public.places where id = p_place for update;
  if not found then
    raise exception 'place not found' using errcode = 'P0002';
  end if;
  if (select listing_status from public.places where id = p_place) = 'removed' then
    raise exception 'this place is removed; the founder can bring it back first' using errcode = '55000';
  end if;
  if p_changes is null or p_changes = '{}'::jsonb then
    raise exception 'nothing to change' using errcode = '22023';
  end if;
  fields := private.admin_write_place_values(p_place, p_changes);
  perform private.admin_log('place.edit', 'places', p_place::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('changes', p_changes, 'fields', to_jsonb(fields), 'reason', p_reason)));
  return jsonb_build_object('id', p_place, 'fields', to_jsonb(fields));
end $$;

-- Hide, restore or remove a listing (places and events). `removed` is for takedowns and fakes.
create or replace function private.admin_listing_status(p_actor uuid, p_table text, p_id uuid, p_status text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  was text;
begin
  if p_table not in ('places', 'events') then
    raise exception 'only places and events have a listing status here' using errcode = '22023';
  end if;
  if p_status not in ('live', 'hidden', 'removed') then
    raise exception 'unknown listing status' using errcode = '22023';
  end if;
  execute format('select listing_status from public.%I where id = $1 for update', p_table) into was using p_id;
  if was is null then
    raise exception 'listing not found' using errcode = 'P0002';
  end if;
  if was = p_status then
    raise exception 'the listing is already %', p_status using errcode = '55000';
  end if;
  if was = 'removed' then
    -- A removal is final: its source rows are gone. Only the founder may show the row again.
    if v_role <> 'founder' then
      raise exception 'only the founder can bring back a removed listing' using errcode = '42501';
    end if;
  end if;
  if p_status = 'live' and private.admin_takedown_hold(p_table, p_id) = 'open' then
    raise exception 'an open takedown covers this listing; decide it on Takedowns' using errcode = '55000';
  end if;
  if p_status = 'live' and private.admin_takedown_hold(p_table, p_id) = 'removed' and v_role <> 'founder' then
    raise exception 'a takedown removed this listing; only the founder can bring it back' using errcode = '42501';
  end if;
  if p_status = 'removed' then
    perform private.admin_remove_listing(p_table, p_id, 'admin_removed');
  else
    perform set_config('tonightly.admin_listing', 'on', true);
    execute format('update public.%I set listing_status = $1 where id = $2', p_table) using p_status, p_id;
    perform set_config('tonightly.admin_listing', 'off', true);
  end if;
  perform private.admin_log('listing.status', p_table, p_id::text, v_role,
    jsonb_build_object('from', was, 'to', p_status, 'reason', reason));
  return jsonb_build_object('id', p_id, 'listing_status', p_status);
end $$;

-- Merge two places or two events: the merged one is hidden (never deleted, it may have bookings),
-- its outside IDs move to the kept one and its values become the kept one's losers. Undo with
-- admin_merge_undo (the split).
create or replace function private.admin_record_merge(p_actor uuid, p_kind text, p_kept uuid, p_merged uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  merge_id uuid;
  moved_ids uuid[] := '{}';
  copied_ids uuid[] := '{}';
  was text;
begin
  if p_kind not in ('place', 'event') then
    raise exception 'only places and events can be merged' using errcode = '22023';
  end if;
  if p_kept is null or p_merged is null or p_kept = p_merged then
    raise exception 'pick two different records' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(private.admin_merge_family(p_kind, p_kept) || private.admin_merge_family(p_kind, p_merged)) f
              where private.admin_takedown_hold(p_kind || 's', f) is not null) then
    raise exception 'a takedown covers one of these records; decide it first' using errcode = '55000';
  end if;
  execute format('select count(*)::text from public.%I where id in ($1, $2) and listing_status = $3', p_kind || 's')
    into was using p_kept, p_merged, 'removed';
  if was <> '0' then
    raise exception 'one of these records is removed; nothing merges with it' using errcode = '55000';
  end if;
  was := null;
  if p_kind = 'place' then
    -- Lock both in a fixed order, so two merges of the same pair cannot deadlock.
    perform 1 from public.places where id in (p_kept, p_merged) order by id for update;
    if (select count(*) from public.places where id in (p_kept, p_merged)) <> 2 then
      raise exception 'place not found' using errcode = 'P0002';
    end if;
    select listing_status into was from public.places where id = p_merged;
    if exists (select 1 from public.merges where merged_id = p_merged and undone_at is null) then
      raise exception 'this place is already merged into another' using errcode = '55000';
    end if;
    if exists (select 1 from public.merges where merged_id = p_kept and undone_at is null) then
      raise exception 'the place to keep is itself merged into another; merge into that one' using errcode = '55000';
    end if;
    with moved as (
      update public.place_external_ids set place_id = p_kept
       where place_id = p_merged
         and not exists (select 1 from public.place_external_ids k where k.place_id = p_kept and k.system = place_external_ids.system)
      returning id)
    select coalesce(array_agg(id), '{}') into moved_ids from moved;
    with copied as (
      insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, confidence, is_current)
      select p_kept, v.field, v.value, v.source_id, v.licence_class, v.fetched_at, v.confidence, false
        from public.place_field_values v join public.sources s on s.id = v.source_id
       where v.place_id = p_merged and v.is_current and not s.paused and not s.opted_out
      returning id)
    select coalesce(array_agg(id), '{}') into copied_ids from copied;
    perform private.recompute_place_fields(p_kept, '{}', false);
    update public.places set listing_status = 'hidden' where id = p_merged;
  else
    perform 1 from public.events where id in (p_kept, p_merged) order by id for update;
    if (select count(*) from public.events where id in (p_kept, p_merged)) <> 2 then
      raise exception 'event not found' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.merges where merged_id = p_merged and undone_at is null) then
      raise exception 'this event is already merged into another' using errcode = '55000';
    end if;
    if exists (select 1 from public.merges where merged_id = p_kept and undone_at is null) then
      raise exception 'the event to keep is itself merged into another; merge into that one' using errcode = '55000';
    end if;
    select listing_status into was from public.events where id = p_merged;
    with moved as (
      update public.event_sources set event_id = p_kept
       where event_id = p_merged
         and not exists (select 1 from public.event_sources k where k.event_id = p_kept and k.url = event_sources.url)
      returning id)
    select coalesce(array_agg(id), '{}') into moved_ids from moved;
    update public.events set listing_status = 'hidden' where id = p_merged;
  end if;
  insert into public.merges (kind, kept_id, merged_id, by_staff) values (p_kind, p_kept, p_merged, p_actor)
  returning id into merge_id;
  perform private.admin_log('merge.create', 'merges', merge_id::text, v_role,
    jsonb_build_object('kind', p_kind, 'kept_id', p_kept, 'merged_id', p_merged, 'reason', reason,
                       'merged_was', was, 'moved_ids', to_jsonb(moved_ids), 'copied_value_ids', to_jsonb(copied_ids)));
  return jsonb_build_object('merge_id', merge_id, 'kept_id', p_kept, 'merged_id', p_merged);
end $$;

-- Split: undo a merge (staff or automatic). What moved goes back; the merged record is shown again
-- as it was before the merge.
create or replace function private.admin_merge_undo(p_actor uuid, p_merge uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  mg public.merges;
  d jsonb;
  back text;
begin
  select * into mg from public.merges where id = p_merge for update;
  if not found then
    raise exception 'merge not found' using errcode = 'P0002';
  end if;
  if mg.undone_at is not null then
    raise exception 'this merge is already undone' using errcode = '55000';
  end if;
  if exists (select 1 from unnest(private.admin_merge_family(mg.kind, mg.kept_id)) f
              where private.admin_takedown_hold(mg.kind || 's', f) is not null) then
    raise exception 'a takedown covers this venue or event; decide it before splitting' using errcode = '55000';
  end if;
  select detail into d from public.audit_log
   where action = 'admin.merge.create' and target_table = 'merges' and target_id = p_merge::text
   order by seq desc limit 1;
  back := coalesce(d ->> 'merged_was', 'live');
  if back not in ('live', 'hidden', 'candidate') then
    back := 'hidden';
  end if;
  if mg.kind = 'place' then
    update public.place_external_ids set place_id = mg.merged_id
     where place_id = mg.kept_id
       and id in (select x::uuid from jsonb_array_elements_text(coalesce(d -> 'moved_ids', '[]')) x);
    delete from public.place_field_values
     where place_id = mg.kept_id
       and id in (select x::uuid from jsonb_array_elements_text(coalesce(d -> 'copied_value_ids', '[]')) x);
    perform private.recompute_place_fields(mg.kept_id, '{}', false);
    if private.admin_takedown_hold('places', mg.merged_id) is null then
      update public.places set listing_status = back where id = mg.merged_id and listing_status = 'hidden';
    end if;
  else
    update public.event_sources set event_id = mg.merged_id
     where event_id = mg.kept_id
       and id in (select x::uuid from jsonb_array_elements_text(coalesce(d -> 'moved_ids', '[]')) x);
    if private.admin_takedown_hold('events', mg.merged_id) is null then
      update public.events set listing_status = back where id = mg.merged_id and listing_status = 'hidden';
    end if;
  end if;
  update public.merges set undone_at = now() where id = p_merge;
  -- B02's rule: a split pair is never merged again automatically.
  perform private.admin_log('merge.undo', 'merges', p_merge::text, v_role,
    jsonb_build_object('kind', mg.kind, 'kept_id', mg.kept_id, 'merged_id', mg.merged_id, 'reason', reason,
                       'restored_status', case when private.admin_takedown_hold(mg.kind || 's', mg.merged_id) is null then back
                                                else 'kept hidden: a takedown covers it' end,
                       'automatic_merge', mg.by_staff is null));
  return jsonb_build_object('merge_id', p_merge, 'undone', true);
end $$;

-- 3. Events and the recurring table (X3) ----------------------------------------------------------

create or replace function private.admin_event_edit(p_actor uuid, p_event uuid, p_changes jsonb, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  e public.events;
  m jsonb;
  k text;
begin
  select * into e from public.events where id = p_event for update;
  if not found then
    raise exception 'event not found' using errcode = 'P0002';
  end if;
  if e.listing_status = 'removed' then
    raise exception 'this event is removed; the founder can bring it back first' using errcode = '55000';
  end if;
  perform private.admin_check_keys(p_changes, private.admin_event_keys());
  if p_changes = '{}'::jsonb then
    raise exception 'nothing to change' using errcode = '22023';
  end if;
  if (p_changes ? 'lat') <> (p_changes ? 'lng') then
    raise exception 'give lat and lng together' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(p_changes) loop
    if jsonb_typeof(p_changes -> k) = 'null' and k in ('title', 'category', 'starts_at', 'status', 'label', 'currency') then
      raise exception '% cannot be empty', k using errcode = '22023';
    end if;
  end loop;
  m := to_jsonb(e) - 'venue_location' - 'embedding' - 'search_text' - 'ticket_url_normalised' || (p_changes - 'lat' - 'lng');
  update public.events set
    title = m ->> 'title', category = m ->> 'category',
    subcategories = coalesce((select array_agg(x) from jsonb_array_elements_text(m -> 'subcategories') x), '{}'),
    description = m ->> 'description', starts_at = (m ->> 'starts_at')::timestamptz, ends_at = (m ->> 'ends_at')::timestamptz,
    place_id = (m ->> 'place_id')::uuid, venue_text = m ->> 'venue_text',
    venue_location = case when p_changes ? 'lat' or p_changes ? 'lng' then private.admin_point(p_changes) else venue_location end,
    ticket_url = m ->> 'ticket_url', price_from_minor = (m ->> 'price_from_minor')::bigint, currency = m ->> 'currency',
    organiser_name = m ->> 'organiser_name',
    performers = coalesce((select array_agg(x) from jsonb_array_elements_text(m -> 'performers') x), '{}'),
    age_limit = (m ->> 'age_limit')::smallint, dress_code = m ->> 'dress_code', status = m ->> 'status',
    label = m ->> 'label', series_id = (m ->> 'series_id')::uuid, city_id = (m ->> 'city_id')::uuid,
    last_checked = now()
  where id = p_event;
  perform private.admin_log('event.edit', 'events', p_event::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('changes', p_changes, 'status_before', e.status, 'reason', p_reason)));
  return jsonb_build_object('id', p_event);
end $$;

create or replace function private.admin_series_save(p_actor uuid, p_series uuid, p_fields jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  s public.event_series;
  m jsonb;
  sid uuid;
begin
  perform private.admin_check_keys(p_fields, array['title', 'organiser_name', 'usual_month', 'usual_place_id',
                                                   'recurrence_rule', 'next_window_start', 'next_window_end', 'city_id']);
  if p_series is null then
    m := p_fields;
    if m ->> 'title' is null then
      raise exception 'a series needs a title' using errcode = '22023';
    end if;
    insert into public.event_series (city_id, title, organiser_name, usual_month, usual_place_id, recurrence_rule,
                                     next_window_start, next_window_end)
    values (coalesce((m ->> 'city_id')::uuid, (select id from public.cities where slug = 'nairobi')), m ->> 'title',
            m ->> 'organiser_name', (m ->> 'usual_month')::smallint, (m ->> 'usual_place_id')::uuid,
            m ->> 'recurrence_rule', (m ->> 'next_window_start')::date, (m ->> 'next_window_end')::date)
    returning id into sid;
  else
    select * into s from public.event_series where id = p_series for update;
    if not found then
      raise exception 'series not found' using errcode = 'P0002';
    end if;
    m := to_jsonb(s) || p_fields;
    if m ->> 'title' is null then
      raise exception 'a series needs a title' using errcode = '22023';
    end if;
    update public.event_series set title = m ->> 'title', organiser_name = m ->> 'organiser_name',
      usual_month = (m ->> 'usual_month')::smallint, usual_place_id = (m ->> 'usual_place_id')::uuid,
      recurrence_rule = m ->> 'recurrence_rule', next_window_start = (m ->> 'next_window_start')::date,
      next_window_end = (m ->> 'next_window_end')::date, city_id = (m ->> 'city_id')::uuid
    where id = p_series;
    sid := p_series;
  end if;
  if (m ->> 'next_window_end')::date < (m ->> 'next_window_start')::date then
    raise exception 'the window ends before it starts' using errcode = '22023';
  end if;
  perform private.admin_log(case when p_series is null then 'series.create' else 'series.edit' end,
                            'event_series', sid::text, v_role, jsonb_build_object('fields', p_fields));
  return jsonb_build_object('id', sid);
end $$;

-- 4. Venue claims (X4) -----------------------------------------------------------------------------

-- Verify or reject a claim. An app claim (a signed-in user) becomes venue staff at once. A claim
-- from the landing site has no account yet: verifying links it to the place; the venue page (B20)
-- makes the claimant staff when they sign in with the contact they gave.
create or replace function private.admin_claim_decide(p_actor uuid, p_claim uuid, p_decision text,
                                                      p_place uuid default null, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  c public.venue_claims;
  place uuid;
  reason text;
begin
  if p_decision not in ('verify', 'reject') then
    raise exception 'unknown decision' using errcode = '22023';
  end if;
  select * into c from public.venue_claims where id = p_claim for update;
  if not found then
    raise exception 'claim not found' using errcode = 'P0002';
  end if;
  if c.status <> 'pending' then
    raise exception 'this claim is already %', c.status using errcode = '55000';
  end if;
  if p_decision = 'reject' then
    reason := private.admin_need_reason(p_reason);
    update public.venue_claims set status = 'rejected', ended_at = now() where id = p_claim;
  else
    place := coalesce(c.place_id, p_place);
    if place is null then
      raise exception 'pick the place this claim is for' using errcode = '22023';
    end if;
    if c.place_id is not null and p_place is not null and p_place <> c.place_id then
      raise exception 'this claim is for another place' using errcode = '22023';
    end if;
    perform 1 from public.places where id = place for update;
    if not found then
      raise exception 'place not found' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.places where id = place and claimed_by is not null and claimed_by is distinct from c.user_id)
       or exists (select 1 from public.venue_claims where place_id = place and status = 'verified' and id <> p_claim) then
      raise exception 'this place already has a verified claim; end that one first' using errcode = '55000';
    end if;
    update public.venue_claims set status = 'verified', verified_at = now(), place_id = place where id = p_claim;
    if c.user_id is not null then
      insert into public.venue_staff (place_id, user_id, role)
      values (place, c.user_id, case when c.role = 'manager' then 'manager' else 'owner' end)
      on conflict (place_id, user_id) do nothing;
      update public.places set claimed_by = c.user_id where id = place;
    end if;
    reason := p_reason;
  end if;
  perform private.admin_log('claim.' || p_decision, 'venue_claims', p_claim::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('place_id', coalesce(c.place_id, p_place), 'channel', c.channel,
                                         'method', c.method, 'reason', reason)));
  return jsonb_build_object('id', p_claim, 'status', case p_decision when 'verify' then 'verified' else 'rejected' end);
end $$;

-- 5. Moderation (X5) -------------------------------------------------------------------------------

-- Decide a report. Takes and comments: hide (pending a second look), remove or restore. Accounts:
-- suspend or restore. Places and events: hide or restore (for the curator to fix). Parties: hide
-- cancels nothing; it is a warning to the host or a dismissal. A true negative Take is not removed
-- because a venue dislikes it (docs/product/06).
create or replace function private.admin_report_decide(p_actor uuid, p_report uuid, p_action text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['moderator', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  r public.reports;
  new_status text;
begin
  select * into r from public.reports where id = p_report for update;
  if not found then
    raise exception 'report not found' using errcode = 'P0002';
  end if;
  if r.status in ('actioned', 'dismissed') then
    raise exception 'this report is already %', r.status using errcode = '55000';
  end if;
  if p_action = 'dismiss' or p_action = 'warn' then
    null;
  elsif r.target_table in ('takes', 'take_comments') and p_action in ('hide', 'remove', 'restore') then
    new_status := case p_action when 'hide' then 'hidden_pending' when 'remove' then 'removed' else 'live' end;
    execute format('update public.%I set status = $1 where id = $2', r.target_table) using new_status, r.target_id;
    if not found then
      raise exception 'the reported item is gone' using errcode = 'P0002';
    end if;
  elsif r.target_table = 'users' and p_action in ('suspend', 'restore') then
    if exists (select 1 from public.staff_roles where user_id = r.target_id) and v_role <> 'founder' then
      raise exception 'only the founder can suspend a staff account' using errcode = '42501';
    end if;
    update public.users set status = case p_action when 'suspend' then 'suspended' else 'active' end
     where id = r.target_id and status <> 'deletion_pending';
    if not found then
      raise exception 'the reported account is gone or being deleted' using errcode = 'P0002';
    end if;
  elsif r.target_table in ('places', 'events') and p_action in ('hide', 'restore') then
    if p_action = 'restore' and private.admin_takedown_hold(r.target_table, r.target_id) is not null then
      raise exception 'a takedown covers this listing; it cannot be restored from a report' using errcode = '55000';
    end if;
    execute format('update public.%I set listing_status = $1 where id = $2 and listing_status in (''live'', ''hidden'')',
                   r.target_table) using case p_action when 'hide' then 'hidden' else 'live' end, r.target_id;
    if not found then
      raise exception 'the reported listing is gone or removed' using errcode = 'P0002';
    end if;
  else
    raise exception 'action % does not apply to a report on %', p_action, r.target_table using errcode = '22023';
  end if;
  update public.reports set status = case when p_action = 'dismiss' then 'dismissed' else 'actioned' end,
         decided_by = p_actor, decision = p_action
   where id = p_report;
  insert into public.moderation_actions (target_table, target_id, action, reason, staff_id, notice_sent)
  values (r.target_table, r.target_id, p_action, reason, p_actor, false);
  perform private.admin_log('report.decide', 'reports', p_report::text, v_role,
    jsonb_build_object('action', p_action, 'target_table', r.target_table, 'target_id', r.target_id, 'reason', reason));
  return jsonb_build_object('id', p_report, 'action', p_action);
end $$;

-- An appeal on a decided report: upheld keeps the decision; overturned puts the item back.
create or replace function private.admin_report_appeal(p_actor uuid, p_report uuid, p_outcome text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['moderator', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  r public.reports;
begin
  if p_outcome not in ('upheld', 'overturned') then
    raise exception 'unknown outcome' using errcode = '22023';
  end if;
  select * into r from public.reports where id = p_report for update;
  if not found then
    raise exception 'report not found' using errcode = 'P0002';
  end if;
  if r.status not in ('actioned', 'dismissed') or r.appeal_state is distinct from 'requested' then
    raise exception 'there is no open appeal on this report' using errcode = '55000';
  end if;
  if p_outcome = 'overturned' and r.target_table = 'users' and v_role <> 'founder'
     and exists (select 1 from public.staff_roles where user_id = r.target_id) then
    raise exception 'only the founder can overturn a decision on a staff account' using errcode = '42501';
  end if;
  if p_outcome = 'overturned' and r.target_table in ('places', 'events')
     and private.admin_takedown_hold(r.target_table, r.target_id) is not null then
    raise exception 'a takedown covers this listing; it cannot be restored from an appeal' using errcode = '55000';
  end if;
  -- The person who made the decision does not judge the appeal, unless they are the founder.
  if r.decided_by = p_actor and v_role <> 'founder' then
    raise exception 'another moderator must judge this appeal' using errcode = '42501';
  end if;
  if p_outcome = 'overturned' and r.decision in ('hide', 'remove') and r.target_table in ('takes', 'take_comments') then
    execute format('update public.%I set status = ''live'' where id = $1', r.target_table) using r.target_id;
  elsif p_outcome = 'overturned' and r.decision = 'suspend' then
    update public.users set status = 'active' where id = r.target_id and status = 'suspended';
  elsif p_outcome = 'overturned' and r.decision = 'hide' and r.target_table in ('places', 'events') then
    execute format('update public.%I set listing_status = ''live'' where id = $1 and listing_status = ''hidden''',
                   r.target_table) using r.target_id;
  end if;
  update public.reports set appeal_state = p_outcome where id = p_report;
  insert into public.moderation_actions (target_table, target_id, action, reason, staff_id, notice_sent)
  values (r.target_table, r.target_id, 'appeal_' || p_outcome, reason, p_actor, false);
  perform private.admin_log('report.appeal', 'reports', p_report::text, v_role,
    jsonb_build_object('outcome', p_outcome, 'reason', reason));
  return jsonb_build_object('id', p_report, 'appeal_state', p_outcome);
end $$;

-- 6. Takedowns (X6) --------------------------------------------------------------------------------

-- The listings a request covers, as [{"table": "places" | "events", "id": "<uuid>"}]. The site form
-- sends a link; the curator turns it into the listings it means.
create or replace function private.admin_takedown_targets(p_actor uuid, p_request uuid, p_targets jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  t public.takedown_requests;
  item jsonb;
  clean jsonb := '[]'::jsonb;
  hid jsonb := '[]'::jsonb;
  hit uuid;
begin
  select * into t from public.takedown_requests where id = p_request for update;
  if not found then
    raise exception 'takedown request not found' using errcode = 'P0002';
  end if;
  if t.state in ('removed', 'corrected', 'rejected') then
    raise exception 'this request is closed' using errcode = '55000';
  end if;
  if p_targets is null or jsonb_typeof(p_targets) <> 'array' then
    raise exception 'targets must be a list' using errcode = '22023';
  end if;
  for item in select * from jsonb_array_elements(p_targets) loop
    if jsonb_typeof(item) = 'string' then
      clean := clean || jsonb_build_array(item);       -- a link, kept as given
      continue;
    end if;
    if jsonb_typeof(item) <> 'object' or item ->> 'table' is null or item ->> 'table' not in ('places', 'events')
       or (item ->> 'id') !~ '^[0-9a-fA-F-]{36}$' then
      raise exception 'each target is a link or {table: places|events, id}' using errcode = '22023';
    end if;
    if (item ->> 'table' = 'places' and not exists (select 1 from public.places where id = (item ->> 'id')::uuid))
       or (item ->> 'table' = 'events' and not exists (select 1 from public.events where id = (item ->> 'id')::uuid)) then
      raise exception 'target % was not found', item ->> 'id' using errcode = 'P0002';
    end if;
    clean := clean || jsonb_build_array(jsonb_build_object('table', item ->> 'table', 'id', lower(item ->> 'id')));
    -- The same venue or event under every record it is merged with is covered too.
    clean := clean || coalesce((
      select jsonb_agg(jsonb_build_object('table', item ->> 'table', 'id', f::text))
        from unnest(private.admin_merge_family(rtrim(item ->> 'table', 's'), (item ->> 'id')::uuid)) f
       where not clean @> jsonb_build_array(jsonb_build_object('table', item ->> 'table', 'id', f::text))), '[]'::jsonb);
  end loop;
  if t.hidden_at is not null then
    -- Once hidden (whether the request is now hidden or escalated), a listing leaves the request only
    -- by rejecting or correcting it, which shows it again.
    if exists (select 1 from jsonb_array_elements(t.targets) o where jsonb_typeof(o) = 'object' and not clean @> jsonb_build_array(o)) then
      raise exception 'a hidden listing cannot be dropped from the request; reject or correct the request to show it again'
        using errcode = '55000';
    end if;
    -- Listings added now are hidden at once, like the first ones.
    for item in select * from jsonb_array_elements(clean) loop
      continue when jsonb_typeof(item) <> 'object' or t.targets @> jsonb_build_array(item);
      execute format('update public.%I set listing_status = ''hidden'' where id = $1 and listing_status in (''live'', ''candidate'') returning id',
                     item ->> 'table') into hit using (item ->> 'id')::uuid;
      if hit is not null then
        hid := hid || jsonb_build_array(item);
      end if;
      hit := null;
    end loop;
  end if;
  update public.takedown_requests set targets = clean where id = p_request;
  perform private.admin_log('takedown.targets', 'takedown_requests', p_request::text, v_role,
                            jsonb_build_object('targets', clean, 'before', t.targets, 'hid', hid));
  return jsonb_build_object('id', p_request, 'targets', clean);
end $$;

-- Act on a takedown (plan/03 section 11): hide first, then remove, correct or reject (with a
-- reason; a legal notice is never rejected without the founder), or escalate to the founder.
-- An opt-out pattern ("never read my page") can be added with any action except reject.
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

  new_state := case p_action when 'hide' then 'hidden' when 'remove' then 'removed' when 'correct' then 'corrected'
                             when 'reject' then 'rejected' else 'escalated' end;
  if p_action in ('hide', 'remove')
     and not exists (select 1 from jsonb_array_elements(t.targets) x where jsonb_typeof(x) = 'object') then
    raise exception 'set the listings this request covers first' using errcode = '22023';
  end if;
  if p_action = 'hide' and t.state = 'escalated' then
    new_state := 'escalated';
  end if;
  update public.takedown_requests
     set state = new_state,
         hidden_at = case when p_action in ('hide', 'remove') then coalesce(hidden_at, now()) else hidden_at end,
         decided_by = case when p_action in ('remove', 'correct', 'reject') then p_actor else decided_by end,
         decision_reason = coalesce(reason, decision_reason)
   where id = p_request;

  for item in select * from jsonb_array_elements(t.targets) loop
    continue when jsonb_typeof(item) <> 'object';
    if item ->> 'table' not in ('places', 'events') then
      raise exception 'a target must be a place or an event' using errcode = '22023';
    end if;
    if p_action = 'hide' then
      execute format('update public.%I set listing_status = ''hidden'' where id = $1 and listing_status in (''live'', ''candidate'') returning id',
                     item ->> 'table') into hit using (item ->> 'id')::uuid;
      if hit is not null then
        hid := hid || jsonb_build_array(item);
        n := n + 1;
      end if;
      hit := null;
    elsif p_action = 'remove' then
      perform private.admin_remove_listing(item ->> 'table', (item ->> 'id')::uuid, 'takedown');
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
      continue when item ->> 'table' not in ('places', 'events');
      continue when private.admin_takedown_hold(item ->> 'table', (item ->> 'id')::uuid) = 'open';
      continue when exists (select 1 from public.merges mg where mg.merged_id = (item ->> 'id')::uuid and mg.undone_at is null);
      execute format('update public.%I set listing_status = ''live'' where id = $1 and listing_status = ''hidden'' returning id',
                     item ->> 'table') into hit using (item ->> 'id')::uuid;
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
  perform private.admin_log('takedown.' || p_action, 'takedown_requests', p_request::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('from', t.state, 'to', new_state, 'listings_changed', n, 'reason', reason,
                                         'hid', case when jsonb_array_length(hid) > 0 then hid end,
                                         'shown_again', case when jsonb_array_length(shown) > 0 then shown end,
                                         'optout', p_optout_pattern, 'legal_notice', t.legal_notice,
                                         'hours_since_received', round(extract(epoch from now() - t.received_at) / 3600.0, 2))));
  return jsonb_build_object('id', p_request, 'state', new_state, 'listings_changed', n);
end $$;

create or replace function private.admin_takedown_reply_sent(p_actor uuid, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  t public.takedown_requests;
begin
  select * into t from public.takedown_requests where id = p_request for update;
  if not found then
    raise exception 'takedown request not found' using errcode = 'P0002';
  end if;
  if t.state not in ('removed', 'corrected', 'rejected') then
    raise exception 'reply when the request is decided' using errcode = '55000';
  end if;
  if t.reply_sent then
    raise exception 'the reply is already marked sent' using errcode = '55000';
  end if;
  update public.takedown_requests set reply_sent = true where id = p_request;
  perform private.admin_log('takedown.reply_sent', 'takedown_requests', p_request::text, v_role, '{}');
  return jsonb_build_object('id', p_request, 'reply_sent', true);
end $$;

-- 7. Agent pauses (X7) -----------------------------------------------------------------------------

create or replace function private.admin_pause_set(p_actor uuid, p_scope text, p_target text, p_reason text,
                                                   p_until timestamptz default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  pid uuid;
begin
  if p_scope not in ('agent', 'venue', 'city', 'all') then
    raise exception 'unknown scope' using errcode = '22023';
  end if;
  if (p_scope = 'all') <> (p_target is null) then
    raise exception 'scope all takes no target; the others need one' using errcode = '22023';
  end if;
  if p_scope = 'agent' and p_target not in ('finder', 'suggest', 'booking', 'plan_manager', 'take_helper', 'extraction', 'moderation') then
    raise exception 'unknown agent' using errcode = '22023';
  end if;
  if p_scope = 'venue' and not exists (select 1 from public.places where id::text = p_target) then
    raise exception 'venue not found' using errcode = 'P0002';
  end if;
  if p_scope = 'city' and not exists (select 1 from public.cities where slug = p_target) then
    raise exception 'city not found' using errcode = 'P0002';
  end if;
  if p_until is not null and p_until <= now() then
    raise exception 'the pause must end in the future' using errcode = '22023';
  end if;
  insert into public.agent_pauses (scope, target, set_by, reason, until)
  values (p_scope, p_target, p_actor, reason, p_until) returning id into pid;
  perform private.admin_log('pause.set', 'agent_pauses', pid::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('scope', p_scope, 'target', p_target, 'reason', reason, 'until', p_until)));
  return jsonb_build_object('id', pid);
end $$;

create or replace function private.admin_pause_lift(p_actor uuid, p_pause uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  p public.agent_pauses;
begin
  select * into p from public.agent_pauses where id = p_pause for update;
  if not found then
    raise exception 'pause not found' using errcode = 'P0002';
  end if;
  if p.until is not null and p.until <= now() then
    raise exception 'this pause has already ended' using errcode = '55000';
  end if;
  if p.scope = 'all' and v_role <> 'founder' then
    raise exception 'only the founder can lift the pause on everything' using errcode = '42501';
  end if;
  update public.agent_pauses set until = now() where id = p_pause;
  perform private.admin_log('pause.lift', 'agent_pauses', p_pause::text, v_role,
    jsonb_build_object('scope', p.scope, 'target', p.target, 'reason', reason));
  return jsonb_build_object('id', p_pause, 'lifted', true);
end $$;

-- 8. Bookings desk (X8) ----------------------------------------------------------------------------

-- The desk resolves a stuck booking (plan/03 section 8): confirm (a person on the desk heard a
-- clear yes; the slot must sit inside the window the organiser approved), decline, or hand back to
-- the organiser (needs_info). Nothing is sent from here; the worker tells the Plan on the state
-- change. One version-checked update, like every booking transition.
create or replace function private.admin_booking_resolve(p_actor uuid, p_booking uuid, p_outcome text,
                                                         p_expected_version integer, p_slot timestamptz default null,
                                                         p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['ops', 'founder']);
  b public.bookings;
  to_state text;
  note text;
begin
  if p_outcome not in ('confirm', 'decline', 'needs_info') then
    raise exception 'unknown outcome' using errcode = '22023';
  end if;
  note := private.admin_need_reason(p_note);
  -- Lock every attempt of the Plan in id order (this one included), so two desks working two
  -- attempts of one Plan queue up instead of deadlocking.
  perform 1 from public.bookings
   where plan_id = (select plan_id from public.bookings where id = p_booking) or id = p_booking
   order by id for update;
  select * into b from public.bookings where id = p_booking;
  if not found then
    raise exception 'booking not found' using errcode = 'P0002';
  end if;
  if p_expected_version is null or b.state_version <> p_expected_version then
    raise exception 'the booking moved on since you opened it; reload' using errcode = '55000';
  end if;
  if b.state not in ('human_review', 'clarifying', 'needs_info', 'no_reply', 'send_failed', 'waiting', 'followed_up',
                     'sent', 'delivered', 'read') then
    raise exception 'the desk cannot resolve a booking that is %', b.state using errcode = '55000';
  end if;
  if p_outcome <> 'decline' and b.hard_stop_at is not null and now() >= b.hard_stop_at then
    raise exception 'past the hard stop (2 hours before the time): the booking has expired; offer the organiser other options'
      using errcode = '55000';
  end if;
  if p_outcome = 'confirm' then
    if p_slot is null then
      raise exception 'give the confirmed time' using errcode = '22023';
    end if;
    -- plan/03 8.5: any yes that names another time, even inside the window, is a counter-offer and
    -- always the organiser's tap. The desk confirms only the time the organiser asked for.
    if date_trunc('minute', p_slot) <> date_trunc('minute', b.requested_slot) then
      raise exception 'the venue offered another time: that is the organiser''s choice; use "Ask the organiser"'
        using errcode = '22023';
    end if;
    if p_slot <= now() then
      raise exception 'the confirmed time has already passed' using errcode = '22023';
    end if;
    if b.plan_id is not null and exists (
         select 1 from public.bookings o where o.plan_id = b.plan_id and o.id <> b.id
            -- Any attempt that is not finished: it may still win a table at another venue.
            and o.state not in ('declined', 'expired', 'withdrawn', 'cancelled_by_user', 'cancelled_by_venue',
                                'venue_opted_out', 'completed', 'no_show', 'no_reply', 'send_failed')) then
      raise exception 'another attempt for this Plan is confirmed or still open; close that one first'
        using errcode = '55000';
    end if;
    to_state := 'confirmed';
  elsif p_outcome = 'decline' then
    to_state := 'declined';
  else
    if b.state = 'needs_info' then
      raise exception 'it is already with the organiser' using errcode = '55000';
    end if;
    to_state := 'needs_info';
  end if;
  update public.bookings set state = to_state, state_version = state_version + 1,
         confirmed_slot = case when to_state = 'confirmed' then p_slot else confirmed_slot end,
         confirmed_by = case when to_state = 'confirmed' then 'human' else confirmed_by end
   where id = p_booking;
  -- Chain order (supabase/README.md): booking_events, then audit_log.
  insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
  values (p_booking, b.plan_id, b.state, to_state, 'staff',
          -- Plan members read booking events: only the question for the organiser goes here, never desk notes.
          case when to_state = 'needs_info' then jsonb_build_object('outcome', p_outcome, 'question', note)
               else jsonb_build_object('outcome', p_outcome) end);
  perform private.admin_log('booking.resolve', 'bookings', p_booking::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('from', b.state, 'to', to_state, 'slot', p_slot, 'note', note)));
  return jsonb_build_object('id', p_booking, 'state', to_state, 'state_version', b.state_version + 1);
end $$;

-- 9. Cost breakers (X10) ---------------------------------------------------------------------------

-- The founder may move today's cap for one service. The breaker state follows the new cap.
create or replace function private.admin_budget_cap(p_actor uuid, p_day date, p_service text, p_cap_micro_usd bigint,
                                                    p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['founder']);
  reason text := private.admin_need_reason(p_reason);
  b public.budget_days;
  rule jsonb := coalesce(private.config_value('budget.breaker'), '{"warn": 0.70, "trip": 1.00}'::jsonb);
  st text;
begin
  if p_cap_micro_usd is null or p_cap_micro_usd <= 0 or p_cap_micro_usd > 1000000000 then
    raise exception 'the cap must be above zero and at most $1,000 a day' using errcode = '22023';
  end if;
  if p_day < (now() at time zone 'Africa/Nairobi')::date then
    raise exception 'a past day cannot be changed' using errcode = '22023';
  end if;
  select * into b from public.budget_days where day = p_day and service = p_service for update;
  if not found then
    raise exception 'no budget row for that day and service' using errcode = 'P0002';
  end if;
  st := case when b.spend_micro_usd >= p_cap_micro_usd * (rule ->> 'trip')::numeric then 'tripped'
             when b.spend_micro_usd >= p_cap_micro_usd * (rule ->> 'warn')::numeric then 'warn_70'
             else 'ok' end;
  update public.budget_days set cap_micro_usd = p_cap_micro_usd, breaker_state = st where day = p_day and service = p_service;
  perform private.admin_log('budget.cap', 'budget_days', p_day || ':' || p_service, v_role,
    jsonb_build_object('from_cap', b.cap_micro_usd, 'to_cap', p_cap_micro_usd, 'state', st, 'reason', reason));
  return jsonb_build_object('day', p_day, 'service', p_service, 'breaker_state', st);
end $$;

-- 10. Sources, opt-outs and market switches (X11) --------------------------------------------------

-- Pausing, stopping (opted out) or sending a source to human-only is open to curators, ops and the
-- founder. Turning a paused or opted-out source back on is the founder's decision (B08).
create or replace function private.admin_source_update(p_actor uuid, p_source uuid, p_changes jsonb, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  s public.sources;
  m jsonb;
begin
  perform private.admin_check_keys(p_changes, array['paused', 'opted_out', 'human_only', 'risk_tier', 'schedule', 'market_switches']);
  select * into s from public.sources where id = p_source for update;
  if not found then
    raise exception 'source not found' using errcode = 'P0002';
  end if;
  if s.key = 'staff' then
    raise exception 'the staff source cannot be changed here' using errcode = '22023';
  end if;
  if v_role <> 'founder' and (
       (s.paused and p_changes -> 'paused' = 'false'::jsonb)
    or (s.opted_out and p_changes -> 'opted_out' = 'false'::jsonb)
    or p_changes ? 'market_switches') then
    raise exception 'only the founder can turn a source back on or change its market switches' using errcode = '42501';
  end if;
  if p_changes ? 'risk_tier' and (jsonb_typeof(p_changes -> 'risk_tier') <> 'number'
       or (p_changes ->> 'risk_tier')::numeric not in (1, 2, 3, 4)) then
    raise exception 'risk tier is 1 to 4' using errcode = '22023';
  end if;
  if p_changes ? 'market_switches' and jsonb_typeof(p_changes -> 'market_switches') <> 'object' then
    raise exception 'market switches must be an object' using errcode = '22023';
  end if;
  foreach m in array array[p_changes -> 'paused', p_changes -> 'opted_out', p_changes -> 'human_only'] loop
    if m is not null and jsonb_typeof(m) <> 'boolean' then
      raise exception 'paused, opted_out and human_only are yes or no' using errcode = '22023';
    end if;
  end loop;
  m := to_jsonb(s) || p_changes;
  update public.sources set paused = (m ->> 'paused')::boolean, opted_out = (m ->> 'opted_out')::boolean,
         human_only = (m ->> 'human_only')::boolean, risk_tier = (m ->> 'risk_tier')::smallint,
         schedule = m ->> 'schedule', market_switches = m -> 'market_switches'
   where id = p_source;
  perform private.admin_log('source.update', 'sources', p_source::text, v_role,
    jsonb_build_object('changes', p_changes, 'reason', reason, 'key', s.key));
  return jsonb_build_object('id', p_source);
end $$;

-- The whole-source kill switch (plan/03 section 11.5): the founder's decision. Calls B08's purge.
create or replace function private.admin_source_purge(p_actor uuid, p_source uuid, p_request uuid default null,
                                                      p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['founder']);
  reason text := private.admin_need_reason(p_reason);
  report jsonb;
begin
  if not exists (select 1 from public.sources where id = p_source) then
    raise exception 'source not found' using errcode = 'P0002';
  end if;
  if (select key from public.sources where id = p_source) = 'staff' then
    raise exception 'the staff source cannot be purged' using errcode = '22023';
  end if;
  if p_request is not null and not exists (select 1 from public.takedown_requests where id = p_request) then
    raise exception 'takedown request not found' using errcode = 'P0002';
  end if;
  report := private.purge_source(p_source, p_request);
  perform private.admin_log('source.purge', 'sources', p_source::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('takedown_request_id', p_request, 'reason', reason, 'report', report)));
  return report;
end $$;

create or replace function private.admin_optout_add(p_actor uuid, p_pattern text, p_scope text, p_request uuid default null,
                                                    p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  oid uuid;
  pat text := lower(btrim(p_pattern));
begin
  oid := private.admin_add_optout(p_pattern, p_scope, p_request);
  if oid is null then
    raise exception 'that pattern is already on the list' using errcode = '55000';
  end if;
  perform private.admin_log('optout.add', 'source_optouts', oid::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('pattern', pat, 'scope', p_scope, 'request_id', p_request, 'reason', reason)));
  return jsonb_build_object('id', oid);
end $$;

-- Market switches in app_config: the vendor review text and vendor sources, per country or city.
-- The founder's call (docs/product/08). Other settings stay with a migration.
create or replace function private.admin_switch_set(p_actor uuid, p_scope text, p_key text, p_on boolean, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['founder']);
  reason text := private.admin_need_reason(p_reason);
  was jsonb;
begin
  if p_key not in ('vendor_review_text', 'vendor_sources') then
    raise exception 'only the vendor switches can be set here' using errcode = '22023';
  end if;
  if p_on is null then
    raise exception 'say on or off' using errcode = '22023';
  end if;
  if p_scope is null or not (p_scope = 'global' or p_scope ~ '^(country:[A-Z]{2}|city:[a-z0-9-]+)$') then
    raise exception 'scope is global, country:XX or city:slug' using errcode = '22023';
  end if;
  if (p_scope like 'city:%' and not exists (select 1 from public.cities where 'city:' || slug = p_scope))
     or (p_scope like 'country:%' and not exists (select 1 from public.cities where 'country:' || country = p_scope)) then
    raise exception 'no city or country for %', p_scope using errcode = 'P0002';
  end if;
  select value into was from public.app_config where scope = p_scope and key = p_key for update;
  if found and was = to_jsonb(p_on) then
    raise exception 'the switch is already %', case when p_on then 'on' else 'off' end using errcode = '55000';
  end if;
  insert into public.app_config (scope, key, value, is_public, note)
  values (p_scope, p_key, to_jsonb(p_on), true, 'set in the admin console')
  on conflict (scope, key) do update set value = excluded.value, is_public = true;
  perform private.admin_log('switch.set', 'app_config', p_scope || ':' || p_key, v_role,
    jsonb_build_object('scope', p_scope, 'key', p_key, 'from', was, 'to', p_on, 'reason', reason));
  return jsonb_build_object('scope', p_scope, 'key', p_key, 'on', p_on);
end $$;

-- 11. Staff roles ----------------------------------------------------------------------------------

-- The founder grants and removes staff roles (B08 logs every change too). The person must already
-- have a Tonightly account. The last founder cannot be removed.
create or replace function private.admin_staff_set(p_actor uuid, p_user uuid, p_role text, p_grant boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['founder']);
begin
  if p_role not in ('curator', 'moderator', 'ops', 'founder') then
    raise exception 'unknown role' using errcode = '22023';
  end if;
  if p_grant and not exists (select 1 from public.users where id = p_user and kind = 'member' and status = 'active') then
    raise exception 'no active member account with that ID' using errcode = 'P0002';
  end if;
  if p_grant then
    insert into public.staff_roles (user_id, role, granted_by) values (p_user, p_role, p_actor)
    on conflict (user_id, role) do nothing;
    if not found then
      raise exception 'they already have that role' using errcode = '55000';
    end if;
  else
    perform 1 from public.staff_roles where role = 'founder' for update;
    if p_role = 'founder' and (select count(*) from public.staff_roles where role = 'founder') <= 1
       and exists (select 1 from public.staff_roles where user_id = p_user and role = 'founder') then
      raise exception 'the last founder role cannot be removed' using errcode = '55000';
    end if;
    delete from public.staff_roles where user_id = p_user and role = p_role;
    if not found then
      raise exception 'they do not have that role' using errcode = 'P0002';
    end if;
  end if;
  perform private.admin_log(case when p_grant then 'staff.grant' else 'staff.revoke' end, 'staff_roles', p_user::text, v_role,
                            jsonb_build_object('role', p_role));
  return jsonb_build_object('user_id', p_user, 'role', p_role, 'granted', p_grant);
end $$;

-- Staff reads everywhere (B21 review round 2) -------------------------------------------------------
-- B08's staff policies all ask private.is_staff. Until now it checked only the role, so a suspended
-- staff member's token, or a token signed in without the second factor (the phone app's code, an
-- email code), read every staff table straight from the REST API, around the console. Now it also
-- needs an active account and, for a token from a sign-in (it carries `iss`), `aal2`, unless app_config `admin.require_aal2` is false (set on local stacks only, where TOTP is
-- off; scripts/db-apply.sh). Same name, arguments and rights, so B08's policies and grants are kept.
create or replace function private.is_staff(roles text[] default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_roles s join public.users u on u.id = s.user_id
                 where s.user_id = auth.uid() and u.status = 'active'
                   and (roles is null or s.role = any (roles)))
     -- Every token from a sign-in has an issuer (the auth server, or the API's own tokens); such a
     -- token needs aal2, and one without the claim is refused. Only sessions inside the database
     -- (the pgTAP suite) carry no issuer, and those can set any claim anyway.
     and (not (coalesce(auth.jwt(), '{}'::jsonb) ?| array['iss', 'aal'])
          or coalesce(auth.jwt() ->> 'aal' = 'aal2', false)
          or exists (select 1 from public.app_config g
                      where g.scope = 'global' and g.key = 'admin.require_aal2' and g.value = 'false'::jsonb))
$$;

-- Read views for the console ----------------------------------------------------------------------
-- Run as their owner, so each checks the caller itself with private.is_staff (like B08's views): a
-- staff role, an active account and the second factor, as above. They hold counts and IDs only.
-- The views are recreated because a column changed type (starts_at is text now).
drop view if exists public.admin_queue;

-- X9: coverage, freshness and duplicates by area.
create or replace view public.admin_quality_by_area with (security_barrier = true) as
  with p as (
    select area_id, listing_status, status, last_verified, last_seen, hours, phone, website, price_band, category
      from public.places
  )
  select a.id as area_id, a.name as area_name, a.city_id,
         count(p.*) filter (where p.listing_status = 'live')                                         as live_places,
         count(p.*) filter (where p.listing_status = 'hidden')                                       as hidden_places,
         count(p.*) filter (where p.listing_status = 'live' and p.hours is not null)                 as with_hours,
         count(p.*) filter (where p.listing_status = 'live' and (p.phone is not null or p.website is not null)) as with_contact,
         count(p.*) filter (where p.listing_status = 'live' and p.price_band is not null)            as with_price,
         count(p.*) filter (where p.listing_status = 'live' and p.last_verified > now() - interval '90 days') as checked_90d,
         count(p.*) filter (where p.listing_status = 'live' and p.last_seen < now() - interval '60 days')     as stale_60d,
         count(p.*) filter (where p.listing_status = 'live' and p.status = 'unverified')             as status_unverified,
         count(distinct p.category) filter (where p.listing_status = 'live')                         as categories_covered,
         (select count(*) from public.field_reports fr join public.places pp on pp.id = fr.target_id
           where fr.target_table = 'places' and pp.area_id = a.id and fr.created_at > now() - interval '30 days') as reports_30d,
         (select count(*) from public.verification_queue q join public.candidates c on c.id = q.candidate_id
            join public.places pp on pp.id = c.match_id
           where q.state <> 'decided' and c.kind = 'place' and pp.area_id = a.id)                    as possible_duplicates,
         (select count(*) from public.events e join public.places pp on pp.id = e.place_id
           where pp.area_id = a.id and e.listing_status = 'live' and e.starts_at between now() and now() + interval '3 days'
             and e.last_checked < now() - interval '48 hours')                                       as events_not_rechecked
    from public.areas a
    left join p on p.area_id = a.id
   where private.is_staff(array['curator', 'ops', 'founder']) and true /* active account and second factor: checked inside private.is_staff */
   group by a.id, a.name, a.city_id;

-- X10: spend per day and service, from the agent and discovery run logs.
create or replace view public.admin_spend_daily with (security_barrier = true) as
  select (r.started_at at time zone 'Africa/Nairobi')::date as day, 'agent:' || r.agent as service,
         count(*) as runs, sum(r.cost_micro_usd)::bigint as cost_micro_usd,
         count(*) filter (where r.outcome in ('failed', 'error', 'refused')) as failed
    from public.agent_runs r
   where private.is_staff(array['ops', 'founder']) and true /* active account and second factor: checked inside private.is_staff */ and r.started_at > now() - interval '35 days'
   group by 1, 2
  union all
  select (d.started_at at time zone 'Africa/Nairobi')::date, 'discovery:' || s.key, count(*), sum(d.cost_micro_usd)::bigint,
         count(*) filter (where d.errors > 0)
    from public.discovery_runs d join public.sources s on s.id = d.source_id
   where private.is_staff(array['ops', 'founder']) and true /* active account and second factor: checked inside private.is_staff */ and d.started_at > now() - interval '35 days'
   group by 1, 2;

-- X11 and X1: what people found when they checked each source (the last 30 days), which trains its
-- reliability, and the spot-check error rate over 7 days that drives the source breaker.
create or replace view public.admin_source_stats with (security_barrier = true) as
  select s.id as source_id,
         count(q.*) filter (where q.state = 'decided' and q.decided_at > now() - interval '30 days')               as decided_30d,
         count(q.*) filter (where q.decision in ('publish', 'merge') and q.decided_at > now() - interval '30 days') as approved_30d,
         count(q.*) filter (where q.decision in ('edit_publish', 'reject') and q.decided_at > now() - interval '30 days') as corrected_30d,
         count(q.*) filter (where q.state <> 'decided')                                                           as open_items,
         count(q.*)                                                                                                as checked_ever,
         (select count(*) from public.spot_checks sc where sc.source_id = s.id and sc.correct is not null
             and sc.sampled_at > now() - interval '7 days')                                                        as spot_samples_7d,
         (select count(*) from public.spot_checks sc where sc.source_id = s.id and sc.correct = false
             and sc.sampled_at > now() - interval '7 days')                                                        as spot_wrong_7d
    from public.sources s
    left join public.candidates c on c.source_id = s.id
    left join public.verification_queue q on q.candidate_id = c.id
   where private.is_staff(array['curator', 'ops', 'founder']) and true /* active account and second factor: checked inside private.is_staff */
   group by s.id;

-- X1: the queue with everything a curator needs on one row, sorted by urgency in the console.
-- Events starting within 48 hours are urgent; `starts_at` is read from the candidate's fields.
create or replace view public.admin_queue with (security_barrier = true) as
  select q.id, q.candidate_id, q.reason_codes, q.urgent, q.due_by, q.assigned_to, q.state, q.decision, q.decided_by,
         q.decided_at, q.edit_diff, q.created_at, q.updated_at as taken_at,
         c.kind, c.fields, c.evidence, c.confidence, c.confidence_parts, c.match_id, c.match_score, c.fetched_at,
         -- As text: a writer's malformed date must not break the whole queue. The console parses it.
         c.fields ->> 'starts_at' as starts_at,
         c.fields ->> 'category' as category,
         s.id as source_id, s.key as source_key, s.name as source_name, s.type as source_type,
         s.url_or_handle as source_url, s.risk_tier as source_risk_tier, s.reliability as source_reliability,
         s.human_only as source_human_only, s.paused or s.opted_out as source_stopped
    from public.verification_queue q
    left join public.candidates c on c.id = q.candidate_id
    left join public.sources s on s.id = c.source_id
   where private.is_staff(array['curator', 'ops', 'founder']) and true /* active account and second factor: checked inside private.is_staff */;

grant select on public.admin_quality_by_area, public.admin_spend_daily, public.admin_source_stats, public.admin_queue
  to authenticated;

-- Rights: the actions are for the service key only (the API's admin module).
revoke execute on function
  private.admin_begin(uuid, text[]), private.admin_log(text, text, text, text, jsonb), private.admin_need_reason(text),
  private.admin_point(jsonb), private.admin_place_keys(), private.admin_takedown_hold(text, uuid), private.admin_keep_removed(),
  private.admin_keep_removed_children(), private.admin_merge_family(text, uuid),
  private.admin_remove_listing(text, uuid, text), private.admin_add_optout(text, text, uuid), private.admin_event_keys(), private.admin_check_keys(jsonb, text[]),
  private.admin_write_place_values(uuid, jsonb), private.admin_publish_candidate(public.candidates, jsonb, uuid),
  private.admin_merge_candidate(public.candidates, uuid),
  private.admin_queue_take(uuid, uuid), private.admin_queue_release(uuid, uuid),
  private.admin_queue_decide(uuid, uuid, text, jsonb, uuid, text), private.admin_spot_check(uuid, uuid, boolean, text),
  private.admin_place_edit(uuid, uuid, jsonb, text), private.admin_listing_status(uuid, text, uuid, text, text),
  private.admin_record_merge(uuid, text, uuid, uuid, text), private.admin_merge_undo(uuid, uuid, text),
  private.admin_event_edit(uuid, uuid, jsonb, text), private.admin_series_save(uuid, uuid, jsonb),
  private.admin_claim_decide(uuid, uuid, text, uuid, text), private.admin_report_decide(uuid, uuid, text, text),
  private.admin_report_appeal(uuid, uuid, text, text), private.admin_takedown_targets(uuid, uuid, jsonb),
  private.admin_takedown_act(uuid, uuid, text, text, text, text), private.admin_takedown_reply_sent(uuid, uuid),
  private.admin_pause_set(uuid, text, text, text, timestamptz), private.admin_pause_lift(uuid, uuid, text),
  private.admin_booking_resolve(uuid, uuid, text, integer, timestamptz, text),
  private.admin_budget_cap(uuid, date, text, bigint, text), private.admin_source_update(uuid, uuid, jsonb, text),
  private.admin_source_purge(uuid, uuid, uuid, text), private.admin_optout_add(uuid, text, text, uuid, text),
  private.admin_switch_set(uuid, text, text, boolean, text), private.admin_staff_set(uuid, uuid, text, boolean)
  from public, anon, authenticated, service_role;

grant execute on function
  private.admin_queue_take(uuid, uuid), private.admin_queue_release(uuid, uuid),
  private.admin_queue_decide(uuid, uuid, text, jsonb, uuid, text), private.admin_spot_check(uuid, uuid, boolean, text),
  private.admin_place_edit(uuid, uuid, jsonb, text), private.admin_listing_status(uuid, text, uuid, text, text),
  private.admin_record_merge(uuid, text, uuid, uuid, text), private.admin_merge_undo(uuid, uuid, text),
  private.admin_event_edit(uuid, uuid, jsonb, text), private.admin_series_save(uuid, uuid, jsonb),
  private.admin_claim_decide(uuid, uuid, text, uuid, text), private.admin_report_decide(uuid, uuid, text, text),
  private.admin_report_appeal(uuid, uuid, text, text), private.admin_takedown_targets(uuid, uuid, jsonb),
  private.admin_takedown_act(uuid, uuid, text, text, text, text), private.admin_takedown_reply_sent(uuid, uuid),
  private.admin_pause_set(uuid, text, text, text, timestamptz), private.admin_pause_lift(uuid, uuid, text),
  private.admin_booking_resolve(uuid, uuid, text, integer, timestamptz, text),
  private.admin_budget_cap(uuid, date, text, bigint, text), private.admin_source_update(uuid, uuid, jsonb, text),
  private.admin_source_purge(uuid, uuid, uuid, text), private.admin_optout_add(uuid, text, text, uuid, text),
  private.admin_switch_set(uuid, text, text, boolean, text), private.admin_staff_set(uuid, uuid, text, boolean)
  to service_role;
