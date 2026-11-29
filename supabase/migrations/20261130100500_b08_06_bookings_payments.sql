-- B08 schema v1, part 6: bookings, approvals, timers and payments (plan/02 sections 6 and 7,
-- plan/03 sections 8 and 9, plan/01 section 6.4). All writes are API or worker only.
-- Audit tables (booking_events, payment_events, agent_actions) have no foreign keys: they must
-- outlive the rows they describe, and nothing may change them.

create table public.bookings (
  id                  uuid primary key default gen_random_uuid(),
  plan_id             uuid references public.plans (id) on delete set null,
  place_id            uuid not null references public.places (id),
  requested_by        uuid references public.users (id) on delete set null,
  attempt             smallint not null check (attempt between 1 and 4),   -- 4 = human desk
  route               text not null check (route in ('whatsapp', 'self_whatsapp', 'call_self', 'walk_in',
                        'tickets', 'human', 'partner')),
  state               text not null default 'draft' check (state in ('draft', 'approved', 'sending', 'sent',
                        'delivered', 'read', 'waiting', 'followed_up', 'clarifying', 'needs_info',
                        'counter_offered', 'deposit_info', 'human_review', 'confirmed', 'declined', 'no_reply',
                        'expired', 'send_failed', 'withdrawn', 'cancelled_by_user', 'cancelled_by_venue',
                        'venue_opted_out', 'completed', 'no_show')),
  requested_slot      timestamptz not null,
  acceptable_window   tstzrange,
  party_size          smallint not null check (party_size between 1 and 40),
  table_name          text,                  -- first name for the table
  notes               text check (char_length(notes) <= 500),
  code                text not null unique check (code ~ '^TNL-[A-Z0-9]{4,6}$'),
  confirmed_slot      timestamptz,
  confirmed_by        text check (confirmed_by in ('venue', 'user_reported', 'human')),
  deposit_asked_minor bigint check (deposit_asked_minor >= 0),
  currency            char(3),
  hard_stop_at        timestamptz,
  message_count       smallint not null default 0 check (message_count between 0 and 6),
  state_version       integer not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (state <> 'confirmed' or confirmed_by is not null)
);
create index bookings_plan_idx on public.bookings (plan_id);
create index bookings_place_slot_idx on public.bookings (place_id, requested_slot);
create index bookings_open_idx on public.bookings (state) where state not in ('confirmed', 'declined', 'expired',
  'withdrawn', 'cancelled_by_user', 'cancelled_by_venue', 'venue_opted_out', 'completed', 'no_show');
-- One active attempt per Plan at a time (plan/03 section 8).
create unique index bookings_one_active_per_plan on public.bookings (plan_id)
  where state not in ('confirmed', 'declined', 'no_reply', 'expired', 'send_failed', 'withdrawn',
    'cancelled_by_user', 'cancelled_by_venue', 'venue_opted_out', 'completed', 'no_show');

create table public.booking_events (
  seq          bigint primary key,      -- set by the chain trigger, in commit order
  booking_id  uuid not null,
  plan_id     uuid,
  from_state  text,
  to_state    text not null,
  cause       text not null check (cause in ('user', 'venue', 'timer', 'agent', 'staff')),
  detail      jsonb not null default '{}'::jsonb,     -- IDs and digests, never message bodies
  created_at  timestamptz not null default now(),
  prev_hash   bytea not null,
  row_hash    bytea not null
);
create index booking_events_booking_idx on public.booking_events (booking_id, created_at);
select private.make_audit('booking_events');

create table public.booking_messages (
  id                uuid primary key default gen_random_uuid(),
  booking_id        uuid not null references public.bookings (id) on delete cascade,
  direction         text not null check (direction in ('outbound', 'inbound')),
  template_name     text not null default 'freeform',
  wa_message_id     text unique,
  dedupe_key        text unique,                     -- booking:step:sequence; the gateway refuses repeats
  status            text check (status in ('sent', 'delivered', 'read', 'failed')),
  parsed_answer     text check (parsed_answer in ('yes', 'yes_unsure', 'no', 'other_time', 'needs_info', 'deposit', 'stop', 'unclear')),
  parse_confidence  real check (parse_confidence between 0 and 1),
  body              text,                            -- inbound only; dropped after 90 days
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index booking_messages_booking_idx on public.booking_messages (booking_id, created_at);

-- A user's tap that allows one action. Insert once; the only change allowed is setting used_at
-- once. user_id has no foreign key: approvals are kept 7 years [A].
create table public.user_approvals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null,
  action        text not null check (action in ('booking_send', 'booking_change', 'booking_cancel',
                  'counter_accept', 'payment_start', 'venue_message')),
  target_table  text not null,
  target_id     uuid not null,
  details       jsonb not null,           -- exactly what the user saw
  details_hash  text not null,            -- hex sha256 of details::text, set by the database
  expires_at    timestamptz not null,
  used_at       timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (expires_at > created_at)
);
create index user_approvals_user_idx on public.user_approvals (user_id, created_at);

