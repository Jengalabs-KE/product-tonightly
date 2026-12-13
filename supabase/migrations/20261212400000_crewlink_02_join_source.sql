-- Crew link, fix 1 (plg3c review round 1). This migration only adds. Nothing earlier changes.
--
-- 1. How a person joined a Crew: 'link' for a join by the invite link, null for everyone else
--    (everyone who joined before, owner adds by hand, Crew creation). A person who joined by link
--    does not become "someone you know" for the other members.
-- 2. A record of people the owner removed, so a removed person cannot walk back in with the same link.
--    The owner adding them back by hand clears it. Leaving yourself leaves no record. API only.

alter table public.crew_members add column joined_via text check (joined_via in ('link'));

create table public.crew_removals (
  crew_id     uuid not null references public.crews (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  removed_by  uuid references public.users (id) on delete set null,
  removed_at  timestamptz not null default now(),
  primary key (crew_id, user_id)
);

alter table public.crew_removals enable row level security;
revoke all on public.crew_removals from public, anon, authenticated;
grant select, insert, update, delete on public.crew_removals to service_role;
