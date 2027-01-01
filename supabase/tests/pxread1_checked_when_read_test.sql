-- pxread1: a click in the console is no read. An event that is published from a find is "last checked" when the find was
-- read; an event that a find is joined to keeps its own time, because it keeps its own facts. Made-up events only.
begin;
select * from no_plan();
\ir _fixtures.psql

create temp table t (name text primary key, id uuid not null);
create or replace function pg_temp.t(n text) returns uuid language sql stable as $$ select id from t where name = n $$;
create or replace function pg_temp.find(n text, p_kind text default 'event', p_fields jsonb default '{}') returns uuid language plpgsql as $$
declare c uuid; q uuid;
begin
  insert into public.candidates (kind, fields, source_id, fetched_at, confidence)
  values (p_kind, jsonb_build_object('title', n, 'category', 'nightlife', 'starts_at', now() + interval '3 days', 'venue_text', 'Test Hall',
                                     'price_from_minor', 100000, 'source_url', 'https://made-up.example/' || n) || p_fields,
          (select id from public.sources order by key limit 1), now() - interval '20 hours', 0.7) returning id into c;
  insert into public.verification_queue (candidate_id, reason_codes, due_by) values (c, '{mid_confidence}', now() + interval '1 day') returning id into q;
  insert into t values (n, q);
  return q;
end $$;
update public.sources set paused = false, opted_out = false where id = (select id from public.sources order by key limit 1);

-- Rights and owner, as before ---------------------------------------------------------------------------
select is((select count(*)::int from unnest(array['public', 'anon', 'authenticated', 'service_role']) r,
             unnest(array['private.admin_publish_candidate(public.candidates, jsonb, uuid)', 'private.admin_merge_candidate(public.candidates, uuid)']) f
            where has_function_privilege(r, f, 'EXECUTE')), 0, 'nobody calls the two steps but the console''s own function');
select is((select count(*)::int from pg_proc p where p.oid in ('private.admin_publish_candidate(public.candidates, jsonb, uuid)'::regprocedure,
             'private.admin_merge_candidate(public.candidates, uuid)'::regprocedure)
             and p.prosecdef and p.proconfig = array['search_path=""'] and pg_get_userbyid(p.proowner) = 'postgres'), 2, 'owner and search path stay');

-- Publish -----------------------------------------------------------------------------------------------
select pg_temp.find('plain'), pg_temp.find('edited');
select private.admin_queue_decide(pg_temp.uid('sam'), pg_temp.t('plain'), 'publish');
select private.admin_queue_decide(pg_temp.uid('sam'), pg_temp.t('edited'), 'edit_publish', '{"price_from_minor": 5000}');
select results_eq($$select title, last_checked, first_seen, last_seen, price_from_minor, listing_status, label from public.events where title in ('plain', 'edited') order by title$$,
                  $$values ('edited', now() - interval '20 hours', now() - interval '20 hours', now() - interval '20 hours', 5000::bigint, 'live', 'verified'),
                           ('plain', now() - interval '20 hours', now() - interval '20 hours', now() - interval '20 hours', 100000::bigint, 'live', 'verified')$$,
                  'an event made of a find is last checked when the find was read');

-- Join -------------------------------------------------------------------------------------------------
insert into t select 'ours', gen_random_uuid() union all select 'undated', gen_random_uuid() union all select 'newer', gen_random_uuid();
insert into public.events (id, title, category, starts_at, venue_text, price_from_minor, listing_status, last_seen, last_checked)
select pg_temp.t(n), n, 'nightlife', now() + interval '3 days', 'Test Hall', 7700, 'live', d, case when n = 'undated' then null else d end
  from (values ('ours', now() - interval '3 days'), ('undated', now() - interval '3 days'), ('newer', now() - interval '1 hour')) v(n, d);
select pg_temp.find('a'), pg_temp.find('b'), pg_temp.find('c');
select private.admin_queue_decide(pg_temp.uid('sam'), pg_temp.t('a'), 'merge', null, pg_temp.t('ours'));
select private.admin_queue_decide(pg_temp.uid('sam'), pg_temp.t('b'), 'merge', null, pg_temp.t('undated'));
select private.admin_queue_decide(pg_temp.uid('sam'), pg_temp.t('c'), 'merge', null, pg_temp.t('newer'));
select results_eq($$select title, last_checked, last_seen, price_from_minor from public.events where title in ('ours', 'undated', 'newer') order by title$$,
                  $$values ('newer', now() - interval '1 hour', now() - interval '1 hour', 7700::bigint),
                           ('ours', now() - interval '3 days', now() - interval '20 hours', 7700::bigint),
                           ('undated', null::timestamptz, now() - interval '20 hours', 7700::bigint)$$,
                  'an event that a find is joined to keeps its facts and their time; only "last seen" moves, and never back');
select is((select count(*)::int from public.event_sources where event_id in (pg_temp.t('ours'), pg_temp.t('undated'), pg_temp.t('newer'))
            and last_checked = now() - interval '20 hours'), 3, 'the sighting holds the time of the find''s read');

select * from finish();
rollback;
