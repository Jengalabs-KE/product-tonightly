-- ps212 (plan/19 item 2.13, the takedown drill). The search documents promise (b25_01): "a bulk write queues its
-- rows in ranking.dirty and the worker calls ranking.refresh_dirty() every minute". Nothing ever called it: no
-- schedule row, no worker handler. The drill found the effect: a takedown's removal empties the listing's outside
-- facts, but its search document is queued, not rebuilt, so the venue's OpenStreetMap hours and the event's
-- organiser stayed in ranking.place_docs / event_docs (reads already hide the listing, the text stayed).
--
-- This row makes the worker run it every minute (handler ranking.refresh_dirty in apps/api/src/worker/handlers.ts).
-- refresh_dirty takes an advisory lock and is safe to repeat; a quiet minute costs one empty query.

insert into public.job_schedules (name, kind, every, daily_at, next_run_at) values
  ('ranking_refresh_dirty', 'ranking.refresh_dirty', interval '1 minute', null, now())
on conflict (name) do nothing;
