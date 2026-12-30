-- pxL2: what a deleted account approved keeps only that it was approved, for what and when.
--
-- An approval stores the sheet as the person saw it, so a table booking's approval holds the name and notes they
-- typed. When the account is deleted the nightly clean-up takes those out, once the approval is used or has run
-- out. Until then it stays as it was. An account that only waits to be deleted is not touched.
-- This step clears nothing when it is put in: the next nightly run does, also for accounts deleted before today.
-- Parts 4 to 6: a booking knows whose name stands on it, the deletion clears by that, and a request to the desk no
-- longer holds a deletion back.
-- Safe to run again.

-- 1. What stays of an approval's details ------------------------------------------------------------------
-- A list of what may stay, not of what must go: the app may send any key, so a name or a note under a key nobody
-- thought of goes too. A listed key stays only if its value has the right form (a place's ID, a time, a small
-- number), so nothing typed can hide in one.
create or replace function private.approval_kept(details jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(d.key, d.value), '{}'::jsonb)
    from jsonb_each(case when jsonb_typeof(details) = 'object' then details else '{}'::jsonb end) d
   where case
     when d.key in ('placeId', 'place_id') then
       jsonb_typeof(d.value) = 'string'
       and d.value #>> '{}' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     when d.key in ('slot', 'requestedSlot', 'windowStart', 'windowEnd', 'windowFrom', 'windowTo', 'confirmBy', 'confirm_by') then
       jsonb_typeof(d.value) = 'string'
       and d.value #>> '{}' ~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}(:?\d{2})?)?$'
     when d.key in ('partySize', 'head_count') then
       jsonb_typeof(d.value) = 'number' and d.value #>> '{}' ~ '^\d{1,3}$'
     else false end
$$;
comment on function private.approval_kept(jsonb) is
  'pxL2: the part of an approval''s details that stays once the account is deleted: place, times, number of people. Never a name or a note.';

-- 2. The one more change the guard allows -------------------------------------------------------------------
-- As built in g2_02, with the step marked pxL2. Only the nightly clean-up, only for an account that is gone, only
-- once the approval is used or has run out, and only down to what approval_kept leaves. The hash is made again from
-- what is left: the old one could be used to test a guess at the name.
create or replace function private.approval_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if current_setting('tonightly.audit_retention', true) = 'on' and old.created_at < now() - interval '7 years' then
      return old;
    end if;
    raise exception 'user_approvals rows cannot be deleted' using errcode = 'insufficient_privilege';
  end if;
  if old.used_at is null and new.used_at is not null and new.stopped_at is not distinct from old.stopped_at
     and (to_jsonb(new) - 'used_at' - 'updated_at' - 'uses_left') = (to_jsonb(old) - 'used_at' - 'updated_at' - 'uses_left') then
    new.used_at := now();
    if old.expires_at < now() then
      raise exception 'approval % has expired', old.id using errcode = 'check_violation';
    end if;
    if old.stopped_at is not null then
      raise exception 'approval % was stopped', old.id using errcode = 'check_violation';
    end if;
    return new;
  end if;
  if old.stopped_at is null and new.stopped_at is not null
     and (to_jsonb(new) - 'stopped_at' - 'updated_at' - 'uses_left') = (to_jsonb(old) - 'stopped_at' - 'updated_at' - 'uses_left') then
    new.stopped_at := now();
    return new;
  end if;
  -- pxL2
  if current_setting('tonightly.audit_retention', true) = 'on'
     and (old.used_at is not null or old.expires_at < now())
     and new.details = private.approval_kept(old.details)
     and (to_jsonb(new) - 'details' - 'updated_at' - 'uses_left') = (to_jsonb(old) - 'details' - 'updated_at' - 'uses_left')
     and not exists (select 1 from public.users u where u.id = old.user_id) then
    new.details_hash := private.approval_hash(new.details);
    return new;
  end if;
  raise exception 'user_approvals rows are single-use and cannot be changed' using errcode = 'insufficient_privilege';
end $$;

