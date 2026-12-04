-- G2, part 6: follow-ups the G3 parts wait for (plan/12 1.5, G2 minors 8, 9 and 14).
--   1. Guests can be the author of a suggested place (plg3w): pitches.pitched_by_guest.
--   2. On a group-loop plan the Realtime broadcast carries no counts (plg3v1): a person reads the
--      totals from the API, and gets them only after their own vote. Other plans are unchanged.
--   3. Can't reasons are cleared 30 days after the plan's date, as private needs are (plg3k).
--   4. A re-pick ask is refused before the lock, on a plan that is over (cancelled, expired,
--      happened), and from anyone who is not an approved member (or guest) who is in (G2 minor 9).
--   5. On a group-loop plan the votes table follows the same rule as the totals: with open voting on,
--      a member reads other people's rows only after their own vote (review round 1, major).
-- A group-loop plan is one with settings.loop = 'v2' (the API's isLoop).

-- 1. Guests suggest a place -----------------------------------------------------------------------
-- The guest must be a guest of the same plan, so the key is (plan, guest), as on votes. When the
-- guest is removed the place stays and loses its author (like a deleted member): only the guest
-- column is cleared, never the plan. A place has at most one author. pitched_by_guest is not in the
-- columns the app roles may read or write: only the service role (the API) sets it, and a guest's
-- place is read as a place of the plan, like a member's (the row policy looks at the plan only).
alter table public.pitches
  add column pitched_by_guest uuid,
  add constraint pitches_guest_fk foreign key (plan_id, pitched_by_guest)
    references public.plan_guests (plan_id, id) on delete set null (pitched_by_guest),
  add constraint pitches_one_author check (pitched_by is null or pitched_by_guest is null);
create index pitches_guest_idx on public.pitches (pitched_by_guest) where pitched_by_guest is not null;

-- 2. Totals: a signal, not counts, on a group-loop plan ---------------------------------------------
-- private.plan_totals_payload is not changed: the API still calls it, and decides who may read it.
-- The broadcast to everyone on the plan's topic is what changes. The event stays "totals", so an
-- app that listens for it asks the API for the numbers.
create or replace function private.broadcast_plan(p uuid, p_event text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p is null then
    return;
  end if;
  if p_event = 'totals' then
    if (select pl.settings ->> 'loop' from public.plans pl where pl.id = p) = 'v2' then
      perform realtime.send(jsonb_build_object('planId', p, 'changed', true), 'totals', 'plan:' || p::text, true);
    else
      perform realtime.send(private.plan_totals_payload(p), 'totals', 'plan:' || p::text, true);
    end if;
  else
    perform realtime.send(
      (select jsonb_build_object('planId', id, 'status', status, 'version', state_version)
         from public.plans where id = p),
      p_event, 'plan:' || p::text, true);
  end if;
end $$;

-- The same rule for the view members can read directly: on a group-loop plan it shows the totals
-- only to a person who has voted on the plan (a member's vote of any kind). Other plans: as before.
create or replace view public.plan_vote_totals with (security_barrier = true) as
  select p.plan_id, p.id as pitch_id,
         count(v.*) filter (where v.value = 'love')  as love,
         count(v.*) filter (where v.value = 'in')    as in_count,
         count(v.*) filter (where v.value = 'maybe') as maybe,
         count(v.*) filter (where v.value = 'pass')  as pass,
         count(v.*)                                  as total
  from public.pitches p
  join public.plans pl on pl.id = p.plan_id
  left join public.votes v on v.pitch_id = p.id
  where p.status = 'active' and private.is_plan_member(p.plan_id)
    and (pl.settings ->> 'loop' is distinct from 'v2'
         or exists (select 1 from public.votes mine where mine.plan_id = p.plan_id and mine.user_id = auth.uid()))
  group by p.plan_id, p.id;

-- 2b. The votes table follows the same rule (G2 review round 1, major) ---------------------------------
-- Policy votes_read let a member read every row once open_voting was on. On a group-loop plan that
-- gave away who voted what before the member's own vote. Now the open-voting branch also needs the
-- reader's own vote on that plan when the plan is a loop plan. Own rows stay readable. Plain plans are
-- unchanged. The helper is security definer: a policy on votes that selected from votes would recurse.
create or replace function private.plan_votes_open_to_me(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_plan_member(p) and private.plan_setting(p, 'open_voting')
     and ((select pl.settings ->> 'loop' from public.plans pl where pl.id = p) is distinct from 'v2'
          or exists (select 1 from public.votes v where v.plan_id = p and v.user_id = auth.uid()))
$$;
grant execute on function private.plan_votes_open_to_me(uuid) to authenticated;
drop policy votes_read on public.votes;
create policy votes_read on public.votes for select to authenticated
  using (user_id = auth.uid() or private.plan_votes_open_to_me(plan_id));

-- 3. Can't reasons: 30 days after the plan's date ----------------------------------------------------
-- As in 20261130101800_b08_19_review_deletion.sql, with one new step after plan_private_needs.
-- The Can't itself stays (its counts and the place decision outlive the reason); only the words go.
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
    -- Plans: private needs and Can't reasons 30 days after the date; party answers and the address
    -- 90 days after; chat 12 months after; the Plan 12 months after unless saved as a memory.
    ('plan_private_needs', $q$delete from public.plan_private_needs n using public.plans p
        where p.id = n.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - 30$q$),
    ('plan_cants.reason', $q$update public.plan_cants c set reason = null from public.plans p
        where p.id = c.plan_id and c.reason is not null and coalesce(p.plan_date, p.created_at::date) < current_date - 30$q$),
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

-- 4. The re-pick ask guard: after the lock, from someone who is in -----------------------------------
-- As in 20261205150000_g2_04_review_fixes.sql, with two new checks. "Before the lock" is a plan still
-- being decided (draft, gathering, voting). The asker is an approved member, or an approved guest,
-- who has said "I'm in": an invited, maybe, out or waiting-for-approval person asks nothing.
create or replace function private.g2_repick_ask_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.plans;
begin
  -- The plan row is locked so two asks at once cannot both be the second.
  select * into p from public.plans where id = new.plan_id for update;
  if p.shape = 'rsvp' then
    raise exception 'an RSVP plan takes no re-pick asks' using errcode = 'check_violation';
  end if;
  if p.status in ('cancelled', 'expired', 'happened') then
    raise exception 'this plan is over' using errcode = 'check_violation';
  end if;
  if new.user_id is not distinct from p.organiser_id then
    raise exception 'the organiser does not ask for a re-pick' using errcode = 'check_violation';
  end if;
  if p.status in ('draft', 'gathering', 'voting') then
    raise exception 'a re-pick ask comes after the lock' using errcode = 'check_violation';
  end if;
  if new.user_id is not null and not exists (
       select 1 from public.plan_members m
        where m.plan_id = new.plan_id and m.user_id = new.user_id and m.join_approved and m.state = 'in') then
    raise exception 'only a member who is in asks for a re-pick' using errcode = 'check_violation';
  end if;
  if new.guest_id is not null and not exists (
       select 1 from public.plan_guests g
        where g.plan_id = new.plan_id and g.id = new.guest_id and g.join_approved and g.state = 'in') then
    raise exception 'only a guest who is in asks for a re-pick' using errcode = 'check_violation';
  end if;
  if not p.repick_asks_on then
    raise exception 'the organiser turned re-pick asks off' using errcode = 'check_violation';
  end if;
  if p.repick_close_at is not null and now() > p.repick_close_at then
    raise exception 're-pick asks closed at %', p.repick_close_at using errcode = 'check_violation';
  end if;
  if private.g2_plan_deposit_paid(new.plan_id) then
    raise exception 'a deposit is marked paid: no re-pick asks' using errcode = 'check_violation';
  end if;
  if not new.free and (select count(*) from public.plan_repick_asks a where a.plan_id = new.plan_id and not a.free) >= 2 then
    raise exception 'a plan takes two re-pick asks' using errcode = 'check_violation';
  end if;
  return new;
end $$;
