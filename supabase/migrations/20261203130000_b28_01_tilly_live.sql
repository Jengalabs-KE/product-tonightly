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

-- 2. Breakers -----------------------------------------------------------------------------------
-- Settled spend (spend_micro_usd) and open reservations (reserved_micro_usd) are kept apart: the
-- state and the alerts follow settled spend only, so in-flight requests cannot make an alert flap.
-- Each alert is sent once a day (alert_70_at, alert_100_at). Ops can trip a service by hand.
alter table public.budget_days
  add column if not exists forced_trip boolean not null default false,
  add column if not exists reserved_micro_usd bigint not null default 0 check (reserved_micro_usd >= 0),
  add column if not exists alert_70_at timestamptz,
  add column if not exists alert_100_at timestamptz;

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

-- Adds spend to a day's row of a meter (the row is made if needed, with count 0).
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

-- The monthly cap, made hard: books p_micro on the person's month if the month (settled spend and
-- open holds, which sit in the same rows) stays at or under p_cap. One person's holds are taken one
-- at a time (an advisory lock on their id), so parallel Asks cannot all pass.
create or replace function private.b28_month_reserve(p_user uuid, p_day date, p_meter text, p_micro bigint, p_cap bigint)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  spent bigint;
begin
  if p_micro is null or p_micro < 0 or p_cap is null then
    raise exception 'b28_month_reserve: bad input' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('b28_month:' || p_user::text, 0));
  select coalesce(sum(cost_micro_usd), 0) into spent from public.usage_counters
   where user_id = p_user and day >= date_trunc('month', p_day)::date and day < (date_trunc('month', p_day) + interval '1 month')::date;
  if spent + p_micro > p_cap then
    return false;
  end if;
  perform private.b28_usage_spend(p_user, p_day, p_meter, p_micro);
  return true;
end;
$$;

-- Swaps a hold for the real cost, on the hold's own day.
create or replace function private.b28_month_settle(p_user uuid, p_day date, p_meter text, p_reserved bigint, p_actual bigint)
returns void
language sql
set search_path = ''
as $$
  update public.usage_counters
     set cost_micro_usd = greatest(0, cost_micro_usd - greatest(p_reserved, 0) + greatest(p_actual, 0)), updated_at = now()
   where user_id = p_user and day = p_day and meter = p_meter;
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

-- Books every line ({"search": 5000, "tier_s": 4000}) or none. ok is false when any service is
-- tripped, or its settled spend plus open reservations plus this line would pass its cap. When
-- settled spend plus this line alone would pass the cap, the service trips for the day, and
-- `alerts` names it if this is the first time (the 100% alert is sent once). Rows are locked in
-- service order, so two reservations cannot deadlock.
create or replace function private.b28_budget_reserve(p_day date, p_lines jsonb)
returns table (ok boolean, alerts text[])
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  l record;
  r public.budget_days;
  cap bigint;
  refused boolean := false;
  newly text[] := '{}';
begin
  for l in select key as service, value::bigint as micro from jsonb_each_text(p_lines) order by key loop
    if l.micro < 0 then
      raise exception 'b28_budget_reserve: negative line' using errcode = '22023';
    end if;
    cap := private.b28_service_cap(l.service);
    insert into public.budget_days (day, service, cap_micro_usd) values (p_day, l.service, cap)
    on conflict (day, service) do nothing;
    select * into r from public.budget_days b where b.day = p_day and b.service = l.service for update;
    if r.forced_trip or r.breaker_state = 'tripped' then
      refused := true;
    elsif r.spend_micro_usd + l.micro > cap then
      -- Real spend leaves no room for even this step: trip for the day.
      update public.budget_days b set breaker_state = 'tripped', cap_micro_usd = cap,
             alert_100_at = coalesce(b.alert_100_at, now()), updated_at = now()
       where b.day = p_day and b.service = l.service;
      if r.alert_100_at is null then
        newly := newly || l.service;
      end if;
      refused := true;
    elsif r.spend_micro_usd + r.reserved_micro_usd + l.micro > cap then
      refused := true;
    end if;
  end loop;
  if not refused then
    for l in select key as service, value::bigint as micro from jsonb_each_text(p_lines) order by key loop
      update public.budget_days b
         set reserved_micro_usd = b.reserved_micro_usd + l.micro, cap_micro_usd = private.b28_service_cap(l.service), updated_at = now()
       where b.day = p_day and b.service = l.service;
    end loop;
  end if;
  ok := not refused;
  alerts := newly;
  return next;
