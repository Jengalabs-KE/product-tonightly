-- pxagent: one rule for "does the plan still want this table?", used by the desk and by the booking agent.
--
-- 1. private.pf25_plan_moved: the rule. The desk's resolve (below) and the agent
--    (apps/api/src/modules/bookings/agent/plan-moved.ts) both ask it, with the plan row locked.
-- 2. private.admin_booking_resolve again: it asks that rule; "Ask the organiser" is refused in words when
--    another attempt is open; the desk's question is no longer written to booking_events.
-- 3. booking_events: a question written before this file is hidden from friends. The log is append-only
--    and hash-chained, so the old rows stay as they are.
-- 4. private.pf25_arm_hard_stop again: a hard stop the booking still lists, but whose job_timers row was
--    stopped (the vote was opened again on a group-loop plan), is put back. Open requests that lost it so
--    get it back here, so each one ends by itself.
--
-- Safe to run again. Its name keeps "_pf25_" so it is applied after B21's file and pf25's
-- (apps/admin/scripts/db-apply.sh and the admin test harness). Nothing here sends a message.

-- 1. The rule ---------------------------------------------------------------------------------------
-- Null while the plan is decided and still says what it said when the table was asked for. Otherwise why
-- not: 'over' (called off, expired or happened), 'booked' (it has a table), 'voting' (not decided now), or
-- 'changed' (another place, day or time). If the group picks the same again, it is null again.
create or replace function private.pf25_plan_moved(p_booking uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
           when p.status in ('cancelled', 'expired', 'happened') then 'over'
           when p.status = 'booked' then 'booked'
           when p.status not in ('locked', 'booking') then 'voting'
           when b.plan_asked is distinct from private.pf25_plan_now(p.id) then 'changed'
         end
    from public.bookings b join public.plans p on p.id = b.plan_id
   where b.id = p_booking
$$;
revoke execute on function private.pf25_plan_moved(uuid) from public, anon, authenticated;
grant execute on function private.pf25_plan_moved(uuid) to service_role;

-- 2. Resolve ----------------------------------------------------------------------------------------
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
  moved text;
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
  moved := private.pf25_plan_moved(p_booking);
  if p_outcome <> 'decline' and moved is not null then
    raise exception '%', case moved
        when 'over' then 'the plan is called off or over: only "Venue said no" closes this'
        when 'booked' then 'the plan already has a table: only "Venue said no" closes this'
        when 'voting' then 'the group is voting again: only "Venue said no" closes this'
        else 'the plan''s place or time changed since this table was asked for: only "Venue said no" closes this' end
      using errcode = '55000';
  end if;
  if p_outcome <> 'decline' and b.hard_stop_at is not null and now() >= b.hard_stop_at then
    raise exception 'past the hard stop (2 hours before the time): the booking has expired; offer the organiser other options'
      using errcode = '55000';
  end if;
  -- For the question too: it makes this attempt active again, and a plan has one active attempt.
  if p_outcome <> 'decline' and b.plan_id is not null and exists (
       select 1 from public.bookings o where o.plan_id = b.plan_id and o.id <> b.id
          -- Any attempt that is not finished: it may still win a table at another venue.
          and o.state not in ('declined', 'expired', 'withdrawn', 'cancelled_by_user', 'cancelled_by_venue',
                              'venue_opted_out', 'completed', 'no_show', 'no_reply', 'send_failed')) then
    raise exception 'another attempt for this Plan is confirmed or still open; close that one first'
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
          -- Plan members read booking events: the question for the organiser is kept in booking_handoffs only.
          jsonb_build_object('outcome', p_outcome));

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

revoke execute on function private.admin_booking_resolve(uuid, uuid, text, integer, timestamptz, text)
  from public, anon, authenticated;
grant execute on function private.admin_booking_resolve(uuid, uuid, text, integer, timestamptz, text) to service_role;

-- 3. Old questions ----------------------------------------------------------------------------------
drop policy if exists booking_events_read on public.booking_events;
create policy booking_events_read on public.booking_events for select to authenticated
  using ((plan_id is not null and private.is_plan_member(plan_id)
          and (not detail ? 'question' or private.is_plan_organiser(plan_id)))
         or private.is_staff(array['ops', 'founder']));

-- A request that failed before this file never reached the venue: no closing note may go to it.
update public.bookings set agent_memory = jsonb_set(agent_memory, '{firstSentAt}', 'null')
 where state = 'send_failed' and agent_memory ->> 'firstSentAt' is not null;

-- 4. A request always ends --------------------------------------------------------------------------
create or replace function private.pf25_arm_hard_stop(p_booking uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  held jsonb;
  seq integer;
  due timestamptz;
  timer_id text;
begin
  select * into b from public.bookings where id = p_booking;
  if b.agent_memory is null then
    return;
  end if;
  select t into held from jsonb_array_elements(b.agent_memory -> 'timers') t where t ->> 'kind' = 'hard_stop' limit 1;
  if held is not null then
    -- The booking lists one: only its clock may be missing. One that is set, or already queued to run, is left alone.
    insert into public.job_timers (kind, target_id, due_at, expected_version, payload)
    select 'booking_agent', p_booking, (held ->> 'dueAt')::timestamptz, (held ->> 'expectedVersion')::integer,
           jsonb_build_object('timerId', held ->> 'id', 'kind', 'hard_stop')
     where not exists (select 1 from public.job_timers j
                        where j.target_id = p_booking and j.kind = 'booking_agent' and j.payload ->> 'timerId' = held ->> 'id'
                          and (j.fired_at is null or j.result = 'queued'));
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
revoke execute on function private.pf25_arm_hard_stop(uuid) from public, anon, authenticated, service_role;

-- Requests left open with no clock. One whose time has passed ends at the worker's next round.
select private.pf25_arm_hard_stop(b.id)
  from public.bookings b
 where b.agent_memory is not null and b.state = b.agent_memory ->> 'state'
   and b.state in ('approved', 'sending', 'sent', 'delivered', 'read', 'waiting', 'followed_up', 'clarifying', 'needs_info',
                   'counter_offered', 'deposit_info', 'human_review', 'no_reply', 'send_failed')
   and exists (select 1 from jsonb_array_elements(b.agent_memory -> 'timers') t where t ->> 'kind' = 'hard_stop');
