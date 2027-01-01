-- pxread1: saving a correction on an event's page leaves "last checked" as it is.
--
-- Until now the save set it to now(), also for the facts that the person did not touch and that nobody read at that moment.
-- Now the event keeps the time when its facts were read. Who corrected what, and when, is in the audit log, as before.
--
-- One line goes: `last_checked = now()`. All else is the body of today, from pwfix_history_01. If that file or b21_01 is
-- run again, run this one again after it. `create or replace` keeps the owner and the rights. Safe to run twice. No row
-- that exists is changed.

create or replace function private.admin_event_edit(p_actor uuid, p_event uuid, p_changes jsonb, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  e public.events;
  m jsonb;
  k text;
  c jsonb := p_changes;                                                                       -- pwfix-history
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
  -- pwfix-history: a moved start takes the end with it, so the event lasts as long as before.
  if c ? 'starts_at' and not c ? 'ends_at' and e.ends_at is not null then
    c := c || jsonb_build_object('ends_at',
      e.ends_at + make_interval(secs => extract(epoch from (c ->> 'starts_at')::timestamptz - e.starts_at)));
  end if;
  -- Only when a time is being changed, so other words on an event already saved wrong can still be corrected.
  if (c ? 'starts_at' or c ? 'ends_at')
     and coalesce((c ->> 'ends_at')::timestamptz, case when not c ? 'ends_at' then e.ends_at end)
         < coalesce((c ->> 'starts_at')::timestamptz, e.starts_at) then
    raise exception 'the end is before the start; give the right end too' using errcode = '22023';
  end if;
  m := to_jsonb(e) - 'venue_location' - 'embedding' - 'search_text' - 'ticket_url_normalised' || (c - 'lat' - 'lng');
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
    label = m ->> 'label', series_id = (m ->> 'series_id')::uuid, city_id = (m ->> 'city_id')::uuid
  where id = p_event;
  perform private.admin_log('event.edit', 'events', p_event::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('changes', c, 'status_before', e.status, 'reason', p_reason)));
  return jsonb_build_object('id', p_event);
end $$;
