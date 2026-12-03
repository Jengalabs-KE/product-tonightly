-- G4: self booking, standing approvals with limits, check-in and the desk queue (plan/12 sections
-- 2.4 and 3; plan/13 section 3.1 steps 7 and 8). This file only adds. It is written on top of G2's
-- two migrations (20261203140000_g2_01 and 20261203140100_g2_02, branch oracle/p11schema): the
-- 'handed_off' booking state and the 'booking_selfcheck' timer come from there.
--
-- The booking log is B08's `booking_events` (append-only, hash-chained, no foreign keys): the API
-- writes one row for every change of a booking, in the same transaction as the change.
--
-- Writes stay API only (plan/01 6.2). The rules a database can hold are here:
--   * a standing approval is set only by the plan's organiser, has all three limits, can only be
--     stopped once, and one is live per plan;
--   * a desk request (hold or change) gets its asked time and its 15-minute alarm from the database
--     clock, is asked by the organiser only, and only its handling can change later;
--   * a check-in is kept once: arrived_at cannot be moved or cleared.

-- 1. Bookings: what the self routes need ----------------------------------------------------------
alter table public.bookings
  -- Spend a head the organiser was quoted (a set menu, a minimum). Falls back to the place's price.
  add column spend_per_head_minor  bigint check (spend_per_head_minor >= 0),
  -- Check-in ("We're here" at the booking): once, never moved.
  add column arrived_at            timestamptz,
  add column checked_in_by         uuid references public.users (id) on delete set null,
  -- Outside the standing approval: what the booking becomes when the organiser says yes, and why it asked.
  add column awaiting_approval     text check (awaiting_approval in ('handed_off', 'confirmed')),
  add column approval_reasons      text[] check (approval_reasons <@ array['party_size', 'spend_per_head', 'time_window', 'spend_unknown']::text[]),
  -- The standing approval that let it through without asking, if one did.
  add column standing_approval_id  uuid,
  add constraint bookings_arrived_needs_confirmed check (arrived_at is null or state in ('confirmed', 'completed')),
  add constraint bookings_awaiting_has_reasons check ((awaiting_approval is null) = (approval_reasons is null));

create or replace function private.g4_booking_arrival_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.arrived_at is not null and (new.arrived_at is distinct from old.arrived_at
                                     or new.checked_in_by is distinct from old.checked_in_by) then
    raise exception 'booking % is already checked in', old.id using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger bookings_arrival_once before update of arrived_at, checked_in_by on public.bookings
  for each row execute function private.g4_booking_arrival_guard();

-- 2. Standing approvals with limits ---------------------------------------------------------------
-- The organiser's "book anything inside these limits": group size, spend a head and a time window
-- for the table. Inside every limit a booking goes through without another tap; outside any limit
-- the organiser is asked. It dies with the plan or the organiser's "Stop". (G2's per-booking
-- standing approvals for holds live in user_approvals; these are the plan-wide limits.)
create table public.booking_standing_approvals (
  id                        uuid primary key default gen_random_uuid(),
  plan_id                   uuid not null references public.plans (id) on delete cascade,
  set_by                    uuid not null,     -- the organiser at the time of the tap (kept as a record)
  max_party_size            smallint not null check (max_party_size between 1 and 40),
  max_spend_per_head_minor  bigint not null check (max_spend_per_head_minor >= 0),
  currency                  char(3) not null check (currency ~ '^[A-Z]{3}$'),
  earliest                  timestamptz not null,
  latest                    timestamptz not null,
  stopped_at                timestamptz,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  check (latest > earliest),
  check (latest - earliest <= interval '24 hours')
);
create unique index booking_standing_approvals_one_live on public.booking_standing_approvals (plan_id)
  where stopped_at is null;

create or replace function private.g4_standing_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
begin
  select organiser_id into org from public.plans where id = new.plan_id;
  if org is null or new.set_by is distinct from org or private.actor() is distinct from org then
    raise exception 'only the organiser sets a standing approval' using errcode = 'insufficient_privilege';
  end if;
  new.created_at := now();
  new.updated_at := now();
  new.stopped_at := null;
  return new;
end $$;
create trigger booking_standing_approvals_insert before insert on public.booking_standing_approvals
  for each row execute function private.g4_standing_insert();

-- After insert: only "Stop", once. Deleted only with its plan.
create or replace function private.g4_standing_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.plans where id = old.plan_id) then
      return old;
    end if;
    raise exception 'standing approvals are kept; stop one instead' using errcode = 'insufficient_privilege';
  end if;
  if old.stopped_at is null and new.stopped_at is not null
     and (to_jsonb(new) - 'stopped_at' - 'updated_at') = (to_jsonb(old) - 'stopped_at' - 'updated_at') then
    new.stopped_at := now();
    return new;
  end if;
  raise exception 'a standing approval can only be stopped, once' using errcode = 'insufficient_privilege';
end $$;
create trigger booking_standing_approvals_guard before update or delete on public.booking_standing_approvals
  for each row execute function private.g4_standing_guard();
