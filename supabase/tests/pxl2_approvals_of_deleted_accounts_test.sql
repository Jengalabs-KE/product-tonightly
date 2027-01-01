-- pxL2: what a deleted account approved loses the name and the notes, once it is used or has run out, and nothing
-- else changes. A connection that is cut in the middle is part 7 of supabase/scripts/concurrency-check.sh.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.sweep() returns jsonb language sql as $$ select private.retention_sweep() $$;
-- What the sheet of a table booking holds, and what may stay of it.
create or replace function pg_temp.sheet(who text) returns jsonb language sql as $$
  select jsonb_build_object('placeId', pg_temp.id('P1'), 'requestedSlot', '2026-12-04T17:00:00.000Z', 'windowStart', '2026-12-04T16:30:00+00:00',
                            'windowEnd', null, 'partySize', 3, 'tableName', 'Made-up ' || who, 'notes', 'Made-up note of ' || who)
$$;
create or replace function pg_temp.left_of_sheet() returns jsonb language sql as $$
  select jsonb_build_object('placeId', pg_temp.id('P1'), 'requestedSlot', '2026-12-04T17:00:00.000Z', 'windowStart', '2026-12-04T16:30:00+00:00', 'partySize', 3)
$$;

-- What may stay ------------------------------------------------------------------------------------------------
select is(private.approval_kept(pg_temp.sheet('x')), pg_temp.left_of_sheet(), 'the place, the times and the number of people stay; the name and the notes do not');
select is(private.approval_kept('{"place_id": "00000000-0000-4000-8000-0000000000e1", "slot": "2026-12-04T17:00:00+03", "head_count": 5, "confirm_by": "2026-12-04 12:00:00Z"}'),
          '{"place_id": "00000000-0000-4000-8000-0000000000e1", "slot": "2026-12-04T17:00:00+03", "head_count": 5, "confirm_by": "2026-12-04 12:00:00Z"}'::jsonb,
          'so do those of a hold');
select is(private.approval_kept(d::jsonb), '{}'::jsonb, 'nothing typed stays: ' || d) from unnest(array[
  '{"guest": "Made-up name", "message": "Made-up words", "table_name": "Made-up name", "tablename": "x", "TableName": "x"}',
  '{"placeId": "Made-up name", "slot": "for Made-up name", "windowStart": "2026-12-04T17:00:00Z Made-up name", "partySize": "Made-up name"}',
  '{"partySize": 254700000000, "head_count": 3.5, "slot": 20261204, "placeId": {"tableName": "Made-up name"}, "windowEnd": ["Made-up name"]}',
  '{"slot": "2026-12-04T17:00:00Z\nMade-up name", "placeId": "00000000-0000-4000-8000-0000000000e1\nMade-up name"}',
  '["Made-up name"]', '"Made-up name"', 'null', '{}']) d;

-- The made-up set -----------------------------------------------------------------------------------------------
-- bob is deleted tonight and alice was deleted before this step; dave stays; carol only waits to be deleted.
create temp table a (n text primary key, who text not null, id uuid not null default gen_random_uuid());
create or replace function pg_temp.approve(n text, who text, p_expires interval, p_used interval default null, p_stopped interval default null,
                                           p_details jsonb default null) returns void language plpgsql as $$
declare i uuid := gen_random_uuid();
begin
  insert into a values (n, who, i);
  insert into public.user_approvals (id, user_id, action, target_table, target_id, details, details_hash, expires_at, used_at, stopped_at, created_at, updated_at)
  values (i, pg_temp.uid(who), 'booking_send', 'bookings', pg_temp.id('booking'), coalesce(p_details, pg_temp.sheet(who)),
          private.approval_hash(coalesce(p_details, pg_temp.sheet(who))), now() + p_expires, now() + p_used, now() + p_stopped, now() - interval '2 days', now() - interval '2 days');
