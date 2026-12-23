-- idecide-suggest: on an "I decide" plan (plan/25) a guest with no account may type one short suggestion.
-- Only the organiser decides. The words are never an answer, a count or a vote.
--
--  * plan_guest_words: one row per guest, in a table of its own, because a plan's settings can be read by
--    others on the plan. No policy and no grant: only the API reads it, for the organiser or for the
--    guest whose token it checked. It goes with the guest and with the plan (foreign keys), when the
--    guest gives up their link, when the plan's organiser changes or goes, and 30 days after the plan date.
--  * plan_guests.words_typed: how many this guest has typed on this plan, at most 5. It outlives a
--    deleted suggestion, so deleting does not give another try.
--  * plan_guest_counts: what a limit counts per plan, texts typed and joins by the link. It outlives the
--    guests: one who deletes their data takes their row with them, and the limit must still hold. Numbers
--    and times only, nothing about who.
--  * plan_guest_word_reports: the copy a report keeps. Desk staff only. It has no link to the guest or
--    the plan (bare ids), so deleting them leaves it; it goes with its report, so the one retention
--    rule for reports (3 years, private.retention_sweep) covers it.
--
-- Safe to run again.

-- 1. The live words ----------------------------------------------------------------------------------
create table if not exists public.plan_guest_words (
  id          uuid primary key default gen_random_uuid(),   -- new for every text, so a report names what was read
  plan_id     uuid not null,
  guest_id    uuid not null unique,                         -- one per guest; a new one replaces the last
  text        text not null,
  hidden_at   timestamptz,                                  -- the organiser put it out of sight
  created_at  timestamptz not null default now(),
  foreign key (plan_id, guest_id) references public.plan_guests (plan_id, id) on delete cascade,
  -- Characters, as the page and the API count them (code points). One line, no spaces around it.
  constraint plan_guest_words_length check (char_length(text) between 1 and 140 and text = btrim(text)),
  -- No control characters, line breaks, or invisible and direction characters.
  constraint plan_guest_words_plain check (text !~ '[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB\U000E0000-\U000E007F]')
);
create index if not exists plan_guest_words_plan_idx on public.plan_guest_words (plan_id);
alter table public.plan_guest_words enable row level security;
revoke all on public.plan_guest_words from public, anon, authenticated;
comment on table public.plan_guest_words is
  'A guest''s suggestion in their own words on an "I decide" plan. Service role only: the API shows it to the organiser and to the guest who typed it. Never sent to a model, a venue or WhatsApp.';

alter table public.plan_guests add column if not exists words_typed smallint not null default 0;
alter table public.plan_guests drop constraint if exists plan_guests_words_typed_check;
alter table public.plan_guests add constraint plan_guests_words_typed_check check (words_typed between 0 and 5);
comment on column public.plan_guests.words_typed is 'Suggestions this guest has typed on this plan (5 at most), deleted ones included.';

-- A guest who gives up their link takes their words with them. Whoever claims the name next starts at none.
create or replace function private.plan_guest_words_unclaim() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.token_hash is not null and new.token_hash is null then
    delete from public.plan_guest_words where guest_id = new.id;
    new.words_typed := 0;
  end if;
  return new;
end $$;
drop trigger if exists plan_guests_words_unclaim on public.plan_guests;
create trigger plan_guests_words_unclaim before update of token_hash on public.plan_guests
  for each row execute function private.plan_guest_words_unclaim();

-- The words were for the organiser the guest was told about. When someone else takes the plan over, or the
-- organiser's account goes and the plan stays for its members, the words go. The next organiser reads none.
create or replace function private.plan_words_organiser_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.plan_guest_words where plan_id = new.id;
  return null;
end $$;
drop trigger if exists plans_words_organiser_changed on public.plans;
create trigger plans_words_organiser_changed after update of organiser_id on public.plans
  for each row when (new.organiser_id is distinct from old.organiser_id)
  execute function private.plan_words_organiser_changed();
