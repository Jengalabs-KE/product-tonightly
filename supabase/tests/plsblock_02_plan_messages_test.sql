-- pxblock 02: across a block, neither person reads the other's plan chat messages, nor the note and name on a
-- place they put forward
-- (made-up fixture people only). Plan P: Alice organises, Bob and Dave are in.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.plan_messages (plan_id, author_id, author_kind, kind, body) values
  (pg_temp.id('plan'), pg_temp.uid('alice'), 'user', 'text', 'Test message from Alice'),
  (pg_temp.id('plan'), pg_temp.uid('bob'), 'user', 'text', 'Test message from Bob'),
  (pg_temp.id('plan'), pg_temp.uid('dave'), 'user', 'text', 'Test message from Dave'),
  (pg_temp.id('plan'), null, 'system', 'locked', 'Test system line');
-- The shared fixture already holds one message from Bob in plan P, so count only this test's rows.
select is(pg_temp.rows('dave', format('select 1 from public.plan_messages where plan_id = %L and body like %L', pg_temp.id('plan'), 'Test %')), 5::bigint,
          'before a block, a member sees all five messages (four here plus the fixture''s)');

-- Dave blocks Bob. Both are still members of Alice's plan.
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.uid('dave'), pg_temp.uid('bob'));
select is(pg_temp.rows('dave', format('select 1 from public.plan_messages where author_id = %L', pg_temp.uid('bob'))), 0::bigint,
          'the person who blocked no longer sees the other''s message');
select is(pg_temp.rows('bob', format('select 1 from public.plan_messages where author_id = %L', pg_temp.uid('dave'))), 0::bigint,
          'the blocked person no longer sees the blocker''s message');
select is(pg_temp.rows('dave', format('select 1 from public.plan_messages where author_id = %L', pg_temp.uid('dave'))), 1::bigint,
          'each still sees their own message');
select is(pg_temp.rows('bob', format('select 1 from public.plan_messages where author_id = %L', pg_temp.uid('bob'))), 2::bigint,
          '...both of them (Bob has the fixture''s message and this test''s)');
select is(pg_temp.rows('dave', format('select 1 from public.plan_messages where kind = %L', 'locked')), 1::bigint,
          'a system message (no author) stays for the blocker');
select is(pg_temp.rows('bob', format('select 1 from public.plan_messages where kind = %L', 'locked')), 1::bigint,
          '...and for the blocked person');
select is(pg_temp.rows('alice', format('select 1 from public.plan_messages where plan_id = %L', pg_temp.id('plan'))), 5::bigint,
          'a third member (the organiser) still sees all five');
select is(pg_temp.rows('dave', format('select 1 from public.plan_messages where author_id = %L', pg_temp.uid('alice'))), 1::bigint,
          'the blocker still sees the third member''s message');

-- The old rule stays: a person who is not in the plan sees nothing.
select is(pg_temp.rows('carol', 'select 1 from public.plan_messages'), 0::bigint, 'a stranger still sees no plan messages');

-- A place Bob put forward, with names shown: the place stays, his note and name do not.
update public.plans set settings = coalesce(settings, '{}') || '{"show_pitched_by": true, "anonymous_pitches": false}' where id = pg_temp.id('plan');
update public.pitches set pitched_by = pg_temp.uid('bob'), note = 'Test note' where id = pg_temp.id('pitch');
select is(pg_temp.rows('dave', 'select 1 from public.plan_pitches'), 1::bigint, 'the blocker still sees the place');
select is(pg_temp.rows('dave', 'select 1 from public.plan_pitches where note is not null or pitched_by is not null'), 0::bigint, '...without the note or the name');
select is(pg_temp.rows('alice', 'select 1 from public.plan_pitches where note is not null and pitched_by is not null'), 1::bigint, 'a third member sees both');
select is(pg_temp.rows('bob', 'select 1 from public.plan_pitches where note is not null'), 1::bigint, 'and so does the person who wrote it');
select ok(not has_column_privilege('authenticated', 'public.pitches', 'note', 'select'), 'the note cannot be read from the table behind the view');

select * from finish();
rollback;
