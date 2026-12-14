-- pb5: Tilly's booking agent on demo venues (plan/03 section 8; services/agents/src/booking/DESIGN.md parts 2 and 3).
--
-- The booking agent runs end to end on the server, but only against demo venues: made-up places whose
-- answers come from a script. Nothing is sent to a real venue. Going live needs a new migration and
-- Nilay's yes (a live gateway, a venue's opt-in and the desk-confirmed number of G2).
--
-- 1. public.demo_venues: the made-up places the agent may book, each with its script. Service key only.
-- 2. bookings.agent_memory: the booking machine's state, written by the API in the same transaction
--    as the state column. bookings.demo marks a booking made against a demo venue.
-- 3. A guard: a booking the agent runs (agent_memory set) must be a demo booking at a demo venue.
-- 4. job_timers: a payload column and two kinds, the machine's own timers and the demo venue's
--    deliveries (statuses and replies).

-- 1. Demo venues ----------------------------------------------------------------------------------
create table public.demo_venues (
  place_id    uuid primary key references public.places (id) on delete cascade,
  script      text not null check (script in ('confirms', 'counter', 'full', 'asks_name', 'unsure', 'silent')),
  added_by    text not null check (added_by ~ '^(seed|script|staff:[0-9a-f-]{36})$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.demo_venues enable row level security;
revoke all on public.demo_venues from anon, authenticated;

-- A demo venue is a made-up place, named so nobody takes it for a real one: its name ends "(demo)".
create or replace function private.pb5_demo_venue_is_made_up() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.places p where p.id = new.place_id and p.name ~ '\(demo\)$') then
    raise exception 'a demo venue must be a made-up place whose name ends "(demo)"' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger demo_venues_made_up before insert or update of place_id on public.demo_venues
  for each row execute function private.pb5_demo_venue_is_made_up();

-- 2. The machine's state on the booking ----------------------------------------------------------
alter table public.bookings
  add column agent_memory jsonb,
  add column demo         boolean not null default false,
  add constraint bookings_agent_memory_object check (agent_memory is null or jsonb_typeof(agent_memory) = 'object');

-- 3. The agent books demo venues only ------------------------------------------------------------
create or replace function private.pb5_agent_demo_only() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Checked when the booking is written or moved. A venue taken off the demo list later does not freeze
  -- its bookings: the agent's last check before each send (no opt-in) stops the messages instead.
  if new.demo and (tg_op = 'INSERT' or new.place_id is distinct from old.place_id or new.demo is distinct from old.demo)
     and not exists (select 1 from public.demo_venues d where d.place_id = new.place_id) then
    raise exception 'a demo booking must be at a demo venue' using errcode = 'check_violation';
  end if;
  if new.agent_memory is not null and not (new.demo and new.route = 'whatsapp') then
    raise exception 'the booking agent runs on demo venues only' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger bookings_pb5_demo_only before insert or update of place_id, route, demo, agent_memory on public.bookings
  for each row execute function private.pb5_agent_demo_only();

-- When the name for the table or the notes are wiped (account deletion, b08_19), the machine's copy
-- goes too: agent_memory never keeps what the columns no longer hold.
create or replace function private.pb5_scrub_agent_memory() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.agent_memory is not null and new.agent_memory ? 'details' then
    if new.table_name is null and old.table_name is not null then
      new.agent_memory := jsonb_set(new.agent_memory, '{details,tableName}', '""'::jsonb);
    end if;
    if new.notes is null and old.notes is not null then
      new.agent_memory := jsonb_set(new.agent_memory, '{details,notes}', 'null'::jsonb);
    end if;
  end if;
  return new;
end $$;
create trigger bookings_pb5_scrub_memory before update of table_name, notes on public.bookings
  for each row execute function private.pb5_scrub_agent_memory();

-- 4. Timers ---------------------------------------------------------------------------------------
-- `booking_agent`: one of the machine's timers; payload {"timerId": "<booking>:<kind>:<seq>"}.
-- `demo_venue_delivery`: a demo venue's status or reply; payload {"delivery": {...}} (made-up words only).
alter table public.job_timers add column payload jsonb;
alter table public.job_timers drop constraint job_timers_kind_check;
alter table public.job_timers add constraint job_timers_kind_check check (kind in (
  'plan_deadline', 'plan_nudge', 'booking_followup', 'booking_noreply', 'booking_hardstop', 'counter_expiry',
  'reminder', 'payment_status_check', 'home_safe',
  'plan_lock_confirm', 'plan_suggestions_close', 'plan_rsvp_by', 'hold_confirm_by', 'organiser_silent',
  'booking_selfcheck', 'walkin_offer', 'still_on_check', 'repick_ask_lapse', 'repick_vote_end', 'did_you_go',
  'booking_complete', 'plan_expire', 'weekly_prompt',
  'booking_agent', 'demo_venue_delivery'));
alter table public.job_timers add constraint job_timers_pb5_payload check (
  kind not in ('booking_agent', 'demo_venue_delivery') or coalesce(jsonb_typeof(payload) = 'object', false));

revoke execute on function private.pb5_demo_venue_is_made_up(), private.pb5_agent_demo_only(),
  private.pb5_scrub_agent_memory() from public, anon, authenticated;
