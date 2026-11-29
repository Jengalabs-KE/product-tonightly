-- B08 schema v1, part 5: Crews, Plans, Pitches, votes and the Huddle (plan/02 section 5).
-- Writes here are API only (plan/01 6.2): the API applies the Huddle rules (deadlines, pitch
-- limits, quorum, lock) that row-level security cannot express.
-- Privacy by structure: private needs and raw votes sit in their own tables.

-- Crews: extend v0 -----------------------------------------------------------------------------
alter table public.crews drop constraint crews_created_by_fkey;
alter table public.crews alter column created_by drop not null;
alter table public.crews
  add constraint crews_created_by_fkey foreign key (created_by) references public.users (id) on delete set null,
  add column city_id     uuid references public.cities (id) on delete set null,
  add column repeat_rule text,                      -- V1
  add column updated_at  timestamptz not null default now(),
  add column deleted_at  timestamptz;

alter table public.crew_members
  add column fairness_credit real not null default 0 check (fairness_credit between 0 and 0.2),
  add column created_at timestamptz not null default now(),
  add column updated_at timestamptz not null default now();

drop policy if exists "crew visible to members" on public.crews;
drop policy if exists "create own crew" on public.crews;
drop policy if exists "members see members" on public.crew_members;
drop policy if exists "owners add members" on public.crew_members;
-- v0's helpers stay for compatibility but are no longer callable by the app roles.
revoke execute on function public.is_crew_member(uuid), public.is_crew_owner(uuid) from public, anon, authenticated;

create or replace function private.is_crew_member(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crew_members m where m.crew_id = c and m.user_id = auth.uid())
$$;
grant execute on function private.is_crew_member(uuid) to authenticated;

create policy crews_member_read on public.crews for select to authenticated
  using (deleted_at is null and private.is_crew_member(id));
create policy crew_members_member_read on public.crew_members for select to authenticated
  using (private.is_crew_member(crew_id));
grant select on public.crews, public.crew_members to authenticated;

-- Plans: extend v0 -----------------------------------------------------------------------------
alter table public.plans rename column created_by to organiser_id;
alter table public.plans drop constraint plans_created_by_fkey;
alter table public.plans alter column organiser_id drop not null;
alter table public.plans drop constraint if exists plans_status_check;
alter table public.plans drop column starts_at;
update public.plans set status = case status
  when 'deciding' then 'voting' when 'decided' then 'locked' when 'booked' then 'booked'
  when 'happening' then 'booked' when 'done' then 'happened' else 'cancelled' end;
alter table public.plans alter column status set default 'draft';
alter table public.plans alter column title drop not null;
alter table public.plans
  add constraint plans_organiser_fkey foreign key (organiser_id) references public.users (id) on delete set null,
  add constraint plans_status_check check (status in ('draft', 'gathering', 'voting', 'locked', 'booking',
    'booked', 'happened', 'cancelled', 'expired')),
  add column kind             text not null default 'plan' check (kind in ('plan', 'party')),
  add column occasion         text,
  add column city_id          uuid references public.cities (id) on delete set null,
  add column area_id          uuid references public.areas (id) on delete set null,
  add column plan_date        date,
  add column proposed_window  tstzrange,
  add column agreed_window    tstzrange,
  add column deadline         timestamptz,
  add column extended         boolean not null default false,
  -- anonymous_pitches, open_voting, show_pitched_by, tilly_picks, pitch_limit, anyone_with_link,
  -- approval_needed. Votes are anonymous unless open_voting is true.
  add column settings         jsonb not null default
    '{"anonymous_pitches":false,"open_voting":false,"show_pitched_by":true,"tilly_picks":true,"pitch_limit":3,"anyone_with_link":true,"approval_needed":false}'::jsonb,
  add column link_code        text unique check (link_code ~ '^[A-Za-z0-9_-]{6,16}$'),
  add column keycode          text,
  add column max_members      smallint not null default 40 check (max_members between 2 and 40),
  add column saved_as_memory  boolean not null default false;
create index plans_organiser_status_idx on public.plans (organiser_id, status);
create index plans_deadline_idx on public.plans (deadline) where status in ('gathering', 'voting');

drop policy if exists "plan visible to crew or owner" on public.plans;
drop policy if exists "create own plan" on public.plans;

