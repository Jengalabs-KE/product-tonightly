-- pwfix-history: two faults the console walk found.
--
-- M3. A place's history did not say who hid or removed it, or why. The answer is already in audit_log, which
--     curators cannot read (ops and founder only) and which the Places page did not ask. public.admin_place_trail
--     gives the Places desk (curator, ops, founder) just the decisions that hid, removed or showed again a place:
--     who, when, through which door and the reason typed. It outlives a removal, which deletes places_history.
-- M4. Moving an event's start left the old end, so a moved event read as finished. admin_event_edit is copied
--     whole from b21_01; only the lines on `c` (the changes with the end moved) and the end check are new.
--     If b21_01 is run again, run this file again after it.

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
    label = m ->> 'label', series_id = (m ->> 'series_id')::uuid, city_id = (m ->> 'city_id')::uuid,
    last_checked = now()
  where id = p_event;
  perform private.admin_log('event.edit', 'events', p_event::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('changes', c, 'status_before', e.status, 'reason', p_reason)));
  return jsonb_build_object('id', p_event);
end $$;

create or replace view public.admin_place_trail with (security_barrier = true) as
  select d.seq, d.place_id, d.at, d.actor, d.what, d.reason, d.via
    from (
      -- The listing switch on the place or event page.
      select a.seq, a.target_id::uuid as place_id, a.created_at as at, a.actor, a.detail ->> 'to' as what,
             a.detail ->> 'reason' as reason, 'status' as via
        from public.audit_log a
       where a.action = 'admin.listing.status' and a.target_table = 'places'
      union all
      -- A report decided on Moderation.
      select a.seq, (a.detail ->> 'target_id')::uuid, a.created_at, a.actor,
             case a.detail ->> 'action' when 'hide' then 'hidden' else 'live' end, a.detail ->> 'reason', 'report'
        from public.audit_log a
       where a.action = 'admin.report.decide' and a.detail ->> 'target_table' = 'places'
         and a.detail ->> 'action' in ('hide', 'restore')
      union all
      -- A hide overturned on appeal.
      select a.seq, r.target_id, a.created_at, a.actor, 'live', a.detail ->> 'reason', 'appeal'
        from public.audit_log a join public.reports r on r.id::text = a.target_id
       where a.action = 'admin.report.appeal' and a.detail ->> 'outcome' = 'overturned'
         and r.target_table = 'places' and r.decision = 'hide'
      union all
      -- A takedown request: what it hid, and what it showed again.
      select a.seq, (x.item ->> 'id')::uuid, a.created_at, a.actor, x.what, a.detail ->> 'reason', 'takedown'
        from public.audit_log a
       cross join lateral (
         select item, 'hidden' as what from jsonb_array_elements(coalesce(a.detail -> 'hid', '[]')) item
         union all
         select item, 'live' from jsonb_array_elements(coalesce(a.detail -> 'shown_again', '[]')) item) x
       where a.target_table = 'takedown_requests' and a.action like 'admin.takedown.%' and x.item ->> 'table' = 'places'
      union all
      -- A takedown's "remove" names no listings in the log: they are the request's targets.
      select a.seq, (x.item ->> 'id')::uuid, a.created_at, a.actor, 'removed', a.detail ->> 'reason', 'takedown'
        from public.audit_log a
        join public.takedown_requests t on t.id::text = a.target_id
       cross join lateral jsonb_array_elements(t.targets) x(item)
       where a.action = 'admin.takedown.remove' and a.target_table = 'takedown_requests' and x.item ->> 'table' = 'places'
      union all
      -- Merged into another place (hidden), and split again.
      select a.seq, (a.detail ->> 'merged_id')::uuid, a.created_at, a.actor,
             case when a.action = 'admin.merge.create' then 'hidden'
                  when a.detail ->> 'restored_status' like 'kept hidden%' then 'hidden'
                  else a.detail ->> 'restored_status' end,
             a.detail ->> 'reason', case when a.action = 'admin.merge.create' then 'merge' else 'split' end
        from public.audit_log a
       where a.action in ('admin.merge.create', 'admin.merge.undo') and a.detail ->> 'kind' = 'place'
    ) d
   where private.is_staff(array['curator', 'ops', 'founder']) and true /* active account and second factor: checked inside private.is_staff */;

revoke all on public.admin_place_trail from public, anon, authenticated;
grant select on public.admin_place_trail to authenticated;
comment on view public.admin_place_trail is
  'Who hid, removed or showed again a place, when and why, from audit_log. Curator, ops and founder only.';
