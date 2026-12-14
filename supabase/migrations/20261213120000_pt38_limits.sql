-- pt38: food needs and allergies, max spend, and "can't travel to" areas as hard limits.
-- NOT applied anywhere shared. For schema review before the batched server gate.
--
-- Naming: the brief says 20261210...; the newest migration on main is 20261212800006, so this one
-- is dated 20261213 to sort after it.
--
-- Where each limit lives:
--  * A member's profile: user_sensitive (diet, allergies already there) gets max_spend_minor and
--    cant_travel_areas. Owner-only, and only with the sensitive_profile consent (as before).
--  * A member's limits for one plan: plan_private_needs gets diet, allergies and cant_travel_areas
--    (null = "not said for this plan, use the profile", an empty list = "cleared on purpose") and
--    budget_cap_set (true = the cap, even empty, is the person's answer). Each field is decided on
--    its own, so a profile allergy added later still applies. Own-read RLS as before.
--  * A guest's limits: plan_guest_limits, one row per guest. No policy and no grant: only the API
--    reads it, after checking the guest's own token. Nobody else sees whose need it is.

-- 1. Profile -----------------------------------------------------------------------------------
alter table public.user_sensitive
  add column max_spend_minor   bigint check (max_spend_minor >= 0),
  add column cant_travel_areas uuid[] not null default '{}',
  add constraint user_sensitive_areas_short check (cardinality(cant_travel_areas) <= 20);

-- 2. One plan, a member ------------------------------------------------------------------------
alter table public.plan_private_needs
  add column diet              text[],
  add column allergies         text[],
  add column cant_travel_areas uuid[],
  add column budget_cap_set    boolean not null default false,
  add constraint plan_private_needs_limits_short check (
    cardinality(diet) <= 40 and char_length(array_to_string(diet, '', '')) <= 2000
    and cardinality(allergies) <= 40 and char_length(array_to_string(allergies, '', '')) <= 2000
    and cardinality(cant_travel_areas) <= 20);

-- 3. One plan, a guest -------------------------------------------------------------------------
create table public.plan_guest_limits (
  guest_id          uuid primary key,
  plan_id           uuid not null,
  diet              text[] not null default '{}',
  allergies         text[] not null default '{}',
  max_spend_minor   bigint check (max_spend_minor >= 0),
  currency          char(3),
  cant_travel_areas uuid[] not null default '{}',
  consented_at      timestamptz not null default now(),   -- the guest said yes to saving this
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  foreign key (plan_id, guest_id) references public.plan_guests (plan_id, id) on delete cascade,
  check (cardinality(diet) <= 40 and char_length(array_to_string(diet, '', '')) <= 2000
    and cardinality(allergies) <= 40 and char_length(array_to_string(allergies, '', '')) <= 2000
    and cardinality(cant_travel_areas) <= 20)
);
alter table public.plan_guest_limits enable row level security;
revoke all on public.plan_guest_limits from anon, authenticated;
comment on table public.plan_guest_limits is
  'A guest''s food needs, allergies, max spend and areas for one plan. Sensitive (Kenya DPA 2019). Service role only; the API checks the guest''s own token. Never shown to anyone else.';

-- A guest who gives up their link takes their limits with them.
create or replace function private.plan_guest_limits_unclaim() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.token_hash is not null and new.token_hash is null then
    delete from public.plan_guest_limits where guest_id = new.id;
  end if;
  return new;
end $$;
create trigger plan_guests_limits_unclaim after update of token_hash on public.plan_guests
  for each row execute function private.plan_guest_limits_unclaim();

-- 4. Retention: a guest's limits go 30 days after the plan date, like a member's private needs. -----------
-- The sweep is replaced as built in pbp41b_01 with one step more (plan_guest_limits).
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
