-- B46 social buzz label, step 3: the hourly job (docs/product/19, "How it is computed").
--
-- ranking.refresh_buzz(as_of) rebuilds ranking.buzz from ranking.buzz_observations and Plansy's own
-- actions. This adds the one entry point the worker calls every hour, so the job is safe to repeat:
--   * The run is pinned to the start of the hour. Running the same hour twice gives the same labels.
--   * One run at a time (a transaction lock), so two workers never rebuild the table together.
--   * A late or retried run for an older hour never rolls the labels back: if a newer hour has already
--     run, the older one is skipped and nothing changes.
--   * An hour in the future is refused.
--   * ranking.buzz_runs keeps one row per hour (items, labels, held, how many times it ran), so ops can
--     see that the job is alive.
-- The warehouse worker (services/warehouse, `buzz-hourly`) runs as the role tonightly_warehouse. That role
-- still reads only wh_export; it gets execute on this one function, as it has on wh_export.publish_mart.

create table ranking.buzz_runs (
  hour         timestamptz primary key check (hour = date_trunc('hour', hour)),
  items        integer not null,
  labels       integer not null,
  held         integer not null,
  runs         integer not null default 1,
  first_run_at timestamptz not null default now(),
  last_run_at  timestamptz not null default now()
);
alter table ranking.buzz_runs enable row level security;
revoke all on ranking.buzz_runs from public, anon, authenticated, service_role;
grant select on ranking.buzz_runs to service_role;

create or replace function wh_export.refresh_buzz_hourly(p_hour timestamptz default now())
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  h timestamptz := date_trunc('hour', p_hour);
  newest timestamptz;
  n_items integer;
  n_labels integer;
  n_held integer;
  n_runs integer;
begin
  if p_hour is null then
    raise exception 'refresh_buzz_hourly needs an hour';
  end if;
  if h > now() then
    raise exception 'refresh_buzz_hourly: % is in the future', h;
  end if;
  -- One run at a time, whoever calls it.
  perform pg_advisory_xact_lock(hashtext('b46.refresh_buzz'));
  select max(r.hour) into newest from ranking.buzz_runs r;
  if newest is not null and newest > h then
    return jsonb_build_object('hour', h, 'skipped', 'a newer hour has already run', 'newest', newest);
  end if;

  n_items := ranking.refresh_buzz(h);
  select count(*) filter (where b.label is not null), count(*) filter (where b.held)
    into n_labels, n_held from ranking.buzz b;

  insert into ranking.buzz_runs as r (hour, items, labels, held)
  values (h, n_items, n_labels, n_held)
  on conflict (hour) do update set items = excluded.items, labels = excluded.labels, held = excluded.held,
                                   runs = r.runs + 1, last_run_at = now()
  returning r.runs into n_runs;
  -- Keep 90 days of run rows.
  delete from ranking.buzz_runs where hour < h - interval '90 days';

  return jsonb_build_object('hour', h, 'items', n_items, 'labels', n_labels, 'held', n_held, 'runs', n_runs);
end $$;

revoke execute on function wh_export.refresh_buzz_hourly(timestamptz) from public, anon, authenticated;
grant execute on function wh_export.refresh_buzz_hourly(timestamptz) to tonightly_warehouse, service_role;