create trigger booking_standing_approvals_no_truncate before truncate on public.booking_standing_approvals
  for each statement execute function private.block_truncate();

-- 3. The desk queue: hold and change requests ------------------------------------------------------
-- The desk route only (plan/12 K24): the organiser asks, a person on the desk handles it. Nothing is
-- sent to a venue or a person from here, and no agent acts (G8 owns the hold agent and the console).
-- The alarm rings 15 minutes after the ask if nobody has handled it.
create table public.booking_desk_requests (
  id              uuid primary key default gen_random_uuid(),
  plan_id         uuid not null references public.plans (id) on delete cascade,
  booking_id      uuid references public.bookings (id) on delete set null,
  kind            text not null check (kind in ('hold', 'change')),
  place_id        uuid not null references public.places (id),
  requested_slot  timestamptz not null,
  party_size      smallint not null check (party_size between 1 and 40),
  note            text check (char_length(note) <= 300),
  asked_by        uuid references public.users (id) on delete set null,
  asked_at        timestamptz not null default now(),
  alarm_at        timestamptz not null,
  status          text not null default 'open' check (status in ('open', 'handled', 'dropped')),
  handled_by      uuid references public.users (id) on delete set null,
  handled_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (alarm_at = asked_at + interval '15 minutes'),
  check ((status = 'open') = (handled_at is null))
);
create index booking_desk_requests_alarm_idx on public.booking_desk_requests (alarm_at) where status = 'open';
create index booking_desk_requests_plan_idx on public.booking_desk_requests (plan_id, asked_at);
-- One open request of each kind per plan: a second tap does not queue the desk twice.
create unique index booking_desk_requests_one_open on public.booking_desk_requests (plan_id, kind) where status = 'open';

create or replace function private.g4_desk_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
begin
  select organiser_id into org from public.plans where id = new.plan_id;
  if org is null or new.asked_by is distinct from org or private.actor() is distinct from org then
    raise exception 'only the organiser asks the desk' using errcode = 'insufficient_privilege';
  end if;
  if new.kind = 'change' and (new.booking_id is null
     or not exists (select 1 from public.bookings where id = new.booking_id and plan_id = new.plan_id)) then
    raise exception 'a change request names a booking of this plan' using errcode = 'check_violation';
  end if;
  new.asked_at := now();
  new.alarm_at := now() + interval '15 minutes';
  new.status := 'open';
  new.handled_by := null;
  new.handled_at := null;
  new.created_at := now();
  new.updated_at := now();
  return new;
end $$;
create trigger booking_desk_requests_insert before insert on public.booking_desk_requests
  for each row execute function private.g4_desk_insert();

-- After insert: only the handling (status, by whom, when), once. The ask itself never changes.
create or replace function private.g4_desk_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.plans where id = old.plan_id) then
      return old;
    end if;
    raise exception 'desk requests are kept' using errcode = 'insufficient_privilege';
  end if;
  if old.status = 'open' and new.status in ('handled', 'dropped')
     and (to_jsonb(new) - 'status' - 'handled_by' - 'handled_at' - 'updated_at' - 'booking_id')
       = (to_jsonb(old) - 'status' - 'handled_by' - 'handled_at' - 'updated_at' - 'booking_id') then
    new.handled_at := now();
    return new;
  end if;
  -- A booking deleted later sets booking_id to null (on delete set null): allowed, nothing else.
  if new.booking_id is null and old.booking_id is not null
     and (to_jsonb(new) - 'booking_id' - 'updated_at') = (to_jsonb(old) - 'booking_id' - 'updated_at') then
    return new;
  end if;
  raise exception 'a desk request can only be handled, once' using errcode = 'insufficient_privilege';
end $$;
create trigger booking_desk_requests_guard before update or delete on public.booking_desk_requests
  for each row execute function private.g4_desk_guard();
create trigger booking_desk_requests_no_truncate before truncate on public.booking_desk_requests
  for each statement execute function private.block_truncate();

-- 4. Row-level security and rights ------------------------------------------------------------------
alter table public.booking_standing_approvals enable row level security;
alter table public.booking_desk_requests      enable row level security;

-- Plan members see the limits (the sheet shows them); the organiser and ops see desk requests.
create policy booking_standing_approvals_member_read on public.booking_standing_approvals for select to authenticated
  using (private.is_plan_member(plan_id) or private.is_staff(array['ops', 'founder']));
create policy booking_desk_requests_read on public.booking_desk_requests for select to authenticated
  using (private.is_plan_organiser(plan_id) or private.is_staff(array['ops', 'founder']));

revoke all on public.booking_standing_approvals, public.booking_desk_requests from anon, authenticated;
grant select on public.booking_standing_approvals, public.booking_desk_requests to authenticated;
revoke delete, truncate, trigger, references on public.booking_standing_approvals, public.booking_desk_requests
  from service_role;

revoke execute on function private.g4_booking_arrival_guard(), private.g4_standing_insert(), private.g4_standing_guard(),
  private.g4_desk_insert(), private.g4_desk_guard() from public, anon, authenticated;
