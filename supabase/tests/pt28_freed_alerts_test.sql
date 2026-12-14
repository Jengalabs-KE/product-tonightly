-- pt28 (DECISIONS #50): "tell me if a table or ticket frees up". What the database keeps true whichever
-- path writes: who may read and write the alerts, which places and events offer them, at most 3 on, only
-- "off" may change a row, and the two moments that queue the one `freed_up` alert (a cancelled Plansy
-- booking, an event back on sale), once per freed slot per person, never to the canceller or their plan,
-- never for a hidden or taken-down listing. Made-up people and places only ("Test ..."); rolled back.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.fa(name text) returns uuid language sql immutable as $$
  select case name
    when 'T'      then '00000000-0000-4000-8000-0000000fa001'::uuid   -- takes Plansy bookings (WhatsApp)
    when 'W'      then '00000000-0000-4000-8000-0000000fa002'::uuid   -- walk-in only
    when 'H'      then '00000000-0000-4000-8000-0000000fa003'::uuid   -- takes bookings by phone
    when 'E'      then '00000000-0000-4000-8000-0000000fa101'::uuid   -- sold-out event at T
    when 'E2'     then '00000000-0000-4000-8000-0000000fa102'::uuid   -- on sale
    when 'B1'     then '00000000-0000-4000-8000-0000000fa201'::uuid
    when 'B2'     then '00000000-0000-4000-8000-0000000fa202'::uuid
  end
$$;
-- A day n days from today in Nairobi, and a time on it.
create or replace function pg_temp.day(n int) returns date language sql stable as $$
  select (now() at time zone 'Africa/Nairobi')::date + n
$$;
create or replace function pg_temp.at(n int, t text) returns timestamptz language sql stable as $$
  select (pg_temp.day(n) + t::time) at time zone 'Africa/Nairobi'
$$;

insert into public.places (id, name, category, location, listing_status, status, booking_method, source_ids, city_id) values
  (pg_temp.fa('T'), 'Test Table Place', 'food', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography,
   'live', 'open', 'whatsapp', '{}', (select id from public.cities where slug = 'nairobi')),
  (pg_temp.fa('W'), 'Test Walk-in Place', 'food', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography,
   'live', 'open', 'walk_in', '{}', (select id from public.cities where slug = 'nairobi')),
  (pg_temp.fa('H'), 'Test Phone Place', 'food', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography,
   'live', 'open', 'call', '{}', (select id from public.cities where slug = 'nairobi'));
insert into public.events (id, title, starts_at, place_id, listing_status, status) values
  (pg_temp.fa('E'), 'Test Sold Out Night', now() + interval '3 days', pg_temp.fa('T'), 'live', 'sold_out'),
  (pg_temp.fa('E2'), 'Test On Sale Night', now() + interval '3 days', pg_temp.fa('T'), 'live', 'scheduled');

-- 1. Grants: API only ---------------------------------------------------------------------------------
select ok(not has_table_privilege('authenticated', 'public.freed_alerts', 'SELECT')
          and not has_table_privilege('anon', 'public.freed_alerts', 'SELECT')
          and not has_table_privilege('authenticated', 'public.freed_alerts', 'INSERT'),
  'the app roles can neither read nor write alerts');
select ok(has_table_privilege('service_role', 'public.freed_alerts', 'INSERT')
          and has_table_privilege('service_role', 'public.freed_alerts', 'UPDATE')
          and not has_table_privilege('service_role', 'public.freed_alerts', 'DELETE'),
  'the service key may add and switch off, never delete');
select ok(not has_function_privilege('authenticated', 'private.place_takes_plansy_bookings(uuid)', 'EXECUTE')
          and not has_function_privilege('service_role', 'private.freed_table()', 'EXECUTE')
          and not has_function_privilege('service_role', 'private.freed_ticket()', 'EXECUTE'),
  'the helpers are not callable by the app roles; the trigger functions by nobody');
select ok(exists (select 1 from private.user_columns() where table_name = 'freed_alerts' and column_name = 'user_id' and not kept_after_deletion),
  'alerts are in the data export and go with the account');

-- 2. Which places and events offer it ---------------------------------------------------------------
select ok(private.place_takes_plansy_bookings(pg_temp.fa('T')), 'a live, open WhatsApp-booked place takes Plansy bookings');
select ok(not private.place_takes_plansy_bookings(pg_temp.fa('W')), 'a walk-in place does not');
select ok(not private.place_takes_plansy_bookings(pg_temp.id('P2')), 'a hidden place does not');

-- The refusals below run as the migration owner: the triggers hold them for every role.
select throws_like(format($$insert into public.freed_alerts (user_id, kind, place_id, day, from_min, to_min, party_size, expires_at)
  values (%L, 'table', %L, %L, 1140, 1260, 2, now())$$, pg_temp.uid('carol'), pg_temp.fa('W'), pg_temp.day(2)),
  'freed_alert_target%', 'no table alert on a walk-in place');
select throws_like(format($$insert into public.freed_alerts (user_id, kind, place_id, day, from_min, to_min, party_size, expires_at)
  values (%L, 'table', %L, %L, 1140, 1260, 2, now())$$, pg_temp.uid('carol'), pg_temp.id('P2'), pg_temp.day(2)),
  'freed_alert_target%', 'no table alert on a hidden place');
select throws_like(format($$insert into public.freed_alerts (user_id, kind, place_id, day, from_min, to_min, party_size, expires_at)
  values (%L, 'table', %L, %L, 1140, 1260, 2, now())$$, pg_temp.uid('carol'), pg_temp.fa('T'), pg_temp.day(-1)),
  'freed_alert_past%', 'no table alert for a day that has passed');
select throws_like(format($$insert into public.freed_alerts (user_id, kind, event_id, expires_at) values (%L, 'ticket', %L, now())$$,
  pg_temp.uid('carol'), pg_temp.fa('E2')),
  'freed_alert_target%', 'no ticket alert on an event that is on sale');
select throws_ok(format($$insert into public.freed_alerts (user_id, kind, place_id, event_id, day, from_min, to_min, party_size, expires_at)
  values (%L, 'table', %L, %L, %L, 1140, 1260, 2, now())$$, pg_temp.uid('carol'), pg_temp.fa('T'), pg_temp.fa('E'), pg_temp.day(2)),
  '23514', null, 'a table alert names a place, not an event');

-- 3. Switching on: the expiry, one per place and day, at most 3 --------------------------------------
select lives_ok(format($$insert into public.freed_alerts (user_id, kind, place_id, day, from_min, to_min, party_size, expires_at)
  values (%L, 'table', %L, %L, 1140, 1260, 4, now())$$, pg_temp.uid('carol'), pg_temp.fa('T'), pg_temp.day(2)),
  'carol asks about a table for 4 at Test Table Place, 7pm to 9pm, in two days');
select is((select expires_at from public.freed_alerts where user_id = pg_temp.uid('carol') and day = pg_temp.day(2)),
  pg_temp.at(2, '21:01'), 'the alert ends with its window, in Nairobi time');
select throws_ok(format($$insert into public.freed_alerts (user_id, kind, place_id, day, from_min, to_min, party_size, expires_at)
  values (%L, 'table', %L, %L, 600, 700, 2, now())$$, pg_temp.uid('carol'), pg_temp.fa('T'), pg_temp.day(2)),
  '23505', null, 'one alert on per place and day');
select lives_ok(format($$insert into public.freed_alerts (user_id, kind, event_id, expires_at) values (%L, 'ticket', %L, now())$$,
  pg_temp.uid('carol'), pg_temp.fa('E')), 'carol asks about tickets for the sold-out night');
select lives_ok(format($$insert into public.freed_alerts (user_id, kind, place_id, day, from_min, to_min, party_size, expires_at)
  values (%L, 'table', %L, %L, 1140, 1260, 2, now())$$, pg_temp.uid('carol'), pg_temp.fa('H'), pg_temp.day(2)),
  'a third alert is fine');
select throws_like(format($$insert into public.freed_alerts (user_id, kind, place_id, day, from_min, to_min, party_size, expires_at)
  values (%L, 'table', %L, %L, 1140, 1260, 2, now())$$, pg_temp.uid('carol'), pg_temp.fa('T'), pg_temp.day(5)),
  'freed_alert_limit%', 'a fourth is refused');

-- 4. Only "off" may change a row ----------------------------------------------------------------------
select throws_ok(format($$update public.freed_alerts set party_size = 9 where user_id = %L and place_id = %L$$, pg_temp.uid('carol'), pg_temp.fa('H')),
  '42501', null, 'an alert cannot be changed');
select lives_ok(format($$update public.freed_alerts set off_at = now() where user_id = %L and place_id = %L$$, pg_temp.uid('carol'), pg_temp.fa('H')),
  'it can be switched off');
select throws_ok(format($$update public.freed_alerts set off_at = now() where user_id = %L and place_id = %L$$, pg_temp.uid('carol'), pg_temp.fa('H')),
  '42501', null, 'and only once');
select pg_temp.service();
select throws_ok($$delete from public.freed_alerts$$, '42501', null, 'the service key cannot delete alerts');
reset role;
select lives_ok(format($$insert into public.freed_alerts (user_id, kind, place_id, day, from_min, to_min, party_size, expires_at)
  values (%L, 'table', %L, %L, 1140, 1260, 2, now())$$, pg_temp.uid('carol'), pg_temp.fa('T'), pg_temp.day(5)),
  'with one off, a new one fits');

-- Others asking about the same table: bob is in the plan whose booking is cancelled; dave wants a bigger
-- table; fran wants another window; sam is the stranger whose alert fits.
insert into public.freed_alerts (user_id, kind, place_id, day, from_min, to_min, party_size, expires_at) values
  (pg_temp.uid('bob'),  'table', pg_temp.fa('T'), pg_temp.day(2), 1140, 1260, 2, now()),
  (pg_temp.uid('dave'), 'table', pg_temp.fa('T'), pg_temp.day(2), 1140, 1260, 8, now()),
  (pg_temp.uid('fran'), 'table', pg_temp.fa('T'), pg_temp.day(2), 720, 840, 2, now()),
  (pg_temp.uid('sam'),  'table', pg_temp.fa('T'), pg_temp.day(2), 1200, 1200, 4, now());

-- 5. A table frees up ---------------------------------------------------------------------------------
insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, confirmed_by, requested_slot, confirmed_slot, party_size, code) values
  (pg_temp.fa('B1'), pg_temp.id('plan'), pg_temp.fa('T'), pg_temp.uid('alice'), 1, 'call_self', 'confirmed', 'user_reported',
   pg_temp.at(2, '20:00'), pg_temp.at(2, '20:00'), 6, 'TNL-PT28A');
