-- pbp63: a pitch may hold a thing to do (public.activities), as it holds a place or an event.
--
-- A pitch still holds exactly one of the three. No grant changes: the new column is not in the
-- column grant on public.pitches, nor in the view public.plan_pitches, so only the service reads it.
-- private.activity_is_listed is the one rule for planning and showing a thing to do. It runs as the
-- caller (not security definer) and only service_role may run it.
-- private.guest_plan_card is replaced to use that rule; "create or replace" keeps its grants
-- (service_role only).
-- A thing to do that has been pitched cannot be deleted (restrict, as a pitched place cannot): a delete
-- would take the pitch, its votes and a decided plan's winner with it. Take it down instead.

alter table public.pitches add column activity_id uuid references public.activities (id) on delete restrict;

alter table public.pitches drop constraint pitches_one_target;
alter table public.pitches add constraint pitches_one_target check (num_nonnulls(place_id, event_id, activity_id) = 1);

create unique index pitches_active_activity_key on public.pitches (plan_id, activity_id)
  where status = 'active' and activity_id is not null;
create index pitches_activity_idx on public.pitches (activity_id) where activity_id is not null;

-- Live, with a readable source, and not at a venue that is hidden or taken down.
create function private.activity_is_listed(a uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.activities x
                  where x.id = a and x.listing_status = 'live' and private.activity_has_source(x.id)
                    and (x.place_id is null or exists (select 1 from public.places v where v.id = x.place_id and v.listing_status = 'live')))
$$;
revoke all on function private.activity_is_listed(uuid) from public, anon, authenticated;
grant execute on function private.activity_is_listed(uuid) to service_role;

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
                  'name', coalesce(pl.name, ev.title, ac.title)) order by pi.created_at, pi.id), '[]'::jsonb)
                from public.pitches pi
                left join public.places pl on pl.id = pi.place_id
                left join public.events ev on ev.id = pi.event_id
                -- A hidden or removed thing to do is never named.
                left join public.activities ac on ac.id = pi.activity_id and private.activity_is_listed(ac.id)
                where pi.plan_id = p.id and pi.status = 'active'),
    'slots', (select coalesce(jsonb_agg(jsonb_build_object('slotId', s.id, 'startsAt', s.starts_at) order by s.position), '[]'::jsonb)
              from public.plan_slots s where s.plan_id = p.id),
    'you', case when g.id is null then null
                else jsonb_build_object('guestId', g.id, 'firstName', g.first_name, 'state', g.state) end,
    'names', names,
    'plusGuests', hidden);
end $$;
