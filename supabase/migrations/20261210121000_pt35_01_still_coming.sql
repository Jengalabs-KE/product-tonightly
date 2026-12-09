-- pt35 (plan/17 T35): Going, Maybe or Can't go for guests too, and the "Still coming?" check.
--
-- Going, Maybe and Can't go are the states `in`, `maybe` and `out`: no second field. Members had
-- `maybe` already; guests get it here. Head counts keep counting `in` only, so a Maybe is never
-- counted as going.
--
-- The check is asked about 3 hours before the table time of a decided plan (timer kind
-- `still_on_check`, already in job_timers_kind_check since g2_02; no new kind). The answer is
-- yes, no or late. "No" sets the person `out`; "yes" and "late" set them `in`. The answer is kept
-- so "late" can be shown to the organiser and co-organiser, and so the check is compatible with
-- K14 later (a "yes" counts as "Still on"). Nothing here changes a booking.

-- 1. Guests can say Maybe ------------------------------------------------------------------------
alter table public.plan_guests drop constraint plan_guests_state_check;
alter table public.plan_guests add constraint plan_guests_state_check
  check (state in ('invited', 'in', 'maybe', 'out'));

-- 2. The answer to "Still coming?" -----------------------------------------------------------------
-- Null until the person answers the check. Cleared when the check is asked again for a new table
-- time, so an old "late" is not shown against a new time.
alter table public.plan_members
  add column still_coming     text check (still_coming in ('yes', 'no', 'late')),
  add column still_coming_at  timestamptz,
  add constraint plan_members_still_coming_at check ((still_coming is null) = (still_coming_at is null));

alter table public.plan_guests
  add column still_coming     text check (still_coming in ('yes', 'no', 'late')),
  add column still_coming_at  timestamptz,
  add constraint plan_guests_still_coming_at check ((still_coming is null) = (still_coming_at is null));

-- 3. When the check was asked, and for which table time ----------------------------------------------
-- `still_coming_for` is the table time the check was asked for. A timer that fires again for the
-- same table time sends nothing; a moved time asks again.
alter table public.plans
  add column still_coming_asked_at  timestamptz,
  add column still_coming_for       timestamptz,
  add constraint plans_still_coming_pair check ((still_coming_asked_at is null) = (still_coming_for is null));

comment on column public.plan_members.still_coming is
  'T35: the answer to "Still coming?" (yes, no, late). No sets state out; yes and late set state in.';
comment on column public.plan_guests.still_coming is
  'T35: the answer to "Still coming?" (yes, no, late). No sets state out; yes and late set state in.';
comment on column public.plans.still_coming_for is
  'T35: the table time the "Still coming?" check was last asked for. Null: not asked.';

-- 4. Who was Going when a booking's size was set (the resize offer) ---------------------------------------
-- The organiser's "resize the booking?" offer counts from the booked size. For each booking this table
-- keeps who was Going (approved and `in`) when its size was set: at the booking, and at each
-- party-size change (the rows are taken again). Then, at any time:
--   drops = people in this table with no live approved Going row now (left Going, or were deleted:
--           "Leave plan", the organiser removing someone, a link reset, "Leave the first plan?");
--   joins = people Going now who are not in this table (they joined after the size was set).
-- Someone who was Going, left and came back is neither. Someone who joined after and left is neither.
-- It never compares the booked size with the app's list alone: friends without the app and a head
-- count set by hand are fine. Private: row-level security on, no policy, no grant; only the API's
-- service key reads it. `user_id` is set to null when an account is deleted, so the id does not stay;
-- the row stays, as one person who was Going and is not now. `guest_id` has no foreign key on purpose:
-- a deleted guest must still count as a drop.
create table public.booking_going (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  user_id    uuid references public.users (id) on delete set null,
  guest_id   uuid,
  check (user_id is null or guest_id is null)
);
create unique index booking_going_user on public.booking_going (booking_id, user_id) where user_id is not null;
create unique index booking_going_guest on public.booking_going (booking_id, guest_id) where guest_id is not null;
alter table public.booking_going enable row level security;
revoke all on public.booking_going from anon, authenticated;
comment on table public.booking_going is
  'T35: who was Going when the booking size was set. Private (no policy, no grant). Read by the API for the resize offer.';

create or replace function private.snapshot_booking_going(b uuid, p uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.booking_going where booking_id = b;
  if p is null then return; end if;
  insert into public.booking_going (booking_id, user_id)
    select b, user_id from public.plan_members where plan_id = p and join_approved and state = 'in';
  insert into public.booking_going (booking_id, guest_id)
    select b, id from public.plan_guests where plan_id = p and join_approved and state = 'in';
end $$;
revoke all on function private.snapshot_booking_going(uuid, uuid) from public, anon, authenticated;

create or replace function private.note_booking_size() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.party_size is distinct from old.party_size then
    perform private.snapshot_booking_going(new.id, new.plan_id);
  end if;
  return null;
end $$;
revoke all on function private.note_booking_size() from public, anon, authenticated;
create trigger bookings_note_size after insert or update of party_size on public.bookings
  for each row execute function private.note_booking_size();

-- Bookings that already exist: the people Going now.
select private.snapshot_booking_going(id, plan_id) from public.bookings where plan_id is not null;
