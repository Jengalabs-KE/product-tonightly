-- pxread1: "last checked" of an event is the time when the facts it shows were read, also after a click in the console.
--
-- Until now both clicks below set it to now(), though nobody looked at a page at that moment:
--   Publishing a find: the new event gets the time when the find was read (`candidates.fetched_at`).
--   Joining a find to an event we have: the event keeps its own facts, so it keeps its own time. The find's read is on
--   its sighting (`event_sources`) and in "last seen", as before.
--
-- Two lines change, one in each function. All else is the body of today: publish from pdven_hours_publish, join from
-- b21_01. `create or replace` keeps the owner and the rights. Safe to run twice. No row that exists is changed.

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

  if p_cand.kind = 'venue_change' and f ->> 'type' = 'venue_site_hours' then
    -- Fewer days of hours from a venue's own page, approved by a person.
    if p_edits is not null and p_edits <> '{}'::jsonb then
      raise exception 'the hours of a venue site review are published as they are, or rejected' using errcode = '22023';
    end if;
    if f ->> 'place_id' is null or jsonb_typeof(f -> 'new_hours') is distinct from 'object'
       or f -> 'new_hours' = '{}'::jsonb then
      raise exception 'a venue site hours review needs place_id and new_hours' using errcode = '22023';
    end if;
    if not exists (select 1 from public.places where id = (f ->> 'place_id')::uuid) then
      raise exception 'the place was not found' using errcode = 'P0002';
    end if;
    insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, confidence, is_current)
    values ((f ->> 'place_id')::uuid, 'hours', f -> 'new_hours', src.id, src.licence_class,
            p_cand.fetched_at, coalesce(p_cand.confidence, 0.7), false);
    perform private.recompute_place_fields((f ->> 'place_id')::uuid, '{}', false);
    return jsonb_build_object('table', 'places', 'id', (f ->> 'place_id')::uuid);

  elsif p_cand.kind = 'place' then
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
            p_cand.confidence, 'live', p_cand.fetched_at, p_cand.fetched_at, p_cand.fetched_at)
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

-- The last line of the event part changes: no `last_checked = now()`.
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
    update public.events set last_seen = greatest(last_seen, p_cand.fetched_at) where id = p_into;
    return jsonb_build_object('table', 'events', 'id', p_into);
  else
    raise exception 'only places and events can be merged' using errcode = '22023';
  end if;
end $$;

-- The same rights as today: only the console's own functions call these two.
revoke execute on function private.admin_publish_candidate(public.candidates, jsonb, uuid)
  from public, anon, authenticated, service_role;
revoke execute on function private.admin_merge_candidate(public.candidates, uuid)
  from public, anon, authenticated, service_role;
