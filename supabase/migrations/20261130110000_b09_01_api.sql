-- B09: API, worker and sign-in (plan/04 B09, plan/01 sections 2 and 6).
--
-- What this file adds:
--   1. Sign-in: one-time codes, sessions, Google and Apple identities. The API runs phone sign-in
--      itself (code, expiry, tries, rate limits) and sends codes through its SMS provider. Phone
--      numbers are sealed with B08's contact key (Vault), so they are stored once, encrypted, with
--      a keyed hash for matching. auth.users holds only the account ID (no phone, no email).
--   2. Rate limits: fixed-window counters keyed by a hash the API makes (never a raw number or IP).
--   3. The Postgres job queue and recurring schedules for the worker. Timers stay in B08's
--      job_timers; the worker sweeps them into jobs.
--   4. plans.state_version, so a timer fires only if the Plan has not moved on.
--   5. Live Plan totals on Realtime: a private broadcast topic per Plan ("plan:<id>") that only
--      approved members can read, fed by triggers. The payload carries totals only, never voters.
--
-- Every table here is API-only: row-level security on, no policy, no grant to anon or
-- authenticated. The service key (API and worker) gets exactly what it needs.

-- 1. Sign-in -----------------------------------------------------------------------------------

-- One row per code sent. The code itself is never stored: code_hash is an HMAC the API makes with
-- its own pepper. Rows are deleted 24 hours after they were made (worker job auth.cleanup).
create table public.auth_codes (
  id            uuid primary key default gen_random_uuid(),
  phone_hash    text not null,
  code_hash     text not null,
  attempts      smallint not null default 0 check (attempts >= 0),
  max_attempts  smallint not null default 5 check (max_attempts between 1 and 10),
  expires_at    timestamptz not null,
  consumed_at   timestamptz,
  dead_at       timestamptz,                -- replaced by a newer code, or out of tries
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (expires_at > created_at and expires_at <= created_at + interval '10 minutes')
);
create index auth_codes_phone_idx on public.auth_codes (phone_hash, created_at desc);
comment on table public.auth_codes is
  'Sign-in codes (B09). Code and phone are hashed. Deleted 24 hours after creation.';

