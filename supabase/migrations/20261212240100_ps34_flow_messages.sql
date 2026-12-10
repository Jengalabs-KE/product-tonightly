-- ps34 (plan/19 3b.3): the group flow's messages.
--   T34  reminders to people who have not answered (half-time and 1 hour before the cutoff), each once,
--        and the organiser's "Nudge N people" (each person at most once an hour);
--   T35  "Still coming? Yes / No / Late", about 2.5 hours before the table, once;
--   T37  the organiser's pinned note, told to the people Going and Maybe
--        (pushed for the first note on a plan only).
-- Written and read by the API with the service key. Nobody in the group sees who was reminded.

create table public.plan_reminders_sent (
  id        uuid primary key default gen_random_uuid(),
  plan_id   uuid not null references public.plans (id) on delete cascade,
  user_id   uuid not null references public.users (id) on delete cascade,
  slot      text not null check (slot in ('half_time', 'hour_before', 'manual', 'still_coming')),
  sent_at   timestamptz not null default now()
);
-- Timed reminders and "Still coming?" go once per person per plan; manual nudges are kept as a log.
create unique index plan_reminders_sent_once on public.plan_reminders_sent (plan_id, user_id, slot) where slot <> 'manual';
create index plan_reminders_sent_plan_idx on public.plan_reminders_sent (plan_id, user_id, sent_at desc);
alter table public.plan_reminders_sent enable row level security;
revoke all on public.plan_reminders_sent from anon, authenticated;

create table public.plan_still_coming (
  plan_id      uuid not null references public.plans (id) on delete cascade,
  user_id      uuid not null references public.users (id) on delete cascade,
  answer       text not null check (answer in ('yes', 'no', 'late')),
  answered_at  timestamptz not null default now(),
  primary key (plan_id, user_id),
  foreign key (plan_id, user_id) references public.plan_members (plan_id, user_id) on delete cascade
);
alter table public.plan_still_coming enable row level security;
revoke all on public.plan_still_coming from anon, authenticated;

alter table public.plans
  add column pinned_note     text check (char_length(pinned_note) between 1 and 280),
  add column pinned_note_at  timestamptz,
  add column pinned_note_pushed_at timestamptz;   -- set once the first note has been pushed
