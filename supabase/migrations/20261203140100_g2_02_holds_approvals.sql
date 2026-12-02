-- G2, part 2: holds, standing approvals, the K timers and the desk-confirmed venue number
-- (plan/12 sections 1.6, 2.3 and 2.4; plan/02 sections 3 and 6, G0 update; plan/03 section 8).
-- G4 owns the gate and the routes (modules/approvals); G8 owns the hold agent. This file holds the
-- rules a database can keep: one hold per plan and per crew (or organiser) per night, a standing
-- approval only from the organiser, only inside its range, before its expiry and once.

-- 1. Bookings: intent, hold fields, new states -----------------------------------------------------
alter table public.bookings drop constraint bookings_state_check;
alter table public.bookings drop constraint bookings_confirmed_by_check;
alter table public.bookings
  add constraint bookings_state_check check (state in ('draft', 'approved', 'sending', 'sent',
    'delivered', 'read', 'waiting', 'followed_up', 'clarifying', 'needs_info', 'counter_offered', 'deposit_info',
    'human_review', 'confirmed', 'declined', 'no_reply', 'expired', 'send_failed', 'withdrawn', 'cancelled_by_user',
    'cancelled_by_venue', 'venue_opted_out', 'completed', 'no_show', 'handed_off', 'held', 'released')),
  add constraint bookings_confirmed_by_check check (confirmed_by in ('venue', 'user_reported', 'walk_in', 'human')),
  add column intent               text not null default 'request' check (intent in ('request', 'hold')),
  add column confirm_by           timestamptz,       -- K7, holds only
  add column replaces_booking_id  uuid references public.bookings (id) on delete set null,   -- a swap
  add column deposit_paid         boolean not null default false,   -- the organiser's "Deposit paid"
  add column auto_confirmed       boolean not null default false,   -- confirmed by the agent inside the guards
  -- Copied from the plan when the row is written, for the one-hold-per-night rule.
  add column crew_id              uuid references public.crews (id) on delete set null,
  add column organiser_id         uuid references public.users (id) on delete set null,
  add column night                date,
  add constraint bookings_hold_confirm_by check ((intent = 'hold') = (confirm_by is not null)),
  add constraint bookings_held_is_hold check (state <> 'held' or intent = 'hold'),
  add constraint bookings_hold_has_plan check (intent <> 'hold' or plan_id is not null),
  add constraint bookings_not_own_replacement check (replaces_booking_id is distinct from id);

create or replace function private.g2_booking_scope() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p record;
begin
  select pl.crew_id, pl.organiser_id, pl.plan_date, c.time_zone into p
    from public.plans pl left join public.cities c on c.id = pl.city_id
   where pl.id = new.plan_id;
  new.crew_id := p.crew_id;
  new.organiser_id := p.organiser_id;
  new.night := coalesce(p.plan_date, (new.requested_slot at time zone coalesce(p.time_zone, 'Africa/Nairobi'))::date);
  return new;
end $$;
create trigger bookings_scope before insert or update of plan_id, requested_slot on public.bookings
  for each row execute function private.g2_booking_scope();
update public.bookings set plan_id = plan_id;   -- fills the scope on rows that already exist

-- One active attempt per plan, now that 'released' ends an attempt and 'handed_off' and 'held' are live.
drop index public.bookings_one_active_per_plan;
create unique index bookings_one_active_per_plan on public.bookings (plan_id)
  where state not in ('confirmed', 'declined', 'no_reply', 'expired', 'send_failed', 'withdrawn',
    'cancelled_by_user', 'cancelled_by_venue', 'venue_opted_out', 'completed', 'no_show', 'released');
-- One active hold per plan, and one per crew per night (no crew: per organiser per night). A hold
-- is active from the tap until it is confirmed, released or ends.
create unique index bookings_one_hold_per_plan on public.bookings (plan_id)
  where intent = 'hold' and state not in ('confirmed', 'declined', 'no_reply', 'expired', 'send_failed', 'withdrawn',
    'cancelled_by_user', 'cancelled_by_venue', 'venue_opted_out', 'completed', 'no_show', 'released');
create unique index bookings_one_hold_per_crew_night on public.bookings (crew_id, night)
  where intent = 'hold' and crew_id is not null and state not in ('confirmed', 'declined', 'no_reply', 'expired',
    'send_failed', 'withdrawn', 'cancelled_by_user', 'cancelled_by_venue', 'venue_opted_out', 'completed', 'no_show', 'released');
create unique index bookings_one_hold_per_organiser_night on public.bookings (organiser_id, night)
  where intent = 'hold' and crew_id is null and state not in ('confirmed', 'declined', 'no_reply', 'expired',
    'send_failed', 'withdrawn', 'cancelled_by_user', 'cancelled_by_venue', 'venue_opted_out', 'completed', 'no_show', 'released');
create index bookings_hold_confirm_by_idx on public.bookings (confirm_by) where intent = 'hold' and state = 'held';

