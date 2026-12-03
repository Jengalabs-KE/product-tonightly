-- G2, part 1: the group loop of the G0 spec (plan/12 sections 1 and 6; plan/02 section 5, G0 update).
-- Simple mode and the open vote on one Plan, shapes, light and named guests, In / Maybe / Pass
-- votes with their kind, Can't, time slots, re-pick asks, the change log, the lock reasons and the
-- guest's plan card. Writes stay API only (plan/01 6.2); the rules a database can hold are here.
--
-- Two choices that differ from the letter of plan/02, both so the B09 API keeps working until G3
-- rewrites it:
--  * Guests are rows of their own (plan_guests, as plan/12 section 6 names it), not plan_members
--    rows: plan_members is keyed by (plan, user) and four tables point at that key.
--  * votes stays unique per (pitch, person). The B09 upsert names (pitch_id, user_id). The kind
--    (pick, vote, repick) says how the vote was cast; G3 may widen the key to the kind when it
--    rewrites the upsert. 'love' stays accepted only on a member's open vote (decision 17 keeps it
--    in the type; B09 still writes it); picks, re-pick votes and guest votes are In, Maybe or Pass.

-- 1. Plans --------------------------------------------------------------------------------------
alter table public.plans
  add column mode                 text not null default 'simple' check (mode in ('simple', 'open')),
  add column shape                text not null default 'pick_place'
                                  check (shape in ('pick_place', 'pick_time', 'pick_both', 'rsvp')),
  add column co_organiser_id      uuid references public.users (id) on delete set null,
  add column parent_plan_id       uuid references public.plans (id) on delete set null,   -- a fork (T14)
  add column repeat_of_plan_id    uuid references public.plans (id) on delete set null,   -- T15
  add column rsvp_by              timestamptz,                                            -- K4, shape D only
  add column head_count           smallint check (head_count between 1 and 40),           -- null: everyone in
  add column shared_budget_minor  bigint check (shared_budget_minor >= 0),
  add column lock_reason          text check (lock_reason in ('early_agree', 'deadline', 'default_pick',
                                    'organiser_pick', 'concierge_pick', 'outside', 'repick_swap', 'repick_vote')),
  add column repick_close_at      timestamptz,                                            -- K16
  add column repick_asks_on       boolean not null default true,
  add column then_note            text check (char_length(then_note) <= 200),             -- the "then:" line
  add column link_reset_at        timestamptz,
  -- Shapes B and C exist only under "More options" (the open vote).
  add constraint plans_shape_needs_open check (shape in ('pick_place', 'rsvp') or mode = 'open'),
  -- Shape D has no cutoff; RSVP by belongs to shape D only.
  add constraint plans_rsvp_no_deadline check (shape <> 'rsvp' or deadline is null),
  add constraint plans_rsvp_by_shape check (rsvp_by is null or shape = 'rsvp'),
  add constraint plans_co_not_organiser check (co_organiser_id is null or co_organiser_id is distinct from organiser_id),
  add constraint plans_not_own_parent check (parent_plan_id is distinct from id and repeat_of_plan_id is distinct from id);
create index plans_parent_idx on public.plans (parent_plan_id) where parent_plan_id is not null;
create index plans_co_organiser_idx on public.plans (co_organiser_id) where co_organiser_id is not null;

-- Settings: B08's fixed shape plus "Suggest another" (Simple mode, off unless the organiser turns it on).
alter table public.plans drop constraint plans_settings_shape;
alter table public.plans add constraint plans_settings_shape check (
  case when jsonb_typeof(settings) <> 'object' then false else
    coalesce(jsonb_typeof(settings -> 'anonymous_pitches'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'open_voting'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'show_pitched_by'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'tilly_picks'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'anyone_with_link'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'approval_needed'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'suggest_another'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'pitch_limit'), 'number') = 'number'
  end);