-- 3. The step, inside the clean-up that exists ---------------------------------------------------------------
-- After the accounts that are due tonight, so what they had used goes the same night. The log gets the count.
do $do$
declare
  def text := pg_get_functiondef('private.retention_sweep()'::regprocedure);
  had text := $x$    ('user_approvals', $q$delete from public.user_approvals$x$;
begin
  if position('pxL2' in def) > 0 then return; end if;
  if position(had in def) = 0 then raise exception 'private.retention_sweep() has no step for approvals'; end if;
  if position($x$('users.deleted',$x$ in def) not between 1 and position(had in def) then
    raise exception 'private.retention_sweep() does not delete the accounts before the approvals';
  end if;
  def := replace(def, had, $x$    -- pxL2: what a deleted account approved, once used or run out: the name, the notes and anything else typed go.
    ('user_approvals.details', $q$update public.user_approvals a set details = private.approval_kept(a.details)
        where (a.used_at is not null or a.expires_at < now())
          and not exists (select 1 from public.users u where u.id = a.user_id)
          and a.details <> private.approval_kept(a.details)$q$),
$x$ || had);
  execute def;
end $do$;

-- 4. Whose name stands on a booking --------------------------------------------------------------------------
-- requested_by is who asked, and typed the note. The name can be somebody else's by now: a new organiser's. The
-- trigger keeps name_by, so no code that sets the name can forget it. Rows from before have none.
alter table public.bookings
  add column if not exists name_by uuid references public.users (id) on delete set null,
  add column if not exists name_taken_over boolean not null default false;
comment on column public.bookings.name_by is
  'pxL2: the account whose name stands in table_name. Null: no name, or a row from before this column.';
comment on column public.bookings.name_taken_over is
  'pxL2: the organiser deleted their account, and that changed the name or the note of this request. The new one is told before sending.';
create index if not exists bookings_name_by_idx on public.bookings (name_by) where name_by is not null;
create index if not exists bookings_requested_by_idx on public.bookings (requested_by) where requested_by is not null;
create index if not exists booking_desk_requests_asked_by_idx on public.booking_desk_requests (asked_by) where asked_by is not null;
create index if not exists booking_desk_requests_handled_by_idx on public.booking_desk_requests (handled_by) where handled_by is not null;

create or replace function private.booking_name_by() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.table_name is null then
    new.name_by := null;
  elsif tg_op = 'INSERT' then
    new.name_by := coalesce(new.name_by, new.requested_by);
  elsif new.name_by is not distinct from old.name_by then
    -- A name set later is always the organiser's: a hand-over, or "I told the venue".
    new.name_by := (select p.organiser_id from public.plans p where p.id = new.plan_id);
  end if;
  return new;
end $$;
drop trigger if exists bookings_name_by on public.bookings;
create trigger bookings_name_by before insert or update of table_name on public.bookings
  for each row execute function private.booking_name_by();

-- 5. The deletion clears by that --------------------------------------------------------------------------------
-- The note goes by who asked, the name by whose it is. A row from before name_by does not say whose it is, so it is
-- worked out from who had to do with the booking.
create index if not exists user_approvals_booking_idx on public.user_approvals (target_id) where target_table = 'bookings';
create index if not exists booking_events_by_idx on public.booking_events ((detail ->> 'by')) where detail ->> 'by' is not null;
create index if not exists plan_changes_by_user_idx on public.plan_changes (by_user) where by_user is not null;

-- Everyone who could have put their name on a booking: who asked, who organises now, who did something on it
-- themselves ("I told the venue"), who approved something for it, and for whom the agent wrote to the venue.
create or replace function private.booking_people(p_booking uuid) returns setof uuid
language sql stable rows 5 security definer set search_path = '' as $$
  select b.requested_by from public.bookings b where b.id = p_booking and b.requested_by is not null
  union
  select p.organiser_id from public.bookings b join public.plans p on p.id = b.plan_id where b.id = p_booking and p.organiser_id is not null
  union
  select (e.detail ->> 'by')::uuid from public.booking_events e
   where e.booking_id = p_booking and e.detail ->> 'by' ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  union
  select a.user_id from public.user_approvals a where a.target_table = 'bookings' and a.target_id = p_booking
  union
  select g.on_behalf_of from public.agent_actions g
   where g.target_table = 'bookings' and g.target_id = p_booking and g.on_behalf_of is not null
$$;
comment on function private.booking_people(uuid) is 'pxL2: the accounts that could have put their name on this booking.';

-- The older rows whose name can be this person's: they asked, or it is their first name and they were in the plan,
-- changed it, or had to do with the booking.
create or replace function private.older_names_of(p_user uuid) returns setof uuid
language sql stable rows 5 security definer set search_path = '' as $$
  -- From the person to their few bookings, each by an index: a first name can be on very many.
  with theirs as materialized (
    select b.id from public.plan_members m join public.bookings b on b.plan_id = m.plan_id where m.user_id = p_user
    union
    select b.id from public.plans p join public.bookings b on b.plan_id = p.id where p.organiser_id = p_user
    union
    select b.id from public.plan_changes c join public.bookings b on b.plan_id = c.plan_id where c.by_user = p_user
    union
    select e.booking_id from public.booking_events e where e.detail ->> 'by' = p_user::text
    union
    select a.target_id from public.user_approvals a where a.user_id = p_user and a.target_table = 'bookings'
    union
    select g.target_id from public.agent_actions g where g.on_behalf_of = p_user and g.target_table = 'bookings'
  )
  select b.id from public.bookings b where b.requested_by = p_user and b.name_by is null and b.table_name is not null
  union
  -- "offset 0" keeps it one look-up for each of their bookings, whatever the statistics say.
  select b.id from theirs t cross join lateral (select k.id, k.name_by, k.table_name from public.bookings k where k.id = t.id offset 0) b
   where b.name_by is null and btrim(b.table_name) = (select btrim(u.first_name) from public.users u where u.id = p_user)
$$;
comment on function private.older_names_of(uuid) is 'pxL2: bookings from before name_by whose name can be this person''s.';

-- Who else that name can belong to: somebody with the same first name who could have put it there, and who stays.
-- An account that waits to be deleted counts only with p_waiting, and never once its time has come.
create or replace function private.older_name_stays(p_booking uuid, p_user uuid, p_waiting boolean) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(u.id order by u.id), '{}')
    from public.bookings b
    join public.users u on btrim(u.first_name) = btrim(b.table_name)
   where b.id = p_booking and u.id <> p_user
     and u.id in (select private.booking_people(p_booking))
     and (u.deleted_at is null or (p_waiting and u.deleted_at > now()))
$$;
comment on function private.older_name_stays(uuid, uuid, boolean) is
  'pxL2: the people who stay and whose name this older booking can hold as well. The name is then left.';

-- Takes the name of an account that is deleted now off its bookings. When an older row can as well be the name of
-- somebody who stays, it is left. If that is one person only, the row is theirs from here on, so it goes with their
-- account. Returns how many were left. The night adds these up; no name is written anywhere.
create or replace function private.booking_names_go(p_user uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n bigint := 0;
begin
  update public.bookings set table_name = null where name_by = p_user and table_name is not null;
  for r in select o.id, private.older_name_stays(o.id, p_user, true) as stays from private.older_names_of(p_user) o (id) loop
    if cardinality(r.stays) = 0 then
      update public.bookings set table_name = null where id = r.id;
    else
      n := n + 1;
      if cardinality(r.stays) = 1 then
        update public.bookings set name_by = r.stays[1] where id = r.id;
      end if;
    end if;
  end loop;
  perform set_config('tonightly.names_left', (coalesce(nullif(current_setting('tonightly.names_left', true), ''), '0')::bigint + n)::text, true);
  return n;
end $$;
comment on function private.booking_names_go(uuid) is
  'pxL2: part of the deletion of an account. Returns the number of older bookings whose name was left, because it can be that of somebody who stays.';

do $do$
declare
  def text := pg_get_functiondef('private.delete_account(uuid,boolean)'::regprocedure);
  had text := $x$  update public.bookings set table_name = null, notes = null
   where requested_by = p_user and (table_name is not null or notes is not null);
$x$;
begin
  if position('pxL2' in def) > 0 then return; end if;
  if position(had in def) = 0 then raise exception 'private.delete_account() has no step for the name and notes of a booking'; end if;
  def := replace(def, had, $x$  -- pxL2: the note by who asked, the name by whose it is.
  update public.bookings set notes = null where requested_by = p_user and notes is not null;
  rep := rep || jsonb_build_object('booking_names_left', private.booking_names_go(p_user));
$x$);
  execute def;
end $do$;

-- The night's report has the number for all accounts it deleted.
do $do$
declare
  def text := pg_get_functiondef('private.retention_sweep()'::regprocedure);
  starts text := $x$  perform set_config('tonightly.audit_retention', 'on', true);$x$;
  had text := $x$    ('users.deletion_failed',$x$;
begin
  if position('bookings.names_left' in def) > 0 then return; end if;
  if position(starts in def) = 0 or position(had in def) = 0 then raise exception 'private.retention_sweep() has no step for accounts'; end if;
  def := replace(def, starts, $x$  perform set_config('tonightly.names_left', '0', true);   -- pxL2
$x$ || starts);
  def := replace(def, had, $x$    -- pxL2: older bookings that kept a name, because it can be that of somebody who stays. A number only.
    ('bookings.names_left', $q$select coalesce(nullif(current_setting('tonightly.names_left', true), ''), '0')::bigint$q$),
$x$ || had);
  execute def;
end $do$;

-- The two columns are for the server. Members read the rest of a booking, as before; the app gets the line about the
-- new name from the API. A column added later has to be granted by its own step.
do $do$
begin
  revoke select on public.bookings from authenticated;
  execute (select format('grant select (%s) on public.bookings to authenticated', string_agg(quote_ident(a.attname), ', ' order by a.attnum))
             from pg_attribute a
            where a.attrelid = 'public.bookings'::regclass and a.attnum > 0 and not a.attisdropped
              and a.attname not in ('name_by', 'name_taken_over'));
end $do$;

-- 6. A request to the desk ---------------------------------------------------------------------------------------
-- As built in g4_01, with the step marked pxL2. The account's own foreign key sets the person to null when the
-- account is deleted. The key also means that no other change can look like this one: while a request names an
-- account, that account is there.
create or replace function private.g4_desk_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  asker_gone boolean;
  handler_gone boolean;
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.plans where id = old.plan_id) then
      return old;
    end if;
    raise exception 'desk requests are kept' using errcode = 'insufficient_privilege';
  end if;
  if old.status = 'open' and new.status in ('handled', 'dropped')
     and (to_jsonb(new) - 'status' - 'handled_by' - 'handled_at' - 'updated_at' - 'booking_id')
       = (to_jsonb(old) - 'status' - 'handled_by' - 'handled_at' - 'updated_at' - 'booking_id') then
    new.handled_at := now();
    return new;
  end if;
  -- A booking deleted later sets booking_id to null (on delete set null): allowed, nothing else.
  if new.booking_id is null and old.booking_id is not null
     and (to_jsonb(new) - 'booking_id' - 'updated_at') = (to_jsonb(old) - 'booking_id' - 'updated_at') then
    return new;
  end if;
  -- pxL2: the account of who asked, or of who handled it, was just deleted. Who asked takes their note along.
  asker_gone := old.asked_by is not null and new.asked_by is null
                and not exists (select 1 from public.users u where u.id = old.asked_by);
  handler_gone := old.handled_by is not null and new.handled_by is null
                  and not exists (select 1 from public.users u where u.id = old.handled_by);
  if (asker_gone or handler_gone)
     and (asker_gone or new.asked_by is not distinct from old.asked_by)
     and (handler_gone or new.handled_by is not distinct from old.handled_by)
     and (to_jsonb(new) - 'asked_by' - 'handled_by' - 'updated_at') = (to_jsonb(old) - 'asked_by' - 'handled_by' - 'updated_at') then
    if asker_gone then new.note := null; end if;
    return new;
  end if;
  raise exception 'a desk request can only be handled, once' using errcode = 'insufficient_privilege';
end $$;

revoke all on function private.approval_kept(jsonb), private.approval_guard(), private.booking_name_by(), private.booking_people(uuid),
  private.booking_names_go(uuid) from public, anon, authenticated, service_role;
-- The API asks these two when an organiser is being deleted (bookings/agent/handover.ts).
revoke all on function private.older_names_of(uuid), private.older_name_stays(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function private.older_names_of(uuid), private.older_name_stays(uuid, uuid, boolean) to service_role;
revoke execute on function private.g4_desk_guard() from public, anon, authenticated;
revoke execute on function private.retention_sweep() from public, anon, authenticated;
grant execute on function private.retention_sweep() to service_role;

comment on table public.user_approvals is
  'A person''s tap that allows one action. Kept 7 years. Once the account is deleted and the approval is used or has run out, the nightly clean-up leaves only that it was given, for what and when.';