-- The details hash is computed here from what the user saw, so the API cannot store a hash that
-- does not match the details. Times come from the database clock.
create or replace function private.approval_hash(details jsonb) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(convert_to(details::text, 'UTF8'), 'sha256'), 'hex')
$$;

create or replace function private.approval_insert() returns trigger
language plpgsql set search_path = '' as $$
declare
  max_life interval := interval '30 minutes';
begin
  if new.action = 'payment_start' then
    max_life := interval '10 minutes';
  end if;
  new.created_at := now();
  new.used_at := null;
  new.details_hash := private.approval_hash(new.details);
  if new.expires_at > now() + max_life then
    raise exception 'an approval for % lasts at most %', new.action, max_life using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger user_approvals_insert before insert on public.user_approvals
  for each row execute function private.approval_insert();

-- After insert, the only change allowed is marking it used, once, now, before it expires.
create or replace function private.approval_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if current_setting('tonightly.audit_retention', true) = 'on' and old.created_at < now() - interval '7 years' then
      return old;
    end if;
    raise exception 'user_approvals rows cannot be deleted' using errcode = 'insufficient_privilege';
  end if;
  if old.used_at is null and new.used_at is not null
     and (to_jsonb(new) - 'used_at' - 'updated_at') = (to_jsonb(old) - 'used_at' - 'updated_at') then
    new.used_at := now();
    if old.expires_at < now() then
      raise exception 'approval % has expired', old.id using errcode = 'check_violation';
    end if;
    return new;
  end if;
  raise exception 'user_approvals rows are single-use and cannot be changed' using errcode = 'insufficient_privilege';
end $$;
create trigger user_approvals_guard before update or delete on public.user_approvals
  for each row execute function private.approval_guard();
create trigger user_approvals_no_truncate before truncate on public.user_approvals
  for each statement execute function private.block_truncate();

