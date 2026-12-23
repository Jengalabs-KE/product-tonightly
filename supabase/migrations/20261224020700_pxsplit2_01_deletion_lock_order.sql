-- pxsplit2: the nightly deletion locks every account it is about to delete before it does anything else, in the
-- order of their IDs. Starting a Square up and sending a reminder lock accounts first and in that order too
-- (apps/api squareup/routes.ts), so neither of them and this run ever wait for each other in a circle.
-- Before this, the run took one account, its bills, then the next account, and kept every lock to the end.
-- Another writer may still hold two of these accounts in another order. Then this gives its locks back and tries
-- again, three times in all, and after that goes on one account at a time, so one clash never stops the whole night.
-- Replaced as built in b08_19 with that step added. No table changes.
create or replace function private.delete_due_accounts() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  due uuid[];
  u record;
  n bigint := 0;
begin
  for attempt in 1..3 loop
    begin
      select coalesce(array_agg(x.id), '{}') into due
        from (select id from public.users where deleted_at is not null and deleted_at <= now() order by id for update) x;
      exit;
    exception when deadlock_detected then
      due := null;
      perform pg_sleep(0.2); -- lets the other writer have the locks just given back, or the next try meets it again
    end;
  end loop;
  if due is null then
    select coalesce(array_agg(id), '{}') into due from public.users where deleted_at is not null and deleted_at <= now();
  end if;
  for u in select id from public.users where id = any (due) order by id loop
    begin
      -- An account whose owner took the request back while this waited is not due any more, and is left alone.
      perform 1 from public.users where id = u.id and deleted_at <= now() for update;
      continue when not found;
      perform private.delete_account(u.id, coalesce((
        select (r.detail ->> 'keep_takes')::boolean from public.data_requests r
         where r.user_id = u.id and r.type = 'delete' order by r.created_at desc limit 1), false));
      n := n + 1;
    exception when others then
      perform set_config('tonightly.storage_batch', '', true);
      perform set_config('tonightly.storage_reason', '', true);
      perform private.log('account_deletion_failed', 'users', u.id::text,
                          jsonb_build_object('error', sqlerrm, 'sqlstate', sqlstate));
    end;
  end loop;
  return n;
end $$;