end $$;
alter table public.user_approvals disable trigger user_approvals_insert;
do $$
declare who text;
begin
  foreach who in array array['alice', 'bob', 'carol', 'dave'] loop
    perform pg_temp.approve(who || ' used', who, '-1 day', '-25 hours');
    perform pg_temp.approve(who || ' used, time left', who, '20 minutes', '-1 minute');
    perform pg_temp.approve(who || ' run out', who, '-1 second');
    perform pg_temp.approve(who || ' open', who, '20 minutes');
    perform pg_temp.approve(who || ' revoked, time left', who, '20 minutes', null, '-1 minute');
    perform pg_temp.approve(who || ' revoked, run out', who, '-1 day', null, '-25 hours');
    perform pg_temp.approve(who || ' at its last moment', who, '0');
    perform pg_temp.approve(who || ' nothing typed', who, '-1 day', null, null, pg_temp.left_of_sheet());
  end loop;
end $$;
alter table public.user_approvals enable trigger user_approvals_insert;

select private.delete_account(pg_temp.uid('alice'));
update public.users set deleted_at = now() + interval '6 days' where id = pg_temp.uid('carol');
select is(count(*)::int, 8, 'deleting an account alone leaves all it approved as it was')
  from public.user_approvals u join a on a.id = u.id
 where a.who = 'alice' and (u.details = pg_temp.sheet('alice') or a.n = 'alice nothing typed');

-- The columns of a row other than the three the clean-up may change.
create or replace function pg_temp.rest(u public.user_approvals) returns jsonb language sql as $$
  select to_jsonb(u) - 'details' - 'details_hash' - 'updated_at' $$;
create temp table before as select u.id, u.details, to_jsonb(u) as whole, pg_temp.rest(u) as rest from public.user_approvals u;
create temp table venue_before as
  select (select jsonb_agg(to_jsonb(p) order by p.id) from public.places p) as places,
         (select jsonb_agg(to_jsonb(b) order by b.id) from public.bookings b) as bookings,
         (select jsonb_agg(to_jsonb(s) order by s.place_id, s.user_id) from public.venue_staff s) as staff;
create or replace function pg_temp.changed() returns text language sql as $$
  select string_agg(a.n, ', ' order by a.n) from before b join a on a.id = b.id
    left join public.user_approvals u on u.id = b.id where to_jsonb(u) is distinct from b.whole
$$;
create or replace function pg_temp.names_left(p_who text) returns text language sql as $$
  select string_agg(a.n, ', ' order by a.n) from public.user_approvals u join a on a.id = u.id
   where a.who = p_who and (u.details ? 'tableName' or u.details ? 'notes')
$$;

-- A stop in the middle -------------------------------------------------------------------------------------------
create sequence pg_temp.nth;
create function pg_temp.stop_at_third() returns trigger language plpgsql as $$
begin
  if nextval('pg_temp.nth') = 3 then raise exception 'made-up stop'; end if;
  return new;
end $$;
create trigger zz_made_up_stop after update on public.user_approvals for each row execute function pg_temp.stop_at_third();
create temp table stopped as select pg_temp.sweep() as r;
select is((select r ->> 'user_approvals.details' from stopped), 'failed: made-up stop', 'the step stops at its third row, and the log says it failed');
select is((select count(*)::int from public.users where id = pg_temp.uid('bob')), 1, 'bob is not due yet');
select is(pg_temp.changed(), null, 'a stop in the middle loses nothing: every approval is as it was');
drop trigger zz_made_up_stop on public.user_approvals;

-- The next run makes it good, and takes the account that is due tonight -----------------------------------------
update public.users set deleted_at = now() - interval '1 minute' where id = pg_temp.uid('bob');
create temp table night as select pg_temp.sweep() as r;
select is((select r ->> 'users.deleted' from night), '1', 'bob goes tonight');
select is((select r ->> 'user_approvals.details' from night), '8', 'the log counts what was cleared: four of the account deleted before, four of the one deleted tonight');
select is(pg_temp.changed(),
          'alice revoked, run out, alice run out, alice used, alice used, time left, bob revoked, run out, bob run out, bob used, bob used, time left',
          'only what is used or has run out, and only of accounts that are gone');
select is(pg_temp.names_left('bob'), 'bob at its last moment, bob open, bob revoked, time left', 'what still has time left keeps its name, also a revoked one');
select is((select count(*)::int from public.user_approvals u join a on a.id = u.id join before b on b.id = u.id
            where a.n in ('alice used', 'alice used, time left', 'alice run out', 'alice revoked, run out', 'bob used', 'bob used, time left', 'bob run out', 'bob revoked, run out')
              and u.details = pg_temp.left_of_sheet() and pg_temp.rest(u) = b.rest
              and u.details_hash = private.approval_hash(pg_temp.left_of_sheet())), 8,
          'what stays: that it was given, for what and when. The code made from the old words is gone too');
