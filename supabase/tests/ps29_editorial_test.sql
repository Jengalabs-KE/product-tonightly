-- ps29: the editorial lane. What the database keeps true whichever path writes (the API, the admin
-- console or a service-key script): who may run the five actions and that each is logged, the reason,
-- duplicates, the area and the venue checks, 10 to 20 picks to publish, the month in Nairobi time,
-- a removal that keeps a live month showing, and a removed place losing its picks while a hidden one keeps them.
-- Made-up places and areas only ("Test ..."); rolled back at the end.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Made-up world ----------------------------------------------------------------------------------------
create or replace function pg_temp.ed(name text) returns uuid language sql immutable as $$
  select case name
    when 'area' then '00000000-0000-4000-8000-0000000eda01'::uuid
    when 'other_area' then '00000000-0000-4000-8000-0000000eda02'::uuid
  end
$$;
-- Place n (1 to 30) in the test area; 31 and up in the other area.
create or replace function pg_temp.pl(n int) returns uuid language sql immutable as $$
  select format('00000000-0000-4000-8000-0000000ed%s', lpad(n::text, 3, '0'))::uuid
$$;

insert into public.areas (id, city_id, slug, name)
select pg_temp.ed('area'), id, 'test-editorial-area', 'Test Editorial Area' from public.cities where slug = 'nairobi';
insert into public.areas (id, city_id, slug, name)
select pg_temp.ed('other_area'), id, 'test-editorial-other', 'Test Editorial Other Area' from public.cities where slug = 'nairobi';

insert into public.places (id, name, category, location, listing_status, status, source_ids, city_id, area_id, last_verified)
select pg_temp.pl(n), 'Test Editorial Place ' || n, 'food',
       extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, 'live', 'open', '{}',
       (select id from public.cities where slug = 'nairobi'),
       case when n <= 30 then pg_temp.ed('area') else pg_temp.ed('other_area') end,
       now() - interval '3 days'
from generate_series(1, 32) n;

-- Places that fail one check each.
update public.places set status = 'closed_permanently' where id = pg_temp.pl(25);
update public.places set last_verified = null where id = pg_temp.pl(26);
update public.places set last_verified = now() - interval '91 days' where id = pg_temp.pl(27);
insert into public.venue_messaging_optins (place_id, whatsapp_number, opted_in_at, how, evidence_ref, paused)
values (pg_temp.pl(28), '+000 test', now(), 'claim_flow', 'test', true);
insert into public.takedown_requests (channel, scope, received_at, state, targets)
values ('email', 'item', now(), 'received', jsonb_build_array(jsonb_build_object('table', 'places', 'id', pg_temp.pl(29)::text)));

create temp table m as select private.editorial_month(pg_temp.ed('area')) as this_month;
grant select on m to public;
create or replace function pg_temp.month(offset_months int default 0) returns date language sql stable as $$
  select (this_month + make_interval(months => offset_months))::date from m
$$;

create or replace function pg_temp.add(who text, n int, reason text default 'A test reason for this pick.', months int default 0) returns jsonb
language sql as $$
  select private.admin_editorial_add(pg_temp.uid(who), pg_temp.ed('area'), pg_temp.month(months), pg_temp.pl(n), reason)
$$;

-- 1. Rights ------------------------------------------------------------------------------------------
select is(pg_temp.try(w, 'insert into public.editorial_picks default values'), '42501', format('%s cannot write picks directly', w))
from unnest(array['anon', 'carol', 'sam', 'fran']) w;
select is(pg_temp.try(w, 'update public.editorial_picks set reason = reason'), '42501', format('%s cannot change picks directly', w))
from unnest(array['anon', 'carol', 'sam']) w;
select is(pg_temp.try(w, 'delete from public.editorial_picks'), '42501', format('%s cannot delete picks directly', w))
from unnest(array['anon', 'carol', 'sam']) w;
select ok(not has_function_privilege(r, f, 'EXECUTE'), format('%s cannot call %s', r, f))
from unnest(array['anon', 'authenticated']) r,
     unnest(array['private.admin_editorial_add(uuid, uuid, date, uuid, text)', 'private.admin_editorial_edit(uuid, uuid, text)',
                  'private.admin_editorial_remove(uuid, uuid, text)', 'private.admin_editorial_publish(uuid, uuid, date)',
                  'private.admin_editorial_unpublish(uuid, uuid, date, text)', 'private.editorial_showable(uuid, uuid)',
                  'private.editorial_problems(uuid, uuid)']) f;
