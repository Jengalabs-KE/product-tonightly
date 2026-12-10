-- Crew invite link (plg3c, G3 "crew link"): the owner makes a link, turns it off, remakes it; a
-- signed-in person who opens it joins the Crew. This migration only adds. Nothing earlier changes.
--
-- One row per code ever made. A Crew has at most one live code (revoked_at is null). Turning a link
-- off sets revoked_at; the row stays, so the old code is never made again and never works again.
-- Writes are API only (the API checks owner, size cap and blocks first). The app roles read nothing,
-- because a code is a secret and only the owner is shown it, through the API.

create table public.crew_invite_links (
  id          uuid primary key default gen_random_uuid(),
  crew_id     uuid not null references public.crews (id) on delete cascade,
  -- Random, URL-safe, at least 10 characters (the API makes 10, about 58 bits).
  code        text not null unique check (code ~ '^[A-Za-z0-9_-]{10,32}$'),
  created_by  uuid references public.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  revoked_at  timestamptz,
  revoked_by  uuid references public.users (id) on delete set null
);

-- At most one live link per Crew.
create unique index crew_invite_links_one_live on public.crew_invite_links (crew_id) where revoked_at is null;

-- A code, its Crew and its start time never change; a turned-off link can never be turned on again.
create or replace function private.crew_invite_links_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id or new.crew_id is distinct from old.crew_id
     or new.code is distinct from old.code or new.created_at is distinct from old.created_at then
    raise exception 'A Crew link''s code and Crew cannot change.' using errcode = '23514';
  end if;
  if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception 'A turned-off Crew link cannot be turned on again.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger crew_invite_links_guard before update on public.crew_invite_links
  for each row execute function private.crew_invite_links_guard();

-- Row rules: on, and no policy for the app roles, so signed-in and signed-out callers see nothing.
-- The service key (the API) has the table rights and bypasses the rules.
alter table public.crew_invite_links enable row level security;
revoke all on public.crew_invite_links from public, anon, authenticated;
grant select, insert, update on public.crew_invite_links to service_role;