create table public.plan_members (
  plan_id        uuid not null references public.plans (id) on delete cascade,
  user_id        uuid not null references public.users (id) on delete cascade,
  role           text not null default 'member' check (role in ('organiser', 'cohost', 'member')),
  state          text not null default 'invited' check (state in ('invited', 'in', 'maybe', 'out')),
  joined_via     text not null default 'app' check (joined_via in ('app', 'link', 'whatsapp', 'keycode')),
  join_approved  boolean not null default true,
  answered_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (plan_id, user_id)
);
create index plan_members_user_idx on public.plan_members (user_id);

-- The organiser is always a member.
create or replace function private.add_plan_organiser() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.organiser_id is not null then
    insert into public.plan_members (plan_id, user_id, role, state)
    values (new.id, new.organiser_id, 'organiser', 'in')
    on conflict (plan_id, user_id) do update set role = 'organiser';
  end if;
  return new;
end $$;
create trigger plans_add_organiser after insert on public.plans
  for each row execute function private.add_plan_organiser();

create or replace function private.is_plan_member(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plan_members m
                 where m.plan_id = p and m.user_id = auth.uid() and m.join_approved)
$$;

create or replace function private.is_plan_host(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plan_members m
                 where m.plan_id = p and m.user_id = auth.uid() and m.role in ('organiser', 'cohost'))
$$;

create or replace function private.is_plan_organiser(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plans where id = p and organiser_id = auth.uid())
$$;

create or replace function private.plan_setting(p uuid, setting text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (settings ->> setting)::boolean from public.plans where id = p), false)
$$;
grant execute on function private.is_plan_member(uuid), private.is_plan_host(uuid),
  private.is_plan_organiser(uuid), private.plan_setting(uuid, text) to authenticated;

create table public.plan_availability (
  plan_id     uuid not null,
  user_id     uuid not null,
  answer      text not null check (answer in ('works', 'other_time', 'cant')),
  ranges      tstzrange[] not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (plan_id, user_id),
  foreign key (plan_id, user_id) references public.plan_members (plan_id, user_id) on delete cascade,
  foreign key (user_id) references public.users (id) on delete cascade    -- for the personal data map
);

-- Sensitive (S). Owner only. Start points are rounded to about 500 m on write.
create table public.plan_private_needs (
  plan_id           uuid not null,
  user_id           uuid not null,
  budget_cap_minor  bigint check (budget_cap_minor >= 0),
  currency          char(3),
  not_tonight       text[] not null default '{}',
  start_area_id     uuid references public.areas (id) on delete set null,
  start_point       extensions.geography(Point, 4326),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  primary key (plan_id, user_id),
  foreign key (plan_id, user_id) references public.plan_members (plan_id, user_id) on delete cascade,
  foreign key (user_id) references public.users (id) on delete cascade    -- for the personal data map
);

create or replace function private.round_start_point() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.start_point is not null then
    -- 0.005 degrees is about 550 m at the equator.
    new.start_point := extensions.st_snaptogrid(new.start_point::extensions.geometry, 0.005)::extensions.geography;
  end if;
  return new;
end $$;
create trigger plan_private_needs_round before insert or update on public.plan_private_needs
  for each row execute function private.round_start_point();

-- Pitches: extend v0 ---------------------------------------------------------------------------
alter table public.pitches rename column by_concierge to by_tilly;
alter table public.pitches
  add column source            text not null default 'search'
                               check (source in ('search', 'feed', 'saved', 'right_now', 'link_paste', 'tilly')),
  add column reason            text,                                 -- Tilly picks only, from templates
  add column hard_limit_flags  jsonb not null default '{}'::jsonb,   -- no names, ever
  add column status            text not null default 'active' check (status in ('active', 'replaced', 'withdrawn')),
  add column updated_at        timestamptz not null default now();
alter table public.pitches add constraint pitches_one_target check (num_nonnulls(place_id, event_id) = 1);
alter table public.pitches drop constraint if exists pitches_check;
create unique index pitches_active_place_key on public.pitches (plan_id, place_id) where status = 'active' and place_id is not null;
create unique index pitches_active_event_key on public.pitches (plan_id, event_id) where status = 'active' and event_id is not null;
drop policy if exists "pitches follow plan" on public.pitches;

-- Votes: extend v0. Four levels: love (one per member per Plan), in, maybe, pass.
alter table public.votes drop constraint if exists votes_value_check;
update public.votes set value = case value when 'yes' then 'in' when 'no' then 'pass' else 'maybe' end;
alter table public.votes
  add constraint votes_value_check check (value in ('love', 'in', 'maybe', 'pass')),
  add column plan_id    uuid,
  add column via        text not null default 'list' check (via in ('list', 'swipe', 'whatsapp')),
  add column cast_at    timestamptz not null default now(),
  add column updated_at timestamptz not null default now();
