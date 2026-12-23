-- pf25: booking hand-offs. A person on the desk takes a booking over from the booking agent, a new
-- organiser takes over a booking from the one who left, and the organiser is told.
--
-- 1. public.booking_handoffs: who on the desk holds a booking, the desk's question for the organiser,
--    and whether the venue still has the old organiser's name. Staff read it; the API writes it.
-- 2. A holder never outlives the booking: it is cleared when the booking ends or is confirmed.
-- 3. private.admin_booking_take_over and private.admin_booking_release.
-- 4. private.admin_booking_resolve again, now with the hold: only the holder may resolve a held
--    booking, the booking agent's state and timers follow the desk, the plan follows the booking, and
--    the organiser is told. A booking is confirmed only by the venue's yes (heard by the desk), and
--    only while the plan's place and time are those it had when the table was asked for.
--
-- Lock order everywhere: the plan row first, then its bookings in id order.
-- Safe to run again: B21's file redefines admin_booking_resolve, so this one is applied after it
-- (apps/admin/scripts/db-apply.sh and the admin test harness).
-- Nothing here sends a message to a venue.

-- 1. The hand-off of a booking --------------------------------------------------------------------
create table if not exists public.booking_handoffs (
  booking_id      uuid primary key references public.bookings (id) on delete cascade,
  -- When the booking agent, or a staff member, put it in front of the desk.
  asked_at        timestamptz,
  -- The one staff member working it now.
  holder          uuid references public.users (id) on delete set null,
  taken_at        timestamptz,
  -- Once a person has taken it, it stays with the desk, put back or not: the agent acts on nothing
  -- but its hard stop and a venue's STOP, and the organiser can only call it off.
  with_desk       boolean not null default false,
  -- The desk's question for the organiser.
  question        text check (char_length(question) <= 500),
  -- The organiser changed and the venue still has the old name for the table.
  name_change_due boolean not null default false,
  updated_at      timestamptz not null default now()
);
create index if not exists booking_handoffs_holder_idx on public.booking_handoffs (holder) where holder is not null;
alter table public.booking_handoffs enable row level security;
revoke all on public.booking_handoffs from anon, authenticated;
grant select on public.booking_handoffs to authenticated;
drop policy if exists booking_handoffs_staff_read on public.booking_handoffs;
create policy booking_handoffs_staff_read on public.booking_handoffs for select to authenticated
  using (private.is_staff(array['ops', 'founder']));

-- What the plan had decided when the table was asked for: its place and its time. The desk confirms
-- only that. The venue of the booking is not compared: a request may go to another venue on purpose.
alter table public.bookings add column if not exists plan_asked jsonb;
create or replace function private.pf25_plan_now(p_plan uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pitch', p.decided_pitch_id, 'day', p.plan_date,
           -- Instants as numbers, so the session's time zone makes no difference.
           'from', extract(epoch from lower(coalesce(p.agreed_window, p.proposed_window))),
           'to', extract(epoch from upper(coalesce(p.agreed_window, p.proposed_window))))
    from public.plans p where p.id = p_plan
$$;
create or replace function private.pf25_keep_plan_asked() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.plan_asked := private.pf25_plan_now(new.plan_id);
  elsif old.state = 'draft' and new.state <> 'draft' then
    -- The organiser's tap is when the request is made: the plan may have moved since the draft.
    new.plan_asked := private.pf25_plan_now(new.plan_id);
  end if;
  return new;
end $$;
drop trigger if exists bookings_pf25_keep_plan_asked on public.bookings;
create trigger bookings_pf25_keep_plan_asked before insert or update of state on public.bookings
  for each row execute function private.pf25_keep_plan_asked();
-- A booking made before this file: what its plan says now is the best record there is.
update public.bookings set plan_asked = private.pf25_plan_now(plan_id) where plan_asked is null and plan_id is not null;

-- 2. A holder never outlives the booking ----------------------------------------------------------
create or replace function private.pf25_clear_handoff() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ended boolean := new.state in ('declined', 'expired', 'withdrawn', 'cancelled_by_user', 'cancelled_by_venue',
                                 'venue_opted_out', 'completed', 'no_show', 'released');
