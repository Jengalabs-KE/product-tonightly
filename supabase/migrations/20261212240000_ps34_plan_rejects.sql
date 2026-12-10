-- ps34 (plan/19 3b.3, F13): Simply decide's "Not this one". Someone who is in turns down the option on
-- top of a Simple-mode plan; the next best then comes up for the organiser. One row per person per
-- place. Written and read by the API with the service key only: the group never sees who turned what
-- down, so no policy lets a signed-in user read it.

create table public.plan_rejects (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.plans (id) on delete cascade,
  pitch_id    uuid not null references public.pitches (id) on delete cascade,
  user_id     uuid references public.users (id) on delete cascade,
  guest_id    uuid,
  created_at  timestamptz not null default now(),
  foreign key (plan_id, user_id) references public.plan_members (plan_id, user_id) on delete cascade,
  foreign key (plan_id, guest_id) references public.plan_guests (plan_id, id) on delete cascade,
  check (num_nonnulls(user_id, guest_id) = 1)
);
create unique index plan_rejects_one_per_member on public.plan_rejects (pitch_id, user_id) where user_id is not null;
create unique index plan_rejects_one_per_guest on public.plan_rejects (pitch_id, guest_id) where guest_id is not null;
create index plan_rejects_plan_idx on public.plan_rejects (plan_id);
-- The plan is always the pitch's plan.
create trigger plan_rejects_1_set_plan before insert or update of pitch_id, plan_id on public.plan_rejects
  for each row execute function private.vote_set_plan();

alter table public.plan_rejects enable row level security;
revoke all on public.plan_rejects from anon, authenticated;
