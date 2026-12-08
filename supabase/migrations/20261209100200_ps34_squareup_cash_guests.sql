-- ps34 T40: Square up, "Paid in cash" and guests by link. Plansy never holds money: these rows only say who
-- has paid the collector back and how (M-Pesa to the collector's own number, or cash).

alter table public.square_up_shares
  add column paid_in text check (paid_in in ('mpesa', 'cash'));

-- A guest who came by the plan link has no account, so their part is kept here, keyed by the guest row.
create table public.square_up_guest_shares (
  square_up_id    uuid not null references public.square_ups (id) on delete cascade,
  guest_id        uuid not null references public.plan_guests (id) on delete cascade,
  amount_minor    bigint not null check (amount_minor >= 0),
  state           text not null default 'owed' check (state in ('owed', 'marked_paid', 'confirmed', 'waived')),
  paid_in         text check (paid_in in ('mpesa', 'cash')),
  reminders_sent  smallint not null default 0 check (reminders_sent between 0 and 2),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (square_up_id, guest_id)
);
create index square_up_guest_shares_guest_idx on public.square_up_guest_shares (guest_id);

-- Written and read by the API with the service key only (the guest page and the members' Square up).
alter table public.square_up_guest_shares enable row level security;
revoke all on public.square_up_guest_shares from anon, authenticated;
