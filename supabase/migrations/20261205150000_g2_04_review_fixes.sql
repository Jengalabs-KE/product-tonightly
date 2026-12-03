-- G2, part 4: fixes from the fresh schema review of 4 Dec 2026 (.review/g2-schema-r1.md).
--   Finding 1 (blocker): a plan that ever had a hold could not be deleted, so account deletion and
--     the 12-month sweep failed. The "a hold belongs to a plan" rule now applies when a hold is
--     written, not when the plan goes and bookings.plan_id is set to null.
--   Finding 2 (major): plans.co_organiser_id now follows the member's role. Handing the plan to the
--     co-organiser works, and a co-organiser who leaves can no longer approve a swap cancel.
--   Finding 3 (major): "Deposit paid" stops the agent's automatic release and swap cancel, and
--     stops re-pick asks (plan/12 2.3, 2.5, K16).
--   Finding 5 (minor): a new standing approval stops the older live one of the same action and
--     booking, so a retried tap gives the agent one use, not two.

-- 1. A hold belongs to a plan: checked on insert only ------------------------------------------------
alter table public.bookings drop constraint bookings_hold_has_plan;

create or replace function private.g2_booking_scope() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p record;
begin
  if tg_op = 'INSERT' and new.intent = 'hold' and new.plan_id is null then
    raise exception 'a hold belongs to a plan' using errcode = 'check_violation';
  end if;
  select pl.crew_id, pl.organiser_id, pl.plan_date, c.time_zone into p
    from public.plans pl left join public.cities c on c.id = pl.city_id
   where pl.id = new.plan_id;
  new.crew_id := p.crew_id;
  new.organiser_id := p.organiser_id;
  new.night := coalesce(p.plan_date, (new.requested_slot at time zone coalesce(p.time_zone, 'Africa/Nairobi'))::date);
  return new;
end $$;

-- 2. The co-organiser follows the membership -----------------------------------------------------------
-- The organiser role passes to the co-organiser first (plan/12 1.4): then they are no longer the helper.
create or replace function private.g2_co_not_organiser() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.co_organiser_id is not null and new.co_organiser_id = new.organiser_id then
    new.co_organiser_id := null;
  end if;
  return new;
end $$;
create trigger plans_co_not_organiser before update of organiser_id, co_organiser_id on public.plans
  for each row execute function private.g2_co_not_organiser();

-- A co-organiser who leaves, or whose role changes (to organiser on a hand-over), is no longer named.
-- An organiser or co-organiser who leaves or steps down also loses the standing approvals they gave
-- on the plan's bookings (check 1, new minor 1): someone no longer on the plan cannot act for it.
create or replace function private.g2_co_organiser_left() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'co_organiser' and (tg_op = 'DELETE' or new.role is distinct from 'co_organiser') then
    update public.plans
       set co_organiser_id = null, state_version = state_version + 1
     where id = old.plan_id and co_organiser_id = old.user_id;
  end if;
  if old.role in ('organiser', 'co_organiser') and (tg_op = 'DELETE' or new.role is distinct from old.role) then
    update public.user_approvals a set stopped_at = now()
      from public.bookings b
     where b.plan_id = old.plan_id and a.target_table = 'bookings' and a.target_id = b.id
       and a.user_id = old.user_id and a.standing and a.used_at is null and a.stopped_at is null;
  end if;
  return null;
end $$;
create trigger plan_members_co_organiser_left after delete or update of role on public.plan_members
  for each row execute function private.g2_co_organiser_left();

-- 3. Deposit paid: no automatic release or swap cancel, no re-pick asks ---------------------------------
-- States in which a booking no longer stands (a confirmed table still stands).
create or replace function private.g2_plan_deposit_paid(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bookings b
                  where b.plan_id = p and b.deposit_paid
                    and b.state not in ('declined', 'no_reply', 'expired', 'send_failed', 'withdrawn',
                      'cancelled_by_user', 'cancelled_by_venue', 'venue_opted_out', 'released'))
$$;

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
  if new.user_id is not distinct from p.organiser_id then
    raise exception 'the organiser does not ask for a re-pick' using errcode = 'check_violation';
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
  -- plan/12 2.3 and 2.5: with "Deposit paid" set, nothing is released or cancelled for the group.
  if for_action in ('hold_release', 'booking_cancel_on_swap') and b.deposit_paid then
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
    if for_action = 'booking_cancel_on_swap' and not exists (
         select 1 from public.bookings r
          where r.replaces_booking_id = for_target and r.state = 'confirmed') then
      -- plan/12 2.4: the old table goes only once the replacement is confirmed.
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

-- 4. One live standing approval per person, action and booking -----------------------------------------
-- Runs after approval_insert has accepted the row: the older live tap is stopped (approval_guard
-- allows a stop), so a retried request leaves the agent one use.
create or replace function private.g2_approval_one_live() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.user_approvals set stopped_at = now()
   where user_id = new.user_id and action = new.action and target_table = new.target_table
     and target_id = new.target_id and standing and id <> new.id
     and used_at is null and stopped_at is null;
  return null;
end $$;
create trigger user_approvals_one_live after insert on public.user_approvals
  for each row when (new.standing) execute function private.g2_approval_one_live();