select ok(has_function_privilege('service_role', 'private.admin_editorial_add(uuid, uuid, date, uuid, text)', 'EXECUTE')
          and has_function_privilege('service_role', 'private.editorial_showable(uuid, uuid)', 'EXECUTE'),
          'the service key runs the actions and the read check');
select is(pg_temp.try('carol', format('select private.admin_editorial_add(%L, %L, %L, %L, %L)', pg_temp.uid('carol'), pg_temp.ed('area'),
          pg_temp.month(), pg_temp.pl(1), 'A test reason for this pick.')), '42501', 'a signed-in user cannot call an action through SQL');

-- 2. Only curator and founder; each action is logged ----------------------------------------------------
select throws_ok($$ select pg_temp.add('mo', 1) $$, '42501', null, 'a moderator cannot add a pick');
select throws_ok($$ select pg_temp.add('carol', 1) $$, '42501', null, 'a signed-in user cannot add a pick');
select throws_ok(format('select private.admin_editorial_add(%L, %L, %L, %L, %L)', gen_random_uuid(), pg_temp.ed('area'), pg_temp.month(),
                        pg_temp.pl(1), 'A test reason for this pick.'), '42501', null, 'an unknown person cannot add a pick');
select lives_ok($$ select pg_temp.add('sam', 1, '   A curator''s   reason, with spaces.   ') $$, 'a curator adds a pick');
select lives_ok($$ select pg_temp.add('fran', 2) $$, 'the founder adds a pick');
select is((select reason from public.editorial_picks where place_id = pg_temp.pl(1)), 'A curator''s reason, with spaces.',
          'the reason is stored trimmed, with runs of spaces made one');
select is((select count(*)::int from public.audit_log where action = 'admin.editorial.add' and target_table = 'editorial_picks'), 2,
          'each add writes an audit row');
select is((select actor from public.audit_log where action = 'admin.editorial.add' and detail ->> 'place_id' = pg_temp.pl(1)::text),
          pg_temp.uid('sam'), '...naming the staff member who did it');
select is((select detail ->> 'staff_role' from public.audit_log where action = 'admin.editorial.add' and detail ->> 'place_id' = pg_temp.pl(2)::text),
          'founder', '...and their role');

-- 3. The reason ----------------------------------------------------------------------------------------
select throws_ok($$ select pg_temp.add('sam', 3, null) $$, '22023', 'a reason is required', 'no reason is refused');
select throws_ok($$ select pg_temp.add('sam', 3, '      ') $$, '22023', 'a reason is required', 'a blank reason is refused');
select throws_ok($$ select pg_temp.add('sam', 3, '  Too short  ') $$, '22023', 'the reason is too short (10 characters at least)',
                 'a reason under 10 characters (after trimming) is refused');
select throws_ok(format('select pg_temp.add(%L, 3, %L)', 'sam', repeat('x', 201)), '22023', 'the reason is too long (200 characters at most)',
                 'a reason over 200 characters is refused');
select lives_ok(format('select pg_temp.add(%L, 3, %L)', 'sam', repeat('x', 200)), 'a 200-character reason is fine');
select throws_ok($$ insert into public.editorial_picks (area_id, month, place_id, reason, position)
                    values (pg_temp.ed('area'), pg_temp.month(), pg_temp.pl(4), ' padded reason here ', 4) $$,
                 '23514', null, 'the table itself refuses an untrimmed reason');
select throws_ok($$ insert into public.editorial_picks (area_id, month, place_id, reason, position)
                    values (pg_temp.ed('area'), pg_temp.month(), pg_temp.pl(4), 'short', 4) $$,
                 '23514', null, 'the table itself refuses a short reason');
select throws_ok(format('select private.admin_editorial_edit(%L, %L, %L)', pg_temp.uid('sam'),
                        (select id from public.editorial_picks where place_id = pg_temp.pl(1)), 'nope'),
                 '22023', 'the reason is too short (10 characters at least)', 'an edit keeps the reason rule');
