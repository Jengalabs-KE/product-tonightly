-- Trending now (pltrend), review round 1, finding 1: the hourly job has a schedule row, so the worker
-- runs it every hour. Everything is rolled back.
begin;
select * from no_plan();

select is((select count(*)::int from public.job_schedules where name = 'trending_hourly'), 1,
  'a schedule row for the hourly Trending job exists after the migrations');
select is((select kind from public.job_schedules where name = 'trending_hourly'), 'ranking.trending_hourly',
  'its kind is the worker handler''s name');
select is((select every from public.job_schedules where name = 'trending_hourly'), interval '1 hour', 'it runs every hour');
select ok((select daily_at is null and enabled from public.job_schedules where name = 'trending_hourly'),
  'it is switched on and not a once-a-day job');
select ok((select next_run_at > now() - interval '1 hour' and next_run_at <= now() + interval '2 hours'
             from public.job_schedules where name = 'trending_hourly')
          or (select last_run_at is not null from public.job_schedules where name = 'trending_hourly'),
  'its first run is within two hours of the migration');

-- The worker's own step (runSchedules): a due row becomes one job of that kind and moves on an hour.
update public.job_schedules set next_run_at = now() - interval '1 minute' where name = 'trending_hourly';
with due as (
  select name, kind, payload from public.job_schedules where enabled and next_run_at <= now() and name = 'trending_hourly'
)
insert into public.jobs (kind, payload, dedupe_key, max_attempts)
select kind, payload, 'schedule:' || name, 3 from due;
update public.job_schedules set last_run_at = now(), next_run_at = now() + every where name = 'trending_hourly';
select is((select count(*)::int from public.jobs where kind = 'ranking.trending_hourly' and state = 'queued'
            and dedupe_key = 'schedule:trending_hourly'), 1, 'a due schedule queues one Trending job');
select ok((select next_run_at > now() + interval '59 minutes' and next_run_at <= now() + interval '61 minutes'
             from public.job_schedules where name = 'trending_hourly'), 'and the next run is an hour later');

-- Running the migration's insert again changes nothing (on conflict do nothing).
insert into public.job_schedules (name, kind, every, daily_at, next_run_at) values
  ('trending_hourly', 'ranking.trending_hourly', interval '1 hour', null, now())
on conflict (name) do nothing;
select is((select count(*)::int from public.job_schedules where kind = 'ranking.trending_hourly'), 1, 'never a second row');

select * from finish();
rollback;
