-- PS11, part 1: a guest (a plan_guests row, no account) can pitch a spot (plan/19 1.1, F11).
-- Writes stay API only. What the database holds:
--  * a guest pitch names its guest, never a user, and is never one of Tilly's picks;
--  * one active pitch per guest per plan;
--  * removing a guest, or taking their token back (undo a claim, untick "they know", reset the
--    link), withdraws their active pitch, as their votes go. The place the plan was decided on
--    stays: a winner never vanishes;
--  * members see a guest pitcher's first name only where the plan shows who pitched, and only
--    where guest names show at all (hosts and members who are in, as plan_guest_names).

alter table public.pitches add column guest_id uuid;
alter table public.pitches
  -- Only guest_id is cleared when the guest goes: the pitch keeps its plan.
  add constraint pitches_guest_fk foreign key (plan_id, guest_id)
    references public.plan_guests (plan_id, id) on delete set null (guest_id),
  add constraint pitches_guest_not_user check (guest_id is null or (pitched_by is null and not by_tilly));
create index pitches_guest_idx on public.pitches (guest_id) where guest_id is not null;
create unique index pitches_one_active_per_guest on public.pitches (plan_id, guest_id)
  where status = 'active' and guest_id is not null;

-- guest_id is not in B08's column grant on pitches, so the app roles cannot read it.

create or replace function private.ps11_withdraw_guest_pitches() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.pitches p set status = 'withdrawn', updated_at = now()
   where p.plan_id = old.plan_id and p.guest_id = old.id and p.status = 'active'
     and p.id is distinct from (select decided_pitch_id from public.plans where id = old.plan_id);
  if tg_op = 'DELETE' then
    return old;
  end if;
  -- The token is gone but the name stays: whoever claims it next does not inherit the pitches.
  update public.pitches set guest_id = null, updated_at = now()
   where plan_id = old.plan_id and guest_id = old.id;
  return new;
end $$;

-- Before the delete, while the pitches still name the guest.
create trigger plan_guests_withdraw_pitches before delete on public.plan_guests
  for each row execute function private.ps11_withdraw_guest_pitches();
create trigger plan_guests_unclaim_pitches after update of token_hash on public.plan_guests
  for each row when (old.token_hash is not null and new.token_hash is null)
  execute function private.ps11_withdraw_guest_pitches();

revoke execute on function private.ps11_withdraw_guest_pitches() from public, anon, authenticated, service_role;

-- With Tilly's picks off, the Huddle engine leaves a pitch with no user out of its scoring, so a
-- guest's place would stay on the list with nobody's hard limits checked. It comes off instead.
create or replace function private.ps11_tilly_picks_off() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.pitches set status = 'withdrawn', updated_at = now()
   where plan_id = new.id and guest_id is not null and status = 'active'
     and id is distinct from new.decided_pitch_id;
  return null;
end $$;
create trigger plans_withdraw_guest_pitches after update of settings on public.plans
  for each row when ((old.settings ->> 'tilly_picks') is distinct from 'false'
                     and (new.settings ->> 'tilly_picks') = 'false'
                     and new.status in ('gathering', 'voting'))
  execute function private.ps11_tilly_picks_off();
revoke execute on function private.ps11_tilly_picks_off() from public, anon, authenticated, service_role;

-- The member's view of pitches (B08), with the guest pitcher's first name as a new last column.
create or replace view public.plan_pitches with (security_barrier = true) as
  select p.id, p.plan_id, p.place_id, p.event_id, p.by_tilly, p.note, p.source, p.reason,
         p.hard_limit_flags, p.status, p.created_at,
         case when private.plan_setting(p.plan_id, 'show_pitched_by')
                   and not private.plan_setting(p.plan_id, 'anonymous_pitches')
              then p.pitched_by end as pitched_by,
         case when p.guest_id is not null
                   and private.plan_setting(p.plan_id, 'show_pitched_by')
                   and not private.plan_setting(p.plan_id, 'anonymous_pitches')
                   and (private.is_plan_host(p.plan_id)
                        or exists (select 1 from public.plan_members m
                                   where m.plan_id = p.plan_id and m.user_id = auth.uid()
                                     and m.join_approved and m.state = 'in'))
              then (select g.first_name from public.plan_guests g
                     where g.id = p.guest_id and g.plan_id = p.plan_id
                       and (g.kind = 'light' or g.they_know)) end as guest_first_name
  from public.pitches p
  where private.is_plan_member(p.plan_id);
