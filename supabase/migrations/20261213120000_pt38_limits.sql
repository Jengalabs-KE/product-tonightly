-- pt38: food needs and allergies, max spend, and "can't travel to" areas as hard limits.
-- NOT applied anywhere shared. For schema review before the batched server gate.
--
-- Naming: the brief says 20261210...; the newest migration on main is 20261212800006, so this one
-- is dated 20261213 to sort after it.
--
-- Where each limit lives:
--  * A member's profile: user_sensitive (diet, allergies already there) gets max_spend_minor and
--    cant_travel_areas. Owner-only, and only with the sensitive_profile consent (as before).
--  * A member's limits for one plan: plan_private_needs gets diet, allergies, cant_travel_areas and
--    limits_set. limits_set says "these three lists are the person's answer for this plan", so a
--    cleared list stays cleared and the profile does not creep back in. Own-read RLS as before.
--  * A guest's limits: plan_guest_limits, one row per guest. No policy and no grant: only the API
--    reads it, after checking the guest's own token. Nobody else sees whose need it is.

-- 1. Profile -----------------------------------------------------------------------------------
alter table public.user_sensitive
  add column max_spend_minor   bigint check (max_spend_minor >= 0),
  add column cant_travel_areas uuid[] not null default '{}',
  add constraint user_sensitive_areas_short check (cardinality(cant_travel_areas) <= 20);

-- 2. One plan, a member ------------------------------------------------------------------------
alter table public.plan_private_needs
  add column diet              text[] not null default '{}',
  add column allergies         text[] not null default '{}',
  add column cant_travel_areas uuid[] not null default '{}',
  add column limits_set        boolean not null default false,
  add constraint plan_private_needs_limits_short check (
    cardinality(diet) <= 40 and char_length(array_to_string(diet, '', '')) <= 2000
    and cardinality(allergies) <= 40 and char_length(array_to_string(allergies, '', '')) <= 2000
    and cardinality(cant_travel_areas) <= 20);

-- 3. One plan, a guest -------------------------------------------------------------------------
create table public.plan_guest_limits (
  guest_id          uuid primary key,
  plan_id           uuid not null,
  diet              text[] not null default '{}',
  allergies         text[] not null default '{}',
  max_spend_minor   bigint check (max_spend_minor >= 0),
  currency          char(3),
  cant_travel_areas uuid[] not null default '{}',
  consented_at      timestamptz not null default now(),   -- the guest said yes to saving this
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  foreign key (plan_id, guest_id) references public.plan_guests (plan_id, id) on delete cascade,
  check (cardinality(diet) <= 40 and char_length(array_to_string(diet, '', '')) <= 2000
    and cardinality(allergies) <= 40 and char_length(array_to_string(allergies, '', '')) <= 2000
    and cardinality(cant_travel_areas) <= 20)
);
alter table public.plan_guest_limits enable row level security;
revoke all on public.plan_guest_limits from anon, authenticated;
comment on table public.plan_guest_limits is
  'A guest''s food needs, allergies, max spend and areas for one plan. Sensitive (Kenya DPA 2019). Service role only; the API checks the guest''s own token. Never shown to anyone else.';

-- A guest who gives up their link takes their limits with them.
create or replace function private.plan_guest_limits_unclaim() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.token_hash is not null and new.token_hash is null then
    delete from public.plan_guest_limits where guest_id = new.id;
  end if;
  return new;
end $$;
create trigger plan_guests_limits_unclaim after update of token_hash on public.plan_guests
  for each row execute function private.plan_guest_limits_unclaim();
