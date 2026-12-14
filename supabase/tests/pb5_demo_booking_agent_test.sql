-- pb5: the booking agent books demo venues only. A demo venue is a made-up place named "... (demo)";
-- a booking the agent runs must be a demo booking at a demo venue; the tables are service-key only;
-- wiping the name for the table also wipes the machine's copy; the two new timer kinds carry a payload.
-- All places and people here are made up.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.places (id, name, category, location, listing_status, source_ids) values
  ('00000000-0000-4000-8000-00000000de01', 'Test Rooftop (demo)', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, 'live', '{}');

-- Row security and grants -------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.demo_venues'::regclass), 'row security is on');
select is(pg_temp.rows('alice', 'select * from public.demo_venues'), -1::bigint, 'a member cannot read demo venues');
select is(pg_temp.rows('anon', 'select * from public.demo_venues'), -1::bigint, 'a visitor cannot read demo venues');
select is(pg_temp.try('alice', $$insert into public.demo_venues (place_id, script, added_by)
  values ('00000000-0000-4000-8000-00000000de01', 'confirms', 'seed')$$), '42501', 'a member cannot add a demo venue');

-- Made-up places only ------------------------------------------------------------------------------
select throws_ok($$insert into public.demo_venues (place_id, script, added_by) values ('00000000-0000-4000-8000-0000000000e1', 'confirms', 'seed')$$,
  '23514', 'a demo venue must be a made-up place whose name ends "(demo)"', 'a real-looking place cannot be a demo venue');
select throws_ok($$insert into public.demo_venues (place_id, script, added_by) values ('00000000-0000-4000-8000-00000000de01', 'sometimes', 'seed')$$,
  '23514', null, 'only the known scripts');
select lives_ok($$insert into public.demo_venues (place_id, script, added_by) values ('00000000-0000-4000-8000-00000000de01', 'confirms', 'script')$$,
  'a "(demo)" place can be a demo venue');

-- The agent runs on demo venues only --------------------------------------------------------------
select throws_ok(format($$insert into public.bookings (plan_id, place_id, requested_by, attempt, route, requested_slot, party_size, code, agent_memory)
  values (%L, %L, %L, 1, 'whatsapp', now() + interval '1 day', 4, 'TNL-PB5A01', '{"state":"draft"}')$$,
  pg_temp.id('plan'), pg_temp.id('P1'), pg_temp.uid('alice')), '23514', 'the booking agent runs on demo venues only',
  'no agent booking at a place that is not a demo venue');
select throws_ok(format($$insert into public.bookings (plan_id, place_id, requested_by, attempt, route, requested_slot, party_size, code, demo)
  values (%L, %L, %L, 1, 'whatsapp', now() + interval '1 day', 4, 'TNL-PB5A02', true)$$,
  pg_temp.id('plan'), pg_temp.id('P1'), pg_temp.uid('alice')), '23514', 'a demo booking must be at a demo venue',
  'no demo booking at a real place');
select throws_ok(format($$insert into public.bookings (plan_id, place_id, requested_by, attempt, route, requested_slot, party_size, code, demo, agent_memory)
  values (%L, '00000000-0000-4000-8000-00000000de01', %L, 1, 'call_self', now() + interval '1 day', 4, 'TNL-PB5A03', true, '{"state":"draft"}')$$,
  pg_temp.id('plan'), pg_temp.uid('alice')), '23514', 'the booking agent runs on demo venues only',
  'the agent runs only the WhatsApp route');
select lives_ok(format($$insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, requested_slot, party_size, code, demo,
  table_name, notes, agent_memory)
  values ('00000000-0000-4000-8000-00000000de11', null, '00000000-0000-4000-8000-00000000de01', %L, 1, 'whatsapp', now() + interval '1 day', 4,
          'TNL-PB5A04', true, 'Testname', 'window seat', '{"state":"draft","details":{"tableName":"Testname","notes":"window seat"}}')$$,
  pg_temp.uid('alice')), 'an agent booking at a demo venue is allowed');
select throws_ok($$update public.bookings set demo = false where id = '00000000-0000-4000-8000-00000000de11'$$,
  '23514', 'the booking agent runs on demo venues only', 'an agent booking cannot stop being a demo booking');
select throws_ok($$update public.bookings set place_id = '00000000-0000-4000-8000-0000000000e1' where id = '00000000-0000-4000-8000-00000000de11'$$,
  '23514', 'a demo booking must be at a demo venue', 'an agent booking cannot move to a real place');
select throws_ok($$insert into public.bookings (plan_id, place_id, attempt, route, requested_slot, party_size, code, demo, agent_memory)
  values (null, '00000000-0000-4000-8000-00000000de01', 1, 'whatsapp', now() + interval '1 day', 4, 'TNL-PB5A05', true, '[]')$$,
  '23514', null, 'the machine state is an object');
delete from public.demo_venues where place_id = '00000000-0000-4000-8000-00000000de01';
select lives_ok($$update public.bookings set agent_memory = agent_memory || '{"state":"withdrawn"}' where id = '00000000-0000-4000-8000-00000000de11'$$,
  'a venue taken off the demo list does not freeze its bookings (the agent stops sending instead)');
insert into public.demo_venues (place_id, script, added_by) values ('00000000-0000-4000-8000-00000000de01', 'confirms', 'script');
select is(pg_temp.try('alice', $$update public.bookings set agent_memory = '{}' where id = '00000000-0000-4000-8000-00000000de11'$$),
  '42501', 'a member cannot write the machine state');

-- Account deletion wipes the machine's copy of the name and notes ----------------------------------
update public.bookings set table_name = null, notes = null where id = '00000000-0000-4000-8000-00000000de11';
select is((select agent_memory -> 'details' from public.bookings where id = '00000000-0000-4000-8000-00000000de11'),
  '{"tableName": "", "notes": null}'::jsonb, 'wiping the name and notes wipes them in agent_memory too');
select is((select agent_memory ->> 'state' from public.bookings where id = '00000000-0000-4000-8000-00000000de11'),
  'withdrawn', 'the rest of the state stays');

-- Timers -------------------------------------------------------------------------------------------
select lives_ok(format($$insert into public.job_timers (kind, target_id, due_at, payload) values
  ('booking_agent', %L, now(), '{"timerId":"x:reply_window:1"}'),
  ('demo_venue_delivery', %L, now(), '{"delivery":{"kind":"status"}}')$$,
  '00000000-0000-4000-8000-00000000de11', '00000000-0000-4000-8000-00000000de11'), 'the two new timer kinds');
select throws_ok(format($$insert into public.job_timers (kind, target_id, due_at) values ('booking_agent', %L, now())$$,
  '00000000-0000-4000-8000-00000000de11'), '23514', null, 'a booking agent timer needs its payload');
select throws_ok(format($$insert into public.job_timers (kind, target_id, due_at, payload) values ('booking_tick', %L, now(), '{}')$$,
  '00000000-0000-4000-8000-00000000de11'), '23514', null, 'no other new kind');

select * from finish();
rollback;
