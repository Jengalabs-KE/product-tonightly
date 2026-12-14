-- pt35b (T35, DECISIONS #49): a guest answers "Still coming? Yes / No / Late" from their plan link.
--
-- Members' answers stay in `plan_still_coming` (ps34). A guest has no user id, so their answer has
-- its own table, one row per guest per plan, gone with the guest row. Written and read by the API
-- with the service key only: row security on, no policy, nothing granted to the app roles.

create table public.plan_guest_still_coming (
  plan_id      uuid not null,
  guest_id     uuid not null,
  answer       text not null check (answer in ('yes', 'no', 'late')),
  answered_at  timestamptz not null default now(),
  primary key (plan_id, guest_id),
  foreign key (plan_id, guest_id) references public.plan_guests (plan_id, id) on delete cascade
);
alter table public.plan_guest_still_coming enable row level security;
revoke all on public.plan_guest_still_coming from public, anon, authenticated;

comment on table public.plan_guest_still_coming is
  'T35: a guest''s answer to "Still coming?" (yes, no, late). API only (service key).';
