-- pxleftshare: when somebody deletes their account, their part of a bill stays in it. The row says how much,
-- and whether it was paid, let off or still owed. It says nothing about who it was. Before this the row was
-- deleted with the account: the parts no longer added up to the bill, and the payer was not told.
-- Bills whose parts went before today are left as they are: what those people had paid is not known any more.

-- 1. Where the part is kept --------------------------------------------------------------------------------
-- With the parts of people who have no account (guests by link), which need no user.
alter table public.square_up_guest_shares
  add column left_account boolean not null default false,
  add column paid_bill    boolean not null default false,
  add constraint square_up_guest_shares_left_is_nobody check (not left_account or (guest_id is null and first_name is null)),
  add constraint square_up_guest_shares_payer_left check (not paid_bill or left_account);
comment on column public.square_up_guest_shares.left_account is
  'The part of a member who deleted their account. It never has a name or an ID.';
comment on column public.square_up_guest_shares.paid_bill is
  'With left_account: this was the person who paid the bill, not one who owed.';

-- 2. The names a part went by --------------------------------------------------------------------------------------
-- The bill message in the plan chat has the first name a person had when it was posted. That can be another name
-- than today's: they joined by the link as "Bri" and then made an account as "Brenda", or changed their name.
-- So a member's part keeps every first name it can have been posted under, for one use: taking them out of the
-- message when the account goes. Nobody else reads them: the apps lose the right to the column.
alter table public.square_up_shares add column names text[] not null default '{}';
comment on column public.square_up_shares.names is
  'First names this part can have in the bill message in the plan chat. Only for taking them out again (private.keep_parts_of_bills).';
revoke select on public.square_up_shares from authenticated;
grant select (square_up_id, user_id, amount_minor, state, reminders_sent, created_at, updated_at, paid_in)
  on public.square_up_shares to authenticated;

-- A guest whose account already had a part in the same bill: both parts stay, and this one is theirs too.
alter table public.square_up_guest_shares
  add column member_id uuid references public.users (id) on delete set null,
  add constraint square_up_guest_shares_left_no_member check (not left_account or member_id is null);
create index square_up_guest_shares_member_idx on public.square_up_guest_shares (member_id) where member_id is not null;
comment on column public.square_up_guest_shares.member_id is
  'The member this guest turned out to be, when they had a part of their own in this bill as well.';

create function private.clean_names(p_names text[]) returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct btrim(n)), '{}') from unnest(p_names) n where btrim(n) <> ''
$$;

create function private.name_bill_part() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.names := private.clean_names(new.names || (select u.first_name from public.users u where u.id = new.user_id));
  return new;
end $$;
create trigger square_up_shares_name before insert on public.square_up_shares
  for each row execute function private.name_bill_part();

create function private.rename_bill_parts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.square_up_shares h set names = private.clean_names(h.names || old.first_name || new.first_name)
    from public.square_ups s
   where h.user_id = new.id and s.id = h.square_up_id and s.plan_id is not null;
  return null;
end $$;
create trigger users_rename_bill_parts after update of first_name on public.users
  for each row when (new.first_name is distinct from old.first_name) execute function private.rename_bill_parts();

-- The chat goes with the Plan, so the names have no use after it. As built in ps34, with the members' parts added.
create or replace function private.forget_guest_share_names() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.square_up_guest_shares set first_name = null, updated_at = now() where square_up_id = new.id;
  update public.square_up_shares set names = '{}' where square_up_id = new.id and names <> '{}';
  return null;
end $$;

-- Parts from before today: the name of today is all that is known.
update public.square_up_shares h set names = private.clean_names(array[u.first_name])
  from public.users u, public.square_ups s
 where u.id = h.user_id and s.id = h.square_up_id and s.plan_id is not null;

