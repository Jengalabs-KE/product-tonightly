-- pxread1: a correction that staff save on an event's page is no read. The event keeps the time when its facts were read,
-- also for what the person did not touch. Made-up events only.
begin;
select * from no_plan();
\ir _fixtures.psql

create temp table t (name text primary key, id uuid not null default gen_random_uuid());
create or replace function pg_temp.t(n text) returns uuid language sql stable as $$ select id from t where name = n $$;
insert into t (name) values ('title'), ('price'), ('several'), ('undated'), ('untouched');
insert into public.events (id, title, category, starts_at, ends_at, venue_text, price_from_minor, listing_status, last_seen, last_checked)
select id, name, 'nightlife', now() + interval '3 days', now() + interval '3 days 4 hours', 'Test Hall', 7700, 'live', now() - interval '1 day',
       case when name <> 'undated' then now() - interval '1 day' end from t;

-- Rights and owner, as before ---------------------------------------------------------------------------
select is((select array_agg(r) from unnest(array['public', 'anon', 'authenticated', 'service_role']) r
            where has_function_privilege(r, 'private.admin_event_edit(uuid, uuid, jsonb, text)', 'EXECUTE')), '{service_role}', 'only the server''s own role may call it');
select is((select count(*)::int from pg_proc p where p.oid = 'private.admin_event_edit(uuid, uuid, jsonb, text)'::regprocedure
             and p.prosecdef and p.proconfig = array['search_path=""'] and pg_get_userbyid(p.proowner) = 'postgres'), 1, 'owner and search path stay');

-- The correction ----------------------------------------------------------------------------------------
select private.admin_event_edit(pg_temp.uid('sam'), pg_temp.t('title'), '{"title": "A clearer title"}');
select private.admin_event_edit(pg_temp.uid('sam'), pg_temp.t('price'), '{"price_from_minor": 5000}');
select private.admin_event_edit(pg_temp.uid('sam'), pg_temp.t('several'),
                                jsonb_build_object('starts_at', now() + interval '4 days', 'status', 'sold_out', 'performers', '["Made Up Trio"]'::jsonb));
select private.admin_event_edit(pg_temp.uid('sam'), pg_temp.t('undated'), '{"venue_text": "Another Hall"}');
select results_eq($$select t.name, e.last_checked, e.last_seen from public.events e join t using (id) order by t.name$$,
                  $$select name, case when name <> 'undated' then now() - interval '1 day' end, now() - interval '1 day' from t order by name$$,
                  'a correction moves neither "last checked" nor "last seen", and gives no date to an event that has none');
select results_eq($$select t.name, e.title, e.price_from_minor, e.starts_at, e.ends_at, e.status, e.performers, e.venue_text
                      from public.events e join t using (id) order by t.name$$,
                  $$values ('price', 'price', 5000::bigint, now() + interval '3 days', now() + interval '3 days 4 hours', 'scheduled', '{}'::text[], 'Test Hall'),
                           ('several', 'several', 7700, now() + interval '4 days', now() + interval '4 days 4 hours', 'sold_out', '{"Made Up Trio"}', 'Test Hall'),
                           ('title', 'A clearer title', 7700, now() + interval '3 days', now() + interval '3 days 4 hours', 'scheduled', '{}', 'Test Hall'),
                           ('undated', 'undated', 7700, now() + interval '3 days', now() + interval '3 days 4 hours', 'scheduled', '{}', 'Another Hall'),
                           ('untouched', 'untouched', 7700, now() + interval '3 days', now() + interval '3 days 4 hours', 'scheduled', '{}', 'Test Hall')$$,
                  'what was corrected is saved, and a moved start still takes the end with it');
select is((select count(*)::int from public.audit_log where action = 'admin.event.edit' and target_id in (select id::text from t)), 4, 'who corrected what is in the log');

-- The step again, from what the database has on record (this folder does not hold the file) ----------------
create temp table was as select pg_get_functiondef(p.oid) as f, p.proacl::text as rights, p.proowner as owner,
       (select md5(string_agg(e::text, '|' order by e.id)) from public.events e) as events
  from pg_proc p where p.oid = 'private.admin_event_edit(uuid, uuid, jsonb, text)'::regprocedure;
select ok((select cardinality(statements) > 0 from supabase_migrations.schema_migrations where version = '20261224090900'), 'the step''s statements are on record');
select unnest(statements) from supabase_migrations.schema_migrations where version = '20261224090900' \gexec
select results_eq($$select pg_get_functiondef(p.oid), p.proacl::text, p.proowner, (select md5(string_agg(e::text, '|' order by e.id)) from public.events e)
                      from pg_proc p where p.oid = 'private.admin_event_edit(uuid, uuid, jsonb, text)'::regprocedure$$,
                  'select f, rights, owner, events from was', 'the step can run twice: the same function, rights, owner and events');

select * from finish();
rollback;
