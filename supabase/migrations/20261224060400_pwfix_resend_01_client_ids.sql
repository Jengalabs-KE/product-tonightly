-- pwfix-resend (pwalk3 M1, M2): a send whose answer was lost, sent again, is the same one.
--
-- The sender may give a new chat message or a new plan an id of its own. The API looks for it before
-- adding a line or a plan. The id counts only for the person who sent it (and, for a message, only in
-- that plan), so it can't reach anyone else's row. Older clients send none: the column stays null.
-- Safe to run again.
alter table public.plan_messages add column if not exists client_id uuid;
alter table public.plans add column if not exists client_id uuid;

create unique index if not exists plan_messages_client_idx
  on public.plan_messages (plan_id, author_id, client_id) where client_id is not null;
create unique index if not exists plans_client_idx
  on public.plans (organiser_id, client_id) where client_id is not null;

comment on column public.plan_messages.client_id is 'The sender''s own id for this message; a second send of it adds nothing.';
comment on column public.plans.client_id is 'The maker''s own id for this plan; a second send of it makes nothing.';