-- 2. Standing approvals (2.4) ------------------------------------------------------------------
-- The tap on the hold sheet creates hold_send, hold_confirm, hold_release (and hold_extend from a
-- second sheet); the swap sheet creates booking_cancel_on_swap. Each is used once, inside its
-- range (stored in details), before its own expiry, and dies with the plan, the hold or "Stop".
alter table public.user_approvals drop constraint user_approvals_action_check;
alter table public.user_approvals
  add constraint user_approvals_action_check check (action in ('booking_send', 'booking_change', 'booking_cancel',
    'counter_accept', 'payment_start', 'venue_message',
    'hold_send', 'hold_confirm', 'hold_release', 'hold_extend', 'booking_cancel_on_swap')),
  add column standing    boolean not null default false,
  -- Every approval is used once; "uses left" follows from used_at.
  add column uses_left   smallint generated always as (case when used_at is null then 1 else 0 end) stored,
  add column stopped_at  timestamptz,
  add constraint user_approvals_standing_actions check (standing = (action in ('hold_send', 'hold_confirm',
    'hold_release', 'hold_extend', 'booking_cancel_on_swap')));

-- Single taps keep B08's rule (30 minutes, 10 for a payment). Standing ones: the database sets
-- `standing`, checks the tapper is the organiser (the co-organiser too for a swap cancel, T20),
-- that the range names the booking's own place and slot, and caps the expiry per action.
create or replace function private.approval_insert() returns trigger
language plpgsql set search_path = '' as $$
declare
  max_life interval := interval '30 minutes';
  b public.bookings;
  p public.plans;
  latest timestamptz;
begin
  new.created_at := now();
  new.used_at := null;
  new.stopped_at := null;
  new.details_hash := private.approval_hash(new.details);
  new.standing := new.action in ('hold_send', 'hold_confirm', 'hold_release', 'hold_extend', 'booking_cancel_on_swap');

  if not new.standing then
    if new.action = 'payment_start' then
      max_life := interval '10 minutes';
    end if;
    if new.expires_at > now() + max_life then
      raise exception 'an approval for % lasts at most %', new.action, max_life using errcode = 'check_violation';
    end if;
    return new;
  end if;

  if new.target_table <> 'bookings' then
    raise exception 'a standing approval targets a booking' using errcode = 'check_violation';
  end if;
  select * into b from public.bookings where id = new.target_id;
  if not found or b.plan_id is null then
    raise exception 'a standing approval needs a booking of a plan' using errcode = 'foreign_key_violation';
  end if;
  select * into p from public.plans where id = b.plan_id;
  if new.user_id is distinct from p.organiser_id
     and not (new.action = 'booking_cancel_on_swap' and new.user_id is not distinct from p.co_organiser_id) then
    raise exception 'only the organiser approves a %', new.action using errcode = 'insufficient_privilege';
  end if;
  if new.action like 'hold\_%' and b.intent <> 'hold' then
    raise exception '% needs a hold', new.action using errcode = 'check_violation';
  end if;
  -- The range must be about this booking.
  if new.action in ('hold_confirm', 'hold_release', 'booking_cancel_on_swap')
     and ((new.details ->> 'place_id') is distinct from b.place_id::text
          or (new.details ->> 'slot')::timestamptz is distinct from b.requested_slot) then
    raise exception 'the range of % must name the booking''s place and slot', new.action using errcode = 'check_violation';
  end if;
  if new.action = 'hold_confirm' and jsonb_typeof(new.details -> 'head_count') is distinct from 'number' then
    raise exception 'hold_confirm needs the head count on the sheet' using errcode = 'check_violation';
  end if;
  if new.action = 'hold_extend' and (new.details ->> 'confirm_by') is null then
    raise exception 'hold_extend needs the new confirm-by time' using errcode = 'check_violation';
  end if;

  latest := case new.action
    when 'hold_send'              then now() + interval '30 minutes'
    when 'hold_confirm'           then b.confirm_by
    when 'hold_extend'            then b.confirm_by
    when 'hold_release'           then coalesce(b.confirmed_slot, b.requested_slot)
    when 'booking_cancel_on_swap' then coalesce(b.confirmed_slot, b.requested_slot) - interval '2 hours'
  end;
  if new.expires_at > latest then
    raise exception '% expires at the latest at %', new.action, latest using errcode = 'check_violation';
  end if;
  return new;
end $$;

-- After insert: mark used once, or stop once. Nothing else changes. (uses_left is generated: a
-- BEFORE trigger does not see its new value, so it is left out of the comparison.)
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
  raise exception 'user_approvals rows are single-use and cannot be changed' using errcode = 'insufficient_privilege';
end $$;

