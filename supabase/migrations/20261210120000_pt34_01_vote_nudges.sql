-- Vote reminders (plan/17 T34): one row per reminder round on a Plan.
--
-- An automatic round is the half-way reminder or the one an hour before the vote closes, for one
-- closing time. The unique index lets each go out once, also when its timer runs twice; a moved
-- deadline is a new closing time, so it gets its own rounds. A hand round is the organiser's or
-- co-organiser's "Nudge" tap; the API allows one every 2 hours per Plan, checked under the Plan
-- row lock.
--
-- The row holds counts only: never who was reminded, who tapped, or how anyone voted. The API
-- (service key) is the only reader and writer.
create table public.plan_vote_nudges (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.plans (id) on delete cascade,
  kind        text not null check (kind in ('half', 'hour_before', 'manual')),
  closes_at   timestamptz not null,
  members     integer not null default 0 check (members >= 0),
  guests      integer not null default 0 check (guests >= 0),
  created_at  timestamptz not null default now()
);
create unique index plan_vote_nudges_auto_once on public.plan_vote_nudges (plan_id, kind, closes_at) where kind <> 'manual';
create index plan_vote_nudges_plan_idx on public.plan_vote_nudges (plan_id, created_at desc);

alter table public.plan_vote_nudges enable row level security;
-- No grants and no policies: API only.