select lives_ok(format('select private.admin_editorial_edit(%L, %L, %L)', pg_temp.uid('sam'),
                       (select id from public.editorial_picks where place_id = pg_temp.pl(1)), 'A better reason for this month.'),
                'a curator edits a reason');
select is((select count(*)::int from public.audit_log where action = 'admin.editorial.edit'), 1, 'the edit is logged');

-- 4. Duplicates, area and venue checks -----------------------------------------------------------------
select throws_ok($$ select pg_temp.add('sam', 1) $$, '55000', 'that place is already picked for this area and month', 'no place twice in a month');
select throws_ok($$ insert into public.editorial_picks (area_id, month, place_id, reason, position)
                    values (pg_temp.ed('area'), pg_temp.month(), pg_temp.pl(1), 'A test reason for this pick.', 20) $$,
                 '23505', null, 'the table itself refuses a place twice in a month');
select lives_ok($$ select pg_temp.add('sam', 1, 'A test reason for this pick.', 1) $$, 'the same place may be picked again next month');
select throws_ok($$ select pg_temp.add('sam', 31) $$, '22023', 'place refused: it is not in this area', 'a place in another area is refused');
select throws_ok($$ insert into public.editorial_picks (area_id, month, place_id, reason, position)
                    values (pg_temp.ed('area'), pg_temp.month(), pg_temp.pl(31), 'A test reason for this pick.', 19) $$,
                 '22023', 'that place is not in this area', 'the table itself refuses a place outside the area');
select throws_ok($$ select pg_temp.add('sam', 25) $$, '22023', 'place refused: it is closed permanently', 'a closed place is refused');
select throws_ok($$ select pg_temp.add('sam', 26) $$, '22023', 'place refused: no person has checked it yet', 'an unchecked place is refused');
select throws_ok($$ select pg_temp.add('sam', 27) $$, '22023',
                 'place refused: its last check was 91 days ago, and picks need a check within 90 days', 'a stale check is refused');
select throws_ok($$ select pg_temp.add('sam', 28) $$, '22023', 'place refused: the venue opted out or paused', 'a paused venue is refused');
select throws_ok($$ select pg_temp.add('sam', 29) $$, '22023', 'place refused: a takedown request covers it', 'a place under takedown is refused');
select throws_ok(format('select private.admin_editorial_add(%L, %L, %L, %L, %L)', pg_temp.uid('sam'), pg_temp.ed('area'), pg_temp.month(),
                        pg_temp.id('P2'), 'A test reason for this pick.'), '22023', null, 'a hidden listing is refused');

-- 5. The month: this one and the next two, in the city's time zone --------------------------------------
select is(private.editorial_month(pg_temp.ed('area'), '2026-12-31 20:59:59+00'), '2026-12-01'::date, 'one second before midnight in Nairobi is still December');
select is(private.editorial_month(pg_temp.ed('area'), '2026-12-31 21:00:00+00'), '2027-01-01'::date, 'midnight in Nairobi (21:00 UTC) is January');
select throws_ok($$ select pg_temp.add('sam', 5, 'A test reason for this pick.', -1) $$, '22023', 'that month has ended', 'a past month is refused');
select throws_ok($$ select pg_temp.add('sam', 5, 'A test reason for this pick.', 3) $$, '22023', 'you can prepare at most 2 months ahead',
                 'three months ahead is refused');
select throws_ok(format('select private.admin_editorial_add(%L, %L, %L, %L, %L)', pg_temp.uid('sam'), pg_temp.ed('area'),
                        pg_temp.month() + 14, pg_temp.pl(5), 'A test reason for this pick.'), '22023', 'pick a month', 'a mid-month date is refused');

-- 6. 10 to 20 to publish ---------------------------------------------------------------------------------
-- This month has places 1, 2, 3. Add 4 to 9: nine picks.
select is((select count(*)::int from (select pg_temp.add('sam', n) from generate_series(4, 9) n) x), 6, 'six more picks added');
select is((select count(*)::int from public.editorial_picks where area_id = pg_temp.ed('area') and month = pg_temp.month()), 9, 'nine picks');
select throws_ok(format('select private.admin_editorial_publish(%L, %L, %L)', pg_temp.uid('sam'), pg_temp.ed('area'), pg_temp.month()),
                 '55000', 'too few picks to publish: 9 of at least 10', 'publish is refused with 9 picks');
