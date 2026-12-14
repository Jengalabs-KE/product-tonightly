-- pt36 and pt39 (plan/17 T36 and T39, plan/19 P4 late).
--   T36  "Most people": the organiser sets the most people for a plan. Once that many are going, anyone
--        else who says they are in waits in line. When someone drops out, the first in line is offered
--        the seat and has a time limit to take it. The organiser sees the line.
--   T39  "Hide votes until the vote closes": while the plan is open, members and guests see neither the
--        counts nor who voted what. The organiser sees them. Once the vote closes everyone sees them.
-- The API writes the line with the service key. The seat guard below is the last word on the last
-- seat: it takes the plan row lock and counts, so two people can never take the same seat.

-- 1. The "hide votes" setting joins the settings shape -------------------------------------------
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
    and coalesce(jsonb_typeof(settings -> 'hide_votes'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(settings -> 'pitch_limit'), 'number') = 'number'
  end);

-- 2. Most people --------------------------------------------------------------------------------
--    Null: no limit. It can never be more than the plan's hard cap on members (max_members).
alter table public.plans
  add column seat_limit smallint,
  add constraint plans_seat_limit_range check (seat_limit is null or (seat_limit >= 1 and seat_limit <= max_members));

-- 3. The line -------------------------------------------------------------------------------------
--    One row per person waiting: exactly one of a member (user_id) or a guest (guest_id). Order is
--    created_at, then id. An offered seat has offered_at and offer_expires_at; the seat is held for
--    them until then. An offer that runs out sends its person to the back with lapsed_at set: they hold
--    nothing and are offered nothing until they say they're in again. A row goes when the person takes the seat, leaves the line, lets the offer
--    run out, or leaves the plan (the foreign keys cascade).
create table public.plan_seat_line (
  id                uuid primary key default gen_random_uuid(),
  plan_id           uuid not null references public.plans (id) on delete cascade,
  user_id           uuid,
  guest_id          uuid,
  offered_at        timestamptz,
  offer_expires_at  timestamptz,
  lapsed_at         timestamptz,   -- their offer ran out: back of the line, offered nothing until they act again
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (num_nonnulls(user_id, guest_id) = 1),
  check ((offered_at is null) = (offer_expires_at is null)),
  check (offer_expires_at is null or offer_expires_at > offered_at),
  foreign key (plan_id, user_id) references public.plan_members (plan_id, user_id) on delete cascade,
  foreign key (plan_id, guest_id) references public.plan_guests (plan_id, id) on delete cascade
);
create unique index plan_seat_line_member_key on public.plan_seat_line (plan_id, user_id) where user_id is not null;
create unique index plan_seat_line_guest_key on public.plan_seat_line (plan_id, guest_id) where guest_id is not null;
create index plan_seat_line_order_idx on public.plan_seat_line (plan_id, created_at, id);
create index plan_seat_line_user_idx on public.plan_seat_line (user_id) where user_id is not null;
alter table public.plan_seat_line enable row level security;   -- no policy: the API's service key only
revoke all on public.plan_seat_line from anon, authenticated;
revoke truncate, trigger, references on public.plan_seat_line from service_role;
comment on table public.plan_seat_line is
  'pt36: people waiting for a seat on a plan with "most people" set, and the seat offered to the first of them. Service key only.';

-- 4. The seat guard -------------------------------------------------------------------------------
--    Runs before a member or guest becomes "in" (approved). With a limit set it locks the plan row
--    and counts the seats that are held: people going, offers still open, and people already waiting
--    (they are ahead; not those whose offer ran out). Your own open offer holds your seat. The organiser always has a seat. A taken
--    seat clears your place in the line. When there is no seat, it raises PT036 ("seats_full").
create or replace function private.plan_seat_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  lim       smallint;
  v_user    uuid;
  v_guest   uuid;
  organiser boolean := false;
  own_offer boolean;
  held      integer;
begin
  if new.state <> 'in' or not new.join_approved then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.state = 'in' and old.join_approved then
    return new;
  end if;
  -- The two tables name the person differently.
  if tg_table_name = 'plan_members' then
    v_user := new.user_id;
    organiser := new.role = 'organiser';
  else
    v_guest := new.id;
  end if;
  select p.seat_limit into lim from public.plans p where p.id = new.plan_id for update;
  if lim is not null and not organiser then
    select coalesce(bool_or(l.offer_expires_at > now()), false) into own_offer
      from public.plan_seat_line l
     where l.plan_id = new.plan_id and (l.user_id = v_user or l.guest_id = v_guest);
    if not own_offer then
      held := (select count(*) from public.plan_members m
                where m.plan_id = new.plan_id and m.state = 'in' and m.join_approved
                  and m.user_id is distinct from v_user)
            + (select count(*) from public.plan_guests g
                where g.plan_id = new.plan_id and g.state = 'in' and g.join_approved
                  and g.id is distinct from v_guest)
            + (select count(*) from public.plan_seat_line l
                where l.plan_id = new.plan_id and l.lapsed_at is null
                  and not coalesce(l.user_id = v_user or l.guest_id = v_guest, false));
      if held >= lim then
        raise exception using errcode = 'PT036', message = 'seats_full',
          detail = 'The plan has its most people going. Wait in line for a seat.';
      end if;
    end if;
  end if;
  -- A seat taken clears the person's place in the line.
  delete from public.plan_seat_line l where l.plan_id = new.plan_id and (l.user_id = v_user or l.guest_id = v_guest);
  return new;
