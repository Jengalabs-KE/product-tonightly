-- pxL2: what a deleted account approved keeps only that it was approved, for what and when.
--
-- An approval stores the sheet as the person saw it, so a table booking's approval holds the name and notes they
-- typed. When the account is deleted the nightly clean-up takes those out, once the approval is used or has run
-- out. Until then it stays as it was. An account that only waits to be deleted is not touched.
-- This step clears nothing when it is put in: the next nightly run does, also for accounts deleted before today.
-- Parts 4 to 6: a booking knows whose name stands on it, the deletion clears by that, and a request to the desk no
-- longer holds a deletion back. For the bookings that are there already, whose name it is is worked out once, here,
-- from what is on record. That changes no name, but for a request that was never sent and is over: it loses its name.
-- Safe to run again, also over an earlier version of itself.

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
-- trigger keeps name_by, so no code that sets the name can forget it.
alter table public.bookings
  add column if not exists name_by uuid references public.users (id) on delete set null,
  add column if not exists name_could_be uuid[],
  add column if not exists name_taken_over boolean not null default false;
comment on column public.bookings.name_by is
  'pxL2: the account whose name stands in table_name. Null: no name, or see name_could_be.';
comment on column public.bookings.name_could_be is
  'pxL2: only for a booking from before name_by where nothing on record tells whose name it is: the accounts it can be. The name goes with the last of them.';
comment on column public.bookings.name_taken_over is
  'pxL2: the organiser deleted their account, and that changed the name or the note of this request. The new one is told before sending.';
create index if not exists bookings_name_by_idx on public.bookings (name_by) where name_by is not null;
create index if not exists bookings_name_could_be_idx on public.bookings using gin (name_could_be) where name_could_be is not null;
create index if not exists bookings_name_of_nobody_idx on public.bookings (id) where table_name is not null and name_by is null;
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
  new.name_could_be := null;
  return new;
end $$;
drop trigger if exists bookings_name_by on public.bookings;
create trigger bookings_name_by before insert or update of table_name on public.bookings
  for each row execute function private.booking_name_by();

-- The bookings from before name_by: whose name it is, from what is on record. First names are not looked at: people
-- change them, share them, and type another one for the table. Only rows with a name and nothing known are touched, so
-- a second run finds none. The name is of the last one on record who put theirs there. What the API did until now:
--  * Who asked typed the name. The tap that was used, and the request the agent sent, are of who organised at that
--    moment, and until then every hand-over had put the new organiser's name there.
--  * A hand-over changes the name before the request goes out, and after it failed; not once the desk has it or it is
--    over. The new organiser is told ("you_organise"), if the plan is not closed and has a request that is more than a draft.
--  * Any other hand-over leaves the name and marks the booking (name_change_due) until the organiser told the venue
--    ("name_change_told"). The mark goes when the booking is over.
--  * Once the plan has ended, nobody is told and nothing is marked.
--  * When who asked deleted their account, the name went. That of who organised that day took its place, unless the mark was there.
create or replace function private.name_older_bookings() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  is_id constant text := '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';
  is_over constant text[] := array['declined', 'expired', 'withdrawn', 'cancelled_by_user', 'cancelled_by_venue', 'venue_opted_out',
                                   'completed', 'no_show', 'released'];
  known bigint;
  unknown bigint;
  cleared bigint;
