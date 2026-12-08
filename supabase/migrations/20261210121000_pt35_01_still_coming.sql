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

-- 4. When someone left Going, and when a booking's size was set (the resize offer) ----------------------
-- The organiser's "resize the booking?" offer counts people who dropped out AFTER the booking's size
-- was last set (booking made, or its latest party-size change). It never compares the booked size
-- with the people in the app: friends without the app, or a head count set by hand, are fine.
--
-- `plan_in_exits` holds one row per person who is out of Going now: `person_id` is the member's
-- user id or the guest's id. A trigger writes it on every path (routes, the check, the organiser
-- taking a name off), and removes it when the person is Going again. It is private: row-level
-- security is on, with no policy and no grant, so no member can read when anyone changed their
-- answer. Only the API's service key reads it.
create table public.plan_in_exits (
  plan_id    uuid not null references public.plans (id) on delete cascade,
  person_id  uuid not null,
  kind       text not null check (kind in ('member', 'guest')),
  left_at    timestamptz not null default now(),
  primary key (plan_id, person_id)
);
alter table public.plan_in_exits enable row level security;
revoke all on public.plan_in_exits from anon, authenticated;
comment on table public.plan_in_exits is
  'T35: people who left Going and are not Going now, with when. Private (no policy, no grant). Read by the API for the resize offer.';

create or replace function private.note_in_exit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  if tg_table_name = 'plan_members' then pid := new.user_id; else pid := new.id; end if;
  if new.state = 'in' then
    delete from public.plan_in_exits where plan_id = new.plan_id and person_id = pid;
  elsif tg_op = 'UPDATE' and old.state = 'in' then
    insert into public.plan_in_exits (plan_id, person_id, kind, left_at)
    values (new.plan_id, pid, case when tg_table_name = 'plan_members' then 'member' else 'guest' end, now())
    on conflict (plan_id, person_id) do update set left_at = excluded.left_at;
  end if;
  return new;
end $$;
revoke all on function private.note_in_exit() from public, anon, authenticated;

create trigger plan_members_note_in_exit after insert or update of state on public.plan_members
  for each row execute function private.note_in_exit();
create trigger plan_guests_note_in_exit after insert or update of state on public.plan_guests
  for each row execute function private.note_in_exit();

-- The booking's size was set at this time: when it was made, and at each party-size change.
alter table public.bookings add column party_size_set_at timestamptz not null default now();
create or replace function private.note_party_size() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.party_size is distinct from old.party_size then new.party_size_set_at := now(); end if;
  return new;
end $$;
create trigger bookings_note_party_size before update of party_size on public.bookings
  for each row execute function private.note_party_size();
comment on column public.bookings.party_size_set_at is
  'T35: when party_size was last set (made, or its latest change). The resize offer counts drop-outs after it.';