select is((select count(*)::int from public.notifications where type = 'freed_up'), 0, 'a confirmed booking tells nobody');
update public.bookings set state = 'cancelled_by_user' where id = pg_temp.fa('B1');
select set_eq($$ select user_id from public.notifications where type = 'freed_up' $$,
  array[pg_temp.uid('carol'), pg_temp.uid('sam')],
  'cancelled: only the people whose day, window and party size fit hear it; not the plan, not a bigger table, not another window');
select is((select payload from public.notifications where type = 'freed_up' and user_id = pg_temp.uid('carol')),
  jsonb_build_object('kind', 'table', 'alertId', (select id from public.freed_alerts where user_id = pg_temp.uid('carol') and place_id = pg_temp.fa('T') and day = pg_temp.day(2)),
                     'placeId', pg_temp.fa('T'), 'when', pg_temp.at(2, '20:00'), 'tz', 'Africa/Nairobi', 'partySize', 4,
                     'expiresAt', now() + interval '6 hours'),
  'the payload carries the alert, the place, the time and her own party size, nothing about who cancelled');
select ok((select bool_and(n.dedupe_key = 'freed_up:table:' || md5(pg_temp.fa('B1')::text || ':' || (n.payload ->> 'alertId'))
                          and n.dedupe_key not like '%' || pg_temp.fa('B1')::text || '%')
             from public.notifications n where n.type = 'freed_up'),
  'one per freed slot per person; the booking ID is not written into their rows');