-- One row per signed-in device. The refresh token is stored as a hash and rotated on every use;
-- the previous hash is kept so a stolen, already-used token ends the session (reuse detection).
create table public.api_sessions (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.users (id) on delete cascade,
  method              text not null check (method in ('phone', 'google', 'apple')),
  refresh_hash        text not null unique,
  prev_refresh_hash   text,
  rotated_at          timestamptz,
  device_hash         text,                 -- keyed hash of the device ID the app sends
  platform            text check (platform in ('ios', 'android', 'web')),
  expires_at          timestamptz not null,
  last_used_at        timestamptz not null default now(),
  revoked_at          timestamptz,
  revoked_reason      text check (revoked_reason in ('sign_out', 'user', 'staff', 'reuse', 'account')),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index api_sessions_user_idx on public.api_sessions (user_id) where revoked_at is null;
create index api_sessions_prev_idx on public.api_sessions (prev_refresh_hash) where prev_refresh_hash is not null;
comment on table public.api_sessions is
  'Signed-in devices (B09). Refresh tokens as hashes only. Ended sessions are deleted after 30 days.';

-- Google and Apple sign-in. The subject is the provider's pseudonymous account ID.
create table public.auth_identities (
  provider    text not null check (provider in ('google', 'apple')),
  subject     text not null check (char_length(subject) between 1 and 255),
  user_id     uuid not null references public.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (provider, subject)
);
create index auth_identities_user_idx on public.auth_identities (user_id);

-- Phone numbers: sealed with the contact key (Vault), matched by its keyed hash. The API never
-- keeps a phone number after the request that carried it.
create or replace function private.phone_hash(p_phone text) returns text
language sql stable security definer set search_path = '' as $$
  select private.contact_hash(p_phone)
$$;

create or replace function private.user_by_phone(p_phone text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.users where phone_hash = private.contact_hash(p_phone)
$$;

create or replace function private.set_user_phone(p_user uuid, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.users
     set phone_enc = private.encrypt_contact(p_phone), phone_hash = private.contact_hash(p_phone)
   where id = p_user;
  if not found then
    raise exception 'no account %', p_user using errcode = 'no_data_found';
  end if;
end $$;

-- The account anchor. public.users.id references auth.users.id (schema v0), so every account has
-- an auth row. It carries no phone and no email: sign-in is the API's job, and the only copy of a
-- phone number is the sealed one in public.users. private.delete_account removes it.
create or replace function private.create_auth_anchor(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into auth.users (id, instance_id, aud, role, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at)
  values (p_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          '{"provider":"tonightly"}'::jsonb, '{}'::jsonb, now(), now());
end $$;

-- 2. Rate limits -------------------------------------------------------------------------------
-- Fixed windows. bucket is a keyed hash the API makes from the limit name and the subject
-- (account, device, IP or phone), so no raw identifier is stored. Old windows are deleted hourly.
create table public.rate_limits (
  bucket        text not null check (char_length(bucket) between 8 and 200),
  window_start  timestamptz not null,
  hits          integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (bucket, window_start)
);

create or replace function private.rate_limit_hit(p_bucket text, p_window_seconds integer, p_max integer)
returns table (allowed boolean, hits integer, retry_after_seconds integer)
language plpgsql security definer set search_path = '' as $$
declare
  w timestamptz;
  n integer;
begin
  if p_window_seconds < 1 or p_max < 0 then
    raise exception 'bad rate limit' using errcode = '22023';
  end if;
  w := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limits as r (bucket, window_start, hits) values (p_bucket, w, 1)
  on conflict (bucket, window_start) do update set hits = r.hits + 1, updated_at = now()
  returning r.hits into n;
  return query select n <= p_max, n,
    greatest(1, ceil(extract(epoch from (w + make_interval(secs => p_window_seconds) - now())))::integer);
end $$;

-- 3. Job queue and schedules -------------------------------------------------------------------
-- The worker claims a row with FOR UPDATE SKIP LOCKED, so several workers never run the same job.
-- payload holds IDs only (never names, numbers or message text), and so does last_error.
create table public.jobs (
  id            bigint generated always as identity primary key,
  kind          text not null check (kind ~ '^[a-z_]+\.[a-z_]+$'),
  payload       jsonb not null default '{}'::jsonb,
  state         text not null default 'queued' check (state in ('queued', 'running', 'done', 'failed', 'cancelled')),
  priority      smallint not null default 5 check (priority between 0 and 9),
  run_at        timestamptz not null default now(),
  attempts      smallint not null default 0,
  max_attempts  smallint not null default 5 check (max_attempts between 1 and 20),
  locked_by     text,
  locked_at     timestamptz,
  last_error    text check (char_length(last_error) <= 500),
  result        jsonb,
  dedupe_key    text,
  finished_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index jobs_ready_idx on public.jobs (priority, run_at) where state = 'queued';
create index jobs_running_idx on public.jobs (locked_at) where state = 'running';
create index jobs_finished_idx on public.jobs (finished_at) where state in ('done', 'failed', 'cancelled');
-- One waiting job per dedupe key (for example one lock check per Plan). Only waiting jobs count:
-- a vote that lands while a check is running must still queue a fresh check after it.
create unique index jobs_dedupe_queued_key on public.jobs (dedupe_key) where state = 'queued';

-- Workers say they are alive here; the health endpoint reads it.
create table public.worker_heartbeats (
  worker_id   text primary key check (char_length(worker_id) between 1 and 80),
  seen_at     timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.jobs is
  'Worker job queue (B09). IDs only in payload and errors. Done jobs kept 7 days, failed 30.';

-- Recurring work (the database schedules nothing itself; supabase/README "Data jobs").
create table public.job_schedules (
  name         text primary key check (name ~ '^[a-z_]+$'),
  kind         text not null check (kind ~ '^[a-z_]+\.[a-z_]+$'),
  payload      jsonb not null default '{}'::jsonb,
  every        interval,                      -- either a fixed interval ...
  daily_at     time,                          -- ... or a local time each day
  time_zone    text not null default 'Africa/Nairobi',
  next_run_at  timestamptz not null,
  last_run_at  timestamptz,
  enabled      boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (num_nonnulls(every, daily_at) = 1),
  check (every is null or every >= interval '1 minute')
);

-- Next local run time for a daily schedule.
create or replace function private.next_daily(p_at time, p_zone text, p_after timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  select case when t > p_after then t else t + interval '1 day' end
  from (select ((p_after at time zone p_zone)::date + p_at) at time zone p_zone as t) x
$$;

insert into public.job_schedules (name, kind, every, daily_at, next_run_at) values
  ('retention_sweep',   'system.retention_sweep',   null,                 '03:00', private.next_daily('03:00', 'Africa/Nairobi', now())),
  ('overdue_promises',  'system.overdue_promises',  null,                 '07:00', private.next_daily('07:00', 'Africa/Nairobi', now())),
  ('storage_deletions', 'system.storage_deletions', interval '15 minutes', null,   now() + interval '15 minutes'),
  ('auth_cleanup',      'system.auth_cleanup',      interval '1 hour',     null,   now() + interval '1 hour'),
  ('queue_cleanup',     'system.queue_cleanup',     interval '1 day',      null,   now() + interval '1 day');

-- Timers: the sweep and cancellation look timers up by target.
create index job_timers_target_open_idx on public.job_timers (target_id, kind) where fired_at is null;

-- 4. Plan state version ------------------------------------------------------------------------
-- Bumped by the API whenever the deadline, window, status or extension changes. A timer carries
-- the version it was set for and does nothing if the Plan has moved on.
alter table public.plans add column state_version integer not null default 0;

-- People the organiser removed from a Plan cannot rejoin by its link (the organiser can invite them back).
create table public.plan_removals (
  plan_id     uuid not null references public.plans (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  removed_by  uuid references public.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (plan_id, user_id)
);

-- The organiser's answer after a lock without quorum, and their pick after a coin flip.
alter table public.plan_results
  add column organiser_confirmed_at timestamptz,
  add column picked_other_at timestamptz;

-- 5. Live Plan totals on Realtime ----------------------------------------------------------------
-- Topic "plan:<plan id>", private. Only approved members may listen (policy below); nobody may
-- send on it from an app (no insert policy). The payload is the same shape as plan_vote_totals:
-- counts per active pitch, never who voted. Like the engine, it leaves out people who said they
-- can't make it (docs/product/04 step 3: "their picks and votes are not counted").

create or replace function private.plan_totals_payload(p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'planId', p,
    'pitches', coalesce(jsonb_agg(jsonb_build_object(
        'pitchId', t.pitch_id, 'love', t.love, 'in', t.in_count, 'maybe', t.maybe, 'pass', t.pass,
        'total', t.total) order by t.created_at, t.pitch_id), '[]'::jsonb),
    'voters', (select count(distinct v.user_id) from public.votes v
                 join public.pitches pp on pp.id = v.pitch_id
                 join public.plan_members m on m.plan_id = v.plan_id and m.user_id = v.user_id
                where v.plan_id = p and pp.status = 'active' and m.state <> 'out'))
  from (
    select pi.id as pitch_id, pi.created_at,
           count(v.value) filter (where v.value = 'love')  as love,
           count(v.value) filter (where v.value = 'in')    as in_count,
           count(v.value) filter (where v.value = 'maybe') as maybe,
           count(v.value) filter (where v.value = 'pass')  as pass,
           count(v.value)                                  as total
    from public.pitches pi
    left join public.plan_members pm on pm.plan_id = pi.plan_id and pm.user_id = pi.pitched_by
    left join lateral (select vv.value from public.votes vv
                         join public.plan_members vm on vm.plan_id = vv.plan_id and vm.user_id = vv.user_id
                        where vv.pitch_id = pi.id and vm.state <> 'out') v on true
    where pi.plan_id = p and pi.status = 'active' and (pi.pitched_by is null or coalesce(pm.state, 'out') <> 'out')
    group by pi.id, pi.created_at
  ) t
$$;

create or replace function private.broadcast_plan(p uuid, p_event text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p is null then
    return;
  end if;
  if p_event = 'totals' then
    perform realtime.send(private.plan_totals_payload(p), 'totals', 'plan:' || p::text, true);
  else
    perform realtime.send(
      (select jsonb_build_object('planId', id, 'status', status, 'version', state_version)
         from public.plans where id = p),
      p_event, 'plan:' || p::text, true);
  end if;
end $$;

create or replace function private.votes_broadcast() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.broadcast_plan(old.plan_id, 'totals');
  end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.plan_id is distinct from old.plan_id) then
    perform private.broadcast_plan(new.plan_id, 'totals');
  end if;
  return null;
end $$;
create trigger votes_broadcast after insert or update or delete on public.votes
  for each row execute function private.votes_broadcast();

create or replace function private.pitches_broadcast() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.broadcast_plan(coalesce(new.plan_id, old.plan_id), 'totals');
  return null;
end $$;
create trigger pitches_broadcast after insert or delete or update of status on public.pitches
  for each row execute function private.pitches_broadcast();

create or replace function private.plans_broadcast() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.broadcast_plan(new.id, 'status');
  return null;
end $$;
create trigger plans_broadcast after update of status, state_version on public.plans
  for each row execute function private.plans_broadcast();

-- Someone saying "can't make it" (or coming back) changes what counts.
create or replace function private.members_broadcast() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.state is distinct from old.state and (new.state = 'out' or old.state = 'out') then
    perform private.broadcast_plan(new.plan_id, 'totals');
  end if;
  return null;
end $$;
create trigger plan_members_broadcast after update of state on public.plan_members
  for each row execute function private.members_broadcast();

-- Who may listen. Answers yes or no about the caller only, and never errors on a bad topic.
create or replace function private.plan_topic_member(p_topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_topic is null or p_topic !~ '^plan:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return private.is_plan_member(substring(p_topic from 6)::uuid);
end $$;

create policy plan_topic_members_listen on realtime.messages for select to authenticated
  using (extension = 'broadcast' and private.plan_topic_member(realtime.topic()));

-- Row-level security and rights ----------------------------------------------------------------

alter table public.auth_codes       enable row level security;
alter table public.api_sessions     enable row level security;
alter table public.auth_identities  enable row level security;
alter table public.rate_limits      enable row level security;
alter table public.jobs             enable row level security;
alter table public.job_schedules    enable row level security;
alter table public.worker_heartbeats enable row level security;
alter table public.plan_removals    enable row level security;

revoke all on public.auth_codes, public.api_sessions, public.auth_identities, public.rate_limits,
  public.jobs, public.job_schedules, public.worker_heartbeats, public.plan_removals from anon, authenticated;
revoke truncate, trigger, references on public.auth_codes, public.api_sessions, public.auth_identities,
  public.rate_limits, public.jobs, public.job_schedules, public.worker_heartbeats, public.plan_removals from service_role;

revoke execute on function private.phone_hash(text), private.user_by_phone(text),
  private.set_user_phone(uuid, text), private.create_auth_anchor(uuid),
  private.rate_limit_hit(text, integer, integer), private.next_daily(time, text, timestamptz),
  private.plan_totals_payload(uuid), private.broadcast_plan(uuid, text),
  private.votes_broadcast(), private.pitches_broadcast(), private.plans_broadcast(), private.members_broadcast(),
  private.plan_topic_member(text)
  from public, anon, authenticated, service_role;

-- Realtime checks the listener as the signed-in role.
grant execute on function private.plan_topic_member(text) to authenticated;

-- Jobs for the service key (API and worker).
grant execute on function private.phone_hash(text), private.user_by_phone(text),
  private.set_user_phone(uuid, text), private.create_auth_anchor(uuid),
  private.rate_limit_hit(text, integer, integer), private.next_daily(time, text, timestamptz),
  private.plan_totals_payload(uuid)
  to service_role;
