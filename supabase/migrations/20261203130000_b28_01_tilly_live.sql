-- B28 Tilly go-live: per-user meters and company breakers on usage_counters and budget_days
-- (plan/03 section 7), the source row for live finds, and the private voice-notes bucket.
--
-- The API calls these with the service key only. Every check-and-count is one statement or one
-- locked row set, so two Asks at the same moment cannot both slip under a cap or a breaker.
-- Money is in micro-dollars (1 USD = 1,000,000).

-- 1. Meters: level-3 Asks and voice seconds join the B08 list ------------------------------------
alter table public.usage_counters drop constraint if exists usage_counters_meter_check;
alter table public.usage_counters add constraint usage_counters_meter_check
  check (meter in ('asks', 'live_asks', 'deep_asks', 'large_turns', 'pages', 'voice_seconds'));
create index if not exists usage_counters_user_day_b28_idx on public.usage_counters (user_id, day);

-- 2. Breakers: ops can trip a service by hand ("trip it now"); spend alone cannot untrip it -------
alter table public.budget_days add column if not exists forced_trip boolean not null default false;

-- Counts p_n uses of a meter today if that keeps it at or under p_cap. False, and nothing counted, otherwise.
create or replace function private.b28_usage_take(p_user uuid, p_day date, p_meter text, p_cap integer, p_n integer default 1)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v integer;
begin
  if p_n is null or p_n < 0 or p_cap is null or p_cap < 0 then
    raise exception 'b28_usage_take: bad input' using errcode = '22023';
  end if;
  if p_n > p_cap then
    return false;
  end if;
  insert into public.usage_counters as u (user_id, day, meter, count)
  values (p_user, p_day, p_meter, p_n)
  on conflict (user_id, day, meter) do update
    set count = u.count + excluded.count, updated_at = now()
    where u.count + excluded.count <= p_cap
  returning u.count into v;
  return v is not null;
end;
$$;

-- Adds spend to today's row of a meter (the row is made if needed, with count 0).
create or replace function private.b28_usage_spend(p_user uuid, p_day date, p_meter text, p_micro bigint)
returns void
language sql
set search_path = ''
as $$
  insert into public.usage_counters as u (user_id, day, meter, count, cost_micro_usd)
  values (p_user, p_day, p_meter, 0, greatest(p_micro, 0))
  on conflict (user_id, day, meter) do update
    set cost_micro_usd = u.cost_micro_usd + excluded.cost_micro_usd, updated_at = now();
$$;

