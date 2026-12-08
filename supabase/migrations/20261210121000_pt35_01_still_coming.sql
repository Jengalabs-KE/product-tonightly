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
