-- pxgrant1: four rights that a job's code needs and its role did not have.
-- Found by supabase/tests/pxgrant1_role_rights_test.sql and scripts/test/role-rights.test.mjs, which keep watch.
-- Nothing for public, anon or authenticated. Safe to run again.

-- 1. The event collector writes places. Since pxanyage2_01 two trigger rules on places ask
-- private.is_kept_out(subcategory), and a trigger's rule runs in the name of whoever writes, so every place it
-- wrote was refused. The function reads no table: it answers yes or no about one word.
grant execute on function private.is_kept_out(text) to tonightly_discovery;

-- 2. The rule that keeps a removed place as it was (private.admin_keep_removed) runs in the writer's name too, and
-- asks for the list of place columns. Without this, a change to a removed place fails instead of being ignored.
-- The function reads no table: it answers with a fixed list of column names.
grant execute on function private.place_field_columns() to tonightly_discovery, service_role;

-- 3. When the site answers the Instagram trends job with a challenge, the job stops and pauses its own source
-- (discovery/trends/store.py, pause_source). The role could not write that column, so the job stopped but
-- its source was never marked as paused. It gets the column, and the rule below leaves it one use: pause `ig:trends`. It can not pause another source,
-- and it can not lift a pause: that is staff's, in the console.
-- The rule holds a login that is a member of the role too, not only the role by name. The owner and the service key
-- are members as well (they may change to the role), so they are named: the console lifts a pause with the service key.
create or replace function private.pxgrant1_collector_pause_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'the event collector may only pause its own trends source; staff do the rest in the console'
    using errcode = '42501';
end $$;
revoke all on function private.pxgrant1_collector_pause_only() from public, anon, authenticated;
drop trigger if exists sources_pxgrant1_collector_pause on public.sources;
create trigger sources_pxgrant1_collector_pause before update of paused on public.sources
  for each row when (pg_has_role(current_user, 'tonightly_discovery', 'MEMBER')
                     and current_user not in ('postgres', 'service_role', 'supabase_admin')
                     and new.paused is distinct from old.paused
                     and not (new.paused and old.key = 'ig:trends' and new.key = 'ig:trends'))
  execute function private.pxgrant1_collector_pause_only();
grant update (paused) on public.sources to tonightly_discovery;

-- 4. The weekly re-check of the most-viewed places (discovery/toprecheck.py) reads how often each place was viewed.
-- Three columns of the weekly mart: which place, which week, how many views. Nothing about who viewed.
-- The mart has row-level security for staff only, so the role gets a read policy of its own.
grant select (place_id, week, views) on public.mart_place_momentum to tonightly_discovery;
drop policy if exists mart_place_momentum_discovery_views on public.mart_place_momentum;
create policy mart_place_momentum_discovery_views on public.mart_place_momentum for select to tonightly_discovery
  using (true);
