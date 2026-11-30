-- B22 WhatsApp go-live: the gateway's state in the database.
--
-- services/whatsapp runs in one worker process at a time (the lease below). After each unit of work
-- (one webhook event, one command, one timer tick) it writes the rows that changed; on start it
-- loads them back. People's numbers are sealed by the gateway (AES-256-GCM, its own key) before
-- they reach these tables, and matched by the gateway's keyed hash ("ph_" + 32 hex). Message text
-- is never stored.
--
-- Row-level security is on for every table. The app roles get no rows: staff (ops, founder) can read
-- the operational tables; the inbox, send keys, lease and claim codes have no policy at all.

-- 1. B08's WhatsApp tables get the columns the gateway needs ---------------------------------------

alter table public.whatsapp_contacts
  add column phone_enc     bytea,                                    -- sealed by the gateway, never plain
  add column last_seen_at  timestamptz,
  add column windows       jsonb not null default '{}'::jsonb;        -- last inbound per number: {"people": t, "venue": t}
comment on column public.whatsapp_contacts.phone_enc is
  'The number, sealed by the WhatsApp gateway (AES-256-GCM, key outside the database). Deleted 30 days after STOP or 12 months after the last message.';

alter table public.whatsapp_messages
  add column to_hash         text check (to_hash ~ '^ph_[0-9a-f]{32}$'),
  add column purpose         text check (char_length(purpose) <= 40),
  add column line            text check (line in ('people', 'venue')),
  add column plan_ref        text check (char_length(plan_ref) <= 64),
  add column booking_ref     text check (char_length(booking_ref) <= 64),
  add column delivery        jsonb,                                  -- status history and error codes (30 days)
  add column cost_micro_usd  bigint not null default 0,
  add column charge_day      date,
  add column settled         text check (settled in ('billed', 'free', 'refunded'));
create index whatsapp_messages_charge_day_idx on public.whatsapp_messages (charge_day);

-- How a venue gave its opt-in: the gateway also takes a recorded email from the venue.
alter table public.venue_messaging_optins drop constraint venue_messaging_optins_how_check;
alter table public.venue_messaging_optins
  add constraint venue_messaging_optins_how_check check (how in ('claim_flow', 'inbound_message', 'recorded_call', 'recorded_email')),
  add column phone_hash   text check (phone_hash ~ '^ph_[0-9a-f]{32}$'),
  add column recorded_by  text check (char_length(recorded_by) <= 80),
  -- Why requests are off: the venue's own STOP (its START undoes it), the venue page, or a change of
  -- owner (only the venue page turns them back on).
  add column off_reason   text check (off_reason in ('stop', 'page', 'handover'));
create index venue_messaging_optins_hash_idx on public.venue_messaging_optins (phone_hash);

-- A claim by documents keeps the Storage paths of what the venue uploaded (bucket venue-claims).
alter table public.venue_claims
  add column evidence_paths text[] not null default '{}' check (cardinality(evidence_paths) <= 5);

-- 2. New tables -----------------------------------------------------------------------------------