-- The tool gate (plan/01 6.4 step 2). The tool passes exactly what it is about to send; the gate
-- checks user, action, target and details against the tap, and marks it used. True once only.
create or replace function private.use_approval(approval uuid, for_user uuid, for_action text,
                                                for_table text, for_target uuid, details_to_send jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  update public.user_approvals set used_at = now()
   where id = approval and user_id = for_user and action = for_action
     and target_table = for_table and target_id = for_target
     and details_hash = private.approval_hash(details_to_send)
     and used_at is null and expires_at >= now();
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- Timers are rows, never in-memory. A timer fires only if the target's state version still matches.
create table public.job_timers (
  id                uuid primary key default gen_random_uuid(),
  kind              text not null check (kind in ('plan_deadline', 'plan_nudge', 'booking_followup', 'booking_noreply',
                      'booking_hardstop', 'counter_expiry', 'reminder', 'payment_status_check', 'home_safe')),
  target_id         uuid not null,
  due_at            timestamptz not null,
  expected_version  integer,
  fired_at          timestamptz,
  result            text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index job_timers_due_idx on public.job_timers (due_at) where fired_at is null;

-- Payments (sandbox now; no live money until V1) -----------------------------------------------

create table public.square_ups (
  id           uuid primary key default gen_random_uuid(),
  plan_id      uuid references public.plans (id) on delete set null,
  created_by   uuid references public.users (id) on delete set null,
  total_minor  bigint not null check (total_minor >= 0),
  tip_minor    bigint not null default 0 check (tip_minor >= 0),
  currency     char(3) not null,
  mode         text not null check (mode in ('even', 'custom', 'by_item')),
  pay_to       text not null check (pay_to in ('organiser', 'venue_till')),
  status       text not null default 'open' check (status in ('open', 'settled', 'cancelled')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index square_ups_plan_idx on public.square_ups (plan_id);

create table public.square_up_shares (
  square_up_id    uuid not null references public.square_ups (id) on delete cascade,
  user_id         uuid not null references public.users (id) on delete cascade,
  amount_minor    bigint not null check (amount_minor >= 0),
  state           text not null default 'owed' check (state in ('owed', 'marked_paid', 'confirmed', 'waived')),
  reminders_sent  smallint not null default 0 check (reminders_sent between 0 and 2),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (square_up_id, user_id)
);

-- One attempt to collect one amount from one payer. Kept 7 years [A, confirm]. payer_id,
-- organiser_id and plan_id have no foreign key so the financial record outlives the account and the
-- Plan. No M-Pesa message text, no PIN, no balance; the receipt code is stored only as a hash.
-- Shapes follow services/payments (B23): amounts here are minor units (shillings x 100).
create table public.payment_intents (
  id                   uuid primary key default gen_random_uuid(),
  purpose              text not null check (purpose in ('deposit', 'bill_share', 'chip_in', 'venue_subscription')),
  payer_id             uuid not null,
  payer_phone_ref      text,                       -- a reference to the number, never the number
  organiser_id         uuid,
  plan_id              uuid,
  target_kind          text not null default 'booking' check (target_kind in ('booking', 'square_up', 'party', 'subscription')),
  target_id            uuid,
  payee_type           text not null check (payee_type in ('venue_own_till', 'partner_sub_merchant', 'tonightly_own_till')),
  payee_ref            text not null,              -- till, paybill or merchant reference
  payee_name           text,                       -- registered name shown on the sheet
  amount_minor         bigint not null check (amount_minor > 0),
  currency             char(3) not null,
  venue_fee_minor      bigint not null default 0 check (venue_fee_minor >= 0),
  payer_fee_minor      bigint not null default 0 check (payer_fee_minor >= 0),
  refunded_minor       bigint not null default 0 check (refunded_minor >= 0),
  provider             text not null check (provider in ('mock', 'daraja_sandbox')),   -- no live provider at MVP
  approval_id          uuid not null,              -- the user's tap (D3)
  idempotency_key      text not null unique,
  account_reference    text not null unique,
  state                text not null default 'created' check (state in ('created', 'prompt_sent', 'succeeded',
                         'failed', 'cancelled', 'timed_out', 'unknown', 'refund_requested', 'refunded')),
  merchant_request_id  text,
  checkout_request_id  text unique,
  result_code          text,
  failure_reason       text check (failure_reason in ('cancelled_by_user', 'wrong_pin', 'insufficient_funds',
                         'unreachable', 'timed_out', 'in_progress_elsewhere', 'provider_error')),
  receipt_hash         text,
  refund_rule          jsonb not null,             -- the rule shown before the tap
  refund_rule_text     text not null,
  ops_flag             text,
  prompt_sent_at       timestamptz,
  final_at             timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  -- D1: Tonightly never receives customer money; only our own subscriptions go to our till.
  check (payee_type <> 'tonightly_own_till' or purpose = 'venue_subscription'),
  -- D8: whole shillings.
  check (currency <> 'KES' or amount_minor % 100 = 0),
  check (refunded_minor <= amount_minor)
);
create unique index payment_intents_one_open_prompt on public.payment_intents (payer_id, purpose, target_id)
  where state = 'prompt_sent';
create index payment_intents_state_idx on public.payment_intents (state) where state in ('created', 'prompt_sent', 'unknown');

-- Claim an intent for its PIN prompt (B23 blocker B1). One conditional update moves it from
-- `created` to `prompt_sent` and spends the approval in the same step. Two requests at once:
-- the second finds the state already moved and gets no row back, and its tap stays unspent.
-- Returns the claimed row, or nothing.
create or replace function private.claim_payment_intent(p_intent uuid, p_approval uuid, p_payer uuid, p_details jsonb)
returns setof public.payment_intents language plpgsql security definer set search_path = '' as $$
declare
  r public.payment_intents;
begin
  begin
    update public.payment_intents set state = 'prompt_sent', prompt_sent_at = now(), approval_id = p_approval
     where id = p_intent and payer_id = p_payer and state = 'created'
    returning * into r;
    if not found then
      return;
    end if;
    if not private.use_approval(p_approval, p_payer, 'payment_start', 'payment_intents', p_intent, p_details) then
      raise exception 'approval refused' using errcode = 'P0001';
    end if;
  exception when sqlstate 'P0001' then
    return;            -- the claim is undone with the block; nothing was spent
  end;
  return next r;
end $$;

create table public.payment_events (
  seq              bigint primary key,      -- set by the chain trigger, in commit order
  intent_id        uuid,                     -- null for a callback that matches no intent
  kind             text not null check (kind in ('created', 'prompt_sent', 'prompt_refused', 'callback',
                     'duplicate_callback', 'rejected_callback', 'status_query', 'state_change', 'reconciliation', 'refund')),
  raw_result_code  text,
  payload_digest   text,                     -- hex sha256 of the provider payload
  detail           jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  prev_hash        bytea not null,
  row_hash         bytea not null
);
create index payment_events_intent_idx on public.payment_events (intent_id, created_at);
select private.make_audit('payment_events');

create table public.refunds (
  id                   uuid primary key default gen_random_uuid(),
  intent_id            uuid not null references public.payment_intents (id) on delete restrict,
  amount_minor         bigint not null check (amount_minor > 0),
  percent              smallint not null default 100 check (percent between 1 and 100),
  reason               text not null check (reason in ('venue_declined', 'venue_cancelled', 'venue_could_not_seat',
                         'guest_cancelled_in_time', 'group_shrank', 'shortfall', 'event_cancelled', 'dispute')),
  state                text not null default 'requested' check (state in ('requested', 'sent', 'confirmed', 'failed')),
  who_acts             text not null check (who_acts in ('partner', 'venue')),
  venue_fee_refunded   boolean not null default false,
  due_by               timestamptz not null,
  limit_by             timestamptz,                  -- 72 hours
  provider_refund_ref  text,
  attempts             integer not null default 0,
  failure_code         text,
  sending_since        timestamptz,                  -- set by the send claim; cleared only by staff or a result
  request_key          text,                         -- a repeated request returns the same refund
  dropped_people       smallint check (dropped_people > 0),
  sent_at              timestamptz,
  confirmed_at         timestamptz,
  failed_at            timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (intent_id, request_key)
);
create index refunds_state_idx on public.refunds (state);
-- A guest cancellation is refunded once per payment (B23 blocker B2).
create unique index refunds_one_guest_cancel on public.refunds (intent_id) where reason = 'guest_cancelled_in_time';

-- Claim a refund for sending (B23 blocker B3): only a `requested` refund nobody is sending can be
-- claimed. Two workers at once: the second gets no row back and must not call the provider.
create or replace function private.claim_refund_send(p_refund uuid)
returns setof public.refunds language sql security definer set search_path = '' as $$
  update public.refunds set sending_since = now(), attempts = attempts + 1
   where id = p_refund and state = 'requested' and sending_since is null
  returning *
$$;

-- After a provider error a refund stays claimed; only staff release it, and that is logged.
create or replace function private.release_refund_claim(p_refund uuid, p_staff uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not exists (select 1 from public.staff_roles where user_id = p_staff and role in ('ops', 'founder')) then
    raise exception 'only ops or the founder release a refund claim' using errcode = 'insufficient_privilege';
  end if;
  update public.refunds set sending_since = null where id = p_refund and state in ('requested', 'failed')
                                                   and sending_since is not null;
  get diagnostics n = row_count;
  if n = 1 then
    update public.refunds set state = 'requested' where id = p_refund and state = 'failed';
    perform private.log('refund_claim_released', 'refunds', p_refund::text,
                        jsonb_build_object('staff', p_staff, 'reason', p_reason));
  end if;
  return n = 1;
end $$;

-- Three failed payments in a day pause the payer until staff lift it (D10).
create table public.payer_pauses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  since       timestamptz not null default now(),
  reason      text not null check (reason in ('three_failures_in_a_day')),
  lifted_at   timestamptz,
  lifted_by   uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index payer_pauses_one_open on public.payer_pauses (user_id) where lifted_at is null;

-- The M-Pesa transaction code, needed for a Daraja reversal, kept encrypted by the API apart from
-- the intent and deleted after 30 days [A] (B23 open question 1, a founder decision).
create table public.payment_txn_refs (
  intent_id     uuid primary key references public.payment_intents (id) on delete cascade,
  ref_enc       bytea not null,
  delete_after  timestamptz not null default now() + interval '30 days',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.deposit_rules (
  id               uuid primary key default gen_random_uuid(),
  place_id         uuid not null references public.places (id) on delete cascade,
  per_head_minor   bigint check (per_head_minor >= 0),
  flat_minor       bigint check (flat_minor >= 0),
  currency         char(3) not null,
  from_party_size  smallint not null default 1,
  refund_bands     jsonb not null,           -- inside the bounds of plan/03 9.4
  hold_minutes     smallint check (hold_minutes between 0 and 240),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (per_head_minor is not null or flat_minor is not null)
);
create index deposit_rules_place_idx on public.deposit_rules (place_id);
select private.add_history('deposit_rules');

-- Row-level security ---------------------------------------------------------------------------

create or replace function private.booking_plan(b uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select plan_id from public.bookings where id = b
$$;
grant execute on function private.booking_plan(uuid) to authenticated;

alter table public.bookings          enable row level security;
alter table public.booking_events    enable row level security;
alter table public.booking_messages  enable row level security;
alter table public.user_approvals    enable row level security;
alter table public.job_timers        enable row level security;
alter table public.square_ups        enable row level security;
alter table public.square_up_shares  enable row level security;
alter table public.payment_intents   enable row level security;
alter table public.payment_events    enable row level security;
alter table public.refunds           enable row level security;
alter table public.deposit_rules     enable row level security;
alter table public.payer_pauses      enable row level security;
alter table public.payment_txn_refs  enable row level security;

-- Bookings: Plan members see status and details; venue staff use the venue_bookings view.
create policy bookings_member_read on public.bookings for select to authenticated
  using ((plan_id is not null and private.is_plan_member(plan_id)) or private.is_staff(array['ops', 'founder']));
create policy booking_events_read on public.booking_events for select to authenticated
  using ((plan_id is not null and private.is_plan_member(plan_id)) or private.is_staff(array['ops', 'founder']));
-- Message rows (and inbound text) are for the organiser and staff.
create policy booking_messages_read on public.booking_messages for select to authenticated
  using (private.is_plan_host(private.booking_plan(booking_id)) or private.is_staff(array['ops', 'founder']));
create policy user_approvals_own_read on public.user_approvals for select to authenticated
  using (user_id = auth.uid() or private.is_staff(array['ops', 'founder']));
create policy job_timers_staff_read on public.job_timers for select to authenticated
  using (private.is_staff(array['ops', 'founder']));
create policy square_ups_member_read on public.square_ups for select to authenticated
  using (plan_id is not null and private.is_plan_member(plan_id));
create policy square_up_shares_member_read on public.square_up_shares for select to authenticated
  using (exists (select 1 from public.square_ups s where s.id = square_up_id
                 and s.plan_id is not null and private.is_plan_member(s.plan_id)));
-- Payments: the payer and the organiser see status and amount.
create policy payment_intents_read on public.payment_intents for select to authenticated
  using (payer_id = auth.uid() or organiser_id = auth.uid() or (plan_id is not null and private.is_plan_organiser(plan_id))
         or private.is_staff(array['ops', 'founder']));
create policy payment_events_staff_read on public.payment_events for select to authenticated
  using (private.is_staff(array['ops', 'founder']));
create policy refunds_read on public.refunds for select to authenticated
  using (exists (select 1 from public.payment_intents i where i.id = intent_id and i.payer_id = auth.uid())
         or private.is_staff(array['ops', 'founder']));
create policy deposit_rules_read on public.deposit_rules for select to anon, authenticated
  using (private.place_is_live(place_id) or private.is_venue_staff(place_id) or private.is_staff());
create policy deposit_rules_history_read on public.deposit_rules_history for select to authenticated
  using (private.is_staff());

grant select on public.bookings, public.booking_events, public.booking_messages, public.user_approvals,
  public.job_timers, public.square_ups, public.square_up_shares, public.payment_events, public.refunds,
  public.deposit_rules_history to authenticated;
grant select on public.deposit_rules to anon, authenticated;
grant select (id, purpose, payer_id, organiser_id, plan_id, target_kind, target_id, payee_name, amount_minor, currency,
  venue_fee_minor, payer_fee_minor, refunded_minor, state, failure_reason, refund_rule, refund_rule_text,
  prompt_sent_at, final_at, created_at, updated_at) on public.payment_intents to authenticated;
create policy payer_pauses_read on public.payer_pauses for select to authenticated
  using (user_id = auth.uid() or private.is_staff(array['ops', 'founder']));
grant select on public.payer_pauses to authenticated;
-- payment_txn_refs: service key only (no policy).

-- Venue staff see bookings at their place: party size, time and first name only.
create view public.venue_bookings with (security_barrier = true) as
  select b.id, b.place_id, b.code, b.state, b.requested_slot, b.confirmed_slot, b.party_size, b.table_name
  from public.bookings b
  where private.is_venue_staff(b.place_id)
    and b.state not in ('draft', 'approved');
grant select on public.venue_bookings to authenticated;
