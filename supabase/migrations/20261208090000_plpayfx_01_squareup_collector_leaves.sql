-- plpayfx fix1: a Square up is dropped when its collector leaves the Plan, is removed, or deletes their account.
-- Before this, the open Square up stayed for good, still showing the collector's M-Pesa number, and nobody
-- else could confirm, waive or start over. Triggers cover every leaving path (leave, remove, account deletion).

-- 1. The collector leaves or is removed from the Plan: their open Square up there is cancelled, number cleared.
create or replace function private.squareup_collector_left_plan()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.square_ups
     set status = 'cancelled', pay_to_number = null, updated_at = now()
   where plan_id = old.plan_id and created_by = old.user_id and status = 'open';
  return old;
end $$;

drop trigger if exists squareup_collector_left_plan on public.plan_members;
create trigger squareup_collector_left_plan
  after delete on public.plan_members
  for each row execute function private.squareup_collector_left_plan();

-- 2. The account is deleted: cancel their open Square ups and clear every number of theirs, before the
--    foreign key sets created_by to null.
create or replace function private.squareup_collector_deleted()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.square_ups
     set status = case when status = 'open' then 'cancelled' else status end,
         pay_to_number = null, updated_at = now()
   where created_by = old.id and (status = 'open' or pay_to_number is not null);
  return old;
end $$;

drop trigger if exists squareup_collector_deleted on public.users;
create trigger squareup_collector_deleted
  before delete on public.users
  for each row execute function private.squareup_collector_deleted();

revoke execute on function private.squareup_collector_left_plan() from public, anon, authenticated;
revoke execute on function private.squareup_collector_deleted() from public, anon, authenticated;

-- 3. One-time clean-up of rows already stuck: open, with no collector or a collector who is no longer in the Plan.
update public.square_ups s
   set status = 'cancelled', pay_to_number = null, updated_at = now()
 where s.status = 'open'
   and (s.created_by is null
        or not exists (select 1 from public.plan_members m where m.plan_id = s.plan_id and m.user_id = s.created_by));

-- Settled or cancelled rows never keep a number.
update public.square_ups set pay_to_number = null, updated_at = now()
 where status <> 'open' and pay_to_number is not null;
