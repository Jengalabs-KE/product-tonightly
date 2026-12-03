-- B29 part 3: the booking agent on the database (services/agents/src/booking/DESIGN.md, "Part 3").
--
-- Why: the booking machine (plan/03 section 8) runs timers that the database did not allow yet, and it
-- keeps counters that have no column (retries, rounds, the counter-offer, the deposit, the live timer
-- IDs, the key each approval was spent for). This migration only adds:
--
-- 1. Six job_timers kinds for those timers: booking_queued_send (8.1 row 4, the 09:00 send),
--    booking_send_retry (8.4, 10 s, 60 s, 5 min), booking_counter_reminder (8.3, 10 minutes),
--    booking_clarify (8.3, 10 minutes), booking_not_delivered (8.3, 5 minutes) and booking_ask_window
--    (8.6, 45 minutes). DESIGN listed seven; the seventh, booking_complete, was added by G2 since.
-- 2. bookings.agent_memory (jsonb, null for a booking the agent never ran): the machine's own state.
--    Only the API's booking store (apps/api/src/modules/bookings/store.ts) writes it. Plan members can
--    read the bookings row, so it holds no message text and no names: the words of a message still
--    going out sit in booking_messages.body (organiser and staff only) and are cleared on delivery.
--
-- Approved by Nilay 4 Dec (relayed by the planning seat), as the schema owner (B08 / G2).
--
-- Safe to run again and safe to merge in any order with other migrations that widen the same list:
-- the kinds check is rebuilt from the kinds it allows now plus the six new ones. Nothing is dropped
-- except that one check, which comes back wider in the same statement block; no row is changed.

do $$
declare
  current_kinds text[];
  wanted text[];
begin
  select coalesce(array_agg(m[1] order by m[1]), '{}')
    into current_kinds
    from pg_constraint c, regexp_matches(pg_get_constraintdef(c.oid), '''([a-z_]+)''::text', 'g') as m
   where c.conrelid = 'public.job_timers'::regclass and c.conname = 'job_timers_kind_check';
  if cardinality(current_kinds) < 10 then
    raise exception 'job_timers_kind_check not found or not readable; stop rather than narrow it';
  end if;
  wanted := array(select distinct k from unnest(current_kinds || array[
    'booking_queued_send', 'booking_send_retry', 'booking_counter_reminder',
    'booking_clarify', 'booking_not_delivered', 'booking_ask_window']) as k order by k);
  alter table public.job_timers drop constraint if exists job_timers_kind_check;
  -- Written as a plain IN list, so the check reads back in the same form as before (and as other migrations expect).
  execute format('alter table public.job_timers add constraint job_timers_kind_check check (kind in (%s))',
                 (select string_agg(quote_literal(k), ', ' order by k) from unnest(wanted) as k));
end $$;

alter table public.bookings add column if not exists agent_memory jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.bookings'::regclass and conname = 'bookings_agent_memory_object') then
    alter table public.bookings add constraint bookings_agent_memory_object
      check (agent_memory is null or jsonb_typeof(agent_memory) = 'object');
  end if;
end $$;

comment on column public.bookings.agent_memory is
  'B29 booking machine state (counters, live timers, spent approval keys, desk items). Written only by the API booking store. Null for bookings the agent never ran.';
