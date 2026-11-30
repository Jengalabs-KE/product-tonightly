-- B31 part 1: private parties (docs/product/09 "Private parties", plan/01 6.2, plan/02 section 5).
--
-- A party is a Plan of kind 'party'. The host is the Plan's organiser (a plan_members row, by B08's
-- trigger). Guests are rows in party_rsvps only, never plan_members, so the Plan's member list,
-- chat and votes can never show one guest to another. Everything is written by the API.
--
-- Private parties never reach search, feeds, the finder or the warehouse (docs/product/09). Search
-- and feeds read only places and events (B25), so a party is never a search document. The warehouse
-- export views (B32) are narrowed here so they leave every party Plan out.

-- 1. More about a party --------------------------------------------------------------------------
alter table public.party_details
  -- A venue we list. Like the private address, guests see it only after the host accepts them.
  add column place_id         uuid references public.places (id) on delete set null,
  -- A cover from the fixed set the apps draw (an upload is V1).
  add column cover            text check (cover in ('confetti', 'candles', 'balloons', 'grill', 'disco', 'garden')),
  -- Guests see who else is going only if the host allows it (docs/product/09).
  add column show_guest_list  boolean not null default false;
create index party_details_place_idx on public.party_details (place_id) where place_id is not null;

alter table public.party_rsvps
  -- The host said no. A declined guest cannot answer again.
  add column declined              boolean not null default false,
  -- When the guest confirmed they are 18 or over, for an 18+ party (J10; the host checks at the door).
  add column confirmed_18_plus_at  timestamptz,
  add constraint party_rsvps_accept_or_decline check (not (accepted and declined));
create index party_rsvps_user_idx on public.party_rsvps (user_id);

-- 2. The private address -------------------------------------------------------------------------
-- Sealed with the same Vault key as contacts (private.contact_key). The apps can never read the
-- column (B08 grants leave it out); the API reads it only through party_address_for, which
-- decides who may see it in the database itself.

