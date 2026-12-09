-- pex33: weather and daylight for Explore's ranking (docs/product/20).
--
-- One row per city and hour: rain, temperature, wind, the symbol, when it was fetched, when the
-- source says to ask again (`expires_at`), the source's `Last-Modified` text, sunrise and sunset for
-- the city date, and the credit line the app must show. The weather job (apps/api/src/worker/weather.ts)
-- writes it as the service role; anyone may read it. It holds no personal data.
--
-- Rules this file keeps:
--   * Safe to run twice: every statement is `if not exists`, `on conflict do nothing` or drops its own
--     policy first. No existing table, row or setting is changed.
--   * The job is OFF by default: it runs only with WEATHER_ENABLED=on and a WEATHER_USER_AGENT set in
--     the worker's environment. The schedule row below only wakes it each hour; while the switch is
--     off it makes no call and writes nothing.
--   * The ranking factor is a setting (app_config `ranking.context`), off unless `enabled` is exactly true.

create table if not exists public.city_context (
  city_id          uuid        not null references public.cities (id) on delete cascade,
  -- A whole UTC hour, whatever the session's time zone.
  hour             timestamptz not null check (extract(epoch from hour)::numeric % 3600 = 0),
  rain_chance_pct  smallint    check (rain_chance_pct between 0 and 100),
  rain_mm          numeric(5, 1) check (rain_mm >= 0),
  temperature_c    numeric(4, 1),
  wind_ms          numeric(4, 1) check (wind_ms >= 0),
  symbol           text        check (symbol is null or symbol <> ''),
  fetched_at       timestamptz not null,
  -- When the source says to ask again (its Expires header). Null when it did not say.
  expires_at       timestamptz,
  -- The source's Last-Modified text, sent back as If-Modified-Since.
  last_modified    text,
  sunrise_at       timestamptz,
  sunset_at        timestamptz,
  credit           text        not null check (credit <> ''),
  primary key (city_id, hour)
);
comment on table public.city_context is
  'pex33. Weather per city and hour, and sunrise and sunset for the city date. Written by the weather job only (off by default). No personal data. Show `credit` where the weather is used.';

create index if not exists city_context_hour_idx on public.city_context (hour);

alter table public.city_context enable row level security;
revoke all on public.city_context from anon, authenticated;
grant select on public.city_context to anon, authenticated;
grant select, insert, update, delete on public.city_context to service_role;

drop policy if exists city_context_read on public.city_context;
create policy city_context_read on public.city_context for select to anon, authenticated using (true);

-- The settings the ranking reads (packages/ranking/src/context.ts, parseContextSettings). OFF.
insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'ranking.context',
   '{"enabled":false,"rain_chance_pct":60,"rain_mm":0.5,"rain_factor":0.7,"after_dark_factor":0.5,"min_factor":0.3,"max_age_hours":6,
     "daytime_only_kinds":["park","garden","viewpoint","nature_reserve"]}', false,
   'pex33. Weather and daylight change Explore ranking. OFF until the founder has read and accepted the MET Norway terms and chosen the User-Agent contact.')
on conflict (scope, key) do nothing;

-- The hourly wake-up. The first run is ten minutes past the next full hour. Safe to repeat.
insert into public.job_schedules (name, kind, every, daily_at, next_run_at) values
  ('weather_hourly', 'weather.hourly', interval '1 hour', null, date_trunc('hour', now()) + interval '70 minutes')
on conflict (name) do nothing;
