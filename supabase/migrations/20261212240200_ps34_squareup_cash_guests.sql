-- ps34 T40: Square up, "Paid in cash" and guests by link. Plansy never holds money: these rows only say who
-- has paid the collector back and how (M-Pesa to the collector's own number, or cash).

alter table public.square_up_shares
  add column paid_in text check (paid_in in ('mpesa', 'cash'));

-- A guest who came by the plan link has no account, so their part is kept here. The share outlives the guest
-- row: removing a guest, or resetting a leaked link, must not take money out of the bill. The first name is
-- copied so the collector still knows whose part it is.
create table public.square_up_guest_shares (
  id              uuid primary key default gen_random_uuid(),
  square_up_id    uuid not null references public.square_ups (id) on delete cascade,
  guest_id        uuid references public.plan_guests (id) on delete set null,   -- null: removed since the split
  first_name      text check (char_length(first_name) <= 40),                    -- null: the Plan is gone
  amount_minor    bigint not null check (amount_minor >= 0),
  state           text not null default 'owed' check (state in ('owed', 'marked_paid', 'confirmed', 'waived')),
  paid_in         text check (paid_in in ('mpesa', 'cash')),
  reminders_sent  smallint not null default 0 check (reminders_sent between 0 and 2),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (square_up_id, guest_id)
);
create index square_up_guest_shares_guest_idx on public.square_up_guest_shares (guest_id);

-- The copied name is kept no longer than the guest list it came from: when the Plan is deleted (retention,
-- account deletion) the Square up stays for its own retention period, without the name.
create function private.forget_guest_share_names() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.square_up_guest_shares set first_name = null, updated_at = now() where square_up_id = new.id;
  return null;
end $$;
revoke all on function private.forget_guest_share_names() from public, anon, authenticated;
create trigger square_ups_forget_guest_names after update of plan_id on public.square_ups
  for each row when (new.plan_id is null and old.plan_id is not null)
  execute function private.forget_guest_share_names();

-- Written and read by the API with the service key only (the guest page and the members' Square up).
alter table public.square_up_guest_shares enable row level security;
revoke all on public.square_up_guest_shares from anon, authenticated;