select throws_ok(format('select private.admin_editorial_publish(%L, %L, %L)', pg_temp.uid('mo'), pg_temp.ed('area'), pg_temp.month()),
                 '42501', null, 'a moderator cannot publish');
select lives_ok($$ select pg_temp.add('sam', 10) $$, 'a tenth pick');
select is(pg_temp.rows('anon', 'select 1 from public.editorial_picks'), 0::bigint, 'nothing shows before publishing');
select is(pg_temp.rows('carol', 'select 1 from public.editorial_picks'), 0::bigint, '...to anyone signed in either');
select is(pg_temp.rows('mo', 'select 1 from public.editorial_picks'), 0::bigint, '...or to a moderator');
select is(pg_temp.rows('sam', 'select 1 from public.editorial_picks'), 11::bigint, 'curators see their drafts');
select lives_ok(format('select private.admin_editorial_publish(%L, %L, %L)', pg_temp.uid('sam'), pg_temp.ed('area'), pg_temp.month()),
                'publish is allowed with 10 picks');
select is((select count(*)::int from public.editorial_picks where area_id = pg_temp.ed('area') and month = pg_temp.month() and published), 10,
          'all ten are published');
select is((select count(*)::int from public.audit_log where action = 'admin.editorial.publish'), 1, 'publishing is logged');
select is(pg_temp.rows('anon', 'select 1 from public.editorial_picks'), 10::bigint, 'visitors read the published picks');
select throws_ok(format('select private.admin_editorial_publish(%L, %L, %L)', pg_temp.uid('sam'), pg_temp.ed('area'), pg_temp.month()),
                 '55000', 'this month is already published', 'a month is published once');

-- Next month: place 1 is there already; fill to 20, then the 21st is refused.
select is((select count(*)::int from (select pg_temp.add('fran', n, 'A test reason for this pick.', 1) from generate_series(2, 20) n) x), 19,
          'nineteen more picks next month');
select is((select count(*)::int from public.editorial_picks where month = pg_temp.month(1)), 20, 'twenty picks next month');
select throws_ok($$ select pg_temp.add('sam', 21, 'A test reason for this pick.', 1) $$, '55000', 'the month is full (20 picks at most)',
                 'a 21st pick is refused');
select throws_ok($$ insert into public.editorial_picks (area_id, month, place_id, reason, position)
                    values (pg_temp.ed('area'), pg_temp.month(1), pg_temp.pl(21), 'A test reason for this pick.', 20) $$,
                 '55000', 'the month is full (20 picks at most)', 'the table itself refuses a 21st pick');
select lives_ok(format('select private.admin_editorial_publish(%L, %L, %L)', pg_temp.uid('fran'), pg_temp.ed('area'), pg_temp.month(1)),
                'publish is allowed with 20 picks');

-- Publishing checks every pick again: a place that closed since it was added blocks it.
select is((select count(*)::int from (select pg_temp.add('sam', n, 'A test reason for this pick.', 2) from generate_series(11, 20) n) x), 10,
          'ten picks the month after');
update public.places set status = 'closed_temporarily' where id = pg_temp.pl(11);
select throws_ok(format('select private.admin_editorial_publish(%L, %L, %L)', pg_temp.uid('sam'), pg_temp.ed('area'), pg_temp.month(2)),
                 '55000', null, 'a pick that closed since it was added blocks publishing');
update public.places set status = 'open' where id = pg_temp.pl(11);

-- 7. Read time: a closed place drops out of what visitors see -----------------------------------------
update public.places set status = 'closed_temporarily' where id = pg_temp.pl(2);
select ok(not private.editorial_showable(pg_temp.pl(2), pg_temp.ed('area')), 'a closed place is not showable');
select ok(private.editorial_showable(pg_temp.pl(3), pg_temp.ed('area')), 'an open, live place in the area is');
select ok(not private.editorial_showable(pg_temp.pl(3), pg_temp.ed('other_area')), '...but not in another area');
update public.places set status = 'open' where id = pg_temp.pl(2);

