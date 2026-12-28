-- pxterms: proof of who agreed to which terms (public.terms_records). Database time, one row per account,
-- document and version, nothing changes, a person reads only their own; exported, kept as consents are.
begin;
select * from no_plan();
\ir _fixtures.psql

create function pg_temp.agree(who text, doc text, v text) returns void language sql as $$
  insert into public.terms_records (user_id, document, version) values (pg_temp.uid(who), doc, v) $$;
-- What a role gets: 'ok <rows>' or the error code.
create function pg_temp.attempt(who text, q text) returns text language plpgsql as $$
declare n bigint; out_text text;
begin
  if who = 'anon' then perform pg_temp.anon(); elsif who = 'service' then perform pg_temp.service(); else perform pg_temp.login(who); end if;
  begin execute q; get diagnostics n = row_count; out_text := 'ok ' || n; exception when others then out_text := sqlstate; end;
  execute 'reset role';
  return out_text;
end $$;

insert into public.terms_records (user_id, document, version, created_at) values (pg_temp.uid('bob'), 'terms_of_use', 'TOU-1', now() - interval '1 year');
select is((select created_at from public.terms_records where user_id = pg_temp.uid('bob')), now(), 'the time is the database''s, not the caller''s');
select pg_temp.agree('bob', 'privacy_notice', 'PN-1'), pg_temp.agree('bob', 'terms_of_use', 'TOU-2'), pg_temp.agree('carol', 'terms_of_use', 'TOU-1');
select throws_ok($$ select pg_temp.agree('bob', 'terms_of_use', 'TOU-1') $$, '23505', null, 'the same account, document and version is there once');
select throws_ok($$ select pg_temp.agree('bob', 'terms_of_use', 'PN-1') $$, '23514', null, 'a version of the other document is refused');
select throws_ok($$ select pg_temp.agree('bob', 'privacy_notice', 'TOU-1') $$, '23514', null, '...either way round');
select throws_ok($$ select pg_temp.agree('bob', 'something_else', 'TOU-1') $$, '23514', null, 'an unknown document is refused');

select is(pg_temp.attempt('bob', 'select 1 from public.terms_records'), 'ok 3', 'a person reads their own');
select is(pg_temp.attempt('carol', 'select 1 from public.terms_records'), 'ok 1', 'and only their own');
select is(pg_temp.attempt('dave', 'select 1 from public.terms_records'), 'ok 0', 'somebody without one reads nothing');
select is(pg_temp.attempt('fran', 'select 1 from public.terms_records'), 'ok 0', 'nor does staff read anyone''s');
select is(pg_temp.attempt('anon', 'select 1 from public.terms_records'), '42501', 'signed out: refused');
select is(pg_temp.attempt('dave', format($$insert into public.terms_records (user_id, document, version) values (%L, 'terms_of_use', 'TOU-1')$$, pg_temp.uid('dave'))),
          '42501', 'a person cannot write one past the API');
select is(pg_temp.attempt('service', 'update public.terms_records set version = version'), '42501', 'the service key cannot change one');
select is(pg_temp.attempt('service', 'delete from public.terms_records'), '42501', '...or delete one');
select throws_ok($$ update public.terms_records set version = 'TOU-9' $$, '42501', null, 'nor can the database owner, through SQL');
select throws_ok($$ delete from public.terms_records $$, '42501', null, '...or delete one');
select throws_ok($$ truncate public.terms_records $$, '42501', null, '...or empty the table');

select is(jsonb_array_length(private.export_user_data(pg_temp.uid('bob')) -> 'tables' -> 'terms_records.user_id'), 3, 'they are in the data export');
select private.delete_account(pg_temp.uid('bob'), false);
select is((select count(*)::int from public.terms_records where user_id = pg_temp.uid('bob')), 3, 'they stay after the account is deleted, as consents do');

-- The sweep: the step for consents, for this table too.
alter table public.terms_records disable trigger terms_records_time;
insert into public.terms_records (user_id, document, version, created_at) values
  (pg_temp.uid('dave'), 'terms_of_use', 'TOU-1', now() - interval '7 years 1 day'), (pg_temp.uid('dave'), 'terms_of_use', 'TOU-2', now() - interval '6 years 11 months');
alter table public.terms_records enable trigger terms_records_time;
create temp table sweep as select private.retention_sweep() as r;
select is((select r ->> 'terms_records' from sweep), '1', 'the nightly sweep takes what the same step would take from consents');
select is((select string_agg(version, ',') from public.terms_records where user_id = pg_temp.uid('dave')), 'TOU-2', '...and leaves the rest');
select ok((select r ? 'consents' and r ? 'plan_guest_words' from sweep), 'the sweep''s other steps are still there');

-- Run again: nothing changes.
create temp table before_again as select pg_get_functiondef('private.user_columns()'::regprocedure) as a, pg_get_functiondef('private.retention_sweep()'::regprocedure) as b,
  (select count(*) from public.terms_records) as n;
set local client_min_messages = warning;
-- The test runner sees only this folder, so the step is not read from its file: the statements run are the
-- ones the database recorded when it applied that step. None recorded would run nothing, hence the check.
select ok((select cardinality(statements) > 0 from supabase_migrations.schema_migrations where version = '20261224090000'),
          'the step''s statements are on record');
select unnest(statements) from supabase_migrations.schema_migrations where version = '20261224090000' \gexec
select ok((select a = pg_get_functiondef('private.user_columns()'::regprocedure) and b = pg_get_functiondef('private.retention_sweep()'::regprocedure)
             and n = (select count(*) from public.terms_records) from before_again), 'the step can run twice');
select ok(not has_function_privilege('authenticated', 'private.retention_sweep()', 'EXECUTE') and has_function_privilege('service_role', 'private.retention_sweep()', 'EXECUTE'),
          'the sweep''s rights are as they were');

select * from finish();
rollback;