-- B08's gate for single taps: unchanged, and it no longer accepts a standing approval.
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
     and not standing and used_at is null and stopped_at is null and expires_at >= now();
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- The gate for standing approvals. The tool passes what it is about to send; true once only, when:
-- the approval is the user's, for this action and booking, not used, not stopped, not expired; the
-- plan and the hold are still alive; and what is sent is inside the range:
--   hold_send              exactly what the sheet showed (hash)
--   hold_confirm           place and slot exact; head count from N - 1 to N + 1
--   hold_release           place and slot exact
--   hold_extend            the confirm-by time the organiser chose, exact
--   booking_cancel_on_swap place and slot of the old booking, exact
create or replace function private.use_standing_approval(approval uuid, for_user uuid, for_action text,
                                                         for_target uuid, details_to_send jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  a public.user_approvals;
  b public.bookings;
  plan_status text;
  n integer;
  sent integer;
begin
  select * into a from public.user_approvals
   where id = approval and user_id = for_user and action = for_action and standing
     and target_table = 'bookings' and target_id = for_target
     and used_at is null and stopped_at is null and expires_at >= now()
   for update;
  if not found then
    return false;
  end if;
  select * into b from public.bookings where id = for_target;
  select status into plan_status from public.plans where id = b.plan_id;
  if b.id is null or plan_status is null or plan_status in ('cancelled', 'expired', 'happened')
     or b.state in ('declined', 'no_reply', 'expired', 'send_failed', 'withdrawn', 'cancelled_by_user',
                    'cancelled_by_venue', 'venue_opted_out', 'completed', 'no_show', 'released') then
    return false;
  end if;

  if for_action = 'hold_send' then
    if a.details_hash is distinct from private.approval_hash(details_to_send) then
      return false;
    end if;
  elsif for_action in ('hold_confirm', 'hold_release', 'booking_cancel_on_swap') then
    if (details_to_send ->> 'place_id') is distinct from (a.details ->> 'place_id')
       or (details_to_send ->> 'slot')::timestamptz is distinct from (a.details ->> 'slot')::timestamptz then
      return false;
    end if;
    if for_action = 'hold_confirm' then
      if jsonb_typeof(details_to_send -> 'head_count') is distinct from 'number' then
        return false;
      end if;
      n := (a.details ->> 'head_count')::integer;
      sent := (details_to_send ->> 'head_count')::numeric;
      if sent < greatest(n - 1, 1) or sent > n + 1 or sent <> (details_to_send ->> 'head_count')::numeric then
        return false;
      end if;
    end if;
  elsif for_action = 'hold_extend' then
    if (details_to_send ->> 'confirm_by') is null
       or (details_to_send ->> 'confirm_by')::timestamptz is distinct from (a.details ->> 'confirm_by')::timestamptz then
      return false;
    end if;
  else
    return false;
  end if;

  update public.user_approvals set used_at = now() where id = a.id;
  return true;
end $$;

-- The organiser's "Stop" on a hold or swap sheet: ends every standing approval of theirs on that
-- booking that is not used yet. Returns how many it stopped. (The service key has no update right
-- on user_approvals; this and the two gates are the only ways in.)
create or replace function private.stop_standing_approvals(for_user uuid, for_target uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  update public.user_approvals set stopped_at = now()
   where user_id = for_user and target_table = 'bookings' and target_id = for_target
     and standing and used_at is null and stopped_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

-- 3. Timers: the K names (plan/12 1.6) -----------------------------------------------------------
alter table public.job_timers drop constraint job_timers_kind_check;
alter table public.job_timers add constraint job_timers_kind_check check (kind in (
  'plan_deadline', 'plan_nudge', 'booking_followup', 'booking_noreply', 'booking_hardstop', 'counter_expiry',
  'reminder', 'payment_status_check', 'home_safe',
  'plan_lock_confirm', 'plan_suggestions_close', 'plan_rsvp_by', 'hold_confirm_by', 'organiser_silent',
  'booking_selfcheck', 'walkin_offer', 'still_on_check', 'repick_ask_lapse', 'repick_vote_end', 'did_you_go',
  'booking_complete', 'plan_expire', 'weekly_prompt'));

-- 4. The venue number the desk confirmed (GD-18) --------------------------------------------------
-- The agent sends only to a number the desk confirmed by a call (the call is not recorded). The
-- contact note keeps the role and the source; the person's name is left out until the deletion and
-- export jobs cover it (a manager's own mobile is personal data).
alter table public.venue_messaging_optins drop constraint venue_messaging_optins_how_check;
alter table public.venue_messaging_optins
  add constraint venue_messaging_optins_how_check check (how in ('claim_flow', 'inbound_message', 'recorded_call',
    'recorded_email', 'desk_call')),
  add column desk_confirmed_at  timestamptz,
  add column contact_role       text check (contact_role in ('owner', 'manager', 'host', 'reservations', 'other')),
  add column contact_source     text check (contact_source in ('desk_call', 'claim_flow', 'inbound_message', 'venue_page')),
  add column wrong_number       boolean not null default false;

-- 5. Function rights -----------------------------------------------------------------------------
revoke execute on function private.use_standing_approval(uuid, uuid, text, uuid, jsonb),
  private.stop_standing_approvals(uuid, uuid), private.g2_booking_scope()
  from public, anon, authenticated, service_role;
grant execute on function private.use_standing_approval(uuid, uuid, text, uuid, jsonb),
  private.stop_standing_approvals(uuid, uuid) to service_role;
