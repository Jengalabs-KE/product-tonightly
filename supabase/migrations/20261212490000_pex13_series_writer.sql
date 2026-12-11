-- pex13: the discovery writer groups weekly nights into a series and gives multi-day festivals one
-- session a day. Only the writer's own role gets anything here; anon and authenticated are unchanged.

grant select, insert on public.event_series to tonightly_discovery;
grant select, insert, delete on public.event_sessions to tonightly_discovery;

create policy event_series_discovery_writer on public.event_series
  for all to tonightly_discovery using (true) with check (true);
create policy event_sessions_discovery_writer on public.event_sessions
  for all to tonightly_discovery using (true) with check (true);