select is((select count(*)::int from public.user_approvals u where u.target_id = pg_temp.id('booking') and u.user_id = pg_temp.uid('dave')
             and u.details = pg_temp.sheet('dave')), 7, 'two people approved the same booking: the one who stays keeps theirs whole');
select is((select count(*)::int from public.user_approvals u where u.user_id = pg_temp.uid('carol') and u.details = pg_temp.sheet('carol')), 7,
          'an account that only waits to be deleted keeps everything');
select ok((select v.places = (select jsonb_agg(to_jsonb(p) order by p.id) from public.places p)
              and v.staff = (select jsonb_agg(to_jsonb(s) order by s.place_id, s.user_id) from public.venue_staff s)
              and v.bookings = (select jsonb_agg(to_jsonb(b) order by b.id) from public.bookings b) from venue_before v),
          'the venue, its staff and the booking are as they were');
select is((select count(*)::int from public.audit_log where action = 'retention_sweep' and detail::text ilike '%made-up%' and detail::text not like '%made-up stop%'), 0,
          'the log has a count and no name');
select is((select detail ->> 'user_approvals.details' from public.audit_log where action = 'retention_sweep' order by seq desc limit 1), '8', '...the count is there');

-- Again the same night -------------------------------------------------------------------------------------------
create temp table after_first as select u.id, to_jsonb(u) as whole from public.user_approvals u;
select is(pg_temp.sweep() ->> 'user_approvals.details', '0', 'a second run finds nothing to do');
select is((select count(*)::int from after_first f join public.user_approvals u on u.id = f.id where to_jsonb(u) is distinct from f.whole), 0, '...and changes nothing');

-- An open one goes by itself when it is over ---------------------------------------------------------------------
select ok(private.use_approval((select id from a where n = 'bob open'), pg_temp.uid('bob'), 'booking_send', 'bookings', pg_temp.id('booking'), pg_temp.sheet('bob')),
          'an approval that is still open can be used with exactly what was shown');
select is(pg_temp.sweep() ->> 'user_approvals.details', '1', 'once used, the next run clears it');
alter table public.user_approvals disable trigger user_approvals_guard;
update public.user_approvals set expires_at = now() - interval '1 second' where expires_at >= now();
alter table public.user_approvals enable trigger user_approvals_guard;
select is(pg_temp.names_left('bob'), 'bob at its last moment, bob revoked, time left', 'two are left');
select is(pg_temp.sweep() ->> 'user_approvals.details', '5', 'and the rest when their time has run out: two of bob, three of alice');
select is(coalesce(pg_temp.names_left('bob'), '') || coalesce(pg_temp.names_left('alice'), ''), '', 'no name or note of a deleted account is left');
select is((select count(*)::int from public.user_approvals u join a on a.id = u.id where a.who in ('carol', 'dave') and u.details <> pg_temp.sheet(a.who)
             and a.n not like '%nothing typed'), 0, 'the others keep theirs, run out or not');

-- Nobody else can do it, and the clean-up can do no more ---------------------------------------------------------
create or replace function pg_temp.st(sql text) returns text language plpgsql as $$
begin execute sql; return 'ok'; exception when others then return sqlstate; end $$;
alter table public.user_approvals disable trigger user_approvals_insert;
select pg_temp.approve('bob again', 'bob', '-1 day');
select pg_temp.approve('bob open again', 'bob', '10 minutes');
alter table public.user_approvals enable trigger user_approvals_insert;
create or replace function pg_temp.clear(n text, extra text default '') returns text language sql as $$
  select pg_temp.st(format('update public.user_approvals set details = private.approval_kept(details)%s where id = %L', extra, (select id from a where a.n = clear.n))) $$;
select is(pg_temp.clear('bob again'), '42501', 'outside the clean-up the details cannot be changed');
select set_config('tonightly.audit_retention', 'on', true);
select is(pg_temp.try('service', format('update public.user_approvals set details = private.approval_kept(details) where id = %L', (select id from a where n = 'bob again'))), '42501',
          'the service key cannot change them either');
