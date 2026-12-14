-- pt28 (plan/17 T28, alerts only; DECISIONS #50): "Tell me if a table or ticket frees up".
--
-- What a person gets: on a place that takes Plansy bookings they pick a day, a time window and how many
-- people; on a sold-out event they tap once. When a table or a ticket frees up they get one alert. We
-- never book or hold anything for them, and nobody is followed: an alert names a place or an event,
-- never a person.
--
--   1. public.freed_alerts: one row per alert the person switched on. API only (service role); the app
--      roles get nothing. At most 3 switched on per person at a time (decision #50 point 3), counted
--      under a per-person lock so two taps at once cannot make a fourth (every alert on and not yet
--      ended counts, a hidden listing's too, so hiding and relisting cannot open a fourth slot). Only "switch off" may change a
--      row afterwards. The account's rows go with the account (on delete cascade, so they are also in
--      the data export through private.user_columns()).
--   2. private.place_takes_plansy_bookings(place): the button shows only on these places (decision #50
--      point 4): live, open (or not yet checked), booked by WhatsApp or by phone, so a booking made
--      through Plansy can be cancelled there, and no takedown request open on it. Same rule as
--      takesPlansyBookings in packages/contracts/src/alerts.ts (which cannot see takedown requests).
--   3. Two triggers queue the one notification type `freed_up` (services/notify): a confirmed or held
--      Plansy booking at the place is cancelled or released (table), or an event goes from sold out back
--      to on sale (ticket). One alert per freed slot per person (the notification's dedupe key). The
--      person who cancelled and the members of that plan are not told. A hidden or removed place or
--      event, or a place that no longer takes Plansy bookings, sends nothing (takedowns win). The
--      notification is an alert: the 1-a-day and 5-a-week limits and the consent-wording gate apply
--      when it is sent (services/notify policy).

-- 1. The alerts --------------------------------------------------------------------------------------

create table public.freed_alerts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  kind        text not null check (kind in ('table', 'ticket')),
  place_id    uuid references public.places (id) on delete cascade,
  event_id    uuid references public.events (id) on delete cascade,
  -- Table alerts: the day in the place's city, the window (minutes after local midnight, end included)
  -- and how many people. A freed table counts when it is on that day, starts inside the window and
  -- seats at least that many.
  day         date,
  from_min    smallint check (from_min between 0 and 1439),
  to_min      smallint check (to_min between 0 and 1439),
  party_size  smallint check (party_size between 1 and 40),
  -- Set by the database: the end of the window (table) or the event's start (ticket). After it the
  -- alert does nothing and does not count toward the 3.
  expires_at  timestamptz not null,
  off_at      timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint freed_alerts_shape check (
    (kind = 'table' and place_id is not null and event_id is null and day is not null
       and from_min is not null and to_min is not null and from_min <= to_min and party_size is not null)
    or (kind = 'ticket' and event_id is not null and place_id is null and day is null
       and from_min is null and to_min is null and party_size is null))
);
-- One alert on per person per place and day, and per event.
create unique index freed_alerts_one_table on public.freed_alerts (user_id, place_id, day) where kind = 'table' and off_at is null;
create unique index freed_alerts_one_ticket on public.freed_alerts (user_id, event_id) where kind = 'ticket' and off_at is null;
create index freed_alerts_user_idx on public.freed_alerts (user_id, created_at);
create index freed_alerts_place_idx on public.freed_alerts (place_id, day) where kind = 'table' and off_at is null;
create index freed_alerts_event_idx on public.freed_alerts (event_id) where kind = 'ticket' and off_at is null;

comment on table public.freed_alerts is
  'pt28: "tell me if a table or ticket frees up". Alerts only: nothing is booked or held. API only.';

alter table public.freed_alerts enable row level security;
revoke all on public.freed_alerts from public, anon, authenticated, service_role;
grant select, insert, update on public.freed_alerts to service_role;

-- 2. Which places offer the table alert ---------------------------------------------------------------

create or replace function private.place_takes_plansy_bookings(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.places
                  where id = p and listing_status = 'live' and status in ('open', 'unverified')
                    and booking_method in ('whatsapp', 'call'))
     -- A takedown request in hand holds it at once, before the listing is hidden.
     and private.admin_takedown_hold('places', p) is null
$$;
revoke execute on function private.place_takes_plansy_bookings(uuid) from public, anon, authenticated;
grant execute on function private.place_takes_plansy_bookings(uuid) to service_role;

-- An event a ticket alert may fire for, now: listed, on sale, not started, its venue (if any) listed, and
-- no takedown request in hand on the event or the venue. Used when the alert fires and again when it is
-- sent (services/notify), as an event may sell out again or be taken down while the alert waits.
create or replace function private.event_on_sale_for_alert(e uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events ev
                  where ev.id = e and ev.listing_status = 'live' and ev.status = 'scheduled' and ev.starts_at > now()
                    and private.admin_takedown_hold('events', ev.id) is null
                    and (ev.place_id is null or (private.place_is_live(ev.place_id)
                         and private.admin_takedown_hold('places', ev.place_id) is null)))
$$;
revoke execute on function private.event_on_sale_for_alert(uuid) from public, anon, authenticated;
grant execute on function private.event_on_sale_for_alert(uuid) to service_role;

-- The most alerts one person may have switched on at a time (decision #50 point 3).
create or replace function private.freed_alerts_max() returns integer
language sql immutable set search_path = '' as $$ select 3 $$;
revoke execute on function private.freed_alerts_max() from public, anon, authenticated;
grant execute on function private.freed_alerts_max() to service_role;

-- On insert: the target must offer the alert, the expiry is worked out here, and the person may have at
-- most 3 on. Every refusal is a check_violation whose message starts with a fixed word the API maps.
create or replace function private.freed_alert_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  tz text;
  ev record;
  n integer;
begin
  new.created_at := now();
  new.updated_at := now();
  new.off_at := null;
  if new.kind = 'table' then
    if not private.place_takes_plansy_bookings(new.place_id) then
      raise exception 'freed_alert_target: this place does not take Plansy bookings' using errcode = 'check_violation';
    end if;
    select coalesce(c.time_zone, 'Africa/Nairobi') into tz
      from public.places pl left join public.cities c on c.id = pl.city_id where pl.id = new.place_id;
    new.expires_at := ((new.day + make_interval(mins => new.to_min + 1))::timestamp) at time zone coalesce(tz, 'Africa/Nairobi');
  else
    select e.starts_at, e.status, e.place_id into ev from public.events e
     where e.id = new.event_id and e.listing_status = 'live';
    if not found or ev.status <> 'sold_out' or (ev.place_id is not null and not private.place_is_live(ev.place_id))
       or private.admin_takedown_hold('events', new.event_id) is not null
       or (ev.place_id is not null and private.admin_takedown_hold('places', ev.place_id) is not null) then
      raise exception 'freed_alert_target: this event is not sold out' using errcode = 'check_violation';
    end if;
    new.expires_at := ev.starts_at;
  end if;
  if new.expires_at <= now() then
    raise exception 'freed_alert_past: that time has passed' using errcode = 'check_violation';
  end if;
  -- Under a per-person lock to the end of the transaction, so two taps at once cannot make a fourth.
  perform pg_advisory_xact_lock(hashtextextended('freed_alerts:' || new.user_id::text, 0));
  select count(*)::int into n from public.freed_alerts a
   where a.user_id = new.user_id and a.off_at is null and a.expires_at > now();
  if n >= private.freed_alerts_max() then
    raise exception 'freed_alert_limit: at most % alerts on at a time', private.freed_alerts_max() using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke execute on function private.freed_alert_insert() from public, anon, authenticated, service_role;
create trigger freed_alerts_insert before insert on public.freed_alerts
  for each row execute function private.freed_alert_insert();

-- After insert the only change is switching it off, once.
create or replace function private.freed_alert_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.off_at is null and new.off_at is not null
     and (to_jsonb(new) - 'off_at' - 'updated_at') = (to_jsonb(old) - 'off_at' - 'updated_at') then
    new.off_at := now();
    new.updated_at := now();
    return new;
  end if;
  raise exception 'freed_alerts rows can only be switched off' using errcode = 'insufficient_privilege';
end $$;
revoke execute on function private.freed_alert_guard() from public, anon, authenticated, service_role;
create trigger freed_alerts_guard before update on public.freed_alerts
  for each row execute function private.freed_alert_guard();

-- 3. The two moments a slot frees up ------------------------------------------------------------------

-- A table: a confirmed or held booking made through Plansy is cancelled by the guest or released.
-- (An undo inside 30 minutes is "withdrawn": the venue was never told, so no table is free.)
create or replace function private.freed_table() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  slot timestamptz := coalesce(new.confirmed_slot, new.requested_slot);
  tz text;
  local_at timestamp;
  local_min integer;
begin
  -- A walk-in held no table with the venue, so its cancellation frees nothing.
  if new.route = 'walk_in' or slot <= now() or not private.place_takes_plansy_bookings(new.place_id) then
    return null;
  end if;
  select coalesce(c.time_zone, 'Africa/Nairobi') into tz
    from public.places pl left join public.cities c on c.id = pl.city_id where pl.id = new.place_id;
  local_at := slot at time zone coalesce(tz, 'Africa/Nairobi');
  local_min := extract(hour from local_at)::int * 60 + extract(minute from local_at)::int;
  insert into public.notifications (user_id, type, payload, dedupe_key)
  select a.user_id, 'freed_up',
         jsonb_build_object('kind', 'table', 'alertId', a.id, 'placeId', new.place_id, 'when', slot,
                            'tz', coalesce(tz, 'Africa/Nairobi'), 'partySize', a.party_size,
                            'expiresAt', least(slot, now() + interval '6 hours')),
         -- One per freed slot per person. Hashed with the alert, so the key links to no booking.
         'freed_up:table:' || md5(new.id::text || ':' || a.id::text)
    from public.freed_alerts a
   where a.kind = 'table' and a.place_id = new.place_id and a.off_at is null and a.expires_at > now()
     and a.day = local_at::date and local_min between a.from_min and a.to_min
     and a.party_size <= new.party_size
     and a.user_id is distinct from new.requested_by and a.user_id is distinct from new.organiser_id
     and not exists (select 1 from public.plan_members m where m.plan_id = new.plan_id and m.user_id = a.user_id)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  return null;
end $$;
revoke execute on function private.freed_table() from public, anon, authenticated, service_role;
create trigger bookings_freed_table after update of state on public.bookings
  for each row when (old.state in ('confirmed', 'held') and new.state in ('cancelled_by_user', 'released'))
  execute function private.freed_table();

-- A ticket: a live event goes from sold out back to on sale before it starts.
create or replace function private.freed_ticket() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.event_on_sale_for_alert(new.id) then
    return null;
  end if;
  insert into public.notifications (user_id, type, payload, dedupe_key)
  select a.user_id, 'freed_up',
         jsonb_build_object('kind', 'ticket', 'alertId', a.id, 'eventId', new.id,
                            'expiresAt', least(new.starts_at, now() + interval '6 hours')),
         -- One per time it comes back on sale.
         'freed_up:ticket:' || new.id::text || ':' || floor(extract(epoch from clock_timestamp()))::bigint::text
    from public.freed_alerts a
   where a.kind = 'ticket' and a.event_id = new.id and a.off_at is null and a.expires_at > now()
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  return null;
end $$;
revoke execute on function private.freed_ticket() from public, anon, authenticated, service_role;
create trigger events_freed_ticket after update of status on public.events
  for each row when (old.status = 'sold_out' and new.status = 'scheduled')
  execute function private.freed_ticket();