-- Numbers that sent STOP. Kept after the contact is deleted, so we never message them by mistake.
create table public.whatsapp_optouts (
  phone_hash  text primary key check (phone_hash ~ '^ph_[0-9a-f]{32}$'),
  since       timestamptz not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Every consent and withdrawal on WhatsApp (Kenya Data Protection Act 2019, s. 32: proof of consent).
-- Rows are never changed; they are deleted 24 months after the number is.
create table public.whatsapp_consent_log (
  id              uuid primary key,
  seq             bigint generated always as identity,          -- the order rows were recorded in
  phone_hash      text not null check (phone_hash ~ '^ph_[0-9a-f]{32}$'),
  kind            text not null check (kind in ('wa_plan_updates', 'wa_marketing', 'poster_use', 'venue_booking_requests')),
  granted         boolean not null,
  source          text not null check (source in ('whatsapp_reply', 'app_settings', 'venue_claim_flow', 'phone_call', 'email', 'ops')),
  notice_version  text not null check (char_length(notice_version) <= 40),
  at              timestamptz not null,
  recorded_by     text check (char_length(recorded_by) <= 80),
  evidence_ref    text check (char_length(evidence_ref) <= 200),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index whatsapp_consent_log_hash_idx on public.whatsapp_consent_log (phone_hash, kind, at);
create trigger whatsapp_consent_log_no_update before update on public.whatsapp_consent_log
  for each row execute function private.block_change();

-- An app account linked to a WhatsApp contact (the person turned on WhatsApp updates in the app).
create table public.whatsapp_member_links (
  member_ref  text primary key check (char_length(member_ref) <= 80),
  phone_hash  text not null check (phone_hash ~ '^ph_[0-9a-f]{32}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index whatsapp_member_links_hash_idx on public.whatsapp_member_links (phone_hash);

-- Who is in which plan on WhatsApp, so plan updates reach them. Deleted 90 days after the plan ends.
create table public.whatsapp_plan_threads (
  plan_ref    text not null check (char_length(plan_ref) <= 64),
  phone_hash  text not null check (phone_hash ~ '^ph_[0-9a-f]{32}$'),
  added_at    timestamptz not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (plan_ref, phone_hash)
);
create index whatsapp_plan_threads_hash_idx on public.whatsapp_plan_threads (phone_hash);

-- The gateway's side of a booking conversation with a venue. B29 owns the booking itself
-- (public.bookings); this is what was sent and asked. Deleted 90 days after the booking time.
create table public.whatsapp_booking_threads (
  booking_ref  text primary key check (char_length(booking_ref) <= 64),
  plan_ref     text not null check (char_length(plan_ref) <= 64),
  venue_ref    text not null check (char_length(venue_ref) <= 64),
  state        text not null check (state in ('queued', 'sent', 'followed_up', 'awaiting_time', 'awaiting_confirm', 'counter_offered',
                                              'counter_accepted', 'confirmed', 'declined', 'no_reply', 'needs_human', 'closed')),
  slot         timestamptz not null,
  data         jsonb not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index whatsapp_booking_threads_open_idx on public.whatsapp_booking_threads (state)
  where state in ('queued', 'sent', 'followed_up', 'awaiting_time', 'awaiting_confirm', 'counter_offered', 'counter_accepted');

-- Small gateway state: "can't make it" marks, plan end times, the plan a contact last used, posters
-- waiting for a yes (24 hours), counters, budget alerts, and the index of poster images in Storage
-- (kind `media`, 30 days). kind + key, a JSON value.
create table public.whatsapp_state (
  kind        text not null check (kind in ('threadOut', 'planEnd', 'lastPlan', 'consentGone', 'pendingPoster', 'serviceMonth', 'alert',
                                          'posterCount', 'media', 'approvalUse')),
  key         text not null check (char_length(key) <= 160),
  value       jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (kind, key)
);

-- Webhook inbox. The API checks Meta's signature, stores each event once (the unique key is how a
-- repeat delivery is ignored, also after a restart), and queues a job. The event is sealed with the
-- gateway key and cleared once handled; the row (key only) is kept 7 days for de-duplication.
create table public.whatsapp_inbound (
  id           bigint generated always as identity primary key,
  event_key    text not null unique check (char_length(event_key) <= 200),
  kind         text not null check (kind in ('message', 'status')),
  event_at     timestamptz not null,
  sealed       bytea,
  received_at  timestamptz not null default now(),
  handled_at   timestamptz,
  outcome      text check (outcome in ('handled', 'ignored', 'failed')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index whatsapp_inbound_received_idx on public.whatsapp_inbound (received_at);

-- Outbound idempotency keys (plan 03, 8.4). A key is claimed before the send and marked sent after.
-- A claim left behind by a crash keeps blocking: a message is sent at most once.
create table public.whatsapp_send_keys (
  key         text primary key check (char_length(key) <= 300),
  state       text not null check (state in ('claimed', 'sent')),
  holder      text not null check (char_length(holder) <= 80),
  message_id  text check (char_length(message_id) <= 128),
  claimed_at  timestamptz not null default now(),
  sent_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index whatsapp_send_keys_sent_idx on public.whatsapp_send_keys (sent_at);

-- One WhatsApp worker at a time holds the lease. Every write of gateway state checks it, so a worker
-- that lost the lease (paused, cut off) cannot overwrite the newer holder's rows or send.
create table public.whatsapp_lease (
  name         text primary key check (name = 'gateway'),
  holder       text not null check (char_length(holder) <= 80),
  epoch        bigint not null default 1,
  lease_until  timestamptz not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- What happened on WhatsApp that the booking agent (B29) and plan manager (B28) act on: venue
-- answers, delivery failures, opt-outs, members who are late or out. Consumed rows are deleted after 90 days.
create table public.whatsapp_agent_events (
  id           bigint generated always as identity primary key,
  stream       text not null check (stream in ('booking', 'member')),
  type         text not null check (char_length(type) <= 40),
  booking_ref  text check (char_length(booking_ref) <= 64),
  plan_ref     text check (char_length(plan_ref) <= 64),
  payload      jsonb not null default '{}'::jsonb,
  consumed_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index whatsapp_agent_events_open_idx on public.whatsapp_agent_events (stream, id) where consumed_at is null;

-- Codes a venue sends from its own WhatsApp ("CLAIM <code>"). Purpose `claim`: proves the claimant
-- controls the number on the listing. Purpose `optin`: confirms a booking number the venue's staff
-- entered on the venue page before any request goes to it. Stored as a keyed hash; 7 days to use;
-- 5 tries from the wrong number and it is dead.
create table public.whatsapp_claim_codes (
  id            uuid primary key default gen_random_uuid(),
  claim_id      uuid not null references public.venue_claims (id) on delete cascade,
  place_id      uuid not null references public.places (id) on delete cascade,
  purpose       text not null check (purpose in ('claim', 'optin')),
  code_hash     text not null unique check (char_length(code_hash) = 64),
  expected_hash text not null check (expected_hash ~ '^ph_[0-9a-f]{32}$'),
  terms_version text not null check (char_length(terms_version) <= 20),
  booking_optin boolean not null default false,
  expires_at    timestamptz not null,
  wrong_tries   integer not null default 0 check (wrong_tries between 0 and 100),
  used_at       timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index whatsapp_claim_codes_claim_idx on public.whatsapp_claim_codes (claim_id);

-- 3. Row-level security and grants -----------------------------------------------------------------

alter table public.whatsapp_optouts          enable row level security;
alter table public.whatsapp_consent_log      enable row level security;
alter table public.whatsapp_member_links     enable row level security;
alter table public.whatsapp_plan_threads     enable row level security;
alter table public.whatsapp_booking_threads  enable row level security;
alter table public.whatsapp_state            enable row level security;
alter table public.whatsapp_inbound          enable row level security;
alter table public.whatsapp_send_keys        enable row level security;
alter table public.whatsapp_lease            enable row level security;
alter table public.whatsapp_agent_events     enable row level security;
alter table public.whatsapp_claim_codes      enable row level security;

revoke all on public.whatsapp_optouts, public.whatsapp_consent_log, public.whatsapp_member_links, public.whatsapp_plan_threads,
  public.whatsapp_booking_threads, public.whatsapp_state, public.whatsapp_inbound, public.whatsapp_send_keys, public.whatsapp_lease,
  public.whatsapp_agent_events, public.whatsapp_claim_codes from anon, authenticated;
revoke truncate, trigger, references on public.whatsapp_optouts, public.whatsapp_consent_log, public.whatsapp_member_links,
  public.whatsapp_plan_threads, public.whatsapp_booking_threads, public.whatsapp_state, public.whatsapp_inbound,
  public.whatsapp_send_keys, public.whatsapp_lease, public.whatsapp_agent_events, public.whatsapp_claim_codes from service_role;

-- Signed-in roles may ask (as for B08's WhatsApp tables) but only staff get rows. Tables with no
-- policy below return nothing to anyone but the service key.
grant select on public.whatsapp_optouts, public.whatsapp_consent_log, public.whatsapp_member_links, public.whatsapp_plan_threads,
  public.whatsapp_booking_threads, public.whatsapp_state, public.whatsapp_inbound, public.whatsapp_send_keys, public.whatsapp_lease,
  public.whatsapp_agent_events, public.whatsapp_claim_codes to authenticated;

create policy whatsapp_optouts_staff_read on public.whatsapp_optouts for select to authenticated
  using (private.is_staff(array['ops', 'founder']));
create policy whatsapp_consent_log_staff_read on public.whatsapp_consent_log for select to authenticated
  using (private.is_staff(array['ops', 'founder']));
create policy whatsapp_booking_threads_staff_read on public.whatsapp_booking_threads for select to authenticated
  using (private.is_staff(array['ops', 'founder']));
create policy whatsapp_agent_events_staff_read on public.whatsapp_agent_events for select to authenticated
  using (private.is_staff(array['ops', 'founder']));

-- 4. Functions for the service key -----------------------------------------------------------------

-- The account's own number, for "send my plan updates on WhatsApp" in the app. Service key only.
create or replace function private.wa_user_phone(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select private.decrypt_contact(u.phone_enc) from public.users u where u.id = p_user and u.deleted_at is null and u.phone_enc is not null
$$;

-- Retention for the tables the gateway does not sweep itself.
create or replace function private.wa_retention_sweep() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  inbox int; keys int; stale int; events int; codes int;
begin
  -- Handled events lose their sealed body at once (the worker does it); this catches any left over.
  update public.whatsapp_inbound set sealed = null, updated_at = now()
   where sealed is not null and handled_at is not null;
  -- An event whose job never succeeded loses its sealed body (it holds a message) after 2 days.
  update public.whatsapp_inbound set sealed = null, outcome = 'failed', updated_at = now()
   where sealed is not null and handled_at is null and received_at < now() - interval '2 days';
  delete from public.whatsapp_inbound where received_at < now() - interval '7 days' and (handled_at is not null or received_at < now() - interval '30 days');
  get diagnostics inbox = row_count;
  delete from public.whatsapp_send_keys where state = 'sent' and sent_at < now() - interval '7 days';
  get diagnostics keys = row_count;
  select count(*) into stale from public.whatsapp_send_keys where state = 'claimed' and claimed_at < now() - interval '15 minutes';
  delete from public.whatsapp_send_keys where state = 'claimed' and claimed_at < now() - interval '30 days';
  delete from public.whatsapp_agent_events where consumed_at < now() - interval '90 days' or created_at < now() - interval '180 days';
  get diagnostics events = row_count;
  delete from public.whatsapp_claim_codes where expires_at < now() - interval '30 days';
  get diagnostics codes = row_count;
  -- Which job spent a booking approval (for a safe retry): an approval lasts 30 minutes.
  delete from public.whatsapp_state where kind = 'approvalUse' and created_at < now() - interval '1 day';
  return jsonb_build_object('inbox', inbox, 'sendKeys', keys, 'staleClaims', stale, 'agentEvents', events, 'claimCodes', codes);
end $$;

revoke execute on function private.wa_user_phone(uuid), private.wa_retention_sweep() from public, anon, authenticated, service_role;
grant execute on function private.wa_user_phone(uuid), private.wa_retention_sweep() to service_role;

-- When a WhatsApp contact is deleted or unlinked outside the gateway (B08's account deletion and
-- retention sweep), or an account goes, the WhatsApp worker must forget it in memory too, or its
-- next save would write the number back. The gateway's own saves set tonightly.wa_writer and skip this.
create or replace function private.wa_forget_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('tonightly.wa_writer', true), '') = 'on' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  -- An opted-in venue's number is kept while it takes booking requests (the gateway's rule): B08's
  -- 12-month sweep does not remove it. Account deletion never meets this (venues have no user_id).
  if tg_op = 'DELETE' and old.user_id is null and exists (
       select 1 from public.venue_messaging_optins o where o.phone_hash = old.phone_hash and o.opted_out_at is null) then
    return null;
  end if;
  if tg_op = 'DELETE' or (old.user_id is not null and new.user_id is null) then
    insert into public.jobs (kind, payload, priority, max_attempts)
    values ('whatsapp.command', jsonb_build_object('name', 'forget_hash', 'phoneHash', old.phone_hash, 'at', now()), 4, 6);
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger whatsapp_contacts_forget before delete or update of user_id on public.whatsapp_contacts
  for each row execute function private.wa_forget_contact();

create or replace function private.wa_forget_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.whatsapp_member_links where member_ref = old.id::text) then
    insert into public.jobs (kind, payload, priority, max_attempts)
    values ('whatsapp.command', jsonb_build_object('name', 'forget', 'userId', old.id), 4, 6);
    delete from public.whatsapp_member_links where member_ref = old.id::text;
  end if;
  return old;
end $$;
create trigger users_whatsapp_forget before delete on public.users
  for each row execute function private.wa_forget_user();
revoke execute on function private.wa_forget_contact(), private.wa_forget_user() from public, anon, authenticated;

-- 5. Timers. The WhatsApp worker queues its own tick (every minute: booking timers and the
-- gateway's retention) and sweep (hourly: private.wa_retention_sweep), so no job_schedules rows.

comment on table public.whatsapp_inbound is 'B22: WhatsApp webhook events, sealed, cleared once handled; keys kept 7 days for de-duplication.';
comment on table public.whatsapp_send_keys is 'B22: one row per outbound message key; at most one send per key.';