select is(pg_temp.clear('bob open again'), '42501', 'inside the clean-up: not one that is still open');
select is(pg_temp.clear('dave used'), '42501', '...not one of an account that stays');
select is(pg_temp.clear('carol used'), '42501', '...nor of one that only waits to be deleted');
select is(pg_temp.st(format($q$update public.user_approvals set details = '{"tableName": "Somebody else"}' where id = %L$q$, (select id from a where n = 'bob again'))), '42501',
          '...not to other words');
select is(pg_temp.clear('bob again', ', user_id = gen_random_uuid()'), '42501', '...and nothing else with it');
select is(pg_temp.clear('bob again'), 'ok', '...only this');
select set_config('tonightly.audit_retention', 'off', true);
select is((select count(*)::int from unnest(array['public', 'anon', 'authenticated', 'service_role']) r
            where has_function_privilege(r, 'private.approval_kept(jsonb)', 'EXECUTE') or has_function_privilege(r, 'private.approval_guard()', 'EXECUTE')), 0,
          'nobody but the clean-up may run its helpers');
select ok(has_function_privilege('service_role', 'private.retention_sweep()', 'EXECUTE') and not has_function_privilege('authenticated', 'private.retention_sweep()', 'EXECUTE')
          and not has_function_privilege('anon', 'private.retention_sweep()', 'EXECUTE'), 'the worker runs the clean-up and nobody else may');

-- The copy of one's own data, and staff, show what is held --------------------------------------------------------
select is((select count(*)::int from jsonb_array_elements(private.export_user_data(pg_temp.uid('carol')) #> '{tables,user_approvals.user_id}') r
            where r -> 'details' = pg_temp.sheet('carol')), 7, 'the copy of somebody who waits to be deleted has their approvals whole');
create or replace function pg_temp.seen_by(who text, p_user uuid) returns text language plpgsql as $$
declare s text;
begin
  perform pg_temp.login(who);
  select count(*) || ' rows, ' || count(*) filter (where details ? 'tableName' or details ? 'notes') || ' with a name or note' into s
    from public.user_approvals where user_id = p_user;
  execute 'reset role';
  return s;
end $$;
select is(pg_temp.seen_by('fran', pg_temp.uid('alice')), '8 rows, 0 with a name or note', 'staff see that a deleted account approved, and no name or note');
select is(pg_temp.seen_by('fran', pg_temp.uid('dave')), '8 rows, 7 with a name or note', '...and those of an account that stays as they are');
select is(pg_temp.seen_by('dave', pg_temp.uid('alice')), '0 rows, 0 with a name or note', 'nobody else sees them');

-- The 7 years stay as they were -------------------------------------------------------------------------------------
alter table public.user_approvals disable trigger user_approvals_guard;
update public.user_approvals set created_at = now() - interval '7 years 1 day' where id = (select id from a where n = 'alice used');
update public.user_approvals set created_at = now() - interval '7 years' + interval '1 day' where id = (select id from a where n = 'alice run out');
alter table public.user_approvals enable trigger user_approvals_guard;
select is(pg_temp.sweep() ->> 'user_approvals', '1', 'a cleared approval goes after 7 years, not before');

-- The step again: nothing changes -------------------------------------------------------------------------------------
create temp table before_again as select pg_get_functiondef('private.retention_sweep()'::regprocedure) as s, pg_get_functiondef('private.approval_guard()'::regprocedure) as g,
  (select jsonb_agg(to_jsonb(u) order by u.id) from public.user_approvals u) as r;
select ok((select cardinality(statements) > 0 from supabase_migrations.schema_migrations where version = '20261224091000'), 'the step''s statements are on record');
alter table public.user_approvals disable trigger user_approvals_insert;
select pg_temp.approve('bob last', 'bob', '-1 day');
alter table public.user_approvals enable trigger user_approvals_insert;
select unnest(statements) from supabase_migrations.schema_migrations where version = '20261224091000' \gexec
select ok((select s = pg_get_functiondef('private.retention_sweep()'::regprocedure) and g = pg_get_functiondef('private.approval_guard()'::regprocedure)
             and r = (select jsonb_agg(to_jsonb(u) order by u.id) from public.user_approvals u where u.id <> (select id from a where n = 'bob last')) from before_again),
          'the step can run twice');
select is(pg_temp.names_left('bob'), 'bob last, bob open again', 'and clears nothing by itself');

select * from finish();
rollback;
