-- pt3a: a person deleted after a backup must not come back when that backup is restored.
--
-- A restore brings back the database as it was, so the list of who was deleted since then cannot
-- live only in the database. Triggers write it here; infra/monitoring/deletion-list.sh copies it
-- every few minutes into an encrypted file beside the backups, and applies that file after every
-- restore. It holds the least that does the job: the account's random ID (which names nobody once
-- the account is gone), what happened, when, and the one choice the person made (keep their Takes
-- as "former user" or not). The copy job drops entries older than 45 days: a restore refuses any
-- backup that old.

create table private.deletion_list (
  person_id   uuid primary key,
  state       text not null check (state in ('requested', 'cancelled', 'deleted')),
  changed_at  timestamptz not null default now(),
  due_at      timestamptz,                        -- 'requested' only: when the account is due to go
  keep_takes  boolean not null default false
);
comment on table private.deletion_list is
  'pt3a: who asked to be deleted, cancelled, or was deleted, for replay after a restore. IDs and dates only. Copied out and pruned by infra/monitoring/deletion-list.sh.';
revoke all on private.deletion_list from public, anon, authenticated, service_role;
grant select on private.deletion_list to service_role;

-- The choice is in the request the person made (private.delete_due_accounts reads it the same way).
create or replace function private.deletion_keep_takes(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select (r.detail ->> 'keep_takes')::boolean from public.data_requests r
     where r.user_id = p_user and r.type = 'delete' order by r.created_at desc limit 1), false)
$$;

-- The account row goes, whatever removed it (the nightly sweep, staff, a cascade from auth.users).
create or replace function private.note_account_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.deletion_list as d (person_id, state, changed_at, due_at, keep_takes)
  values (old.id, 'deleted', clock_timestamp(), null, private.deletion_keep_takes(old.id))
  on conflict (person_id) do update
    set state = 'deleted', changed_at = excluded.changed_at, due_at = null,
        keep_takes = d.keep_takes or excluded.keep_takes;
  return old;
end $$;

-- The person asks to be deleted, or takes it back. Deferred to the end of the transaction: the API
-- writes the request row (with the Takes choice) after it sets the date.
create or replace function private.note_deletion_request() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  due timestamptz;
begin
  select u.deleted_at into due from public.users u where u.id = new.id;
  if not found then
    return null;                                  -- gone already: the delete trigger recorded it
  end if;
  if due is not null then
    insert into private.deletion_list as d (person_id, state, changed_at, due_at, keep_takes)
    values (new.id, 'requested', clock_timestamp(), due, private.deletion_keep_takes(new.id))
    on conflict (person_id) do update
      set state = 'requested', changed_at = excluded.changed_at, due_at = excluded.due_at,
          keep_takes = excluded.keep_takes
      where d.state <> 'deleted';
  else
    update private.deletion_list set state = 'cancelled', changed_at = clock_timestamp(), due_at = null
     where person_id = new.id and state = 'requested';
  end if;
  return null;
end $$;

revoke execute on function private.deletion_keep_takes(uuid), private.note_account_deleted(),
  private.note_deletion_request() from public, anon, authenticated;

create trigger users_note_deleted before delete on public.users
  for each row execute function private.note_account_deleted();
create constraint trigger users_note_deletion_insert after insert on public.users
  deferrable initially deferred
  for each row when (new.deleted_at is not null) execute function private.note_deletion_request();
create constraint trigger users_note_deletion_change after update of deleted_at on public.users
  deferrable initially deferred
  for each row when (old.deleted_at is distinct from new.deleted_at) execute function private.note_deletion_request();

-- Requests already waiting when this is applied.
insert into private.deletion_list (person_id, state, changed_at, due_at, keep_takes)
select u.id, 'requested', now(), u.deleted_at, private.deletion_keep_takes(u.id)
  from public.users u where u.deleted_at is not null
on conflict (person_id) do nothing;

-- Guests with only a plan link ------------------------------------------------------------------
-- They have no account; private.delete_guest (pfgdel) removes what we keep about them at once.
--
-- join_id says WHICH person had joined as that guest. A name the organiser added can be used by one
-- person, freed by the organiser, and used by another, all with the same guest ID. Without it a replay
-- could wipe somebody who never asked. It is made from the random token of that one browser
-- (md5 of its stored hash), names nobody, and matches nothing once the guest is gone.
create table private.guest_deletion_list (
  guest_id    uuid not null,
  plan_id     uuid not null,
  join_id     uuid not null,
  changed_at  timestamptz not null default now(),
  primary key (guest_id, join_id)
);
comment on table private.guest_deletion_list is
  'pt3a: guests with only a plan link who deleted their own data, for replay after a restore. IDs and a date only. Written by private.delete_guest alone. Copied out and pruned by infra/monitoring/deletion-list.sh.';
revoke all on private.guest_deletion_list from public, anon, authenticated, service_role;
grant select on private.guest_deletion_list to service_role;

-- Noted only where the guest's own deletion runs. "The token is gone" or "the row is gone" proves
-- nothing: the organiser freeing a name, removing a guest or resetting the link does the same.
-- So the function keeps its name and rights, and its work moves to private.delete_guest_data.
-- A later migration that changes the deletion must replace delete_guest_data, not delete_guest
-- (supabase/tests/pt3a_deletion_list_test.sql fails if the note is lost).
do $pt3a$
begin
  if to_regprocedure('private.delete_guest(uuid, uuid)') is null then
    return;                                       -- a tree without guest deletion: nothing to note
  end if;
  alter function private.delete_guest(uuid, uuid) rename to delete_guest_data;
  execute $create$
    create function private.delete_guest(p_plan uuid, p_guest uuid) returns text
    language plpgsql security definer set search_path = '' as $$
    declare
      joined uuid;
      done text;
    begin
      -- The Plan first, as delete_guest_data and every other writer does; then the guest.
      perform 1 from public.plans where id = p_plan for update;
      select md5(g.token_hash)::uuid into joined from public.plan_guests g
       where g.id = p_guest and g.plan_id = p_plan for update;
      done := private.delete_guest_data(p_plan, p_guest);
      if done in ('deleted', 'name_stays') then
        insert into private.guest_deletion_list (guest_id, plan_id, join_id, changed_at)
        values (p_guest, p_plan, joined, clock_timestamp())
        on conflict (guest_id, join_id) do nothing;   -- a replay keeps the first date
      end if;
      return done;
    end $$
  $create$;
  comment on function private.delete_guest(uuid, uuid) is
    'pt3a: deletes a guest''s data (private.delete_guest_data) and notes it for replay after a restore.';
  revoke execute on function private.delete_guest(uuid, uuid) from public, anon, authenticated;
  revoke execute on function private.delete_guest_data(uuid, uuid) from public, anon, authenticated, service_role;
  grant execute on function private.delete_guest(uuid, uuid) to service_role;
end $pt3a$;