-- 2. Crews: the stable crew link and the usual day (K23) ------------------------------------------
alter table public.crews
  add column usual_day      smallint check (usual_day between 1 and 7),     -- ISO day, Monday = 1
  add column link_code      text unique check (link_code ~ '^[A-Za-z0-9_-]{6,16}$'),
  add column link_reset_at  timestamptz;

-- 3. Members: co-organiser, new ways in, reachable -----------------------------------------------
alter table public.plan_members drop constraint plan_members_role_check;
alter table public.plan_members drop constraint plan_members_joined_via_check;
alter table public.plan_members
  -- 'cohost' stays for parties (B31).
  add constraint plan_members_role_check check (role in ('organiser', 'co_organiser', 'cohost', 'member')),
  add constraint plan_members_joined_via_check check (joined_via in ('app', 'link', 'whatsapp', 'keycode',
    'crew_link', 'added_by_organiser', 'name_chip')),
  add column reachable boolean not null default false;   -- push, or WhatsApp after "Get updates"
create unique index plan_members_one_co_organiser on public.plan_members (plan_id) where role = 'co_organiser';

-- The organiser and the co-organiser act as hosts in policies.
create or replace function private.is_plan_host(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plan_members m
                 where m.plan_id = p and m.user_id = auth.uid() and m.role in ('organiser', 'co_organiser', 'cohost'))
$$;

-- plans.co_organiser_id and the member's role move together. The helper must already be a member.
create or replace function private.g2_sync_co_organiser() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.co_organiser_id is not null then
    update public.plan_members set role = 'member', updated_at = now()
     where plan_id = new.id and user_id = old.co_organiser_id and role = 'co_organiser';
  end if;
  if new.co_organiser_id is not null then
    update public.plan_members set role = 'co_organiser', updated_at = now()
     where plan_id = new.id and user_id = new.co_organiser_id and role in ('member', 'co_organiser') and join_approved;
    if not found then
      raise exception 'a co-organiser must be an approved member of the plan' using errcode = 'foreign_key_violation';
    end if;
  end if;
  return null;
end $$;
create trigger plans_sync_co_organiser after insert or update of co_organiser_id on public.plans
  for each row execute function private.g2_sync_co_organiser();

-- 4. Guests (GD-3) ------------------------------------------------------------------------------
-- A light guest: a first name and a browser token (only its SHA-256 is stored). A named guest: a
-- name the organiser typed; it counts for the head count and is shown to others as "+1 guest" until
-- the organiser ticks "they know". A name chip claim gives a named guest a token. Tokens die with
-- the plan. The organiser can remove a guest; their votes, Can't and answers go with them.
create table public.plan_guests (
  id             uuid primary key default gen_random_uuid(),
  plan_id        uuid not null references public.plans (id) on delete cascade,
  kind           text not null check (kind in ('light', 'named')),
  first_name     text not null check (char_length(btrim(first_name)) between 1 and 40),
  token_hash     text unique check (token_hash ~ '^[0-9a-f]{64}$'),
  they_know      boolean not null default false,
  state          text not null default 'invited' check (state in ('invited', 'in', 'out')),
  joined_via     text not null default 'link' check (joined_via in ('link', 'crew_link', 'whatsapp',
                   'added_by_organiser', 'name_chip')),
  reachable      boolean not null default false,       -- took "Get updates on WhatsApp"
  join_approved  boolean not null default true,
  added_by       uuid references public.users (id) on delete set null,
  answered_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (plan_id, id),
  check (kind = 'named' or token_hash is not null),            -- a light guest always has a token
  check (kind = 'light' or token_hash is null or they_know),   -- a chip only shows when "they know"
  check (kind = 'named' or not they_know)
);
create index plan_guests_plan_idx on public.plan_guests (plan_id);

-- The hash the API stores and looks up. The token itself is never stored.
create or replace function private.guest_token_hash(token text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(convert_to(token, 'UTF8'), 'sha256'), 'hex')
$$;