-- A place under a takedown request sends nothing.
insert into public.freed_alerts (user_id, kind, place_id, day, from_min, to_min, party_size, expires_at)
select pg_temp.uid('mo'), 'table', pg_temp.fa('T'), pg_temp.day(2), 1140, 1260, 2, now();
insert into public.bookings (id, plan_id, place_id, requested_by, attempt, route, state, confirmed_by, requested_slot, confirmed_slot, party_size, code) values
  (pg_temp.fa('B2'), null, pg_temp.fa('T'), pg_temp.uid('vince'), 1, 'call_self', 'confirmed', 'user_reported',
   pg_temp.at(2, '20:30'), pg_temp.at(2, '20:30'), 4, 'TNL-PT28B');
-- An open takedown request holds the place at once.
insert into public.takedown_requests (channel, scope, received_at, state, targets)
values ('email', 'item', now(), 'received', jsonb_build_array(jsonb_build_object('table', 'places', 'id', pg_temp.fa('T')::text)));
select ok(not private.place_takes_plansy_bookings(pg_temp.fa('T')), 'a takedown request in hand stops the place offering alerts');
update public.bookings set state = 'cancelled_by_user' where id = pg_temp.fa('B2');
select is((select count(*)::int from public.notifications where dedupe_key like 'freed_up:table:%' and (payload ->> 'when')::timestamptz = pg_temp.at(2, '20:30')), 0,
  'a place under a takedown request sends nothing');

