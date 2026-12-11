-- ps209 (plan/20 7.2): the admin console's doors for the founder's own data.
-- * own.takedown: take one place, event or trend off one own source within 24 hours. Same roles as
--   the other takedown actions (curator, ops, founder). No new power: switching a source on stays
--   founder-only through source.update and the S4 trigger.
-- * switch.set learns the own review-text switch (C2). Founder only, as for the vendor switches,
--   with a reason of 10 characters or more (the same bar as source_decisions).

create or replace function private.admin_own_takedown(p_actor uuid, p_source uuid, p_kind text, p_item uuid,
                                                      p_request uuid default null, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  report jsonb;
begin
  if not exists (select 1 from public.sources where id = p_source and type = 'own') then
    raise exception 'own source not found' using errcode = 'P0002';
  end if;
  report := private.own_item_takedown(p_source, p_kind, p_item, p_request);
  perform private.admin_log('own.takedown', 'sources', p_source::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('kind', p_kind, 'item', p_item, 'request_id', p_request,
                                         'reason', reason, 'report', report)));
  return report;
end $$;

create or replace function private.admin_switch_set(p_actor uuid, p_scope text, p_key text, p_on boolean, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['founder']);
  reason text := private.admin_need_reason(p_reason);
  was jsonb;
begin
  if p_key not in ('vendor_review_text', 'vendor_sources', 'own_review_text') then
    raise exception 'only the vendor and own review-text switches can be set here' using errcode = '22023';
  end if;
  if p_key = 'own_review_text' and char_length(btrim(reason)) < 10 then
    raise exception 'the own review-text switch needs a reason of 10 characters or more' using errcode = '22023';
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

revoke execute on function private.admin_own_takedown(uuid, uuid, text, uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function private.admin_own_takedown(uuid, uuid, text, uuid, uuid, text) to service_role;
