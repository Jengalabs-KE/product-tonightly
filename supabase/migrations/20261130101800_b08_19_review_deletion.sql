-- B08 schema v1, part 19 (final review, fix 5): account deletion that really finishes.
-- Four faults:
--   * Files. delete_account returned the Storage paths to its caller, but the nightly sweep (the
--     normal way an account is deleted) only counted the calls and threw the paths away. The rows
--     that named the files were gone, so profile photos, voice drafts and Take photos stayed in
--     Storage for good. The 7-day draft rule, hard-deleted Takes, the 30-day poster rule and a
--     purge lost their files the same way.
--   * Warehouse. The tombstone carried the account ID. The warehouse knows people only by their
--     pseudonymous ID, and the key that links the two is deleted with the account, so the
--     warehouse could never find the rows to remove (plan/02: dim_user "removed within 14 days").
--   * One bad account stopped all. Every due account was deleted in one step; if one failed
--     (for example a later table that points at users with no delete rule), none was deleted,
--     that night or any night after.
--   * Nothing held the 14 days. deleted_at could be set any time ahead, or pushed back.

-- Files waiting to be deleted from Storage -----------------------------------------------------
-- Written by triggers, so no job can forget: whenever a row that names a stored file is deleted,
-- or its path is replaced or cleared, the old path lands here. The worker reads
-- private.storage_deletions_due(), deletes the files, and sets done_at. Service key only.
create table public.storage_deletions (
  id          bigint generated always as identity primary key,
  path        text not null,
  is_folder   boolean not null default false,     -- true: everything under this prefix
  from_table  text not null,
  reason      text not null,
  batch       uuid,                                -- one account deletion
  queued_at   timestamptz not null default now(),
  done_at     timestamptz,
  outcome     text check (outcome in ('deleted', 'still_in_use', 'not_found')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index storage_deletions_pending_idx on public.storage_deletions (id) where done_at is null;
alter table public.storage_deletions enable row level security;   -- no policy: service key only
create trigger storage_deletions_touch before update on public.storage_deletions
  for each row execute function public.touch_updated_at();
comment on table public.storage_deletions is
  'Files to delete from Storage. Filled by triggers when a row that names a file goes or changes; drained by the worker.';

create or replace function private.queue_storage_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  old_path text := to_jsonb(old) ->> tg_argv[0];
  new_path text := case when tg_op = 'UPDATE' then to_jsonb(new) ->> tg_argv[0] end;
begin
  if old_path is not null and old_path is distinct from new_path then
    insert into public.storage_deletions (path, from_table, reason, batch)
    values (old_path, tg_table_name,
            coalesce(nullif(current_setting('tonightly.storage_reason', true), ''),
                     case tg_op when 'DELETE' then 'row deleted' else 'path replaced' end),
            nullif(current_setting('tonightly.storage_batch', true), '')::uuid);
  end if;
  return null;
end $$;

create trigger users_storage_delete after delete or update of photo_path on public.users
  for each row execute function private.queue_storage_delete('photo_path');
create trigger take_media_storage_delete after delete or update of storage_path on public.take_media
  for each row execute function private.queue_storage_delete('storage_path');
create trigger take_drafts_storage_delete after delete or update of audio_path on public.take_drafts
  for each row execute function private.queue_storage_delete('audio_path');
create trigger place_photos_storage_delete after delete or update of storage_path on public.place_photos
  for each row execute function private.queue_storage_delete('storage_path');
create trigger event_submissions_storage_delete after delete or update of poster_path on public.event_submissions
  for each row execute function private.queue_storage_delete('poster_path');

create index users_photo_path_idx on public.users (photo_path) where photo_path is not null;
create index take_media_storage_path_idx on public.take_media (storage_path);
create index take_drafts_audio_path_idx on public.take_drafts (audio_path) where audio_path is not null;
create index place_photos_storage_path_idx on public.place_photos (storage_path) where storage_path is not null;
create index event_submissions_poster_path_idx on public.event_submissions (poster_path) where poster_path is not null;

-- What the worker should delete now. A path some row points at again (a user who switched back to
-- an earlier photo) is closed as still in use and not returned.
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
     or exists (select 1 from public.event_submissions e where e.poster_path = d.path));
  return query select d.id, d.path, d.is_folder from public.storage_deletions d
                where d.done_at is null order by d.id limit greatest(max_rows, 0);
end $$;

-- Account deletion -----------------------------------------------------------------------------------
-- As before, plus: files go to storage_deletions (and are returned as storage_paths, as before);
-- the warehouse tombstone carries the pseudonymous ID; booking notes, the contact on kept event
-- submissions, open venue claims and Plans and Crews with nobody left are dealt with.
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
  if not exists (select 1 from public.users where id = p_user) then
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

-- Every account that is due, one at a time. A failure is logged with its reason and the rest go on.
create or replace function private.delete_due_accounts() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  u record;
  n bigint := 0;
begin
  for u in select id from public.users where deleted_at is not null and deleted_at <= now() order by deleted_at loop
    begin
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

-- The 14 days (reg. 12): a deletion date is at most 13 days ahead, which leaves a night for the
-- sweep, and cannot be pushed back once set. The user may still cancel (set it to null).
create or replace function private.users_deletion_clock() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.deleted_at is null then
    return new;
  end if;
  if new.deleted_at > now() + interval '13 days' then
    raise exception 'account deletion must finish within 14 days: deleted_at can be at most 13 days ahead'
      using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and old.deleted_at is not null and new.deleted_at > old.deleted_at then
    raise exception 'an account''s deletion date cannot be pushed back' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger users_deletion_clock before insert or update of deleted_at on public.users
  for each row execute function private.users_deletion_clock();

-- Analytics rows with a date far ahead (a phone with a wrong clock) sat in the default partition
-- for good: no day partition ever came for them. They now leave 30 days after they arrived.
create or replace function private.drop_old_events_raw(keep_days integer default 30) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  part record;
  n bigint := 0;
  m bigint;
begin
  for part in
    select c.relname from pg_inherits i
    join pg_class c on c.oid = i.inhrelid join pg_class p on p.oid = i.inhparent
    where p.relname = 'events_raw' and c.relname ~ '^events_raw_[0-9]{8}$'
      and to_date(right(c.relname, 8), 'YYYYMMDD') < (now() at time zone 'UTC')::date - keep_days
  loop
    execute format('select count(*) from public.%I', part.relname) into m;
    execute format('drop table public.%I', part.relname);
    n := n + m;
  end loop;
  delete from public.events_raw_default
   where occurred_at < now() - make_interval(days => keep_days)
      or created_at < now() - make_interval(days => keep_days);
  get diagnostics m = row_count;
  return n + m;
end $$;

-- Promises with a clock that are now late. Should return no rows; the worker or ops check it daily.
create or replace function private.overdue_promises()
returns table (kind text, ref text, due_at timestamptz, late interval)
language sql stable security definer set search_path = '' as $$
  select 'account_deletion', u.id::text, u.deleted_at, now() - u.deleted_at
    from public.users u where u.deleted_at < now() - interval '36 hours'
  union all
  select 'data_request:' || r.type, r.id::text, r.due_date::timestamptz, now() - r.due_date::timestamptz
    from public.data_requests r where r.status not in ('done', 'rejected') and r.due_date < current_date
  union all
  select 'storage_deletion', d.id::text, d.queued_at + interval '13 days', now() - (d.queued_at + interval '13 days')
    from public.storage_deletions d where d.done_at is null and d.queued_at < now() - interval '13 days'
  union all
  select 'takedown', t.id::text, t.due_at, now() - t.due_at
    from public.takedown_requests t where t.state in ('received', 'hidden', 'escalated') and t.due_at < now()
$$;

-- Retention sweep: as in part 9, with the account step isolated per account, the still-due count
-- reported, and done file deletions cleared after 30 days.
create or replace function private.retention_sweep() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  rep jsonb := '{}'::jsonb;
  step record;
begin
  perform set_config('tonightly.audit_retention', 'on', true);   -- lets the 7-year proof rules run
  for step in select * from (values
    -- Accounts marked for deletion are completed at the next nightly run: well inside the 14 days
    -- of reg. 12 (Data Protection (General) Regulations 2021). The API sets deleted_at on request.
    -- Each account is deleted on its own, so one that fails does not hold the others back; what is
    -- still due afterwards is reported as failed.
    ('users.deleted', $q$select private.delete_due_accounts()$q$),
    ('users.deletion_failed', $q$select count(*) from public.users where deleted_at is not null and deleted_at <= now()$q$),
    -- Places and sources
    ('place_sources.raw_facts', $q$update public.place_sources set raw_facts = '{}'::jsonb
        where fetched_at < now() - interval '24 months' and raw_facts <> '{}'::jsonb$q$),
    ('place_review_excerpts', $q$select private.delete_switched_off_excerpts()$q$),
    ('menus', $q$delete from public.menus m using (select id, row_number() over (partition by place_id order by fetched_at desc) as rn
        from public.menus) r where m.id = r.id and r.rn > 5$q$),
    ('deals', $q$delete from public.deals where valid_to < current_date - interval '12 months'$q$),
    ('venue_claims', $q$delete from public.venue_claims where ended_at < now() - interval '7 years'$q$),
    ('venue_messaging_optins', $q$delete from public.venue_messaging_optins where opted_out_at < now() - interval '7 years'$q$),
    -- Site forms (B05): the waitlist goes 90 days after launch unless the person joined; contact
    -- details on claims, events and takedowns go 12 months after the last contact.
    ('waitlist', $q$delete from public.waitlist where converted_user_id is null
        and exists (select 1 from public.cities c where c.launched_on is not null
                    and c.launched_on + coalesce((private.config_value('waitlist.keep_days_after_launch') #>> '{}')::int, 90) < current_date)$q$),
    ('venue_claims.contact', $q$update public.venue_claims set contact_enc = null, contact_hash = null
        where channel = 'site' and contact_enc is not null and updated_at < now() - interval '12 months'$q$),
    ('event_submissions.contact', $q$update public.event_submissions set contact_enc = null, contact_hash = null
        where channel = 'site' and contact_enc is not null and updated_at < now() - interval '12 months'$q$),
    ('takedown_requests.contact', $q$update public.takedown_requests set requester_contact_enc = null, contact_hash = null
        where requester_contact_enc is not null and state in ('removed', 'corrected', 'rejected')
          and updated_at < now() - interval '12 months'$q$),
    -- Events
    ('event_submissions.poster_path', $q$update public.event_submissions set poster_path = null
        where poster_path is not null and not consent_reuse_poster and decided_at < now() - interval '30 days'$q$),
    -- People
    ('devices', $q$delete from public.devices where last_seen < now() - interval '90 days'$q$),
    ('data_requests', $q$delete from public.data_requests where created_at < now() - interval '3 years'$q$),
    ('consents', $q$delete from public.consents where created_at < now() - interval '7 years'$q$),
    ('user_approvals', $q$delete from public.user_approvals where created_at < now() - interval '7 years'$q$),
    -- Plans: private needs 30 days after the date; party answers and the address 90 days after;
    -- chat 12 months after; the Plan 12 months after unless saved as a memory.
    ('plan_private_needs', $q$delete from public.plan_private_needs n using public.plans p
        where p.id = n.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - 30$q$),
    ('party_rsvps', $q$delete from public.party_rsvps r using public.plans p
        where p.id = r.plan_id and not p.saved_as_memory and coalesce(p.plan_date, p.created_at::date) < current_date - 90$q$),
    ('party_details.answers_and_address', $q$update public.party_details d set questions = '[]'::jsonb, private_address_enc = null
        from public.plans p where p.id = d.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - 90
          and (d.questions <> '[]'::jsonb or d.private_address_enc is not null)$q$),
    ('plan_messages', $q$delete from public.plan_messages m using public.plans p
        where p.id = m.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - interval '12 months'$q$),
    ('plans', $q$delete from public.plans
        where not saved_as_memory and coalesce(plan_date, created_at::date) < current_date - interval '12 months'$q$),
    ('crews.deleted', $q$delete from public.crews where deleted_at < now() - interval '14 days'$q$),
    -- Bookings and payments
    ('booking_messages.body', $q$update public.booking_messages set body = null
        where body is not null and created_at < now() - interval '90 days'$q$),
    ('bookings', $q$delete from public.bookings where created_at < now() - interval '24 months'$q$),
    ('job_timers', $q$delete from public.job_timers where fired_at < now() - interval '30 days'$q$),
    ('square_ups', $q$delete from public.square_ups where created_at < now() - interval '24 months'$q$),
    ('refunds', $q$delete from public.refunds where created_at < now() - interval '7 years'$q$),
    ('payment_txn_refs', $q$delete from public.payment_txn_refs where delete_after < now()$q$),
    ('payment_intents', $q$delete from public.payment_intents i where created_at < now() - interval '7 years'
        and not exists (select 1 from public.refunds r where r.intent_id = i.id)$q$),
    -- Takes and social
    ('takes.deleted', $q$select private.hard_delete_takes(array(select id from public.takes
        where deleted_at < now() - interval '14 days'))$q$),
    ('take_drafts', $q$delete from public.take_drafts where created_at < now() - interval '7 days'$q$),
    ('visits', $q$delete from public.visits where visit_date < current_date - interval '24 months'$q$),
    ('reports', $q$delete from public.reports where created_at < now() - interval '3 years'$q$),
    ('moderation_actions', $q$delete from public.moderation_actions where created_at < now() - interval '3 years'$q$),
    -- Notifications and messaging (opt-outs are kept: they are what stops us messaging again)
    ('notifications', $q$delete from public.notifications where created_at < now() - interval '90 days'$q$),
    ('whatsapp_messages.body', $q$update public.whatsapp_messages set body = null
        where body is not null and created_at < now() - interval '30 days'$q$),
    ('whatsapp_messages', $q$delete from public.whatsapp_messages where created_at < now() - interval '12 months'$q$),
    ('whatsapp_contacts', $q$delete from public.whatsapp_contacts
        where not opted_out and coalesce(last_inbound_at, created_at) < now() - interval '12 months'$q$),
    -- Verification and data operations
    ('discovery_runs', $q$delete from public.discovery_runs where started_at < now() - interval '12 months'$q$),
    ('candidates', $q$delete from public.candidates where (decision = 'held' and created_at < now() - interval '7 days')
        or created_at < now() - interval '12 months'$q$),
    ('verification_queue', $q$delete from public.verification_queue where created_at < now() - interval '24 months'$q$),
    ('spot_checks', $q$delete from public.spot_checks where created_at < now() - interval '24 months'$q$),
    ('field_reports', $q$delete from public.field_reports where created_at < now() - interval '12 months'$q$),
    ('takedown_requests', $q$delete from public.takedown_requests where created_at < now() - interval '7 years'$q$),
    ('purge_runs', $q$delete from public.purge_runs where created_at < now() - interval '7 years'$q$),
    ('warehouse_tombstones', $q$delete from public.warehouse_tombstones where exported_at < now() - interval '90 days'$q$),
    -- Agents and caches
    ('ask_texts', $q$delete from public.ask_texts where created_at < now() - interval '90 days'$q$),
    ('agent_runs', $q$delete from public.agent_runs where started_at < now() - interval '12 months'$q$),
    ('usage_counters', $q$delete from public.usage_counters where day < current_date - interval '13 months'$q$),
    ('answer_cache', $q$delete from public.answer_cache where expires_at < now()$q$),
    ('page_cache', $q$delete from public.page_cache where fetched_at < now() - interval '24 hours'$q$),
    -- Files already deleted from Storage: the record goes after 30 days. Files still waiting stay.
    ('storage_deletions', $q$delete from public.storage_deletions where done_at < now() - interval '30 days'$q$),
    -- Audit chains: 7 years, with an anchor
    ('agent_actions', $q$select private.trim_audit('agent_actions')$q$),
    ('booking_events', $q$select private.trim_audit('booking_events')$q$),
    ('payment_events', $q$select private.trim_audit('payment_events')$q$),
    ('audit_log', $q$select private.trim_audit('audit_log')$q$),
    -- Analytics: 30 days in Postgres, then make the coming days' partitions
    ('events_raw', $q$select private.drop_old_events_raw(30)$q$),
    ('events_raw_partitions_made', $q$select private.ensure_events_raw_partitions(7)$q$)
  ) as s(label, sql) loop
    begin
      rep := rep || jsonb_build_object(step.label, private.sweep_step(step.sql));
    exception when others then
      rep := rep || jsonb_build_object(step.label, 'failed: ' || sqlerrm);
    end;
  end loop;
  perform set_config('tonightly.audit_retention', 'off', true);
  perform private.log('retention_sweep', null, null, rep);
  return rep;
end $$;

grant execute on function private.storage_deletions_due(integer), private.delete_due_accounts(),
  private.overdue_promises() to service_role;
