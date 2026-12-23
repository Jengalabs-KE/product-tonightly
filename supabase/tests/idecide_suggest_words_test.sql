-- idecide-suggest: what a guest types on an "I decide" plan. Nobody but the API reads it, it goes with the
-- guest, the plan, the organiser's account and the 30 days, and a reported copy is for desk staff only and
-- stays for as long as its report. Made-up data only.
begin;
select * from no_plan();
\ir _fixtures.psql
delete from public.plan_guest_word_reports; -- count only this test's own (all of it is rolled back)

create or replace function pg_temp.g(n int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-0000000077a' || n)::uuid $$;
create or replace function pg_temp.p(n int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-0000000077b' || n)::uuid $$;
create or replace function pg_temp.words(n int) returns int language sql as $$ select count(*)::int from public.plan_guest_words where guest_id = pg_temp.g(n) $$;
-- What a text does when it is written: null when it is kept.
create or replace function pg_temp.write(t text) returns text language plpgsql as $$
begin
  insert into public.plan_guest_words (plan_id, guest_id, text) values (pg_temp.p(1), pg_temp.g(9), t);
  delete from public.plan_guest_words where guest_id = pg_temp.g(9);
  return null;
exception when others then return sqlstate; end $$;

insert into public.plans (id, organiser_id, title, plan_date) values
  (pg_temp.p(1), pg_temp.uid('alice'), 'Words plan', current_date + 3),
  (pg_temp.p(2), pg_temp.uid('alice'), 'Words plan to delete', current_date + 3),
  (pg_temp.p(3), pg_temp.uid('alice'), 'Words plan 29 days ago', current_date - 29),
  (pg_temp.p(4), pg_temp.uid('alice'), 'Words plan 30 days ago', current_date - 30),
  (pg_temp.p(5), pg_temp.uid('dave'), 'Words plan of a leaver', current_date + 3);
insert into public.plan_members (plan_id, user_id, role, state) values (pg_temp.p(5), pg_temp.uid('bob'), 'member', 'in') on conflict do nothing;
insert into public.plan_guests (id, plan_id, kind, first_name, token_hash) values
  (pg_temp.g(1), pg_temp.p(1), 'light', 'Test Guest 1', repeat('1', 64)),
  (pg_temp.g(2), pg_temp.p(1), 'light', 'Test Guest 2', repeat('2', 64)),
  (pg_temp.g(3), pg_temp.p(2), 'light', 'Test Guest 3', repeat('3', 64)),
  (pg_temp.g(4), pg_temp.p(3), 'light', 'Test Guest 4', repeat('4', 64)),
  (pg_temp.g(5), pg_temp.p(4), 'light', 'Test Guest 5', repeat('5', 64)),
  (pg_temp.g(6), pg_temp.p(5), 'light', 'Test Guest 6', repeat('6', 64)),
  (pg_temp.g(9), pg_temp.p(1), 'light', 'Test Guest 9', repeat('9', 64));
insert into public.plan_guest_words (plan_id, guest_id, text)
select g.plan_id, g.id, 'test words' from public.plan_guests g where g.id in (select pg_temp.g(n) from generate_series(1, 6) n);

-- The text ---------------------------------------------------------------------------------------
select is(pg_temp.write(repeat('a', 140)), null, '140 characters are kept');
select is(pg_temp.write(repeat('a', 141)), '23514', '141 are not');
select is(pg_temp.write(repeat('🍕', 140)), null, 'an emoji counts as one character');
select is(pg_temp.write(''), '23514', 'empty is not kept');
select is(pg_temp.write(' a'), '23514', 'nor with a space around it');
select is(pg_temp.write(E'a\nb'), '23514', 'one line only');
select is(pg_temp.write(E'a\u202Eb'), '23514', 'no direction characters');
select is(pg_temp.write(E'a\u200Bb'), '23514', 'no invisible characters');
select is(pg_temp.write('<script>alert(1)</script> https://x.example'), null, 'markup and addresses are kept as the letters typed');
select throws_ok($$ insert into public.plan_guest_words (plan_id, guest_id, text) values (pg_temp.p(1), pg_temp.g(1), 'second') $$, '23505', null, 'one per guest');
select throws_ok($$ insert into public.plan_guest_words (plan_id, guest_id, text) values (pg_temp.p(2), pg_temp.g(9), 'x') $$, '23503', null, 'the guest must be on that plan');
select throws_ok($$ update public.plan_guests set words_typed = 6 where id = pg_temp.g(1) $$, '23514', null, 'at most 5 typed per guest per plan');

-- Who can read -----------------------------------------------------------------------------------
select is((select relrowsecurity from pg_class where oid = 'public.plan_guest_words'::regclass), true, 'RLS is on for plan_guest_words');
select is((select count(*)::int from pg_policies where tablename = 'plan_guest_words'), 0, '...and there is no policy');
select is(pg_temp.try(who, 'select * from public.plan_guest_words'), '42501', who || ' cannot read typed words')
  from unnest(array['anon', 'alice', 'bob', 'carol', 'mo', 'fran']) who;
select is(pg_temp.try('alice', $$update public.plan_guest_words set text = 'x'$$), '42501', 'nobody signed in can change them');

-- A report keeps a copy --------------------------------------------------------------------------
create or replace function pg_temp.report(rid uuid, n int) returns void language sql as $$
  insert into public.reports (id, reporter_id, target_table, target_id, reason, category, source, due_by)
  select rid, pg_temp.uid('alice'), 'plan_guest_words', w.id, 'hate', 'harm', 'user', now() + interval '24 hours' from public.plan_guest_words w where w.guest_id = pg_temp.g(n);
  insert into public.plan_guest_word_reports (report_id, plan_id, guest_id, text, written_at)
  select rid, w.plan_id, w.guest_id, w.text, w.created_at from public.plan_guest_words w where w.guest_id = pg_temp.g(n);
  delete from public.plan_guest_words where guest_id = pg_temp.g(n);
$$;
create or replace function pg_temp.copies() returns int language sql security definer as $$ select count(*)::int from public.plan_guest_word_reports $$;
select pg_temp.report('00000000-0000-4000-8000-0000000077c1', 1);
select pg_temp.report('00000000-0000-4000-8000-0000000077c2', 3);

create or replace function pg_temp.sees(who text) returns int language plpgsql as $$
declare n int;
begin
  perform pg_temp.login(who);
  execute 'select count(*)::int from public.plan_guest_word_reports' into n;
  reset role;
  return n;
end $$;
select is(pg_temp.sees('mo'), 2, 'a moderator reads the copies');
select is(pg_temp.sees('fran'), 2, 'the founder reads the copies');
select is(pg_temp.sees(who), 0, who || ' sees no copy') from unnest(array['alice', 'bob', 'carol', 'vince', 'sam']) who;
select is(pg_temp.try('anon', 'select * from public.plan_guest_word_reports'), '42501', 'signed out cannot read copies');
select is(pg_temp.try('mo', $$delete from public.plan_guest_word_reports$$), '42501', 'staff cannot delete a copy by hand');

-- Deletion ---------------------------------------------------------------------------------------
delete from public.plan_guests where id = pg_temp.g(1);
delete from public.plans where id = pg_temp.p(2);
select is(pg_temp.copies(), 2, 'deleting the guest and the plan leaves both reported copies');
select is(pg_temp.words(2), 1, 'another guest''s words are untouched');
update public.plan_guests set words_typed = 3 where id = pg_temp.g(2);
update public.plan_guests set token_hash = null, kind = 'named', they_know = true where id = pg_temp.g(2);
select is(pg_temp.words(2), 0, 'a guest who gives up their link takes their words with them');
select is((select words_typed::int from public.plan_guests where id = pg_temp.g(2)), 0, '...and whoever has the name next starts at none');
insert into public.plan_guest_words (plan_id, guest_id, text) values (pg_temp.p(1), pg_temp.g(9), 'going');
delete from public.plan_guests where id = pg_temp.g(9);
select is(pg_temp.words(9), 0, 'removing a guest deletes their words');
select is(pg_temp.words(6), 1, 'the leaver''s plan has words');
select private.delete_account(pg_temp.uid('dave'), false);
select is(pg_temp.words(6), 0, 'deleting the organiser''s account deletes them, also when the plan stays for its members');


-- The organiser changes --------------------------------------------------------------------------
insert into public.plans (id, organiser_id, title, plan_date) values (pg_temp.p(6), pg_temp.uid('alice'), 'Words plan handed over', current_date + 3);
insert into public.plan_members (plan_id, user_id, role, state) values (pg_temp.p(6), pg_temp.uid('bob'), 'member', 'in') on conflict do nothing;
insert into public.plan_guests (id, plan_id, kind, first_name, token_hash) values (pg_temp.g(7), pg_temp.p(6), 'light', 'Test Guest 7', repeat('7', 64));
insert into public.plan_guest_words (plan_id, guest_id, text) values (pg_temp.p(6), pg_temp.g(7), 'for alice');
update public.plans set title = 'Words plan renamed', organiser_id = organiser_id where id = pg_temp.p(6);
select is(pg_temp.words(7), 1, 'a change that leaves the organiser as they are keeps the words');
update public.plans set organiser_id = pg_temp.uid('bob') where id = pg_temp.p(6);
select is(pg_temp.words(7), 0, 'the next organiser gets none of the words typed for the last one');
select is(pg_temp.words(4), 1, '...and other plans keep theirs');

-- What the limits count --------------------------------------------------------------------------
select is((select relrowsecurity from pg_class where oid = 'public.plan_guest_counts'::regclass), true, 'RLS is on for plan_guest_counts');
select is(pg_temp.try(who, 'select * from public.plan_guest_counts'), '42501', who || ' cannot read the counts')
  from unnest(array['anon', 'alice', 'bob', 'mo', 'fran']) who;
insert into public.plan_guest_counts (plan_id, words_typed, joined_at) values
  (pg_temp.p(6), 4, array[now() - interval '3 hours', now() - interval '10 minutes']),
  (pg_temp.p(3), 2, array[now() - interval '3 hours', now() - interval '61 minutes']);
select private.delete_guest(pg_temp.p(6), pg_temp.g(7));
select is((select words_typed || ':' || cardinality(joined_at) from public.plan_guest_counts where plan_id = pg_temp.p(6)), '4:2',
  'a guest who deletes their data leaves the plan''s counts as they were');

-- The clock --------------------------------------------------------------------------------------
create temp table sweep as select private.retention_sweep() as r;
select is(pg_temp.words(4), 1, '29 days after the plan date the words are still there');
select is(pg_temp.words(5), 0, 'on the 30th day they are deleted');
select is(pg_temp.copies(), 2, 'a reported copy stays');
select is((select cardinality(joined_at) || ':' || words_typed from public.plan_guest_counts where plan_id = pg_temp.p(3)), '0:2', 'the times of joins go once their hour is over; the number typed stays');
select is((select cardinality(joined_at) from public.plan_guest_counts where plan_id = pg_temp.p(6)), 2, '...and stay while one of them still counts');
select is((select count(*)::int from jsonb_each_text((select r from sweep)) e where e.value like 'failed:%'), 0, 'no sweep step failed');
update public.reports set created_at = now() - interval '3 years' + interval '1 day' where id = '00000000-0000-4000-8000-0000000077c1';
update public.reports set created_at = now() - interval '3 years' - interval '1 day' where id = '00000000-0000-4000-8000-0000000077c2';
select private.retention_sweep();
delete from public.plans where id = pg_temp.p(6);
select is((select count(*)::int from public.plan_guest_counts where plan_id = pg_temp.p(6)), 0, 'the counts go with the plan');
select results_eq('select report_id from public.plan_guest_word_reports', $$ values ('00000000-0000-4000-8000-0000000077c1'::uuid) $$,
  'the copy goes with its report 3 years after it, and not a day before');
select ok(has_function_privilege('service_role', 'private.retention_sweep()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.retention_sweep()', 'EXECUTE'), 'the worker runs the sweep and nobody else may');

select * from finish();
rollback;