begin
  create temp table older on commit drop as
  with k as materialized (
    select b.*, b.agent_memory is not null as agent from public.bookings b
     where b.table_name is not null and b.name_by is null and b.name_could_be is null
  ), happened as materialized (
    select e.booking_id, min(e.created_at) filter (where e.cause = 'staff') as desk_at,
           min(e.created_at) filter (where e.to_state = any (is_over)) as over_at,
           min(e.created_at) filter (where e.to_state = 'send_failed' and e.from_state is distinct from 'send_failed') as failed_at,
           min(e.detail ->> 'by') filter (where e.from_state is null and e.detail ->> 'by' ~* is_id) as asker
      from public.booking_events e join k on k.id = e.booking_id group by e.booking_id
  ), wrote as materialized (
    select distinct on (g.target_id) g.target_id as booking_id, g.on_behalf_of as who, g.created_at as at from public.agent_actions g
     where g.target_table = 'bookings' and g.action = 'send:request' and g.result = 'done' order by g.target_id, g.seq desc
  ), organised as materialized (
    -- Everyone on record as the organiser at some moment. named: that moment put their name on this booking, or it was there.
    select k.id, k.requested_by as who, k.created_at as at, 0 as nth, true as named from k where k.requested_by is not null
    union all select k.id, a.user_id, a.used_at, 1, true from k join public.user_approvals a on a.target_id = k.id
     where k.agent and a.target_table = 'bookings' and a.action = 'booking_send' and a.used_at is not null
    union all select k.id, n.user_id, n.created_at, 2, k.agent and n.created_at < least(coalesce(h.desk_at, 'infinity'), coalesce(h.over_at, 'infinity'))
                     and (w.at is null or n.created_at < w.at or coalesce(n.created_at > h.failed_at, false))
      from k join public.notifications n on n.type = 'plan_booking_handoff' and n.payload ->> 'handoff' = 'you_organise' and n.payload ->> 'planId' = k.plan_id::text
      left join happened h on h.booking_id = k.id left join wrote w on w.booking_id = k.id
    union all select k.id, w.who, w.at, 3, true from k join wrote w on w.booking_id = k.id where k.agent and w.who is not null
    union all select k.id, (e.detail ->> 'by')::uuid, e.created_at, 4, true from k join public.booking_events e on e.booking_id = k.id
     where e.detail ->> 'what' = 'name_change_told' and e.detail ->> 'by' ~* is_id
  ), last as materialized (
    select distinct on (o.id) o.id, o.who, o.at from organised o where o.named order by o.id, o.at desc, o.nth desc
  ), since as materialized (
    -- From when it is on record that who organises now did: nobody else has since, as long as they never left the plan.
    select o.id, min(o.at) as at from organised o join k on k.id = o.id join public.plans p on p.id = k.plan_id and p.organiser_id = o.who
      join public.plan_members m on m.plan_id = p.id and m.user_id = o.who and m.created_at <= o.at group by o.id
  ), gone as materialized (
    select l.target_id as asker, max(l.created_at) as at from public.audit_log l where l.target_table = 'users' and l.action = 'account_deleted' group by l.target_id
  ), night as materialized (
    -- The earliest a plan can have ended: somebody said "We're here", or 2 hours before the table (plans/night-window.ts).
    select p.id, least((select min(n.here_at) from public.plan_night n where n.plan_id = p.id),
                       least((select min(s.requested_slot) from public.bookings s where s.plan_id = p.id), lower(p.agreed_window), lower(p.proposed_window),
                             case when p.agreed_window is null and p.proposed_window is null then p.plan_date::timestamp at time zone coalesce(c.time_zone, 'Africa/Nairobi') end)
                       - interval '2 hours') as opens
      from public.plans p left join public.cities c on c.id = p.city_id
     where p.status in ('cancelled', 'expired', 'happened') and p.id in (select k.plan_id from k where k.agent)
  ), b as (
    select k.id, k.plan_id, k.agent, k.requested_by as asked, p.organiser_id as runs, l.who, exists (select 1 from public.users u where u.id = l.who) as there,
           l.at, s.at as since, g.at as gone_at, h.over_at, h.desk_at is not null as desk, k.state = any (is_over) as over, coalesce(d.name_change_due, false) as due,
           k.state in ('draft', 'send_failed') or (k.state = 'approved' and k.message_count = 0) as unsent,
           w.booking_id is not null or k.message_count > 0 or k.agent_memory ->> 'firstSentAt' is not null as sent,
           -- A hand-over could change the name and tell nobody (the plan had ended, and neither was the request over nor had the desk taken it), or what
           -- they were told is not kept any more (90 days).
           k.agent and (w.booking_id is null or h.failed_at is not null)
             and (t.id is not null and coalesce(least(h.over_at, h.desk_at) >= t.opens, true) or k.created_at < now() - interval '90 days') as untold,
           t.id is not null as ended
      from k
      left join public.plans p on p.id = k.plan_id
      left join public.booking_handoffs d on d.booking_id = k.id
      left join happened h on h.booking_id = k.id
      left join wrote w on w.booking_id = k.id
      left join night t on t.id = k.plan_id
      left join last l on l.id = k.id
      left join since s on s.id = k.id
      left join gone g on k.requested_by is null and g.asker = h.asker
  )
  select b.id, b.plan_id, b.agent and b.over and not b.sent and not b.desk as never_sent, x.who, x.who is not null as known
    from b cross join lateral (select case
      -- Has not gone out, and nothing is waiting to be told: every hand-over put its organiser's name there. Where the desk has it
      -- a hand-over leaves the name and marks it, but not once the plan has ended.
      when b.agent and b.unsent and not b.due and (not b.desk or b.asked is null and not b.ended) and b.runs is not null then b.runs
      -- Who asked is gone, and the name that took the place of theirs is that of who organised that day. While the booking
      -- was not over, that was the one whose name it had. After that, and where the desk has it and the plan has ended, it is
      -- on record only for who organises still.
      when b.asked is null and (b.over or b.desk and b.ended) then case
        when b.over_at > b.gone_at then case when b.there then b.who end
        when b.since <= coalesce(b.gone_at, case when b.who = b.runs then b.at end) then b.runs end
      when b.asked is null and not b.there then null
      -- Somebody else organises the plan now and nothing says since when, or nobody does and others can have in between.
      when b.untold and b.runs is distinct from b.who and b.since is null then null
      else b.who end as who) x;
  create index on older (id);
  analyze older;

  update public.bookings k set table_name = null from older o where o.id = k.id and o.never_sent;
  get diagnostics cleared = row_count;
  -- An account on record that is gone already leaves nobody: the next night takes the name off (private.retention_sweep).
  update public.bookings k set name_by = o.who from older o join public.users u on u.id = o.who where o.id = k.id and not o.never_sent;
  get diagnostics known = row_count;
  update public.bookings k set name_could_be = coalesce(c.people, '{}')
    from older o left join (
      select x.id, array_agg(distinct u.id order by u.id) as people from (
        select r.id, k2.requested_by as who from older r join public.bookings k2 on k2.id = r.id
        union all select r.id, p.organiser_id from older r join public.plans p on p.id = r.plan_id
        union all select r.id, m.user_id from older r join public.plan_members m on m.plan_id = r.plan_id
        union all select r.id, c.by_user from older r join public.plan_changes c on c.plan_id = r.plan_id
        union all select r.id, (e.detail ->> 'by')::uuid from older r join public.booking_events e on e.booking_id = r.id and e.detail ->> 'by' ~* is_id
        union all select r.id, a.user_id from older r join public.user_approvals a on a.target_table = 'bookings' and a.target_id = r.id
        union all select r.id, g.on_behalf_of from older r join public.agent_actions g on g.target_table = 'bookings' and g.target_id = r.id
        union all select r.id, n.user_id from older r join public.notifications n on n.type = 'plan_booking_handoff' and n.payload ->> 'planId' = r.plan_id::text
      ) x join older o2 on o2.id = x.id and not o2.known join public.users u on u.id = x.who group by x.id) c on c.id = o.id
   where o.id = k.id and k.table_name is not null and k.name_by is null and k.name_could_be is null;
  get diagnostics unknown = row_count;
  drop table older;
  if known + unknown + cleared > 0 then
    perform private.log('booking_names_worked_out', 'bookings', null, jsonb_build_object('known', known, 'not_known', unknown, 'never_sent_cleared', cleared));
  end if;
  return jsonb_build_object('known', known, 'not_known', unknown, 'never_sent_cleared', cleared);
