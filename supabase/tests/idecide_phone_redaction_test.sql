-- idecide-phone: a phone number or private detail in a reported guest suggestion leaves the desk's copy when staff
-- close the report, and staff can take it out of a report closed earlier. The rest of the record stays. Made-up data only.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.r(n int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-0000000078c' || n)::uuid $$;
create or replace function pg_temp.w(n int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-0000000078d' || n)::uuid $$;
create or replace function pg_temp.words(n int) returns text language sql as $$ select text from public.plan_guest_word_reports where report_id = pg_temp.r(n) $$;
create or replace function pg_temp.decide(who text, n int, act text, why text default 'Checked by the desk') returns text language plpgsql as $$
begin
  perform private.admin_report_decide(pg_temp.uid(who), pg_temp.r(n), act, why, (select updated_at from public.reports where id = pg_temp.r(n)));
  return 'ok';
exception when others then return sqlstate; end $$;
create or replace function pg_temp.take_out(who text, n int, why text default 'The person asked us') returns text language plpgsql as $$
begin
  perform private.admin_report_words_remove(pg_temp.uid(who), pg_temp.r(n), why);
  return 'ok';
exception when others then return sqlstate; end $$;

insert into public.reports (id, reporter_id, target_table, target_id, reason, category, source, due_by)
select pg_temp.r(n), pg_temp.uid('alice'), 'plan_guest_words', pg_temp.w(n), reason, 'harm', 'user', now() + interval '24 hours'
  from (values (1, 'personal_data'), (2, 'personal_data'), (3, 'hate'), (4, 'hate'), (5, 'personal_data'), (6, 'hate')) v (n, reason);
insert into public.plan_guest_word_reports (report_id, plan_id, guest_id, text, written_at)
select pg_temp.r(n), pg_temp.w(8), pg_temp.w(9), 'Call Testname ' || n || ' on 0700 000 00' || n, now() - interval '1 hour' from generate_series(1, 6) n;
insert into public.reports (id, reporter_id, target_table, target_id, reason) values (pg_temp.r(7), pg_temp.uid('alice'), 'places', pg_temp.w(7), 'other');
create temp table before as select to_jsonb(c) - 'text' - 'text_removed_at' as j from public.plan_guest_word_reports c where report_id = pg_temp.r(1);

-- Closing ----------------------------------------------------------------------------------------
select is(pg_temp.decide('mo', 1, 'warn'), 'ok', 'staff close a report of a phone number or private details');
select is(pg_temp.words(1), null, '...and the words leave the copy');
select is((select to_jsonb(c) - 'text' - 'text_removed_at' from public.plan_guest_word_reports c where report_id = pg_temp.r(1)), (select j from before),
  '...and the rest of the copy stays');
select isnt((select text_removed_at from public.plan_guest_word_reports where report_id = pg_temp.r(1)), null, '...with the time they went');
select results_eq('select status, decision, reason, decided_by from public.reports where id = pg_temp.r(1)',
  $$ values ('actioned', 'warn', 'personal_data', pg_temp.uid('mo')) $$, '...and the report keeps its reason and decision');
select is(pg_temp.decide('mo', 2, 'dismiss'), 'ok', 'also when they find nothing wrong with it');
select is(pg_temp.words(2), null, '...the words leave the copy');
select is(pg_temp.decide('mo', 3, 'remove'), 'ok', 'a report made for another reason can be closed as holding private details');
select is(pg_temp.words(3), null, '...and the words leave the copy');
select is((select status || ':' || decision from public.reports where id = pg_temp.r(3)), 'actioned:remove', '...saved as a removal');
select is(pg_temp.decide('mo', 4, 'warn'), 'ok', 'a report for another reason is closed as before');
select is(pg_temp.words(4), 'Call Testname 4 on 0700 000 004', '...and its words stay');
select is(pg_temp.decide('mo', 5, 'hide'), '22023', 'there is nothing to hide');
select is(pg_temp.words(5), 'Call Testname 5 on 0700 000 005', '...and a refused decision takes nothing out');
select is(pg_temp.decide('mo', 7, 'remove'), '22023', 'a listing still cannot be removed from a report');

-- A report already closed ------------------------------------------------------------------------
select is(pg_temp.take_out('mo', 6), '55000', 'an open report is decided, not only emptied');
select is(pg_temp.take_out(who, 4), '42501', who || ' cannot take words out') from unnest(array['alice', 'sam', 'vince']) who;
select is(pg_temp.take_out('mo', 4, ''), '22023', 'a reason is needed');
select is(pg_temp.words(4), 'Call Testname 4 on 0700 000 004', 'refused, the words are still there');
select is(pg_temp.take_out('mo', 4), 'ok', 'a moderator takes the words out of a closed report');
select is(pg_temp.words(4), null, '...and they are gone');
select is((select status || ':' || decision from public.reports where id = pg_temp.r(4)), 'actioned:warn', '...and the decision stands');
select is(pg_temp.take_out('mo', 4), '55000', 'a second time says it is done already');
select is(pg_temp.take_out('mo', 7), 'P0002', 'a report on anything else has no words to take out');

-- The reason is kept for years, so the number must not move there ----------------------------------
select is(pg_temp.decide('mo', 5, 'warn', 'Held 0700000005'), '22023', 'the reason cannot repeat the number, spaces or not');
select is(pg_temp.decide('mo', 5, 'warn', 'Held +254 700-000-005'), '22023', '...nor with the country code');
select is(pg_temp.decide('mo', 5, 'warn', 'Said: call testname 5 on 0700 000 005.'), '22023', '...nor the words themselves');
select is(pg_temp.words(5), 'Call Testname 5 on 0700 000 005', '...and nothing is taken out or closed');
select is(pg_temp.decide('mo', 5, 'warn', 'Held a number, asked on 2026-12-23'), 'ok', 'a date is fine');

-- What is written down ----------------------------------------------------------------------------
select is((select count(*)::int from public.audit_log where action = 'admin.report.removeWords' and target_id = pg_temp.r(4)::text and actor = pg_temp.uid('mo')), 1,
  'taking words out is logged with who did it');
select is((select count(*)::int from public.moderation_actions where target_id = pg_temp.w(4) and action = 'remove' and staff_id = pg_temp.uid('mo')), 1, '...and is a decision like any other');
select is((select (detail ->> 'words_removed')::boolean from public.audit_log where action = 'admin.report.decide' and target_id = pg_temp.r(1)::text), true, 'a closing that took words out says so');
select is((select count(*)::int from public.audit_log a where a.target_id in (select pg_temp.r(n)::text from generate_series(1, 6) n) and (to_jsonb(a) - 'prev_hash' - 'row_hash' - 'created_at')::text ~* 'testname|0700'), 0, 'no log line holds the words');
select is((select count(*)::int from public.moderation_actions a where to_jsonb(a)::text ~* 'testname|0700 000'), 0, '...and no decision does');

-- The table itself -------------------------------------------------------------------------------
select throws_ok($$ update public.plan_guest_word_reports set text = null where report_id = pg_temp.r(6) $$, '23514', null, 'words never go without the time they went');
select is(pg_temp.try('mo', $$update public.plan_guest_word_reports set text = null, text_removed_at = now()$$), '42501', 'staff cannot change a copy by hand');
select ok(has_function_privilege('service_role', 'private.admin_report_words_remove(uuid, uuid, text)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.admin_report_words_remove(uuid, uuid, text)', 'EXECUTE')
          and not has_function_privilege('anon', 'private.admin_report_words_remove(uuid, uuid, text)', 'EXECUTE'), 'only the service key can call it');

select * from finish();
rollback;
