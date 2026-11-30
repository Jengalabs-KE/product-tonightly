-- B24 migration: the new notification columns and rules, the wake trigger, schedules and settings,
-- and that people still see only their own notifications and settings. Rolled back at the end.
begin;
select * from no_plan();
\ir _fixtures.psql

-- 1. States and reasons ---------------------------------------------------------------------------
select lives_ok($$ insert into public.notifications (user_id, type, state, channel, class, sent_at)
                   values (pg_temp.uid('bob'), 'plan_invite', 'sending', 'push', 'plan', now()) $$, 'sending is a state');
select lives_ok($$ insert into public.notifications (user_id, type, state) values (pg_temp.uid('bob'), 'plan_invite', 'failed') $$, 'failed is a state');
select throws_ok($$ insert into public.notifications (user_id, type, state) values (pg_temp.uid('bob'), 'plan_invite', 'bogus') $$,
                 '23514', null, 'unknown states are refused');
select lives_ok($$ insert into public.notifications (user_id, type, state, suppression_reason, channel)
                   values (pg_temp.uid('bob'), 'plan_invite', 'suppressed', 'type_off', null) $$, 'type_off is a reason');
select lives_ok($$ insert into public.notifications (user_id, type, state, suppression_reason, channel)
                   values (pg_temp.uid('bob'), 'plan_invite', 'suppressed', 'limit', 'in_app') $$, 'held back, kept for Activity');
select throws_ok($$ insert into public.notifications (user_id, type, state) values (pg_temp.uid('bob'), 'plan_invite', 'suppressed') $$,
                 '23514', null, 'suppressed needs a reason');
select throws_ok($$ insert into public.notifications (user_id, type, state, suppression_reason) values (pg_temp.uid('bob'), 'plan_invite', 'sent', 'limit') $$,
                 '23514', null, 'a reason only with suppressed');
select throws_ok($$ insert into public.notifications (user_id, type, state, suppression_reason) values (pg_temp.uid('bob'), 'plan_invite', 'suppressed', 'because') $$,
                 '23514', null, 'unknown reasons are refused');
select throws_ok($$ insert into public.notifications (user_id, type, deliveries) values (pg_temp.uid('bob'), 'plan_invite', '{}') $$,
                 '23514', null, 'deliveries is a list');
select throws_ok($$ insert into public.notifications (user_id, type, class) values (pg_temp.uid('bob'), 'plan_invite', 'vip') $$,
                 '23514', null, 'unknown classes are refused');

-- 2. One message per key per person -----------------------------------------------------------------
insert into public.notifications (user_id, type, dedupe_key) values (pg_temp.uid('bob'), 'review_nudge', 'review_nudge:x');
select throws_ok($$ insert into public.notifications (user_id, type, dedupe_key) values (pg_temp.uid('bob'), 'review_nudge', 'review_nudge:x') $$,
                 '23505', null, 'a dedupe key is used once per person');
select lives_ok($$ insert into public.notifications (user_id, type, dedupe_key) values (pg_temp.uid('dave'), 'review_nudge', 'review_nudge:x') $$,
                'the same key for someone else is fine');

-- 3. The wake trigger -----------------------------------------------------------------------------
delete from public.jobs where kind = 'notify.drain';
insert into public.notifications (user_id, type, deliver_after) values (pg_temp.uid('bob'), 'plan_invite', now() + interval '1 hour');
select is((select count(*)::int from public.jobs where kind = 'notify.drain'), 0, 'a row held for later does not wake delivery');
insert into public.notifications (user_id, type) values (pg_temp.uid('bob'), 'plan_invite'), (pg_temp.uid('dave'), 'plan_invite');
insert into public.notifications (user_id, type) values (pg_temp.uid('bob'), 'plan_invite');
select is((select count(*)::int from public.jobs where kind = 'notify.drain' and state = 'queued'), 1, 'any number of queued rows wake one drain job');
set local tonightly.notify_dry_run = 'on';
delete from public.jobs where kind = 'notify.drain';
insert into public.notifications (user_id, type) values (pg_temp.uid('bob'), 'plan_invite');
select is((select count(*)::int from public.jobs where kind = 'notify.drain'), 0, 'a dry run wakes nothing');
set local tonightly.notify_dry_run = '';
select ok(not has_function_privilege('authenticated', 'private.notify_wake()', 'EXECUTE')
          and not has_function_privilege('anon', 'private.notify_wake()', 'EXECUTE')
          and not has_function_privilege('service_role', 'private.notify_wake()', 'EXECUTE'),
          'nobody can call the wake function directly');

-- 4. Schedules and settings -----------------------------------------------------------------------
select set_eq($$ select kind from public.job_schedules where name like 'notify\_%' $$,
              array['notify.drain', 'notify.receipts', 'notify.reminders', 'notify.review_nudges', 'notify.alerts', 'notify.thursday_ideas'],
              'the worker runs delivery, receipts, reminders and the daily alerts');
select is((select daily_at from public.job_schedules where name = 'notify_thursday'), '16:00'::time, 'Thursday ideas at 4pm');
select is((select value -> 'alert_push_per_day' from public.app_config where key = 'notify.limits'), '1'::jsonb, '1 alert a day');
select is((select value -> 'alert_push_per_week' from public.app_config where key = 'notify.limits'), '5'::jsonb, '5 a week');
select is((select value -> 'quiet' from public.app_config where key = 'notify.limits'), '{"from": "23:00", "to": "09:00"}'::jsonb, 'quiet 23:00 to 09:00');

-- 5. People see only their own --------------------------------------------------------------------
insert into public.notifications (user_id, type, state, channel, content, deliveries)
values (pg_temp.uid('bob'), 'plan_locked', 'sent', 'push', '{"title":"It''s on","body":"x","url":"tonightly://plan/1"}',
        '[{"device_id":"00000000-0000-4000-8000-000000000001","ticket_id":"t1","status":"ok"}]');
select pg_temp.login('bob');
select ok((select count(*) from public.notifications where content ->> 'title' = 'It''s on') = 1, 'Bob reads his own, with the words');
-- (literal IDs: the app roles cannot call the pg_temp helpers)
select throws_ok($$ update public.notifications set state = 'opened' where user_id = '00000000-0000-4000-8000-000000000b0b' $$, '42501', null,
                 'people cannot change notifications themselves (the API marks them opened)');
reset role;
select pg_temp.login('carol');
select is((select count(*)::int from public.notifications), 0, 'Carol sees none of Bob''s');
-- Settings: own rows only, muted Crews included.
select lives_ok($$ insert into public.notification_prefs (user_id, type, muted_crews)
                   values ('00000000-0000-4000-8000-0000000ca201', 'thursday_plan', array['00000000-0000-4000-8000-0000000000c1'::uuid]) $$,
                'Carol mutes a Crew for herself');
select throws_ok($$ insert into public.notification_prefs (user_id, type) values ('00000000-0000-4000-8000-000000000b0b', 'thursday_plan') $$,
                 '42501', null, 'Carol cannot write Bob''s settings');
reset role;
select throws_ok($$ insert into public.notification_prefs (user_id, type, muted_crews)
                    select pg_temp.uid('dave'), 'thursday_plan', array_agg(gen_random_uuid()) from generate_series(1, 101) $$,
                 '23514', null, 'at most 100 muted Crews');

select * from finish();
rollback;