begin
  if ended or new.state = 'confirmed' then
    update public.booking_handoffs
       set holder = null, taken_at = null, with_desk = false, question = null,
           name_change_due = name_change_due and not ended, updated_at = now()
     where booking_id = new.id and (holder is not null or with_desk or question is not null or (ended and name_change_due));
  end if;
  return null;
end $$;
drop trigger if exists bookings_pf25_clear_handoff on public.bookings;
create trigger bookings_pf25_clear_handoff after update of state on public.bookings
  for each row when (old.state is distinct from new.state) execute function private.pf25_clear_handoff();

-- Helpers -------------------------------------------------------------------------------------------

-- Locks the plan, then every attempt of the plan in id order, and returns the booking. Two desks, a
-- desk and the organiser, or a desk and the worker queue up here instead of acting together.
create or replace function private.pf25_lock_booking(p_booking uuid) returns public.bookings
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
begin
  perform 1 from public.plans where id = (select plan_id from public.bookings where id = p_booking) for update;
  perform 1 from public.bookings
   where plan_id = (select plan_id from public.bookings where id = p_booking) or id = p_booking
   order by id for update;
  select * into b from public.bookings where id = p_booking;
  if not found then
    raise exception 'booking not found' using errcode = 'P0002';
  end if;
  return b;
end $$;

