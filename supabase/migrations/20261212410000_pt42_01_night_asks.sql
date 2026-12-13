-- pt42 (T42, getting home safe): the last "Home safe?" ask to the crew, one row per Plan.
--   The API writes it only when the last ask is at least 30 minutes old (HOME_SAFE_ASK_EVERY_MIN in
--   packages/contracts), so a Plan gets at most one ask per 30 minutes, even with two taps at once.
--   Words and times only: who asked and when. Never a place or a location. The row goes with the Plan.
create table if not exists public.plan_night_asks (
  plan_id   uuid primary key references public.plans (id) on delete cascade,
  asked_by  uuid references public.users (id) on delete set null,
  asked_at  timestamptz not null default now()
);
alter table public.plan_night_asks enable row level security;   -- no policy: the API's service key only
revoke all on public.plan_night_asks from anon, authenticated;
