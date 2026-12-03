-- Trending now (pltrend), review round 1, finding 1: the hourly job was never run.
--
-- The worker turns each due public.job_schedules row into a job (apps/api/src/worker/worker.ts,
-- runSchedules) and runs it with the handler of the same kind (apps/api/src/worker/handlers.ts). This
-- row is the "refreshed hourly" promise: every hour the worker runs ranking.trending_hourly, which
-- reads ranking.trending_inputs, scores, and calls ranking.store_trending.
--
-- The first run is five minutes past the next full hour, so the hour it scores is complete. The job
-- is safe to repeat (pinned to the hour, one run at a time), so a retry or a second worker is harmless.
-- A cold start still stores an empty list and queues nothing.

insert into public.job_schedules (name, kind, every, daily_at, next_run_at) values
  ('trending_hourly', 'ranking.trending_hourly', interval '1 hour', null, date_trunc('hour', now()) + interval '65 minutes')
on conflict (name) do nothing;
