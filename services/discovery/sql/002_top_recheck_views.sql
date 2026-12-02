-- B26b-lite: the top-300 re-check reads how often each place was viewed (plan/13, plan/10 section 12).
--
-- The discovery writer's role may read three columns of the weekly warehouse mart: which place, which
-- week, how many views. Nothing else in the mart, and nothing about who viewed. No new table.
-- To merge into supabase/migrations with the next discovery migration (the Mac merges).
grant select (place_id, week, views) on public.mart_place_momentum to tonightly_discovery;
-- The mart has row-level security (staff only); the writer's role gets its own read policy. The column
-- grant above still limits what it can read to place, week and views.
create policy mart_place_momentum_discovery_views on public.mart_place_momentum for select to tonightly_discovery
  using (true);
