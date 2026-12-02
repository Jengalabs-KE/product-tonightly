-- B26b-lite: the top-300 re-check reads how often each place was viewed (plan/13, plan/10 section 12).
--
-- The discovery writer's role may read three columns of the weekly warehouse mart: which place, which
-- week, how many views. Nothing else in the mart, and nothing about who viewed. No new table.
-- To merge into supabase/migrations with the next discovery migration (the Mac merges).
grant select (place_id, week, views) on public.mart_place_momentum to tonightly_discovery;