end;
$$;

-- Swaps a reservation for the real spend, on the reservation's day. Returns each touched service
-- and the alert to send now, if any (each is sent once a day: 'warning_70', 'tripped_100').
create or replace function private.b28_budget_settle(p_day date, p_reserved jsonb, p_actual jsonb)
returns table (service text, spend_micro_usd bigint, cap_micro_usd bigint, alert text)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  s text;
  r public.budget_days;
  st text;
begin
  for s in select k from (select jsonb_object_keys(p_reserved) as k union select jsonb_object_keys(p_actual)) x order by k loop
    insert into public.budget_days (day, service, cap_micro_usd) values (p_day, s, private.b28_service_cap(s))
    on conflict (day, service) do nothing;
    select * into r from public.budget_days b where b.day = p_day and b.service = s for update;
    r.reserved_micro_usd := greatest(0, r.reserved_micro_usd - greatest(coalesce((p_reserved ->> s)::bigint, 0), 0));
    r.spend_micro_usd := r.spend_micro_usd + greatest(coalesce((p_actual ->> s)::bigint, 0), 0);
    r.cap_micro_usd := private.b28_service_cap(s);
    -- A trip stays for the day (ops release it with b28_budget_force).
    st := case when r.breaker_state = 'tripped' then 'tripped' else private.b28_breaker_state(r.spend_micro_usd, r.cap_micro_usd, r.forced_trip) end;
    alert := null;
    if st = 'tripped' and r.alert_100_at is null then
      r.alert_100_at := now();
      alert := 'tripped_100';
    elsif st in ('warn_70', 'tripped') and r.alert_70_at is null then
      r.alert_70_at := now();
      alert := 'warning_70';
    end if;
    if st in ('warn_70', 'tripped') and r.alert_70_at is null then
      r.alert_70_at := now();
    end if;
    update public.budget_days b
       set reserved_micro_usd = r.reserved_micro_usd, spend_micro_usd = r.spend_micro_usd, cap_micro_usd = r.cap_micro_usd,
           breaker_state = st, alert_70_at = r.alert_70_at, alert_100_at = r.alert_100_at, updated_at = now()
     where b.day = p_day and b.service = s;
    service := s;
    spend_micro_usd := r.spend_micro_usd;
    cap_micro_usd := r.cap_micro_usd;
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
  private.b28_month_reserve(uuid, date, text, bigint, bigint), private.b28_month_settle(uuid, date, text, bigint, bigint),
  private.b28_service_cap(text), private.b28_breaker_state(bigint, bigint, boolean), private.b28_budget_reserve(date, jsonb),
  private.b28_budget_settle(date, jsonb, jsonb), private.b28_budget_force(date, text, boolean)
  from public, anon, authenticated;
grant execute on function private.b28_usage_take(uuid, date, text, integer, integer), private.b28_usage_spend(uuid, date, text, bigint),
  private.b28_month_reserve(uuid, date, text, bigint, bigint), private.b28_month_settle(uuid, date, text, bigint, bigint),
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

-- 5. Voice notes for Asks and Take drafts: private; 640 KB holds 60 s at the phone's bitrate and
--    bounds what one note can cost (at the lowest bitrate a host bills about 11 minutes) ------------
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('voice-notes', 'voice-notes', false, 655360,
            array['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/3gpp'])
    on conflict (id) do nothing;
  end if;
end $$;

-- 6. Every voice upload link is written down, so a note that never reaches Tilly is still deleted
--    (the Ask module's sweep removes notes older than a day; C-MIC says 7 days at most) ----------
create table if not exists public.ask_voice_uploads (
  path        text primary key check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.[a-z0-9]{2,4}$'),
  user_id     uuid not null references public.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists ask_voice_uploads_age_idx on public.ask_voice_uploads (created_at);
alter table public.ask_voice_uploads enable row level security;   -- no policy: service key only