-- The company cap per service per day, in micro-dollars, from app_config (budget.company_day_usd
-- for the current budget.stage; a per-service override in tilly.service_day_usd wins).
create or replace function private.b28_service_cap(p_service text)
returns bigint
language sql
stable
set search_path = ''
as $$
  select (1000000 * coalesce(
    (select (c.value ->> p_service)::numeric from public.app_config c where c.scope = 'global' and c.key = 'tilly.service_day_usd'),
    (select (d.value ->> (select s.value #>> '{}' from public.app_config s where s.scope = 'global' and s.key = 'budget.stage'))::numeric
       from public.app_config d where d.scope = 'global' and d.key = 'budget.company_day_usd'),
    5))::bigint;
$$;

create or replace function private.b28_breaker_state(p_spend bigint, p_cap bigint, p_forced boolean)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_forced or p_spend >= p_cap then 'tripped' when p_spend >= p_cap * 0.7 then 'warn_70' else 'ok' end;
$$;

-- Books every line ({"search": 5000, "tier_s": 4000}) or none. False when any service would pass
-- its cap or is tripped. Rows are locked in service order, so two reservations cannot deadlock.
create or replace function private.b28_budget_reserve(p_day date, p_lines jsonb)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  l record;
  r public.budget_days;
begin
  for l in select key as service, value::bigint as micro from jsonb_each_text(p_lines) order by key loop
    if l.micro < 0 then
      raise exception 'b28_budget_reserve: negative line' using errcode = '22023';
    end if;
    insert into public.budget_days (day, service, cap_micro_usd)
    values (p_day, l.service, private.b28_service_cap(l.service))
    on conflict (day, service) do nothing;
    select * into r from public.budget_days where day = p_day and service = l.service for update;
    if r.forced_trip or r.spend_micro_usd + l.micro > private.b28_service_cap(l.service) then
      return false;
    end if;
  end loop;
  for l in select key as service, value::bigint as micro from jsonb_each_text(p_lines) order by key loop
    -- The state is left alone here: it follows real spend, set by settle (which raises the alerts).
    update public.budget_days b
       set spend_micro_usd = b.spend_micro_usd + l.micro,
           cap_micro_usd = private.b28_service_cap(l.service),
           updated_at = now()
     where b.day = p_day and b.service = l.service;
  end loop;
  return true;
end;
$$;

-- Swaps a reservation for the real spend (spend that had no reservation passes p_reserved = '{}').
-- Returns each touched service with its state before and after, so the API can raise the 70% and
-- 100% alerts exactly once.
create or replace function private.b28_budget_settle(p_day date, p_reserved jsonb, p_actual jsonb)
returns table (service text, spend_micro_usd bigint, cap_micro_usd bigint, before_state text, after_state text)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  s text;
  delta bigint;
  r public.budget_days;
  prev text;
begin
  for s in select k from (select jsonb_object_keys(p_reserved) as k union select jsonb_object_keys(p_actual)) x order by k loop
    delta := coalesce((p_actual ->> s)::bigint, 0) - coalesce((p_reserved ->> s)::bigint, 0);
    insert into public.budget_days (day, service, cap_micro_usd)
    values (p_day, s, private.b28_service_cap(s))
    on conflict (day, service) do nothing;
    select * into r from public.budget_days b where b.day = p_day and b.service = s for update;
    prev := r.breaker_state;
    update public.budget_days b
       set spend_micro_usd = greatest(0, b.spend_micro_usd + delta),
           cap_micro_usd = private.b28_service_cap(s),
           breaker_state = private.b28_breaker_state(greatest(0, b.spend_micro_usd + delta), private.b28_service_cap(s), b.forced_trip),
           updated_at = now()
     where b.day = p_day and b.service = s
     returning b.spend_micro_usd, b.cap_micro_usd, b.breaker_state into r.spend_micro_usd, r.cap_micro_usd, r.breaker_state;
    service := s;
    spend_micro_usd := r.spend_micro_usd;
    cap_micro_usd := r.cap_micro_usd;
    before_state := prev;
    after_state := r.breaker_state;
    return next;
  end loop;
end;
$$;

-- The ops switch: trip (or release) one service for a day, whatever its spend.
create or replace function private.b28_budget_force(p_day date, p_service text, p_tripped boolean)
returns text
language sql
set search_path = ''
as $$
  insert into public.budget_days as b (day, service, cap_micro_usd, forced_trip, breaker_state)
  values (p_day, p_service, private.b28_service_cap(p_service), p_tripped, case when p_tripped then 'tripped' else 'ok' end)
  on conflict (day, service) do update
    set forced_trip = p_tripped,
        breaker_state = private.b28_breaker_state(b.spend_micro_usd, b.cap_micro_usd, p_tripped),
        updated_at = now()
  returning b.breaker_state;
$$;

revoke execute on function private.b28_usage_take(uuid, date, text, integer, integer), private.b28_usage_spend(uuid, date, text, bigint),
  private.b28_service_cap(text), private.b28_breaker_state(bigint, bigint, boolean), private.b28_budget_reserve(date, jsonb),
  private.b28_budget_settle(date, jsonb, jsonb), private.b28_budget_force(date, text, boolean)
  from public, anon, authenticated;
grant execute on function private.b28_usage_take(uuid, date, text, integer, integer), private.b28_usage_spend(uuid, date, text, bigint),
  private.b28_service_cap(text), private.b28_breaker_state(bigint, bigint, boolean), private.b28_budget_reserve(date, jsonb),
  private.b28_budget_settle(date, jsonb, jsonb), private.b28_budget_force(date, text, boolean)
  to service_role;

-- 3. Where live finds come from: Tilly's web reads. A person or the thresholds decide each one --
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability)
values ('tilly_finder', 'site', 'Found by Tilly on the public web', 'tilly_finder', 'public_page', 3, 0.5)
on conflict (key) do nothing;

-- 4. Per-service caps (optional; empty means budget.company_day_usd for the stage, per service) ---
insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'tilly.service_day_usd', '{}', false,
   'B28: per-service daily cap in USD (tier_s, tier_l, stt, search, pages, social). A service missing here uses budget.company_day_usd for budget.stage.')
on conflict (scope, key) do nothing;

-- 5. Voice notes for Asks and Take drafts: private, 60 seconds is well under 2 MB --------------
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('voice-notes', 'voice-notes', false, 2097152,
            array['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/3gpp'])
    on conflict (id) do nothing;
  end if;
end $$;