-- 3. Keeping the part ----------------------------------------------------------------------------------------------
-- Moves every part this person has in a bill to a row without them, takes their ID out of the saved split, and
-- takes their name out of the bill message in the plan chat ("Zuri KSh 2,000" becomes "Someone who left KSh 2,000").
create function private.keep_parts_of_bills(p_user uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  bill_ids uuid[];
  t record;
  nm text;
  others integer;
  old_body text;
  new_body text;
  n bigint;
begin
  -- Accounts, then the Plan, then its bills: the order of every other writer. The lock on a bill waits for a
  -- payment being marked right now, so the part is kept as it stands after it.
  perform 1 from public.plans p
    where p.id in (select s.plan_id from public.square_ups s
                    where exists (select 1 from public.square_up_shares h where h.square_up_id = s.id and h.user_id = p_user)
                       or exists (select 1 from public.square_up_guest_shares g where g.square_up_id = s.id and g.member_id = p_user))
    order by p.id for key share;
  select coalesce(array_agg(x.id), '{}') into bill_ids
    from (select s.id from public.square_ups s
           where exists (select 1 from public.square_up_shares h where h.square_up_id = s.id and h.user_id = p_user)
              or exists (select 1 from public.square_up_guest_shares g where g.square_up_id = s.id and g.member_id = p_user)
           order by s.id for update) x;
  if cardinality(bill_ids) = 0 then
    return 0;
  end if;

  -- The chat first: it needs the names and the parts as they are. A person with no name reads "Friend" there.
  -- Every bill message of the Plan is looked at, for every part they had: "Start over" leaves the old message.
  for t in
    with mine as (
      select s.id as bill_id, s.plan_id, h.amount_minor, h.names
        from public.square_up_shares h join public.square_ups s on s.id = h.square_up_id
       where h.user_id = p_user and s.created_by is distinct from p_user   -- the payer is never listed
      union all
      select s.id, s.plan_id, g.amount_minor, array[g.first_name]
        from public.square_up_guest_shares g join public.square_ups s on s.id = g.square_up_id
       where g.member_id = p_user
    ), parts as (
      select i.plan_id, i.amount_minor, array_agg(distinct i.bill_id) as bills,
             private.clean_names((select array_agg(x.v) from mine j, unnest(j.names) x(v) where j.plan_id = i.plan_id)
                                 || (select u.first_name from public.users u where u.id = p_user)) as names
        from mine i where i.plan_id is not null and i.amount_minor > 0
       group by i.plan_id, i.amount_minor
    )
    select m.id as message_id, b.id as bill_id, b.created_by, e.amount_minor, e.names, coalesce(b.id = any (e.bills), false) as own_bill
      from parts e
      join public.plan_messages m on m.plan_id = e.plan_id and m.body like 'Square up%'
      left join lateral (select s.id, s.created_by from public.square_ups s
                          where s.plan_id = m.plan_id and s.created_at <= m.created_at
                          order by s.created_at desc limit 1) b on true
  loop
    select body into old_body from public.plan_messages where id = t.message_id;
    new_body := old_body;
    -- Somebody else on that bill can have the same name and amount: their entry stays.
    foreach nm in array t.names loop
      select (select count(*) from public.square_up_guest_shares h
               where h.square_up_id = t.bill_id and h.member_id is distinct from p_user
                 and h.first_name = nm and h.amount_minor = t.amount_minor)
           + (select count(*) from public.square_up_shares h
               where h.square_up_id = t.bill_id and h.user_id <> p_user and h.user_id is distinct from t.created_by
                 and nm = any (h.names) and h.amount_minor = t.amount_minor)
        into others;
      new_body := private.square_up_text(new_body, nm, t.amount_minor, others, 'Someone who left');
    end loop;
    -- Nothing found, on a bill they have a part in: somebody else has had this name too, but was not posted under
    -- it. The entry is this person's, so their name goes.
    if new_body = old_body and t.own_bill then
      select (select count(*) from public.square_up_guest_shares h where h.square_up_id = t.bill_id)
           + (select count(*) from public.square_up_shares h where h.square_up_id = t.bill_id) into others;
      <<find>>
      foreach nm in array t.names loop
        for i in reverse others .. 0 loop
          new_body := private.square_up_text(old_body, nm, t.amount_minor, i, 'Someone who left');
          exit find when new_body <> old_body;
        end loop;
      end loop;
    end if;
    if new_body <> old_body then
      update public.plan_messages set body = new_body, updated_at = now() where id = t.message_id;
    end if;
  end loop;

  insert into public.square_up_guest_shares (square_up_id, amount_minor, state, paid_in, reminders_sent, created_at, left_account, paid_bill)
  select h.square_up_id, h.amount_minor, h.state, h.paid_in, h.reminders_sent, h.created_at, true, s.created_by is not distinct from p_user
    from public.square_up_shares h join public.square_ups s on s.id = h.square_up_id
   where h.user_id = p_user;
  get diagnostics n = row_count;
  delete from public.square_up_shares where user_id = p_user;
  update public.square_up_guest_shares set guest_id = null, first_name = null, member_id = null, left_account = true, updated_at = now()
   where member_id = p_user;
  update public.square_ups set draft = private.draft_without_person(draft, p_user), updated_at = now()
   where id = any (bill_ids) and draft is not null;
  return n;
end $$;

-- An account removed any other way keeps its parts too.
create function private.user_leaves_bills() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.keep_parts_of_bills(old.id);
  return old;
end $$;
create trigger users_leave_bills before delete on public.users
  for each row execute function private.user_leaves_bills();

-- 4. Account deletion ------------------------------------------------------------------------------------------
-- As built in pf37a_01, with the step marked here added. Two steps are gone: a deletion no longer changes who
-- owes, so it settles nothing, and the ID leaves the saved split in the new step.
create or replace function private.delete_account(p_user uuid, keep_takes boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  rep jsonb := '{}'::jsonb;
  n bigint;
  take_ids uuid[];
  plan_ids uuid[];
  crew_ids uuid[];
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
  -- pxleftshare: their part of a bill stays in it, with nothing that says whose it was. Before the payer's
  -- clean-up below, which takes the same locks.
  rep := rep || jsonb_build_object('square_up_parts_kept', private.keep_parts_of_bills(p_user));
  -- Square ups they were paid through: open ones are cancelled, the number and their ID go.
  rep := rep || jsonb_build_object('square_ups', private.clear_payer_square_ups(p_user));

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

-- 5. Rights ----------------------------------------------------------------------------------------------------
revoke execute on function private.keep_parts_of_bills(uuid), private.user_leaves_bills(), private.clean_names(text[]),
  private.name_bill_part(), private.rename_bill_parts() from public, anon, authenticated;