create or replace function private.seal_party_address(p_plan uuid, p_address text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_address is not null and char_length(btrim(p_address)) not between 5 and 300 then
    raise exception 'an address must be 5 to 300 characters' using errcode = '23514';
  end if;
  update public.party_details
     set private_address_enc = case when p_address is null then null
                                    else extensions.pgp_sym_encrypt(btrim(p_address), private.contact_key()) end,
         updated_at = now()
   where plan_id = p_plan;
end $$;

-- The address for one person, or null. The host and co-hosts always; a guest only while the host
-- has accepted them, their answer is going or maybe, neither has blocked the other, and never after
-- the party is called off.
create or replace function private.party_address_for(p_plan uuid, p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select extensions.pgp_sym_decrypt(d.private_address_enc, private.contact_key())
    from public.party_details d join public.plans p on p.id = d.plan_id
   where d.plan_id = p_plan and p.kind = 'party' and d.private_address_enc is not null
     and (exists (select 1 from public.plan_members m
                   where m.plan_id = p_plan and m.user_id = p_user and m.role in ('organiser', 'cohost'))
          or (p.status <> 'cancelled' and not private.is_blocked_between(p.organiser_id, p_user)
              and exists (select 1 from public.party_rsvps r
                           where r.plan_id = p_plan and r.user_id = p_user and r.accepted and not r.declined
                             and r.answer in ('going', 'maybe'))))
$$;

revoke execute on function private.seal_party_address(uuid, text), private.party_address_for(uuid, uuid)
  from public, anon, authenticated;
grant execute on function private.seal_party_address(uuid, text), private.party_address_for(uuid, uuid) to service_role;

-- B08's read helper let an accepted guest read the party row even after saying "can't go", being
-- declined or being blocked. Same rule as the address now: accepted, not declined, going or maybe,
-- no block with the host.
create or replace function private.has_accepted_rsvp(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.party_rsvps r join public.plans pl on pl.id = r.plan_id
                  where r.plan_id = p and r.user_id = auth.uid() and r.accepted and not r.declined
                    and r.answer in ('going', 'maybe') and not private.is_blocked_between(pl.organiser_id, r.user_id))
$$;

-- 3. A host who deletes their account calls the party off -----------------------------------------
-- Account deletion (B08) keeps a party that others answered, with no host. Nobody could accept,
-- decline, message or call it off, so it is called off at once and everyone coming is told.
create or replace function private.party_host_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Only a party still to come: a past one keeps its answers until the 90-day sweep, and nobody
  -- is told a party they went to was "called off".
  if new.kind = 'party' and old.organiser_id is not null and new.organiser_id is null
     and new.status not in ('cancelled', 'happened', 'expired')
     and coalesce(upper(new.proposed_window) > now(), new.plan_date >= current_date, true) then
    new.status := 'cancelled';
    new.state_version := new.state_version + 1;
    insert into public.notifications (user_id, type, payload)
    select r.user_id, 'party_cancelled', jsonb_build_object('planId', new.id)
      from public.party_rsvps r
     where r.plan_id = new.id and r.answer in ('going', 'maybe') and not r.declined;
  end if;
  return new;
end $$;
revoke execute on function private.party_host_gone() from public, anon, authenticated, service_role;
create trigger plans_party_host_gone before update of organiser_id on public.plans
  for each row execute function private.party_host_gone();

-- 4. Parties stay out of the warehouse -------------------------------------------------------------
-- Same columns as B32's views; party Plans, their members, and anything pitched, voted or decided
-- in one are left out, and a tracked event that names a party Plan loses that ID. Counts such as "parties created" come from tracked
-- events, which carry no Plan.

create or replace view wh_export.plans with (security_barrier = true) as
  select p.id, p.crew_id, k.pseudo_id as organiser_pid, p.kind, p.occasion, p.city_id, p.area_id, p.plan_date,
         p.status, p.deadline, p.extended, p.decided_pitch_id, p.max_members,
         lower(p.proposed_window) as proposed_from, upper(p.proposed_window) as proposed_to,
         lower(p.agreed_window) as agreed_from,
         coalesce((p.settings ->> 'anonymous_votes')::boolean, false) as anonymous_votes,
         coalesce((p.settings ->> 'tilly_picks')::boolean, true) as tilly_picks_on,
         p.created_at, p.updated_at as _changed_at
  from public.plans p left join pseudo.pseudonym_keys k on k.user_id = p.organiser_id
  where p.kind <> 'party';

create or replace view wh_export.plan_members with (security_barrier = true) as
  select m.plan_id, k.pseudo_id as user_pid, m.role, m.state, m.joined_via, m.join_approved, m.answered_at,
         m.created_at, m.updated_at as _changed_at
  from public.plan_members m join pseudo.pseudonym_keys k on k.user_id = m.user_id
  where not exists (select 1 from public.plans p where p.id = m.plan_id and p.kind = 'party');

create or replace view wh_export.events_raw with (security_barrier = true) as
  select e.id, e.pseudo_user_id as user_pid, e.session_id, e.name, t.sent_by, e.occurred_at, e.platform, e.app_version,
         e.city_id, e.area_id, e.screen, e.place_id, e.event_id,
         case when exists (select 1 from public.plans p where p.id = e.plan_id and p.kind = 'party') then null
              else e.plan_id end as plan_id,
         e.properties, e.created_at as _changed_at
  from public.events_raw e join wh_export.tracked_events() t on t.name = e.name;

create or replace view wh_export.pitches with (security_barrier = true) as
  select p.id, p.plan_id, p.place_id, p.event_id, k.pseudo_id as pitched_by_pid, p.by_tilly, p.source, p.status,
         p.created_at, p.updated_at as _changed_at
  from public.pitches p left join pseudo.pseudonym_keys k on k.user_id = p.pitched_by
  where not exists (select 1 from public.plans x where x.id = p.plan_id and x.kind = 'party');

create or replace view wh_export.votes with (security_barrier = true) as
  select v.plan_id, v.pitch_id, k.pseudo_id as user_pid, v.value, v.via, coalesce(v.cast_at, v.created_at) as cast_at,
         v.updated_at as _changed_at
  from public.votes v join pseudo.pseudonym_keys k on k.user_id = v.user_id
  where not exists (select 1 from public.plans x where x.id = v.plan_id and x.kind = 'party');

create or replace view wh_export.plan_results with (security_barrier = true) as
  select r.id, r.plan_id, r.winning_pitch_id, coalesce(cardinality(r.runner_up_ids), 0) as runner_ups, r.locked_how,
         r.tie_break, r.engine_version, r.weights_version, r.created_at, r.updated_at as _changed_at
  from public.plan_results r
  where not exists (select 1 from public.plans x where x.id = r.plan_id and x.kind = 'party');

-- Notifications: the party kinds stay out (they would show who hosted or went to parties).
create or replace view wh_export.notifications with (security_barrier = true) as
  select n.id, k.pseudo_id as user_pid, n.type, n.channel, n.state, n.suppression_reason, n.cost_minor, n.created_at,
         n.updated_at as _changed_at
  from public.notifications n join pseudo.pseudonym_keys k on k.user_id = n.user_id
  where n.type not like 'party\_%';