-- 5. Only the organiser approves ----------------------------------------------------------------
-- A join waiting for approval ("approval needed") is approved by the organiser alone: the API names
-- them with tonightly.actor. A co-organiser cannot (plan/12 1.2: they cannot add or remove people).
create or replace function private.g2_organiser_approves_join() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.join_approved and not old.join_approved
     and private.actor() is distinct from (select organiser_id from public.plans where id = new.plan_id) then
    raise exception 'only the organiser approves a join' using errcode = 'insufficient_privilege';
  end if;
  return new;
end $$;
create trigger plan_members_organiser_approves before update of join_approved on public.plan_members
  for each row execute function private.g2_organiser_approves_join();
create trigger plan_guests_organiser_approves before update of join_approved on public.plan_guests
  for each row execute function private.g2_organiser_approves_join();

-- 6. Votes: kind, guests, values -----------------------------------------------------------------
alter table public.votes drop constraint votes_pkey;
alter table public.votes alter column user_id drop not null;
alter table public.votes drop constraint votes_via_check;
alter table public.votes
  add constraint votes_pitch_user_key unique (pitch_id, user_id),
  add column guest_id uuid,
  add column kind     text not null default 'vote' check (kind in ('pick', 'vote', 'repick')),
  add constraint votes_via_check check (via in ('list', 'swipe', 'whatsapp', 'guest_page')),
  add constraint votes_guest_fk foreign key (plan_id, guest_id)
    references public.plan_guests (plan_id, id) on delete cascade,
  add constraint votes_one_voter check (num_nonnulls(user_id, guest_id) = 1),
  -- In, Maybe or Pass. Love only on a member's open vote (kept in the type, never offered).
  add constraint votes_in_maybe_pass check (value in ('in', 'maybe', 'pass')
    or (value = 'love' and kind = 'vote' and user_id is not null)),
  -- Simple mode stores a pick as an In of kind pick.
  add constraint votes_pick_is_in check (kind <> 'pick' or value = 'in');
create unique index votes_pitch_guest_key on public.votes (pitch_id, guest_id) where guest_id is not null;
create unique index votes_one_pick_per_member on public.votes (plan_id, user_id) where kind = 'pick' and user_id is not null;
create unique index votes_one_pick_per_guest on public.votes (plan_id, guest_id) where kind = 'pick' and guest_id is not null;
create index votes_guest_idx on public.votes (guest_id) where guest_id is not null;

-- The live totals on Realtime (B09) count guests among the voters too.
create or replace function private.plan_totals_payload(p uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'planId', p,
    'pitches', coalesce(jsonb_agg(jsonb_build_object(
        'pitchId', t.pitch_id, 'love', t.love, 'in', t.in_count, 'maybe', t.maybe, 'pass', t.pass,
        'total', t.total) order by t.created_at, t.pitch_id), '[]'::jsonb),
    'voters', (select count(distinct coalesce(v.user_id, v.guest_id)) from public.votes v
                 join public.pitches pp on pp.id = v.pitch_id
                where v.plan_id = p and pp.status = 'active'))
  from (
    select pi.id as pitch_id, pi.created_at,
           count(v.value) filter (where v.value = 'love')  as love,
           count(v.value) filter (where v.value = 'in')    as in_count,
           count(v.value) filter (where v.value = 'maybe') as maybe,
           count(v.value) filter (where v.value = 'pass')  as pass,
           count(v.value)                                  as total
    from public.pitches pi
    left join public.votes v on v.pitch_id = pi.id
    where pi.plan_id = p and pi.status = 'active'
    group by pi.id, pi.created_at
  ) t
$$;