-- 8. Removing from a live month keeps the rest showing -------------------------------------------------
select is(
  private.admin_editorial_remove(pg_temp.uid('sam'), (select id from public.editorial_picks where place_id = pg_temp.pl(5) and month = pg_temp.month()),
                                 'Closed for renovation') ->> 'below_minimum',
  'true', 'removing from a live month of 10 says it is now below the minimum');
select is((select count(*)::int from public.editorial_picks where month = pg_temp.month() and published), 9, '...and the other nine stay published');
select is(pg_temp.rows('anon', format('select 1 from public.editorial_picks where month = %L', pg_temp.month())), 9::bigint, '...and keep showing');
select is((select array_agg(position order by position) from public.editorial_picks where month = pg_temp.month()),
          array[1, 2, 3, 4, 5, 6, 7, 8, 9]::smallint[], 'positions close up with no gap');
select throws_ok(format('select private.admin_editorial_remove(%L, %L, %L)', pg_temp.uid('sam'),
                        (select id from public.editorial_picks where place_id = pg_temp.pl(6) and month = pg_temp.month()), ''),
                 '22023', null, 'a removal needs a reason');
select is((select count(*)::int from public.audit_log where action = 'admin.editorial.remove'), 1, 'the removal is logged');

-- 9. A hidden place keeps its picks; a removed or purged place loses them ---------------------------------
create temp table ed_pos as
  select position from public.editorial_picks where place_id = pg_temp.pl(6) and month = pg_temp.month();
update public.places set listing_status = 'hidden' where id = pg_temp.pl(6);
select is((select count(*)::int from public.editorial_picks where place_id = pg_temp.pl(6)), 2, 'a hidden place keeps its picks in both months');
select is(pg_temp.rows('anon', format('select 1 from public.editorial_picks where month = %L', pg_temp.month())), 8::bigint,
          '...but anon does not see it while hidden');
select is((select count(*)::int from public.audit_log where action = 'editorial.auto_remove' and detail ->> 'place_id' = pg_temp.pl(6)::text), 0,
          '...and no auto-remove audit row is written');
update public.places set listing_status = 'live' where id = pg_temp.pl(6);
select is(pg_temp.rows('anon', format('select 1 from public.editorial_picks where month = %L', pg_temp.month())), 9::bigint,
          'back to live, the pick shows again');
select is((select position from public.editorial_picks where place_id = pg_temp.pl(6) and month = pg_temp.month()), (select position from ed_pos),
          '...in the same position');
update public.places set listing_status = 'removed' where id = pg_temp.pl(6);
select is((select count(*)::int from public.editorial_picks where place_id = pg_temp.pl(6)), 0, 'a removed place loses every pick');
select ok((select count(*) from public.audit_log where action = 'editorial.auto_remove' and detail ->> 'place_id' = pg_temp.pl(6)::text) >= 1,
          '...with an audit row');
select is((select array_agg(position order by position) from public.editorial_picks where month = pg_temp.month()),
          array[1, 2, 3, 4, 5, 6, 7, 8]::smallint[], '...and the positions close up');
delete from public.places where id = pg_temp.pl(7);
select is((select count(*)::int from public.editorial_picks where place_id = pg_temp.pl(7)), 0, 'a purged place loses its picks');

-- 10. Unpublish -----------------------------------------------------------------------------------------
select throws_ok(format('select private.admin_editorial_unpublish(%L, %L, %L, %L)', pg_temp.uid('mo'), pg_temp.ed('area'), pg_temp.month(), 'Test'),
                 '42501', null, 'a moderator cannot unpublish');
select lives_ok(format('select private.admin_editorial_unpublish(%L, %L, %L, %L)', pg_temp.uid('sam'), pg_temp.ed('area'), pg_temp.month(),
                       'Test take-down'), 'a curator unpublishes');
select is(pg_temp.rows('anon', format('select 1 from public.editorial_picks where month = %L', pg_temp.month())), 0::bigint,
          'an unpublished month shows nothing');
select is((select count(*)::int from public.audit_log where action = 'admin.editorial.unpublish'), 1, 'unpublishing is logged');

select * from finish();
rollback;
