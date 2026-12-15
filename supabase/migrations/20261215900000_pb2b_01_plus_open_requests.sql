-- pb2b (plan 19 row B2): "Tell me when it opens" on the "Payment is not open yet" screen.
--   One row per account: the date they asked. Nothing is sent from it now (brief pb2b question 10:
--   telling them later needs the separate marketing consent). No payment state, price or tier is
--   stored here or anywhere (row B3). The row goes with the account and is in the data export
--   (private.user_columns finds the user_id column).
create table if not exists public.plus_open_requests (
  user_id   uuid primary key references public.users (id) on delete cascade,
  asked_at  timestamptz not null default now()
);
alter table public.plus_open_requests enable row level security;   -- no policy: the API's service key only
revoke all on public.plus_open_requests from anon, authenticated;
