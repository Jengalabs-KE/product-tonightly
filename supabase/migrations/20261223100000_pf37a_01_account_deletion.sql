-- pf37a: account deletion now also removes the person's pay-to number, their ID in Square up drafts, and
-- photos they uploaded for a Take but never posted. Leaving a Plan cancels the open Square up the person
-- was paid through; the others still read it. Unposted Take photos older than two days are cleared for everyone, nightly.
-- private.delete_account and private.storage_deletions_due are replaced as built in b08_19 and pt41_01, with
-- the steps marked here added.

-- 1. Square up ---------------------------------------------------------------------------------------------
-- A bill closed because its payer is gone stays readable for the others. One dropped by hand does not.
alter table public.square_ups add column payer_gone boolean not null default false;
comment on column public.square_ups.payer_gone is
  'Cancelled because the person who paid left the Plan or has no account any more. The others still read it.';

-- The split with one person's ID blanked. A placeholder, not a removal: an empty "shared by" list means
-- everyone, so taking an ID out could change what the split says.
create function private.draft_without_person(p_draft jsonb, p_user uuid) returns jsonb
language sql immutable set search_path = '' as $$
  select regexp_replace(p_draft::text, '"' || p_user::text || '"', '"00000000-0000-0000-0000-000000000000"', 'gi')::jsonb
$$;

