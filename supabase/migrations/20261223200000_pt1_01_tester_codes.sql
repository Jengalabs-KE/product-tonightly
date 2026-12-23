-- pt1: a personal invite code for each tester, in place of the open test sign-in (DECISIONS 44).
-- One row per code. The code and the phone number are stored only as keyed hashes. A code opens the app
-- for one number until its end date. Cancelling it ends that tester's sessions (the API does both together).

create table public.tester_codes (
  id             uuid primary key default gen_random_uuid(),
  label          text not null check (char_length(btrim(label)) between 2 and 40),
  phone_hash     text not null,
  code_hash      text not null unique,
  ends_at        timestamptz not null,
  user_id        uuid references public.users (id) on delete cascade,   -- account deletion takes the code with it
  first_used_at  timestamptz,
  cancelled_at   timestamptz,
  created_by     uuid references public.users (id) on delete set null,  -- null: made with the server command
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (ends_at > created_at and ends_at <= created_at + interval '92 days')
);
create index tester_codes_phone_idx on public.tester_codes (phone_hash);
create index tester_codes_user_idx on public.tester_codes (user_id) where user_id is not null;
create index tester_codes_created_by_idx on public.tester_codes (created_by) where created_by is not null;
comment on table public.tester_codes is
  'Invite codes for the test group (pt1). Code and phone are hashed. Deleted 30 days after the code ends or is cancelled.';
comment on column public.tester_codes.label is 'How staff tell codes apart, such as "Group A, 2". Not a full name or a number.';

-- Which code a session came in with. With tester codes on, a session without one does not work.
alter table public.api_sessions add column tester_code_id uuid references public.tester_codes (id) on delete set null;
create index api_sessions_tester_idx on public.api_sessions (tester_code_id) where tester_code_id is not null;

-- API only, like the rest of sign-in.
alter table public.tester_codes enable row level security;
revoke all on public.tester_codes from anon, authenticated;
revoke truncate, trigger, references on public.tester_codes from service_role;