end $$;
comment on function private.name_older_bookings() is
  'pxL2: works out once whose name each booking from before name_by holds. Changes no name but that of a request never sent and over.';

-- 5. The deletion clears by that --------------------------------------------------------------------------------
-- The note goes by who asked, the name by whose it is. A name of which nothing on record tells whose it is stays as
-- long as somebody is there whose it can be. Returns how many stayed so. The night adds these up; no name is written.
create or replace function private.booking_names_go(p_user uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  n bigint;
begin
  update public.bookings b set table_name = null
   where b.name_by = p_user
      or (b.name_could_be @> array[p_user] and not exists (select 1 from public.users u
           where u.id = any (b.name_could_be) and u.id <> p_user and (u.deleted_at is null or u.deleted_at > now())));
  update public.bookings set name_could_be = array_remove(name_could_be, p_user) where name_could_be @> array[p_user];
  get diagnostics n = row_count;
  perform set_config('tonightly.names_left', (coalesce(nullif(current_setting('tonightly.names_left', true), ''), '0')::bigint + n)::text, true);
  return n;
end $$;
comment on function private.booking_names_go(uuid) is
  'pxL2: part of the deletion of an account. Returns the number of older bookings whose name was left, because it can be that of somebody who stays.';

-- As built in pxleftshare_01, with the step marked pxL2. Written out, so that a run over an earlier version of this
-- step puts this one in.
CREATE OR REPLACE FUNCTION private.delete_account(p_user uuid, keep_takes boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- pxL2: the note by who asked, the name by whose it is.
  update public.bookings set notes = null where requested_by = p_user and notes is not null;
  rep := rep || jsonb_build_object('booking_names_left', private.booking_names_go(p_user));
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
end $function$;

-- An earlier version of this step went by first names. Nothing asks these any more.
drop function if exists private.older_names_of(uuid);
drop function if exists private.older_name_stays(uuid, uuid, boolean);
drop function if exists private.booking_people(uuid);
drop index if exists public.user_approvals_booking_idx;
drop index if exists public.booking_events_by_idx;
drop index if exists public.plan_changes_by_user_idx;

-- Now the bookings that are there. Nothing of them changes but whose name it is, also not when they were last changed.
do $do$
begin
  alter table public.bookings disable trigger bookings_touch;
  perform private.name_older_bookings();
  alter table public.bookings enable trigger bookings_touch;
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

-- A name whose account is gone goes too: one that was gone before this step, or that was removed in any other way.
do $do$
declare
  def text := pg_get_functiondef('private.retention_sweep()'::regprocedure);
  had text := $x$    ('users.deletion_failed',$x$;
begin
  if position('bookings.names_of_nobody' in def) > 0 then return; end if;
  if position(had in def) = 0 then raise exception 'private.retention_sweep() has no step for accounts'; end if;
  def := replace(def, had, $x$    -- pxL2: no name stays without somebody whose it is, or can be.
    ('bookings.names_of_nobody', $q$update public.bookings b set table_name = null
        where b.table_name is not null and b.name_by is null
          and not exists (select 1 from public.users u where u.id = any (b.name_could_be))$q$),
$x$ || had);
  execute def;
end $do$;

-- The three columns are for the server. Members read the rest of a booking, as before; the app gets the line about the
-- new name from the API. A column added later has to be granted by its own step.
do $do$
begin
  revoke select on public.bookings from authenticated;
  execute (select format('grant select (%s) on public.bookings to authenticated', string_agg(quote_ident(a.attname), ', ' order by a.attnum))
             from pg_attribute a
            where a.attrelid = 'public.bookings'::regclass and a.attnum > 0 and not a.attisdropped
              and a.attname not in ('name_by', 'name_could_be', 'name_taken_over'));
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

revoke all on function private.approval_kept(jsonb), private.approval_guard(), private.booking_name_by(), private.name_older_bookings(),
  private.booking_names_go(uuid) from public, anon, authenticated, service_role;
revoke execute on function private.g4_desk_guard() from public, anon, authenticated;
revoke execute on function private.retention_sweep() from public, anon, authenticated;
grant execute on function private.retention_sweep() to service_role;

comment on table public.user_approvals is
  'A person''s tap that allows one action. Kept 7 years. Once the account is deleted and the approval is used or has run out, the nightly clean-up leaves only that it was given, for what and when.';