revoke execute on function private.plan_guest_words_unclaim(), private.plan_words_organiser_changed()
  from public, anon, authenticated;

create table if not exists public.plan_guest_counts (
  plan_id      uuid primary key references public.plans (id) on delete cascade,
  words_typed  integer not null default 0 check (words_typed >= 0),
  joined_at    timestamptz[] not null default '{}'
);
alter table public.plan_guest_counts enable row level security;
revoke all on public.plan_guest_counts from public, anon, authenticated;
comment on table public.plan_guest_counts is
  'What the limits on a plan''s link count, kept when a guest goes. Service role only. Nothing about who.';
comment on column public.plan_guest_counts.words_typed is 'Suggestions typed on this plan by all guests together, those of deleted guests included.';
comment on column public.plan_guest_counts.joined_at is 'When people joined by the link in the last hour. Older times go at the next join, or that night.';
-- People who joined in the hour before this step still count.
insert into public.plan_guest_counts (plan_id, joined_at)
select plan_id, array_agg(created_at order by created_at) from public.plan_guests
 where joined_via = 'link' and created_at > now() - interval '1 hour' group by plan_id
on conflict (plan_id) do nothing;

-- 2. A reported one ----------------------------------------------------------------------------------
alter table public.reports drop constraint if exists reports_target_table_check;
alter table public.reports add constraint reports_target_table_check
  check (target_table in ('takes', 'take_comments', 'venue_replies', 'users', 'party_details', 'events', 'places', 'plan_guest_words'));

create table if not exists public.plan_guest_word_reports (
  report_id   uuid primary key references public.reports (id) on delete cascade,
  plan_id     uuid not null,          -- no foreign key on purpose: the copy outlives the plan and the guest
  guest_id    uuid not null,
  text        text not null check (char_length(text) between 1 and 140),
  written_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
alter table public.plan_guest_word_reports enable row level security;
revoke all on public.plan_guest_word_reports from public, anon, authenticated;
grant select on public.plan_guest_word_reports to authenticated;
-- The person who reported can read their own row in `reports`; they cannot read this.
drop policy if exists plan_guest_word_reports_staff_read on public.plan_guest_word_reports;
create policy plan_guest_word_reports_staff_read on public.plan_guest_word_reports for select to authenticated
  using (private.is_staff(array['moderator', 'founder']));
comment on table public.plan_guest_word_reports is
  'The reported words of a guest, for desk staff only (moderator, founder). No phone, link or name. Deleted with its report, 3 years after it.';

-- 3. Retention ---------------------------------------------------------------------------------------
-- The sweep is replaced as built in pt38_limits with two steps more (plan_guest_words, plan_guest_counts.joined_at).
create or replace function private.retention_sweep()
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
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
    ('plan_guest_limits', $q$delete from public.plan_guest_limits l using public.plans p
        where p.id = l.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - 30$q$),
    -- idecide-suggest: a guest's typed suggestion, on the 30th day after the plan date (as their limits,
    -- the shortest period written for what a guest answers). A reported copy goes with its report, below.
    ('plan_guest_words', $q$delete from public.plan_guest_words w using public.plans p
        where p.id = w.plan_id and coalesce(p.plan_date, p.created_at::date) <= current_date - 30$q$),
    -- The times of joins by a plan's link, once the hour they count for is over.
    ('plan_guest_counts.joined_at', $q$update public.plan_guest_counts set joined_at = '{}'
        where joined_at <> '{}' and not (now() - interval '1 hour' < any (joined_at))$q$),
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
    -- Good-for "Not right" reports: 180 days (pbp41)
    ('good_for_reports', $q$select ranking.goodfor_reports_sweep()$q$),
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
end $function$;
revoke execute on function private.retention_sweep() from public, anon, authenticated, service_role;
grant execute on function private.retention_sweep() to service_role;