-- Cancels the open Square ups this person was to be paid through, and clears the number and their ID.
-- With a Plan: that Plan's open one only. Without: all of theirs, settled ones too (which stay settled).
create function private.clear_payer_square_ups(p_user uuid, p_plan uuid default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  update public.square_ups
     set status = case when status = 'open' then 'cancelled' else status end,
         payer_gone = payer_gone or status = 'open',
         pay_to_number = null,
         draft = private.draft_without_person(draft, p_user),
         updated_at = now()
   where created_by = p_user and (p_plan is null or (plan_id = p_plan and status = 'open'));
  get diagnostics n = row_count;
  return n;
end $$;

-- However the payer leaves (themselves, removed, or for another Plan), the row in plan_members goes.
create function private.payer_left_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- When the Plan itself is being deleted there is nobody left to start a new one.
  if exists (select 1 from public.plans where id = old.plan_id) then
    perform private.clear_payer_square_ups(old.user_id, old.plan_id);
  end if;
  return null;
end $$;
create trigger plan_members_payer_left after delete on public.plan_members
  for each row execute function private.payer_left_plan();

-- A Square up that loses its payer (an account removed any other way) or its Plan is closed at once, so no
-- number stays on a row nobody can close.
create function private.close_orphan_square_up() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by is null and old.created_by is not null then
    new.payer_gone := new.payer_gone or new.status = 'open';
    new.draft := private.draft_without_person(new.draft, old.created_by);
  end if;
  if new.status = 'open' then new.status := 'cancelled'; end if;
  new.pay_to_number := null;
  return new;
end $$;
create trigger square_ups_close_orphan before update of plan_id, created_by on public.square_ups
  for each row when ((new.plan_id is null and old.plan_id is not null) or (new.created_by is null and old.created_by is not null))
  execute function private.close_orphan_square_up();

-- Settles these open Square ups if nobody owes any more, members and guests alike (as the API does).
create function private.settle_square_ups(p_ids uuid[]) returns bigint
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  update public.square_ups s set status = 'settled', pay_to_number = null, updated_at = now()
   where s.id = any (p_ids) and s.status = 'open'
     and not exists (select 1 from public.square_up_shares h where h.square_up_id = s.id and h.state in ('owed', 'marked_paid'))
     and not exists (select 1 from public.square_up_guest_shares g where g.square_up_id = s.id and g.state in ('owed', 'marked_paid'));
  get diagnostics n = row_count;
  return n;
end $$;

-- 2. Uploaded, never posted --------------------------------------------------------------------------------
-- A signed upload link works for two hours, so a file is deleted only once its link has run out.
alter table public.storage_deletions add column not_before timestamptz;
comment on column public.storage_deletions.not_before is
  'The worker leaves the file until then (an upload link that may still be used). Null: now.';

create or replace function private.storage_deletions_due(max_rows integer default 200)
returns table (id bigint, path text, is_folder boolean)
language plpgsql security definer set search_path = '' as $$
begin
  update public.storage_deletions d set done_at = now(), outcome = 'still_in_use'
   where d.done_at is null and not d.is_folder and (
     exists (select 1 from public.users u where u.photo_path = d.path)
     or exists (select 1 from public.take_media m where m.storage_path = d.path)
     or exists (select 1 from public.take_drafts t where t.audio_path = d.path)
     or exists (select 1 from public.place_photos p where p.storage_path = d.path)
     or exists (select 1 from public.event_submissions e where e.poster_path = d.path)
     or exists (select 1 from public.plan_album_photos a where a.path = d.path));
  return query select d.id, d.path, d.is_folder from public.storage_deletions d
                where d.done_at is null and (d.not_before is null or d.not_before <= now())   -- pf37a
                order by d.id limit greatest(max_rows, 0);
end $$;

-- Queues every Take photo upload older than p_older that no Take uses, and forgets its link.
-- p_user null: everyone's.
create function private.queue_unposted_uploads(p_user uuid, p_older interval) returns bigint
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  with gone as (
    delete from public.upload_links l
     where l.bucket = 'takes' and (p_user is null or l.user_id = p_user) and l.created_at <= now() - p_older
       and not exists (select 1 from public.take_media m where m.storage_path = l.path)
    returning l.path, l.created_at)
  insert into public.storage_deletions (path, from_table, reason, batch, not_before)
  select g.path, 'take_media', case when p_user is null then 'never posted' else 'account deletion' end,
         nullif(current_setting('tonightly.storage_batch', true), '')::uuid, g.created_at + interval '2 hours 5 minutes'
    from gone g
   where not exists (select 1 from public.storage_deletions d where d.path = g.path and d.done_at is null);
  get diagnostics n = row_count;
  return n;
end $$;

-- 3. Account deletion ----------------------------------------------------------------------------------------
create or replace function private.delete_account(p_user uuid, keep_takes boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  rep jsonb := '{}'::jsonb;
  n bigint;
  take_ids uuid[];
  plan_ids uuid[];
  crew_ids uuid[];
  owed_ids uuid[];
  warehouse_id uuid;
  batch_id uuid := gen_random_uuid();
  paths jsonb;
  h record;
begin
  -- The lock waits for anything the person is saving right now, so nothing lands after the clean-up below.
  perform 1 from public.users where id = p_user for update;
  if not found then
    raise exception 'no user %', p_user;
  end if;
  perform set_config('tonightly.storage_batch', batch_id::text, true);
  perform set_config('tonightly.storage_reason', 'account deletion', true);
  update public.users set status = 'deletion_pending' where id = p_user;

  select coalesce(array_agg(id), '{}') into take_ids from public.takes where author_id = p_user;
  select coalesce(array_agg(plan_id), '{}') into plan_ids from public.plan_members where user_id = p_user;
  select coalesce(array_agg(crew_id), '{}') into crew_ids from public.crew_members where user_id = p_user;
  select k.pseudo_id into warehouse_id from pseudo.pseudonym_keys k where k.user_id = p_user;

  if keep_takes then
    update public.takes set author_id = null, former_user = true where id = any (take_ids);
    get diagnostics n = row_count; rep := rep || jsonb_build_object('takes_anonymised', n);
    update public.takes_history set row_data = row_data || '{"author_id": null}'::jsonb where row_id = any (take_ids);
  else
    rep := rep || jsonb_build_object('takes_deleted', private.hard_delete_takes(take_ids));
  end if;

  -- Photos uploaded for a Take but not on any Take that is left. Kept Takes keep theirs.
  rep := rep || jsonb_build_object('unposted_uploads', private.queue_unposted_uploads(p_user, interval '0'));
  -- Square ups they were paid through: open ones are cancelled, the number and their ID go.
  rep := rep || jsonb_build_object('square_ups', private.clear_payer_square_ups(p_user));
  -- Other people's open ones they had a share in, locked so a payment confirmed right now is counted below.
  select coalesce(array_agg(x.id), '{}') into owed_ids
    from (select s.id from public.square_ups s
           where s.status = 'open' and exists (select 1 from public.square_up_shares sh where sh.square_up_id = s.id and sh.user_id = p_user)
           order by s.id for update) x;
  update public.square_ups s set draft = private.draft_without_person(s.draft, p_user), updated_at = now()
   where s.draft is not null and s.id in (select sh.square_up_id from public.square_up_shares sh where sh.user_id = p_user);

  delete from public.plan_messages where author_id = p_user;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('plan_messages', n);
  delete from public.whatsapp_messages m using public.whatsapp_contacts c where c.id = m.contact_id and c.user_id = p_user;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('whatsapp_messages', n);
  delete from public.whatsapp_contacts where user_id = p_user and not opted_out;
  update public.whatsapp_contacts set user_id = null where user_id = p_user;   -- an opt-out stays, unlinked
  delete from public.event_submissions where submitter_id = p_user and status in ('received', 'rejected');
  -- Submissions that became events stay (with their poster); the person's contact does not.
  update public.event_submissions set submitter_contact_enc = null, contact_enc = null, contact_hash = null
   where submitter_id = p_user and (submitter_contact_enc is not null or contact_enc is not null or contact_hash is not null);
  delete from public.ask_texts a using public.agent_runs r where r.id = a.run_id and r.user_id = p_user;
  update public.bookings set table_name = null, notes = null
   where requested_by = p_user and (table_name is not null or notes is not null);
  update public.party_details set private_address_enc = null where host_id = p_user;
  -- The claim record is proof and stays 7 years after it ends: end it now.
  update public.venue_claims set status = 'ended', ended_at = now()
   where user_id = p_user and status in ('pending', 'verified');

  update public.places set claimed_by = null where claimed_by = p_user;
  -- The warehouse knows people only by pseudonymous ID. With no key, it holds nothing to remove.
  if warehouse_id is not null then
    insert into public.warehouse_tombstones (kind, target_id, reason) values ('user', warehouse_id, 'account_deletion');
  end if;
  -- Everything in the user's own Storage folder, including files no row points at.
  insert into public.storage_deletions (path, is_folder, from_table, reason, batch)
  values (p_user::text || '/', true, 'users', 'account deletion', batch_id);

  -- Everything with a foreign key to users cascades or is set to null from here, including the
  -- pseudonym key, sensitive profile, devices, drafts, memberships, votes and private needs.
  delete from public.users where id = p_user;
  delete from auth.users where id = p_user;           -- sessions and identities go with it
  -- Their share went with them. If it was the last one owed, the Square up is settled.
  rep := rep || jsonb_build_object('square_ups_settled', private.settle_square_ups(owed_ids));

  -- Plans and Crews with nobody left in them hold only this person's words (a title, a name).
  -- A party that other people have answered stays for them.
  delete from public.plans p where p.id = any (plan_ids)
     and not exists (select 1 from public.plan_members m where m.plan_id = p.id)
     and not exists (select 1 from public.party_rsvps r where r.plan_id = p.id);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('empty_plans', n);
  delete from public.crews c where c.id = any (crew_ids)
     and not exists (select 1 from public.crew_members m where m.crew_id = c.id);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('empty_crews', n);

  -- History tables (after the delete, whose cascades write history too): no version names the user.
  for h in select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
           join pg_attribute a on a.attrelid = c.oid and a.attname = 'changed_by' and not a.attisdropped
           where s.nspname = 'public' and c.relkind = 'r' and c.relname like '%\_history' loop
    execute format('update public.%I set changed_by = null where changed_by = $1', h.relname) using p_user;
  end loop;
  update public.places_history set row_data = row_data || '{"claimed_by": null}'::jsonb
   where row_data ->> 'claimed_by' = p_user::text;

  update public.data_requests set status = 'done', done_date = current_date
   where user_id = p_user and type = 'delete' and status <> 'done';
  select coalesce(jsonb_agg(d.path order by d.id), '[]'::jsonb) into paths
    from public.storage_deletions d where d.batch = batch_id and not d.is_folder;
  perform set_config('tonightly.storage_batch', '', true);
  perform set_config('tonightly.storage_reason', '', true);
  perform private.log('account_deleted', 'users', p_user::text, rep || jsonb_build_object('files_queued', jsonb_array_length(paths)));
  return rep || jsonb_build_object('storage_paths', paths, 'storage_folder', p_user::text || '/', 'storage_batch', batch_id);
end $$;

-- 4. Rows from before today ----------------------------------------------------------------------------------
-- Square ups whose payer has no account any more, or is no longer in the Plan.
update public.square_ups s
   set status = case when s.status = 'open' then 'cancelled' else s.status end, payer_gone = s.status = 'open',
       pay_to_number = null, updated_at = now()
 where (s.created_by is null and (s.status = 'open' or s.pay_to_number is not null))
    or (s.status = 'open' and s.plan_id is not null and s.created_by is not null
        and not exists (select 1 from public.plan_members m where m.plan_id = s.plan_id and m.user_id = s.created_by));
-- Square ups whose Plan was deleted.
update public.square_ups set status = case when status = 'open' then 'cancelled' else status end, pay_to_number = null, updated_at = now()
 where plan_id is null and (status = 'open' or pay_to_number is not null);
-- IDs in drafts that are nobody's now: neither an account nor a guest of a Plan.
do $$
declare r record;
begin
  for r in select s.id, m.who::uuid as who
             from public.square_ups s
             cross join lateral jsonb_array_elements_text(
               case when jsonb_typeof(s.draft -> 'members') = 'array' then s.draft -> 'members' else '[]'::jsonb end) as m (who)
            where m.who ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
              and not exists (select 1 from public.users u where u.id::text = lower(m.who))
              and not exists (select 1 from public.plan_guests g where g.id::text = lower(m.who)) loop
    update public.square_ups set draft = private.draft_without_person(draft, r.who) where id = r.id;
  end loop;
end $$;

-- 5. Rights --------------------------------------------------------------------------------------------------
revoke execute on function private.draft_without_person(jsonb, uuid), private.clear_payer_square_ups(uuid, uuid),
  private.payer_left_plan(), private.close_orphan_square_up(), private.settle_square_ups(uuid[]), private.queue_unposted_uploads(uuid, interval), private.storage_deletions_due(integer)
  from public, anon, authenticated;
grant execute on function private.queue_unposted_uploads(uuid, interval) to service_role;   -- the nightly worker