-- 7. Can't (1.5) --------------------------------------------------------------------------------
-- One per person per plan, with a private reason only its author reads. A member's removes the
-- place; a guest's does not. The organiser sees counts (plan_cant_counts), never who or why, and
-- may keep or remove: that decision is the organiser's alone.
create table public.plan_cants (
  id             uuid primary key default gen_random_uuid(),
  plan_id        uuid not null references public.plans (id) on delete cascade,
  pitch_id       uuid not null references public.pitches (id) on delete cascade,
  user_id        uuid references public.users (id) on delete cascade,
  guest_id       uuid,
  source         text not null check (source in ('member', 'guest')),
  reason         text check (char_length(reason) <= 200),
  override       text check (override in ('keep', 'remove')),
  overridden_by  uuid references public.users (id) on delete set null,
  overridden_at  timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  foreign key (plan_id, user_id) references public.plan_members (plan_id, user_id) on delete cascade,
  foreign key (plan_id, guest_id) references public.plan_guests (plan_id, id) on delete cascade,
  check (num_nonnulls(user_id, guest_id) = 1),
  check ((source = 'member') = (user_id is not null)),
  check ((override is null) = (overridden_by is null))
);
create unique index plan_cants_one_per_member on public.plan_cants (plan_id, user_id) where user_id is not null;
create unique index plan_cants_one_per_guest on public.plan_cants (plan_id, guest_id) where guest_id is not null;
create index plan_cants_pitch_idx on public.plan_cants (pitch_id);
-- The plan is always the pitch's plan (B08's helper reads pitch_id and sets plan_id).
-- Triggers fire by name: the plan is set (1) before the guard reads it (2).
create trigger plan_cants_1_set_plan before insert or update of pitch_id, plan_id on public.plan_cants
  for each row execute function private.vote_set_plan();

create or replace function private.g2_cant_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
  shp text;
begin
  select organiser_id, shape into org, shp from public.plans where id = new.plan_id;
  if tg_op = 'INSERT' and shp = 'rsvp' then
    raise exception 'an RSVP plan has no Can''t' using errcode = 'check_violation';
  end if;
  if new.override is distinct from (case when tg_op = 'UPDATE' then old.override end) then
    if private.actor() is distinct from org or new.override is not null and new.overridden_by is distinct from org then
      raise exception 'only the organiser keeps or removes a place after a Can''t' using errcode = 'insufficient_privilege';
    end if;
    new.overridden_at := case when new.override is null then null else now() end;
  end if;
  return new;
end $$;
create trigger plan_cants_2_guard before insert or update on public.plan_cants
  for each row execute function private.g2_cant_guard();

-- 8. Time slots (shapes B and C) ----------------------------------------------------------------
create table public.plan_slots (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.plans (id) on delete cascade,
  position    smallint not null check (position between 1 and 3),   -- at most 3 per plan
  starts_at   timestamptz not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (plan_id, position),
  unique (plan_id, starts_at),
  unique (plan_id, id)
);

create or replace function private.g2_slot_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select shape from public.plans where id = new.plan_id) not in ('pick_time', 'pick_both') then
    raise exception 'time slots belong to the "when?" shapes only' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger plan_slots_guard before insert or update of plan_id on public.plan_slots
  for each row execute function private.g2_slot_guard();

create table public.plan_slot_answers (
  slot_id     uuid not null,
  plan_id     uuid not null,
  user_id     uuid references public.users (id) on delete cascade,
  guest_id    uuid,
  works       boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (plan_id, slot_id) references public.plan_slots (plan_id, id) on delete cascade,
  foreign key (plan_id, user_id) references public.plan_members (plan_id, user_id) on delete cascade,
  foreign key (plan_id, guest_id) references public.plan_guests (plan_id, id) on delete cascade,
  check (num_nonnulls(user_id, guest_id) = 1)
);
create unique index plan_slot_answers_member_key on public.plan_slot_answers (slot_id, user_id) where user_id is not null;
create unique index plan_slot_answers_guest_key on public.plan_slot_answers (slot_id, guest_id) where guest_id is not null;