-- A walk-in held no table, so its cancellation frees nothing (the takedown request is still open, so use a fresh place).
insert into public.places (id, name, category, location, listing_status, status, booking_method, source_ids, city_id) values
  ('00000000-0000-4000-8000-0000000fa004', 'Test Second Table Place', 'food', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography,
   'live', 'open', 'whatsapp', '{}', (select id from public.cities where slug = 'nairobi'));
insert into public.freed_alerts (user_id, kind, place_id, day, from_min, to_min, party_size, expires_at)
values (pg_temp.uid('fran'), 'table', '00000000-0000-4000-8000-0000000fa004', pg_temp.day(3), 1140, 1260, 2, now());
insert into public.bookings (id, place_id, attempt, route, state, confirmed_by, requested_slot, confirmed_slot, party_size, code) values
  ('00000000-0000-4000-8000-0000000fa203', '00000000-0000-4000-8000-0000000fa004', 1, 'walk_in', 'confirmed', 'walk_in',
   pg_temp.at(3, '20:00'), pg_temp.at(3, '20:00'), 4, 'TNL-PT28C');
update public.bookings set state = 'cancelled_by_user' where id = '00000000-0000-4000-8000-0000000fa203';
select is((select count(*)::int from public.notifications where type = 'freed_up' and payload ->> 'placeId' = '00000000-0000-4000-8000-0000000fa004'), 0,
  'a cancelled walk-in frees no table');

-- 6. A ticket frees up --------------------------------------------------------------------------------
-- The event's venue is place T, still under the takedown request above: close it first.
delete from public.takedown_requests;
update public.events set status = 'scheduled' where id = pg_temp.fa('E');
select is((select count(*)::int from public.notifications where type = 'freed_up' and payload ->> 'kind' = 'ticket' and user_id = pg_temp.uid('carol')), 1,
  'back on sale: the person who asked hears it once');
select is((select payload ->> 'eventId' from public.notifications where type = 'freed_up' and payload ->> 'kind' = 'ticket'), pg_temp.fa('E')::text,
  'the ticket alert names the event');
update public.events set status = 'sold_out' where id = pg_temp.fa('E');
update public.events set listing_status = 'hidden' where id = pg_temp.fa('E');
update public.events set status = 'scheduled' where id = pg_temp.fa('E');
select is((select count(*)::int from public.notifications where type = 'freed_up' and payload ->> 'kind' = 'ticket'), 1,
  'a hidden event sends nothing when it comes back on sale');

-- 7. The account goes, its alerts go ------------------------------------------------------------------
select ok(exists (select 1 from pg_constraint where conrelid = 'public.freed_alerts'::regclass and contype = 'f'
                   and confrelid = 'public.users'::regclass and confdeltype = 'c'),
  'alerts are deleted with the account');

select * from finish();
rollback;
