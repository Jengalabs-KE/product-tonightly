-- plg3k: "None of these work for me" (plan/12 row 57, plan/G3 1.5 and n6).
-- In Simple mode a friend, member or light guest, can send one short private note to the organiser
-- when none of the options work. This table holds it: one row per person per plan.
--
-- Who reads it: the person who wrote it, and the organiser of the plan. Nobody else. Not the
-- co-organiser (private.is_plan_host includes them, so it is not used here), not other members,
-- not other guests, not signed-out visitors.
-- Who writes it: the API's service path only (the same way plan_cants is written). No app role can
-- insert, update or delete. The note is never broadcast and is in no total, notification, plan
-- message or log.
-- It goes away with the plan, with the member's place in the plan, or with the guest.
create table public.plan_organiser_notes (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.plans (id) on delete cascade,
  user_id     uuid references public.users (id) on delete cascade,
  guest_id    uuid,
  body        text not null check (char_length(body) between 1 and 200 and btrim(body) <> ''),
  created_at  timestamptz not null default now(),
  foreign key (plan_id, user_id) references public.plan_members (plan_id, user_id) on delete cascade,
  foreign key (plan_id, guest_id) references public.plan_guests (plan_id, id) on delete cascade,
  check (num_nonnulls(user_id, guest_id) = 1)
);
create unique index plan_organiser_notes_one_per_member on public.plan_organiser_notes (plan_id, user_id) where user_id is not null;
create unique index plan_organiser_notes_one_per_guest on public.plan_organiser_notes (plan_id, guest_id) where guest_id is not null;

alter table public.plan_organiser_notes enable row level security;

-- The author, and the plan's organiser alone.
create policy plan_organiser_notes_read on public.plan_organiser_notes for select to authenticated
  using (user_id = auth.uid() or private.is_plan_organiser(plan_id));

grant select on public.plan_organiser_notes to authenticated;
