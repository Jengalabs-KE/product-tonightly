-- G2 fix 1 (review round 1, finding 1): the swap-cancel approval is only good once the
-- replacement table is confirmed (plan/12 2.4: "cancelling the old table once the replacement
-- confirms", and it expires when the replacement attempt ends). Before this, the gate returned
-- true after the replacement was declined or never made, so the agent could cancel the group's
-- only confirmed table. Only this function changes; grants stay as they were.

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
    if for_action = 'booking_cancel_on_swap' and not exists (
         select 1 from public.bookings r
          where r.replaces_booking_id = for_target and r.state = 'confirmed') then
      -- plan/12 2.4: the old table goes only once the replacement is confirmed. No replacement, or
      -- one that was declined, did not answer or is still waiting: the old table stays.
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