end $$;

create trigger plan_members_seat_guard before insert or update of state, join_approved on public.plan_members
  for each row execute function private.plan_seat_guard();
create trigger plan_guests_seat_guard before insert or update of state, join_approved on public.plan_guests
  for each row execute function private.plan_seat_guard();

-- 5. A seat freed: the API offers it to the next in line ------------------------------------------
--    Whatever freed it (Can't go, "Still coming? No", leaving, being taken off, a deleted account),
--    a "plan.seats" job is queued once per plan; the API's worker offers the seat.
create or replace function private.plan_seat_freed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not (old.state = 'in' and old.join_approved) then
    return null;
  end if;
  if tg_op = 'UPDATE' and new.state = 'in' and new.join_approved then
    return null;
  end if;
  if exists (select 1 from public.plan_seat_line l where l.plan_id = old.plan_id) then
    insert into public.jobs (kind, payload, priority, dedupe_key)
    values ('plan.seats', jsonb_build_object('planId', old.plan_id), 1, 'plan.seats:' || old.plan_id::text)
    on conflict (dedupe_key) where state = 'queued' do nothing;
  end if;
  return null;
end $$;

create trigger plan_members_seat_freed after update of state, join_approved or delete on public.plan_members
  for each row execute function private.plan_seat_freed();
create trigger plan_guests_seat_freed after update of state, join_approved or delete on public.plan_guests
  for each row execute function private.plan_seat_freed();

-- 6. Hidden votes ---------------------------------------------------------------------------------
--    True while the plan has "hide votes" on and the vote is still open (draft, gathering, voting).
create or replace function private.plan_votes_hidden(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce((pl.settings ->> 'hide_votes')::boolean, false)
                          and pl.status in ('draft', 'gathering', 'voting')
                     from public.plans pl where pl.id = p), false)
$$;

-- Who voted what (open voting) stays hidden from everyone but the organiser until the vote closes.
-- Your own votes stay readable.
drop policy votes_read on public.votes;
create policy votes_read on public.votes for select to authenticated
  using (user_id = auth.uid()
         or (private.is_plan_member(plan_id) and private.plan_setting(plan_id, 'open_voting')
             and (not private.plan_votes_hidden(plan_id) or private.is_plan_organiser(plan_id))));

-- The totals view members can read through the data API: no rows while votes are hidden, except
-- for the organiser. Same columns and body as b08_05, one more condition.
create or replace view public.plan_vote_totals with (security_barrier = true) as
  select p.plan_id, p.id as pitch_id,
         count(v.*) filter (where v.value = 'love')  as love,
         count(v.*) filter (where v.value = 'in')    as in_count,
         count(v.*) filter (where v.value = 'maybe') as maybe,
         count(v.*) filter (where v.value = 'pass')  as pass,
         count(v.*)                                  as total
  from public.pitches p
  left join public.votes v on v.pitch_id = p.id
  where p.status = 'active' and private.is_plan_member(p.plan_id)
    and (not private.plan_votes_hidden(p.plan_id) or private.is_plan_organiser(p.plan_id))
  group by p.plan_id, p.id;

-- Time-slot taps: the co-organiser reads everyone's taps only once hidden votes are shown.
drop policy plan_slot_answers_read on public.plan_slot_answers;
create policy plan_slot_answers_read on public.plan_slot_answers for select to authenticated
  using (user_id = auth.uid()
         or (private.is_plan_host(plan_id)
             and (not private.plan_votes_hidden(plan_id) or private.is_plan_organiser(plan_id))));

-- The live totals go to every member on the plan's topic, so while votes are hidden the broadcast
-- carries no counts: only the plan and "hidden". The organiser's screens read the totals from the API.
create or replace function private.broadcast_plan(p uuid, p_event text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p is null then
    return;
  end if;
  if p_event = 'totals' then
    if private.plan_votes_hidden(p) then
      perform realtime.send(jsonb_build_object('planId', p, 'hidden', true), 'totals', 'plan:' || p::text, true);
    else
      perform realtime.send(private.plan_totals_payload(p), 'totals', 'plan:' || p::text, true);
    end if;
  else
    perform realtime.send(
      (select jsonb_build_object('planId', id, 'status', status, 'version', state_version)
         from public.plans where id = p),
      p_event, 'plan:' || p::text, true);
  end if;
end $$;

-- 7. Rights ---------------------------------------------------------------------------------------
revoke execute on function private.plan_seat_guard(), private.plan_seat_freed(), private.plan_votes_hidden(uuid),
  private.broadcast_plan(uuid, text)
  from public, anon, authenticated, service_role;
-- The votes policy runs as the signed-in caller and asks this yes or no about the plan.
grant execute on function private.plan_votes_hidden(uuid) to authenticated;
