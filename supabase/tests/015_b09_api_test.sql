-- B09: sign-in tables, rate limits, the job queue and live Plan totals on Realtime.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Nothing here is for the apps -------------------------------------------------------------------
select is(pg_temp.try('anon', 'select * from public.auth_codes'), '42501', 'signed-out visitors cannot read sign-in codes');
select is(pg_temp.try('alice', 'select * from public.api_sessions'), '42501', 'signed-in users cannot read sessions directly');
select is(pg_temp.try('alice', 'select * from public.jobs'), '42501', 'nor the job queue');
select is(pg_temp.try('alice', 'insert into public.rate_limits (bucket, window_start) values (''abcdefgh-x'', now())'), '42501', 'nor write rate limits');
select is(pg_temp.try('alice', $$select private.create_auth_anchor(gen_random_uuid())$$), '42501', 'the app roles cannot make accounts');
select is(pg_temp.try('alice', $$select private.user_by_phone('+254000100001')$$), '42501', 'nor look up a number');
select is(pg_temp.try('alice', $$select private.rate_limit_hit('abcdefgh-x', 60, 1)$$), '42501', 'nor touch a rate limit');
select is(pg_temp.try('alice', $$select private.plan_totals_payload(gen_random_uuid())$$), '42501', 'nor build totals');

-- Phone numbers: sealed once, matched by hash ----------------------------------------------------
select pg_temp.service();
select lives_ok($$select private.set_user_phone('00000000-0000-4000-8000-00000000a11c', '+254000100042')$$, 'the service key seals a number');
select is(private.user_by_phone('+254000100042'), '00000000-0000-4000-8000-00000000a11c'::uuid, 'and finds the account by it');
select is(private.user_by_phone('+254 000 100 042'), '00000000-0000-4000-8000-00000000a11c'::uuid, 'spaces do not matter');
select ok(position('100042' in encode((select phone_enc from public.users where id = '00000000-0000-4000-8000-00000000a11c'), 'escape')) = 0,
          'the number is stored encrypted');
select throws_ok($$select private.set_user_phone(gen_random_uuid(), '+254000100043')$$, 'P0002', null, 'an unknown account is an error');
select lives_ok($$select private.create_auth_anchor('00000000-0000-4000-8000-0000000b09a1')$$, 'the service key makes an account anchor');

-- Codes cannot live longer than 10 minutes ---------------------------------------------------------
select throws_ok($$insert into public.auth_codes (phone_hash, code_hash, expires_at) values ('h', 'c', now() + interval '11 minutes')$$,
                 '23514', null, 'a code lasts at most 10 minutes');

-- Rate limits ------------------------------------------------------------------------------------------
select is((select allowed from private.rate_limit_hit('test-bucket-1', 3600, 2)), true, 'first hit allowed');
select is((select allowed from private.rate_limit_hit('test-bucket-1', 3600, 2)), true, 'second hit allowed');
select is((select allowed from private.rate_limit_hit('test-bucket-1', 3600, 2)), false, 'third hit refused');
select cmp_ok((select retry_after_seconds from private.rate_limit_hit('test-bucket-1', 3600, 2)), '>', 0, 'with a wait');
select throws_ok($$select private.rate_limit_hit('test-bucket-2', 0, 1)$$, '22023', null, 'a zero window is refused');

-- The queue ------------------------------------------------------------------------------------------
insert into public.jobs (kind, dedupe_key) values ('plan.check_lock', 'k-test');
select throws_ok($$insert into public.jobs (kind, dedupe_key) values ('plan.check_lock', 'k-test')$$, '23505', null,
                 'one waiting job per dedupe key');
update public.jobs set state = 'running' where dedupe_key = 'k-test';
select lives_ok($$insert into public.jobs (kind, dedupe_key) values ('plan.check_lock', 'k-test')$$,
                'a running job does not block a fresh one');
select throws_ok($$insert into public.jobs (kind) values ('Not A Kind')$$, '23514', null, 'job kinds have a fixed shape');
-- Seven since ps212 added ranking_refresh_dirty (every minute: search documents queued by a takedown or a bulk write).
-- Eight since pf20 added takes_nightly (visit checks deleted after 7 days, as the privacy notice says).
select is((select count(*)::int from public.job_schedules where name not like 'notify\_%'), 8, 'eight recurring jobs are scheduled');
select is(to_char(private.next_daily('03:00', 'Africa/Nairobi', '2026-12-01 10:00+03') at time zone 'Africa/Nairobi', 'YYYY-MM-DD HH24:MI'),
          '2026-12-02 03:00', 'the nightly sweep runs at 3am Nairobi time');
reset role;
select is((select phone from auth.users where id = '00000000-0000-4000-8000-0000000b09a1'), null, 'with no phone in auth.users');

-- Live totals on Realtime ------------------------------------------------------------------------------
-- The fixture's two votes were broadcast on the Plan's private topic, as counts only.
select cmp_ok((select count(*)::int from realtime.messages where topic = 'plan:' || pg_temp.id('plan')), '>=', 2,
              'votes are broadcast on the Plan topic');
select is((select count(*)::int from realtime.messages where topic = 'plan:' || pg_temp.id('plan')
            and (payload::text like '%' || pg_temp.uid('alice') || '%' or payload::text like '%' || pg_temp.uid('bob') || '%')),
          0, 'the broadcast never names a voter');
select is((select count(*)::int from realtime.messages
            where topic = 'plan:' || pg_temp.id('plan') and event = 'totals' and (payload ? 'pitches' or payload ? 'voters')),
          0, 'while the plan is open it carries no counts (GD-10)');
select is((select private from realtime.messages where topic = 'plan:' || pg_temp.id('plan') limit 1), true, 'on a private channel');

select set_config('realtime.topic', 'plan:' || pg_temp.id('plan'), true);
select cmp_ok(pg_temp.rows('bob', 'select 1 from realtime.messages'), '>', 0::bigint, 'a member may listen to the Plan topic');
select is(pg_temp.rows('carol', 'select 1 from realtime.messages'), 0::bigint, 'a stranger may not');
select is(pg_temp.try('bob', $$insert into realtime.messages (topic, extension, payload, event, private) values (current_setting('realtime.topic'), 'broadcast', '{}', 'totals', true)$$),
          '42501', 'nobody may send on the Plan topic from an app');
select set_config('realtime.topic', 'plan:not-a-uuid', true);
select is(pg_temp.rows('bob', 'select 1 from realtime.messages'), 0::bigint, 'a bad topic answers no, without an error');
select is(private.plan_topic_member(null), false, 'no topic: no');

select * from finish();
rollback;
