-- pwfix7: "It hasn't arrived" puts a share back to "owed". Keep that it happened, and how the payer said they had
-- paid, so the payer is told why and is not simply asked to pay again. Cleared on any other change of the share.
alter table public.square_up_shares add column if not exists not_arrived text check (not_arrived in ('mpesa', 'cash'));
alter table public.square_up_guest_shares add column if not exists not_arrived text check (not_arrived in ('mpesa', 'cash'));
comment on column public.square_up_shares.not_arrived is 'How the payer said they paid, when the collector answered that it has not arrived.';
comment on column public.square_up_guest_shares.not_arrived is 'How the guest said they paid, when the collector answered that it has not arrived.';