-- 9. Re-pick asks (1.8) -------------------------------------------------------------------------
-- One per person per plan; two per plan (a late joiner's limit ask is free); never the organiser;
-- not on shape D; not after K16; not when the organiser turned asks off.
create table public.plan_repick_asks (
  id                  uuid primary key default gen_random_uuid(),
  plan_id             uuid not null references public.plans (id) on delete cascade,
  user_id             uuid references public.users (id) on delete cascade,
  guest_id            uuid,
  reason_chip         text not null check (reason_chip ~ '^[a-z_]{2,40}$'),
  preferred_place_id  uuid references public.places (id) on delete set null,
  status              text not null default 'open' check (status in ('open', 'kept', 'swapped', 'repicked', 'other', 'lapsed')),
  free                boolean not null default false,
  closed_at           timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  foreign key (plan_id, user_id) references public.plan_members (plan_id, user_id) on delete cascade,
  foreign key (plan_id, guest_id) references public.plan_guests (plan_id, id) on delete cascade,
  check (num_nonnulls(user_id, guest_id) = 1),
  check ((status = 'open') = (closed_at is null))
);
create unique index plan_repick_asks_one_per_member on public.plan_repick_asks (plan_id, user_id) where user_id is not null;
create unique index plan_repick_asks_one_per_guest on public.plan_repick_asks (plan_id, guest_id) where guest_id is not null;
create index plan_repick_asks_plan_idx on public.plan_repick_asks (plan_id);

create or replace function private.g2_repick_ask_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.plans;
begin
  -- The plan row is locked so two asks at once cannot both be the second.
  select * into p from public.plans where id = new.plan_id for update;
  if p.shape = 'rsvp' then
    raise exception 'an RSVP plan takes no re-pick asks' using errcode = 'check_violation';
  end if;
  if new.user_id is not distinct from p.organiser_id then
    raise exception 'the organiser does not ask for a re-pick' using errcode = 'check_violation';
  end if;
  if not p.repick_asks_on then
    raise exception 'the organiser turned re-pick asks off' using errcode = 'check_violation';
  end if;
  if p.repick_close_at is not null and now() > p.repick_close_at then
    raise exception 're-pick asks closed at %', p.repick_close_at using errcode = 'check_violation';
  end if;
  if not new.free and (select count(*) from public.plan_repick_asks a where a.plan_id = new.plan_id and not a.free) >= 2 then
    raise exception 'a plan takes two re-pick asks' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger plan_repick_asks_guard before insert on public.plan_repick_asks
  for each row execute function private.g2_repick_ask_guard();

-- 10. What changed (the latest shows on the card) -------------------------------------------------
create table public.plan_changes (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.plans (id) on delete cascade,
  what        text not null check (what in ('place', 'time', 'date', 'head_count', 'lock', 'booking', 'co_organiser',
                'mode', 'cancel')),
  by_user     uuid references public.users (id) on delete set null,
  by_kind     text not null default 'user' check (by_kind in ('user', 'guest', 'tilly', 'system')),
  summary     text check (char_length(summary) <= 200),     -- the line on the card
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index plan_changes_plan_idx on public.plan_changes (plan_id, created_at);

-- 11. Results: lock reasons, the why line, counts ------------------------------------------------
alter table public.plan_results drop constraint plan_results_locked_how_check;
alter table public.plan_results
  add constraint plan_results_locked_how_check check (locked_how in ('all_voted', 'deadline', 'organiser', 'extension',
    'early_agree', 'default_pick', 'organiser_pick', 'concierge_pick', 'outside', 'repick_swap', 'repick_vote')),
  add column lock_reason text check (lock_reason in ('early_agree', 'deadline', 'default_pick',
    'organiser_pick', 'concierge_pick', 'outside', 'repick_swap', 'repick_vote')),
  add column why    jsonb not null default '{}'::jsonb,    -- the winner-rule step used and the line shown
  add column counts jsonb not null default '{}'::jsonb;    -- counts per value per pitch, never names

-- The new member-readable columns follow B08's rule: no per-member data, no member IDs.
create or replace function private.no_member_data() returns trigger
language plpgsql set search_path = '' as $$
declare
  docs jsonb;
begin
  if tg_table_name = 'plan_results' then
    docs := jsonb_build_array(new.score_parts, new.reasons, new.why, new.counts);
  else
    docs := jsonb_build_array(new.hard_limit_flags);
  end if;
  if jsonb_path_exists(docs, '$.** ? (@.type() == "object").keyvalue() ? (@.key like_regex "^(members?|member_?ids?|user_?ids?|voters?|guests?|guest_?ids?)$" flag "i")') then
    raise exception '% holds per-member data: store group-level values only (members can read this column)', tg_table_name
      using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.plan_members m
             where m.plan_id = new.plan_id and position(m.user_id::text in docs::text) > 0)
     or exists (select 1 from public.plan_guests g
                where g.plan_id = new.plan_id and position(g.id::text in docs::text) > 0) then
    raise exception '% names a Plan member: members can read this column', tg_table_name
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger plan_results_no_member_data on public.plan_results;
create trigger plan_results_no_member_data before insert or update of score_parts, reasons, why, counts, plan_id
  on public.plan_results for each row execute function private.no_member_data();

-- 12. The guest's plan card (1.10) ---------------------------------------------------------------
-- The only way a guest reads a plan. Called by the API (service key) for the guest page; the app
-- roles cannot call it and cannot read any G2 table without a membership.
--   * No valid link and no valid token: null (nothing).
--   * The plan link (while "anyone with the link" is on and the plan is shared): the card, i.e.
--     place options, time, the organiser's first name and a count. No friends' names.
--   * A guest token that matches a guest of this plan: the same, plus first names of who is in once
--     that guest has said "I'm in". A named guest without "they know" stays "+1 guest".
--   * A token that does not match: null, even with a good link (a reset or a removed guest).
create or replace function private.guest_plan_card(p_link_code text, p_token text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p      public.plans;
  g      public.plan_guests;
  names  jsonb := null;
  hidden integer;
  n_in   integer;
begin
  if p_link_code is null then
    return null;
  end if;
  select * into p from public.plans where link_code = p_link_code;
  if not found or p.status = 'draft' then
    return null;
  end if;
  if p_token is not null then
    select * into g from public.plan_guests
     where plan_id = p.id and token_hash = private.guest_token_hash(p_token);
    if not found then
      return null;
    end if;
  elsif not private.plan_setting(p.id, 'anyone_with_link') then
    return null;
  end if;

  n_in := (select count(*) from public.plan_members m where m.plan_id = p.id and m.join_approved and m.state = 'in')
        + (select count(*) from public.plan_guests x where x.plan_id = p.id and x.join_approved and x.state = 'in');

  if g.id is not null and g.state = 'in' and g.join_approved then
    select coalesce(jsonb_agg(n order by n), '[]'::jsonb) into names from (
      select u.first_name as n from public.plan_members m join public.users u on u.id = m.user_id
       where m.plan_id = p.id and m.join_approved and m.state = 'in' and u.first_name is not null
      union all
      select x.first_name from public.plan_guests x
       where x.plan_id = p.id and x.join_approved and x.state = 'in' and (x.kind = 'light' or x.they_know)
    ) t;
    hidden := (select count(*) from public.plan_guests x where x.plan_id = p.id and x.join_approved and x.state = 'in'
                 and x.kind = 'named' and not x.they_know);
  end if;

  return jsonb_build_object(
    'planId', p.id,
    'status', p.status,
    'mode', p.mode,
    'shape', p.shape,
    'date', p.plan_date,
    'window', coalesce(p.agreed_window, p.proposed_window)::text,
    'cutoff', p.deadline,
    'rsvpBy', p.rsvp_by,
    'organiser', (select u.first_name from public.users u where u.id = p.organiser_id),
    'inCount', n_in,
    'options', (select coalesce(jsonb_agg(jsonb_build_object('pitchId', pi.id,
                  'name', coalesce(pl.name, ev.title)) order by pi.created_at, pi.id), '[]'::jsonb)
                from public.pitches pi
                left join public.places pl on pl.id = pi.place_id
                left join public.events ev on ev.id = pi.event_id
                where pi.plan_id = p.id and pi.status = 'active'),
    'slots', (select coalesce(jsonb_agg(jsonb_build_object('slotId', s.id, 'startsAt', s.starts_at) order by s.position), '[]'::jsonb)
              from public.plan_slots s where s.plan_id = p.id),
    'you', case when g.id is null then null
                else jsonb_build_object('guestId', g.id, 'firstName', g.first_name, 'state', g.state) end,
    'names', names,
    'plusGuests', hidden);
end $$;

-- 13. Row-level security -------------------------------------------------------------------------
alter table public.plan_guests        enable row level security;
alter table public.plan_cants         enable row level security;
alter table public.plan_slots         enable row level security;
alter table public.plan_slot_answers  enable row level security;
alter table public.plan_repick_asks   enable row level security;
alter table public.plan_changes       enable row level security;

-- Guests by name: the organiser and co-organiser only. Members read plan_guest_names.
create policy plan_guests_host_read on public.plan_guests for select to authenticated
  using (private.is_plan_host(plan_id));
-- Can't: the author only. The reason never leaves its author.
create policy plan_cants_own_read on public.plan_cants for select to authenticated
  using (user_id = auth.uid());
create policy plan_slots_member_read on public.plan_slots for select to authenticated
  using (private.is_plan_member(plan_id));
create policy plan_slot_answers_read on public.plan_slot_answers for select to authenticated
  using (user_id = auth.uid() or private.is_plan_host(plan_id));
-- Re-pick asks: the organiser and co-organiser, and the asker.
create policy plan_repick_asks_read on public.plan_repick_asks for select to authenticated
  using (user_id = auth.uid() or private.is_plan_host(plan_id));
create policy plan_changes_member_read on public.plan_changes for select to authenticated
  using (private.is_plan_member(plan_id));

-- The token hash is never readable by the app roles.
grant select (id, plan_id, kind, first_name, they_know, state, joined_via, reachable, join_approved, added_by,
  answered_at, created_at, updated_at) on public.plan_guests to authenticated;
grant select on public.plan_cants, public.plan_slots, public.plan_slot_answers, public.plan_repick_asks,
  public.plan_changes to authenticated;

-- Guests as other members see them (1.4, 1.10): names only for people who have said "I'm in"
-- (or host the plan), and a named guest without "they know" as "+1 guest" (first_name null).
create view public.plan_guest_names with (security_barrier = true) as
  select g.id, g.plan_id, g.kind, g.state,
         case when g.kind = 'light' or g.they_know then g.first_name end as first_name
  from public.plan_guests g
  where g.join_approved and g.state = 'in'
    and (private.is_plan_host(g.plan_id)
         or exists (select 1 from public.plan_members m
                    where m.plan_id = g.plan_id and m.user_id = auth.uid() and m.join_approved and m.state = 'in'));
grant select on public.plan_guest_names to authenticated;

-- Can't counts per place, for the organiser and co-organiser. Never who or why.
create view public.plan_cant_counts with (security_barrier = true) as
  select c.plan_id, c.pitch_id,
         count(*) filter (where c.source = 'member') as member_cants,
         count(*) filter (where c.source = 'guest')  as guest_cants,
         count(*) filter (where c.override = 'keep') as kept
  from public.plan_cants c
  where private.is_plan_host(c.plan_id)
  group by c.plan_id, c.pitch_id;
grant select on public.plan_cant_counts to authenticated;

-- 14. Function rights ----------------------------------------------------------------------------
revoke execute on function private.guest_token_hash(text), private.guest_plan_card(text, text),
  private.g2_sync_co_organiser(), private.g2_organiser_approves_join(), private.g2_cant_guard(),
  private.g2_slot_guard(), private.g2_repick_ask_guard()
  from public, anon, authenticated, service_role;
grant execute on function private.guest_token_hash(text), private.guest_plan_card(text, text) to service_role;