update public.votes v set plan_id = p.plan_id from public.pitches p where p.id = v.pitch_id;
alter table public.votes alter column plan_id set not null;
-- Only members vote: the (plan, voter) pair must be a membership.
alter table public.votes add constraint votes_member_fk foreign key (plan_id, user_id)
  references public.plan_members (plan_id, user_id) on delete cascade;
create unique index votes_one_love_per_plan on public.votes (plan_id, user_id) where value = 'love';
create index votes_plan_idx on public.votes (plan_id);
drop policy if exists "votes follow pitch" on public.votes;
drop policy if exists "own vote" on public.votes;

-- A vote's plan is always its pitch's plan.
create or replace function private.vote_set_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select plan_id into new.plan_id from public.pitches where id = new.pitch_id;
  return new;
end $$;
create trigger votes_set_plan before insert or update of pitch_id, plan_id on public.votes
  for each row execute function private.vote_set_plan();

create table public.plan_results (
  id                uuid primary key default gen_random_uuid(),
  plan_id           uuid not null references public.plans (id) on delete cascade,
  winning_pitch_id  uuid references public.pitches (id) on delete set null,
  runner_up_ids     uuid[] not null default '{}',
  score_parts       jsonb not null default '{}'::jsonb,     -- from the engine
  reasons           jsonb not null default '[]'::jsonb,
  locked_how        text not null check (locked_how in ('all_voted', 'deadline', 'organiser', 'extension')),
  tie_break         text,
  engine_version    text not null,
  weights_version   text not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index plan_results_plan_idx on public.plan_results (plan_id);

create table public.plan_messages (
  id           uuid primary key default gen_random_uuid(),
  plan_id      uuid not null references public.plans (id) on delete cascade,
  author_id    uuid references public.users (id) on delete set null,
  author_kind  text not null default 'user' check (author_kind in ('user', 'tilly', 'system')),
  kind         text not null default 'text',
  body         text check (char_length(body) <= 2000),
  card_ref     jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index plan_messages_plan_idx on public.plan_messages (plan_id, created_at);

create table public.party_details (
  plan_id              uuid primary key references public.plans (id) on delete cascade,
  host_id              uuid references public.users (id) on delete set null,
  type                 text,
  visibility           text not null default 'private' check (visibility in ('private', 'link', 'public')),
  private_address_enc  bytea,             -- encrypted by the API; served only after an accepted RSVP
  plus_ones_allowed    smallint not null default 0 check (plus_ones_allowed between 0 and 5),
  max_guests           integer check (max_guests > 0),
  rsvp_deadline        timestamptz,
  questions            jsonb not null default '[]'::jsonb,
  adults_only          boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table public.party_rsvps (
  plan_id     uuid not null references public.party_details (plan_id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  answer      text not null check (answer in ('going', 'maybe', 'cant')),
  accepted    boolean not null default false,
  answers     jsonb not null default '{}'::jsonb,
  plus_ones   smallint not null default 0 check (plus_ones between 0 and 5),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (plan_id, user_id)
);

create or replace function private.has_accepted_rsvp(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.party_rsvps r where r.plan_id = p and r.user_id = auth.uid() and r.accepted)
$$;
grant execute on function private.has_accepted_rsvp(uuid) to authenticated;

-- Row-level security ---------------------------------------------------------------------------

alter table public.plan_members       enable row level security;
alter table public.plan_availability  enable row level security;
alter table public.plan_private_needs enable row level security;
alter table public.plan_results       enable row level security;
alter table public.plan_messages      enable row level security;
alter table public.party_details      enable row level security;
alter table public.party_rsvps        enable row level security;

create policy plans_member_read on public.plans for select to authenticated
  using (private.is_plan_member(id));
create policy plan_members_member_read on public.plan_members for select to authenticated
  using (user_id = auth.uid() or private.is_plan_member(plan_id));
create policy plan_availability_member_read on public.plan_availability for select to authenticated
  using (private.is_plan_member(plan_id));
-- Private needs: owner only. Not even the organiser.
create policy plan_private_needs_own_read on public.plan_private_needs for select to authenticated
  using (user_id = auth.uid());
-- Pitches: members. pitched_by is not granted; the plan_pitches view shows it when allowed.
create policy pitches_member_read on public.pitches for select to authenticated
  using (private.is_plan_member(plan_id));
-- Votes: your own vote; everyone's only when the Plan has open voting on.
create policy votes_read on public.votes for select to authenticated
  using (user_id = auth.uid()
         or (private.is_plan_member(plan_id) and private.plan_setting(plan_id, 'open_voting')));
create policy plan_results_member_read on public.plan_results for select to authenticated
  using (private.is_plan_member(plan_id));
create policy plan_messages_member_read on public.plan_messages for select to authenticated
  using (private.is_plan_member(plan_id));
-- Host, co-hosts and accepted guests (plan/01 6.2); public parties for everyone signed in.
create policy party_details_read on public.party_details for select to authenticated
  using (visibility = 'public' or private.is_plan_host(plan_id) or private.has_accepted_rsvp(plan_id));
create policy party_rsvps_read on public.party_rsvps for select to authenticated
  using (user_id = auth.uid() or private.is_plan_host(plan_id));

grant select on public.plans, public.plan_members, public.plan_availability, public.plan_private_needs,
  public.votes, public.plan_results, public.plan_messages, public.party_rsvps to authenticated;
grant select (id, plan_id, place_id, event_id, by_tilly, note, source, reason, hard_limit_flags, status,
  created_at, updated_at) on public.pitches to authenticated;
-- The address is never readable by the app roles, even encrypted.
grant select (plan_id, host_id, type, visibility, plus_ones_allowed, max_guests, rsvp_deadline, questions,
  adults_only, created_at, updated_at) on public.party_details to authenticated;

-- Views ----------------------------------------------------------------------------------------
-- Owned by the migration role, so each view filters on purpose instead of relying on the table's
-- policies (security_barrier keeps the filter ahead of anything a caller adds).

-- The only vote data members can read unless open voting is on.
create view public.plan_vote_totals with (security_barrier = true) as
  select p.plan_id, p.id as pitch_id,
         count(v.*) filter (where v.value = 'love')  as love,
         count(v.*) filter (where v.value = 'in')    as in_count,
         count(v.*) filter (where v.value = 'maybe') as maybe,
         count(v.*) filter (where v.value = 'pass')  as pass,
         count(v.*)                                  as total
  from public.pitches p
  left join public.votes v on v.pitch_id = p.id
  where p.status = 'active' and private.is_plan_member(p.plan_id)
  group by p.plan_id, p.id;
grant select on public.plan_vote_totals to authenticated;

-- Pitches with the pitcher shown only when "show who pitched" is on and pitches are not anonymous.
create view public.plan_pitches with (security_barrier = true) as
  select p.id, p.plan_id, p.place_id, p.event_id, p.by_tilly, p.note, p.source, p.reason,
         p.hard_limit_flags, p.status, p.created_at,
         case when private.plan_setting(p.plan_id, 'show_pitched_by')
                   and not private.plan_setting(p.plan_id, 'anonymous_pitches')
              then p.pitched_by end as pitched_by
  from public.pitches p
  where private.is_plan_member(p.plan_id);
grant select on public.plan_pitches to authenticated;

-- Public part of a profile. Members who have not hidden themselves are listed for everyone.
-- People who chose "hide from search", and web guests, are shown only to themselves and to people
-- they share a Plan or a Crew with. Blocked pairs never see each other.
create or replace function private.shares_group(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    exists (select 1 from public.plan_members a join public.plan_members b on b.plan_id = a.plan_id
            where a.user_id = auth.uid() and a.join_approved and b.user_id = other and b.join_approved)
    or exists (select 1 from public.crew_members a join public.crew_members b on b.crew_id = a.crew_id
               where a.user_id = auth.uid() and b.user_id = other))
$$;
grant execute on function private.shares_group(uuid) to anon, authenticated;

create view public.public_profiles with (security_barrier = true) as
  select u.id, u.handle, u.first_name, u.photo_path, u.city_id, u.kind,
         p.bio, p.favourite_cuisine, p.persona
  from public.users u
  left join public.user_profiles p on p.user_id = u.id
  where u.status = 'active' and u.deleted_at is null
    and (auth.uid() is null or not private.is_blocked_between(auth.uid(), u.id))
    and (u.id = auth.uid()
         or (u.kind = 'member' and not coalesce((p.privacy ->> 'hide_from_search')::boolean, false))
         or private.shares_group(u.id));
grant select on public.public_profiles to anon, authenticated;