-- The desk now holds this booking: the agent's own timers stop (the hard stop stays, so a booking the
-- desk forgets still ends), and nothing it had queued goes out.
create or replace function private.pf25_hold(p_booking uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.booking_handoffs as h (booking_id, asked_at, holder, taken_at, with_desk)
  values (p_booking, now(), p_actor, now(), true)
  on conflict (booking_id) do update
    set holder = excluded.holder, taken_at = excluded.taken_at, with_desk = true,
        asked_at = coalesce(h.asked_at, excluded.asked_at), updated_at = now();
  update public.job_timers set fired_at = now(), result = 'cancelled', updated_at = now()
   where target_id = p_booking and kind = 'booking_agent' and fired_at is null
     and coalesce(payload ->> 'kind', '') <> 'hard_stop';
  update public.bookings
     set agent_memory = agent_memory || jsonb_build_object(
           'pendingSends', '[]'::jsonb,
           'timers', coalesce((select jsonb_agg(t) from jsonb_array_elements(agent_memory -> 'timers') t
                                where t ->> 'kind' = 'hard_stop'), '[]'::jsonb))
   where id = p_booking and agent_memory is not null;
end $$;

-- A request that failed to send has no timers left, so a desk that forgot it would never let go. This
-- gives a booking with no hard stop one (2 hours before the table); the worker then ends it
-- (apps/api/src/modules/bookings/agent/jobs.ts for send_failed, which the booking machine does not end).
create or replace function private.pf25_arm_hard_stop(p_booking uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  seq integer;
  due timestamptz;
  timer_id text;
begin
  select * into b from public.bookings where id = p_booking;
  if b.agent_memory is null or exists (
       select 1 from jsonb_array_elements(b.agent_memory -> 'timers') t where t ->> 'kind' = 'hard_stop') then
    return;
  end if;
  seq := coalesce((b.agent_memory ->> 'timerSeq')::integer, 0) + 1;
  due := coalesce(b.hard_stop_at, b.requested_slot - interval '2 hours');
  timer_id := p_booking || ':hard_stop:' || seq;
  update public.bookings
     set agent_memory = agent_memory || jsonb_build_object(
           'timerSeq', seq,
           'timers', coalesce(agent_memory -> 'timers', '[]'::jsonb) || jsonb_build_array(
             jsonb_build_object('id', timer_id, 'kind', 'hard_stop', 'dueAt', due, 'expectedVersion', seq)))
   where id = p_booking;
  insert into public.job_timers (kind, target_id, due_at, expected_version, payload)
  values ('booking_agent', p_booking, due, seq, jsonb_build_object('timerId', timer_id, 'kind', 'hard_stop'));
end $$;

-- A row in the organiser's Activity, about their booking. services/notify writes the words.
create or replace function private.pf25_tell_organiser(p_booking public.bookings, p_what text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, payload)
  select p.organiser_id, 'plan_booking_handoff',
         jsonb_build_object('planId', p.id, 'bookingId', (p_booking).id, 'placeId', (p_booking).place_id, 'handoff', p_what)
    from public.plans p
   where p.id = (p_booking).plan_id and p.organiser_id is not null and p.status not in ('cancelled', 'expired', 'happened')
$$;

-- 3. Take over, and put back ----------------------------------------------------------------------
create or replace function private.admin_booking_take_over(p_actor uuid, p_booking uuid, p_expected_version integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['ops', 'founder']);
  b public.bookings := private.pf25_lock_booking(p_booking);
  h uuid;
begin
  if p_expected_version is null or b.state_version <> p_expected_version then
    raise exception 'the booking moved on since you opened it; reload' using errcode = '55000';
  end if;
  if b.agent_memory is null then
    raise exception 'the booking agent is not running this booking' using errcode = '55000';
  end if;
  if exists (select 1 from public.plans p where p.id = b.plan_id and p.status in ('cancelled', 'expired', 'happened')) then
    raise exception 'the plan is called off or over: there is nothing to take over' using errcode = '55000';
  end if;
  if b.state not in ('approved', 'sending', 'sent', 'delivered', 'read', 'waiting', 'followed_up', 'clarifying', 'needs_info',
                     'counter_offered', 'deposit_info', 'human_review', 'no_reply', 'send_failed') then
    raise exception 'the desk cannot take over a booking that is %', b.state using errcode = '55000';
  end if;
  select holder into h from public.booking_handoffs where booking_id = p_booking;
  if h = p_actor then
    raise exception 'you already have this booking' using errcode = '55000';
  elsif h is not null then
    raise exception 'someone else on the desk has this booking' using errcode = '55000';
  end if;
  if coalesce(b.hard_stop_at, b.requested_slot - interval '2 hours') <= now() then
    raise exception 'past the hard stop (2 hours before the time): there is nothing left to take over' using errcode = '55000';
  end if;
  perform private.pf25_hold(p_booking, p_actor);
  perform private.pf25_arm_hard_stop(p_booking);
  update public.bookings set state_version = state_version + 1, updated_at = now() where id = p_booking;
  insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
  values (p_booking, b.plan_id, b.state, b.state, 'staff', jsonb_build_object('what', 'desk_took_over'));
  perform private.pf25_tell_organiser(b, 'desk');
  perform private.admin_log('booking.take_over', 'bookings', p_booking::text, v_role, jsonb_build_object('state', b.state));
  return jsonb_build_object('id', p_booking, 'state', b.state, 'state_version', b.state_version + 1);
end $$;

-- The holder (or a founder, when the holder is away) puts it back in the queue for another person. The
-- booking stays with the desk (with_desk stays set): the agent does not start again.
create or replace function private.admin_booking_release(p_actor uuid, p_booking uuid, p_expected_version integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['ops', 'founder']);
  b public.bookings := private.pf25_lock_booking(p_booking);
  h uuid;
begin
  if p_expected_version is null or b.state_version <> p_expected_version then
    raise exception 'the booking moved on since you opened it; reload' using errcode = '55000';
  end if;
  select holder into h from public.booking_handoffs where booking_id = p_booking;
  if h is null then
    raise exception 'nobody on the desk has this booking' using errcode = '55000';
  end if;
  if h <> p_actor and v_role <> 'founder' then
    raise exception 'someone else on the desk has this booking' using errcode = '55000';
  end if;
  update public.booking_handoffs set holder = null, taken_at = null, updated_at = now() where booking_id = p_booking;
  update public.bookings set state_version = state_version + 1, updated_at = now() where id = p_booking;
  insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
  values (p_booking, b.plan_id, b.state, b.state, 'staff', jsonb_build_object('what', 'desk_released'));
  perform private.admin_log('booking.release', 'bookings', p_booking::text, v_role, jsonb_build_object('state', b.state));
  return jsonb_build_object('id', p_booking, 'state', b.state, 'state_version', b.state_version + 1);
end $$;

-- 4. Resolve ---------------------------------------------------------------------------------------
create or replace function private.admin_booking_resolve(p_actor uuid, p_booking uuid, p_outcome text,
                                                         p_expected_version integer, p_slot timestamptz default null,
                                                         p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['ops', 'founder']);
  b public.bookings;
  to_state text;
  note text;
  h uuid;
  plan_status text;
  plan_changed boolean;
  seq integer;
  done_at timestamptz;
  memory jsonb;
begin
  if p_outcome not in ('confirm', 'decline', 'needs_info') then
    raise exception 'unknown outcome' using errcode = '22023';
  end if;
  note := private.admin_need_reason(p_note);
  b := private.pf25_lock_booking(p_booking);
  if p_expected_version is null or b.state_version <> p_expected_version then
    raise exception 'the booking moved on since you opened it; reload' using errcode = '55000';
  end if;
  select holder into h from public.booking_handoffs where booking_id = p_booking;
  if h is not null and h <> p_actor then
    raise exception 'someone else on the desk has this booking' using errcode = '55000';
  end if;
  -- The states the desk may always resolve; the rest only once this person has taken the booking over.
  if b.state not in ('human_review', 'clarifying', 'needs_info', 'no_reply', 'send_failed', 'waiting', 'followed_up',
                     'sent', 'delivered', 'read')
     and not (h is not null and b.state in ('approved', 'sending', 'counter_offered', 'deposit_info')) then
    raise exception 'the desk cannot resolve a booking that is %', b.state using errcode = '55000';
  end if;
  select p.status, b.plan_asked is distinct from private.pf25_plan_now(p.id)
    into plan_status, plan_changed
    from public.plans p where p.id = b.plan_id;
  if p_outcome <> 'decline' and plan_status in ('cancelled', 'expired', 'happened') then
    raise exception 'the plan is called off or over: only "Venue said no" closes this' using errcode = '55000';
  end if;
  if p_outcome <> 'decline' and plan_status is not null and plan_status not in ('locked', 'booking') then
    raise exception '%', case when plan_status = 'booked' then 'the plan already has a table: only "Venue said no" closes this'
                             else 'the group is voting again: only "Venue said no" closes this' end using errcode = '55000';
  end if;
  if p_outcome <> 'decline' and plan_changed then
    raise exception 'the plan''s place or time changed since this table was asked for: only "Venue said no" closes this'
      using errcode = '55000';
  end if;
  if p_outcome <> 'decline' and b.hard_stop_at is not null and now() >= b.hard_stop_at then
    raise exception 'past the hard stop (2 hours before the time): the booking has expired; offer the organiser other options'
      using errcode = '55000';
  end if;
  if p_outcome = 'confirm' then
    if p_slot is null then
      raise exception 'give the confirmed time' using errcode = '22023';
    end if;
    -- plan/03 8.5: any yes that names another time, even inside the window, is a counter-offer and
    -- always the organiser's tap. The desk confirms only the time the organiser asked for.
    if date_trunc('minute', p_slot) <> date_trunc('minute', b.requested_slot) then
      raise exception 'the venue offered another time: that is the organiser''s choice; use "Ask the organiser"'
        using errcode = '22023';
    end if;
    if p_slot <= now() then
      raise exception 'the confirmed time has already passed' using errcode = '22023';
    end if;
    if b.plan_id is not null and exists (
         select 1 from public.bookings o where o.plan_id = b.plan_id and o.id <> b.id
            -- Any attempt that is not finished: it may still win a table at another venue.
            and o.state not in ('declined', 'expired', 'withdrawn', 'cancelled_by_user', 'cancelled_by_venue',
                                'venue_opted_out', 'completed', 'no_show', 'no_reply', 'send_failed')) then
      raise exception 'another attempt for this Plan is confirmed or still open; close that one first'
        using errcode = '55000';
    end if;
    to_state := 'confirmed';
  elsif p_outcome = 'decline' then
    to_state := 'declined';
  else
    to_state := 'needs_info';
  end if;
  update public.bookings set state = to_state, state_version = state_version + 1, updated_at = now(),
         confirmed_slot = case when to_state = 'confirmed' then p_slot else confirmed_slot end,
         confirmed_by = case when to_state = 'confirmed' then 'human' else confirmed_by end
   where id = p_booking;

  -- The booking agent's copy follows the desk, so the agent never writes an old state back.
  if to_state = 'needs_info' then
    perform private.pf25_hold(p_booking, p_actor);
    perform private.pf25_arm_hard_stop(p_booking);
    update public.booking_handoffs set question = note, updated_at = now() where booking_id = p_booking;
    update public.bookings set agent_memory = agent_memory || jsonb_build_object('state', to_state)
     where id = p_booking and agent_memory is not null;
  elsif b.agent_memory is not null then
    update public.job_timers set fired_at = now(), result = 'cancelled', updated_at = now()
     where target_id = p_booking and kind = 'booking_agent' and fired_at is null;
    memory := b.agent_memory || jsonb_build_object('state', to_state, 'timers', '[]'::jsonb,
                                                   'pendingSends', '[]'::jsonb, 'openAsk', null);
    if to_state = 'confirmed' then
      -- As the agent does on a venue's yes: one timer closes the booking 3 hours after the table.
      seq := coalesce((b.agent_memory ->> 'timerSeq')::integer, 0) + 1;
      done_at := p_slot + interval '3 hours';
      memory := memory || jsonb_build_object(
        'confirmed', jsonb_build_object('slot', p_slot, 'partySize', b.party_size, 'by', 'human', 'at', now()),
        'venueAnswered', true,
        'timerSeq', seq,
        'timers', jsonb_build_array(jsonb_build_object('id', p_booking || ':complete:' || seq, 'kind', 'complete',
                                                       'dueAt', done_at, 'expectedVersion', seq)));
      insert into public.job_timers (kind, target_id, due_at, expected_version, payload)
      values ('booking_agent', p_booking, done_at, seq,
              jsonb_build_object('timerId', p_booking || ':complete:' || seq, 'kind', 'complete'));
    end if;
    update public.bookings set agent_memory = memory where id = p_booking;
  end if;

  -- The plan follows its booking.
  if to_state = 'confirmed' then
    update public.plans set status = 'booked', state_version = state_version + 1, updated_at = now()
     where id = b.plan_id and status in ('locked', 'booking');
  elsif to_state = 'declined' then
    update public.plans set status = 'locked', state_version = state_version + 1, updated_at = now()
     where id = b.plan_id and status = 'booking' and not exists (
       select 1 from public.bookings o where o.plan_id = b.plan_id and o.id <> p_booking
          and o.state not in ('draft', 'declined', 'no_reply', 'expired', 'send_failed', 'withdrawn', 'cancelled_by_user',
                              'cancelled_by_venue', 'venue_opted_out', 'completed', 'no_show', 'released'));
  end if;

  -- Chain order (supabase/README.md): booking_events, then audit_log.
  insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
  values (p_booking, b.plan_id, b.state, to_state, 'staff',
          -- Plan members read booking events: only the question for the organiser goes here, never desk notes.
          case when to_state = 'needs_info' then jsonb_build_object('outcome', p_outcome, 'question', note)
               else jsonb_build_object('outcome', p_outcome) end);

  perform private.pf25_tell_organiser(b, case to_state when 'confirmed' then 'desk_confirmed'
                                                       when 'declined' then 'desk_declined' else 'desk_question' end);
  if to_state = 'confirmed' then
    -- The friends who are coming hear the table is booked, as they do when the venue answers the agent.
    insert into public.notifications (user_id, type, payload)
    select m.user_id, 'plan_changed', jsonb_build_object('planId', p.id, 'change', 'booking', 'bookingState', 'confirmed')
      from public.plan_members m join public.plans p on p.id = m.plan_id
     where p.id = b.plan_id and p.status not in ('cancelled', 'expired', 'happened')
       and m.join_approved and m.state in ('in', 'maybe') and m.user_id is distinct from p.organiser_id;
  end if;

  perform private.admin_log('booking.resolve', 'bookings', p_booking::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('from', b.state, 'to', to_state, 'slot', p_slot, 'note', note)));
  return jsonb_build_object('id', p_booking, 'state', to_state, 'state_version', b.state_version + 1);
end $$;

revoke execute on function private.pf25_plan_now(uuid), private.pf25_keep_plan_asked(),
  private.pf25_clear_handoff(), private.pf25_lock_booking(uuid), private.pf25_hold(uuid, uuid),
  private.pf25_arm_hard_stop(uuid), private.pf25_tell_organiser(public.bookings, text) from public, anon, authenticated, service_role;
revoke execute on function private.admin_booking_take_over(uuid, uuid, integer),
  private.admin_booking_release(uuid, uuid, integer),
  private.admin_booking_resolve(uuid, uuid, text, integer, timestamptz, text) from public, anon, authenticated, service_role;
grant execute on function private.admin_booking_take_over(uuid, uuid, integer),
  private.admin_booking_release(uuid, uuid, integer),
  private.admin_booking_resolve(uuid, uuid, text, integer, timestamptz, text) to service_role;
