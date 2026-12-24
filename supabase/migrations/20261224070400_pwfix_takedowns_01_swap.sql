-- pwfix-takedowns: a wrong listing can be swapped while the request stays open, a removal needs a reason, and
-- what staff may read of a request is written out column by column. Safe to run again.
-- admin_takedown_targets was last defined in pt41_01 and admin_takedown_act in ps2013_01; both are replaced here.

-- 1. One listing at a time ----------------------------------------------------------------------------
-- Hides one listing for a request. Answers what it was before, or null when it was not showing.
create or replace function private.takedown_hide_one(p_item jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_table constant text := p_item ->> 'table';
  v_id constant uuid := (p_item ->> 'id')::uuid;
  was text;
begin
  if v_table = 'plan_album_photos' then
    update public.plan_album_photos set held_at = now()
     where id = v_id and removed_at is null and held_at is null returning 'live' into was;
  elsif v_table = 'activities' then
    update public.activities set listing_status = 'hidden', review_reason = 'takedown'
     where id = v_id and (listing_status = 'live' or (listing_status = 'hidden' and review_reason = 'source_paused')) returning 'live' into was;
  elsif v_table in ('places', 'events') then
    execute format('select listing_status from public.%I where id = $1 and listing_status in (''live'', ''candidate'') for update', v_table) into was using v_id;
    if was is not null then
      execute format('update public.%I set listing_status = ''hidden'' where id = $1', v_table) using v_id;
    end if;
  end if;
  return was;
end $$;

-- Shows one listing again as it was, unless another open request still covers it or it was merged away.
create or replace function private.takedown_show_one(p_item jsonb, p_was text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_table constant text := p_item ->> 'table';
  v_id constant uuid := (p_item ->> 'id')::uuid;
  why text;
  hit uuid;
begin
  if v_table not in ('places', 'events', 'activities', 'plan_album_photos')
     or private.admin_takedown_hold(v_table, v_id) is not distinct from 'open'
     or (v_table in ('places', 'events') and exists (select 1 from public.merges mg where mg.merged_id = v_id and mg.undone_at is null)) then
    return false;
  end if;
  if v_table = 'plan_album_photos' then
    update public.plan_album_photos set held_at = null
     where id = v_id and removed_at is null and held_at is not null returning id into hit;
  elsif v_table = 'activities' then
    -- Shown only if its title, kind, area and point are still held by a readable source. If not, it stays
    -- hidden under that reason (a person, or the unpause of the source, decides).
    why := private.activity_unreadable_facts(v_id);
    if why is not null then
      update public.activities set review_reason = why where id = v_id and listing_status = 'hidden' and review_reason = 'takedown';
    else
      update public.activities set listing_status = 'live', review_reason = null
       where id = v_id and listing_status = 'hidden' and review_reason = 'takedown' returning id into hit;
    end if;
  else
    execute format('update public.%I set listing_status = $2 where id = $1 and listing_status = ''hidden'' returning id', v_table)
      into hit using v_id, case when p_was = 'candidate' then 'candidate' else 'live' end;
  end if;
  return hit is not null;
end $$;

-- What this request has hidden and not shown again, from its own log.
create or replace function private.takedown_hid_now(p_request uuid) returns table (item jsonb, was text)
language sql stable security definer set search_path = '' as $$
  with log as (
    select a.seq, a.detail from public.audit_log a
     where a.action in ('admin.takedown.hide', 'admin.takedown.targets') and a.target_table = 'takedown_requests' and a.target_id = p_request::text
  ), steps as (
    select l.seq, x as item, true as hid, coalesce(l.detail -> 'were_candidates', '[]') @> jsonb_build_array(x) as candidate
      from log l, jsonb_array_elements(coalesce(l.detail -> 'hid', '[]')) x
    union all
    select l.seq, x, false, false from log l, jsonb_array_elements(coalesce(l.detail -> 'shown_again', '[]')) x
  ), latest as (
    select distinct on (s.item) s.item, s.hid, s.candidate from steps s order by s.item, s.seq desc
  )
  select l.item, case when l.candidate then 'candidate' else 'live' end from latest l where l.hid
$$;

create or replace function private.takedown_item_removed(p_item jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select case p_item ->> 'table'
    when 'places' then exists (select 1 from public.places where id = (p_item ->> 'id')::uuid and listing_status = 'removed')
    when 'events' then exists (select 1 from public.events where id = (p_item ->> 'id')::uuid and listing_status = 'removed')
    when 'activities' then exists (select 1 from public.activities where id = (p_item ->> 'id')::uuid and listing_status = 'removed')
    when 'plan_album_photos' then exists (select 1 from public.plan_album_photos where id = (p_item ->> 'id')::uuid and removed_at is not null)
    else false end
$$;

-- 2. The listings a request covers ----------------------------------------------------------------------
create or replace function private.admin_takedown_targets(p_actor uuid, p_request uuid, p_targets jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  t public.takedown_requests;
  item jsonb;
  clean jsonb := '[]'::jsonb;
  hid jsonb := '[]'::jsonb;
  was text;
  candidates jsonb := '[]'::jsonb;
  dropped jsonb := '[]'::jsonb;
  shown jsonb := '[]'::jsonb;
  still jsonb := '[]'::jsonb;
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
    if jsonb_typeof(item) <> 'object' or item ->> 'table' is null or item ->> 'table' not in ('places', 'events', 'activities', 'plan_album_photos')
       or (item ->> 'id') !~ '^[0-9a-fA-F-]{36}$' then
      raise exception 'each target is a link or {table: places|events|activities|plan_album_photos, id}' using errcode = '22023';
    end if;
    if (item ->> 'table' = 'places' and not exists (select 1 from public.places where id = (item ->> 'id')::uuid))
       or (item ->> 'table' = 'events' and not exists (select 1 from public.events where id = (item ->> 'id')::uuid))
       or (item ->> 'table' = 'activities' and not exists (select 1 from public.activities where id = (item ->> 'id')::uuid))
       or (item ->> 'table' = 'plan_album_photos' and not exists (select 1 from public.plan_album_photos where id = (item ->> 'id')::uuid and removed_at is null)) then
      raise exception 'target % was not found', item ->> 'id' using errcode = 'P0002';
    end if;
    clean := clean || jsonb_build_array(jsonb_build_object('table', item ->> 'table', 'id', lower(item ->> 'id')));
    -- The same venue or event under every record it is merged with is covered too (things to do are not merged).
    if item ->> 'table' not in ('activities', 'plan_album_photos') then
      clean := clean || coalesce((
        select jsonb_agg(jsonb_build_object('table', item ->> 'table', 'id', f::text))
          from unnest(private.admin_merge_family(rtrim(item ->> 'table', 's'), (item ->> 'id')::uuid)) f
         where not clean @> jsonb_build_array(jsonb_build_object('table', item ->> 'table', 'id', f::text))), '[]'::jsonb);
    end if;
  end loop;
  if t.hidden_at is not null then
    select coalesce(jsonb_agg(o), '[]'::jsonb) into dropped from jsonb_array_elements(t.targets) o
     where jsonb_typeof(o) = 'object' and not clean @> jsonb_build_array(o);
    if dropped <> '[]'::jsonb then
      -- Taking a hidden listing off shows it again, so the rule for closing a request holds here too.
      if (t.legal_notice or t.channel = 'legal' or t.scope in ('source', 'all_from_domain') or t.state = 'escalated') and v_role <> 'founder' then
        raise exception 'only the founder can take a hidden listing off a legal notice, a platform or whole-source request, or an escalated request'
          using errcode = '42501';
      end if;
      if exists (select 1 from jsonb_array_elements(dropped) o where private.takedown_item_removed(o)) then
        raise exception 'a removed listing stays on the request' using errcode = '55000';
      end if;
    end if;
    -- Listings added now are hidden at once, like the first ones.
    for item in select * from jsonb_array_elements(clean) loop
      continue when jsonb_typeof(item) <> 'object' or t.targets @> jsonb_build_array(item);
      was := private.takedown_hide_one(item);
      if was is not null then
        hid := hid || jsonb_build_array(item);
        if was = 'candidate' then
          candidates := candidates || jsonb_build_array(item);
        end if;
      end if;
    end loop;
  end if;
  update public.takedown_requests set targets = clean where id = p_request;
  -- After the request has let them go: a listing it hid is shown again; one that was hidden before, or that
  -- another open request covers, stays hidden.
  if dropped <> '[]'::jsonb then
    for item, was in select h.item, h.was from private.takedown_hid_now(p_request) h where dropped @> jsonb_build_array(h.item) loop
      if private.takedown_show_one(item, was) then
        shown := shown || jsonb_build_array(item);
      end if;
    end loop;
    select coalesce(jsonb_agg(o), '[]'::jsonb) into still from jsonb_array_elements(dropped) o where not shown @> jsonb_build_array(o);
  end if;
  perform private.admin_log('takedown.targets', 'takedown_requests', p_request::text, v_role,
                            jsonb_build_object('targets', clean, 'before', t.targets, 'hid', hid)
                            || case when candidates <> '[]'::jsonb then jsonb_build_object('were_candidates', candidates) else '{}'::jsonb end
                            || case when dropped <> '[]'::jsonb then jsonb_build_object('shown_again', shown, 'still_hidden', still) else '{}'::jsonb end);
  return jsonb_build_object('id', p_request, 'targets', clean, 'shown_again', jsonb_array_length(shown), 'still_hidden', jsonb_array_length(still));
end $$;

-- 3. Acting on a request --------------------------------------------------------------------------------
-- As before, with a reason for remove too.
create or replace function private.admin_takedown_act(p_actor uuid, p_request uuid, p_action text, p_reason text default null,
                                                      p_optout_pattern text default null, p_optout_scope text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  t public.takedown_requests;
  item jsonb;
  new_state text;
  n integer := 0;
  was text;
  candidates jsonb := '[]'::jsonb;
  hid jsonb := '[]'::jsonb;
  shown jsonb := '[]'::jsonb;
  reason text;
  founders_call boolean;
  dom text;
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
  if p_action in ('remove', 'reject', 'escalate') then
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
      was := private.takedown_hide_one(item);
      if was is not null then
        hid := hid || jsonb_build_array(item);
        n := n + 1;
        if was = 'candidate' then
          candidates := candidates || jsonb_build_array(item);
        end if;
      end if;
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
    for item, was in select h.item, h.was from private.takedown_hid_now(p_request) h where t.targets @> jsonb_build_array(h.item) loop
      if private.takedown_show_one(item, was) then
        shown := shown || jsonb_build_array(item);
        n := n + 1;
      end if;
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
                                         'were_candidates', case when jsonb_array_length(candidates) > 0 then candidates end,
                                         'shown_again', case when jsonb_array_length(shown) > 0 then shown end,
                                         'optout', p_optout_pattern, 'legal_notice', t.legal_notice,
                                         'items_left', case when p_action = 'remove' and items_left then true end,
                                         'hours_since_received', round(extract(epoch from now() - t.received_at) / 3600.0, 2))));
  return jsonb_build_object('id', p_request, 'state', new_state, 'listings_changed', n)
         || case when p_action = 'remove' and items_left then jsonb_build_object('items_left', true) else '{}'::jsonb end;
end $$;

-- 4. Reading a request --------------------------------------------------------------------------------
-- The columns the console uses, one by one. A column added later is not readable until it is named here.
revoke select on public.takedown_requests from authenticated;
grant select (id, channel, requester_verified, scope, targets, legal_notice, received_at, due_at, hidden_at, state, decided_by,
  decision_reason, reply_sent, created_at, updated_at, subject, link, request_type, relation, details, contact_type, consent_version)
  on public.takedown_requests to authenticated;
-- The waitlist is read by ops and the founder only (waitlist_staff_read), so requests about it are theirs too.
drop policy if exists takedown_requests_staff on public.takedown_requests;
create policy takedown_requests_staff on public.takedown_requests for select to authenticated using (
  private.is_staff(array['ops', 'founder'])
  or (request_type is distinct from 'remove_my_data' and private.is_staff(array['curator'])));

-- 5. Rights ---------------------------------------------------------------------------------------------
revoke execute on function private.takedown_hide_one(jsonb), private.takedown_show_one(jsonb, text), private.takedown_hid_now(uuid),
  private.takedown_item_removed(jsonb) from public, anon, authenticated, service_role;
revoke execute on function private.admin_takedown_targets(uuid, uuid, jsonb), private.admin_takedown_act(uuid, uuid, text, text, text, text)
  from public, anon, authenticated;
grant execute on function private.admin_takedown_targets(uuid, uuid, jsonb), private.admin_takedown_act(uuid, uuid, text, text, text, text)
  to service_role;
