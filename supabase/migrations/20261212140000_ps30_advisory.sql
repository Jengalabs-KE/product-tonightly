-- ps30 (plan/17 T30): area advisories. docs/product/25-area-advisory.md.
--
-- Ops or the founder flag an area for one to 14 days as "warn" or "hide" with a short message they
-- write themselves. On those days (Nairobi time) the API leaves a hidden area's places and events out
-- of suggestions and keeps a warned area's with the message. Nothing here changes a place, an event,
-- a plan, a pitch, a vote or a booking: the advisory is only read when suggestions are made.
--
-- Writes go through the two functions below only (service key, via the admin console's actions):
-- each checks the staff role, writes the row and one audit_log row in the same transaction.
-- Errors: 42501 not allowed, P0002 not found, 55000 wrong state, 22023 bad input.
--
-- Idempotent where it can be (create or replace, if not exists), like B21's file.

-- 1. The table ---------------------------------------------------------------------------------------

create table if not exists public.area_advisories (
  id          uuid primary key default gen_random_uuid(),
  area_id     uuid not null references public.areas (id) on delete cascade,
  -- Nairobi calendar days, both included: on from 00:00 on first_day to the end of last_day.
  first_day   date not null,
  last_day    date not null,
  level       text not null check (level in ('warn', 'hide')),
  -- Staff-written and shown as written: never produced by a model.
  message     text not null check (char_length(message) between 10 and 200 and message = btrim(message)),
  raised_by   uuid references public.users (id) on delete set null,
  raised_at   timestamptz not null default now(),
  -- Lifting ends it at once; the row stays for the record.
  lifted_at   timestamptz,
  lifted_by   uuid references public.users (id) on delete set null,
  lift_reason text check (lift_reason is null or char_length(lift_reason) <= 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint area_advisories_days check (last_day >= first_day),
  constraint area_advisories_14_days check (last_day - first_day <= 13),
  -- Who lifted it and why exist only on a lifted row (who can be emptied later by an account deletion).
  constraint area_advisories_lift check (lifted_at is not null or (lifted_by is null and lift_reason is null))
);

-- The API reads the ones not lifted and not over yet, on every suggestion request.
create index if not exists area_advisories_current_idx on public.area_advisories (last_day, area_id) where lifted_at is null;

comment on table public.area_advisories is
  'ps30 area advisories: warn or hide an area for up to 14 Nairobi days. Written only by private.admin_advisory_raise and private.admin_advisory_lift (service key). The message is staff-written.';

-- 2. Rights and row-level rules ----------------------------------------------------------------------
-- No direct writes for any app role. Ops and the founder read the rows in the console (with who
-- raised them); everyone else reads advisories only through the API (GET /advisories), which never
-- names the staff member.

alter table public.area_advisories enable row level security;
revoke all on public.area_advisories from public, anon, authenticated;
grant select on public.area_advisories to authenticated;
grant select, insert, update on public.area_advisories to service_role;

drop policy if exists area_advisories_staff_read on public.area_advisories;
create policy area_advisories_staff_read on public.area_advisories for select to authenticated
  using (private.is_staff(array['ops', 'founder']));

-- 3. Staff actions -----------------------------------------------------------------------------------

-- The day it is now in Nairobi.
create or replace function private.advisory_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Africa/Nairobi')::date
$$;

create or replace function private.admin_advisory_raise(p_actor uuid, p_area uuid, p_first_day date, p_last_day date,
                                                        p_level text, p_message text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['ops', 'founder']);
  msg text := btrim(coalesce(p_message, ''));
  aid uuid;
begin
  if p_level is null or p_level not in ('warn', 'hide') then
    raise exception 'level must be warn or hide' using errcode = '22023';
  end if;
  if char_length(msg) < 10 or char_length(msg) > 200 then
    raise exception 'the message must be 10 to 200 characters' using errcode = '22023';
  end if;
  if p_first_day is null or p_last_day is null then
    raise exception 'give the first and the last day' using errcode = '22023';
  end if;
  if p_last_day < p_first_day then
    raise exception 'the last day is before the first day' using errcode = '22023';
  end if;
  if p_last_day - p_first_day > 13 then
    raise exception 'an advisory covers 14 days at most' using errcode = '22023';
  end if;
  if p_last_day < private.advisory_today() then
    raise exception 'those days are over' using errcode = '22023';
  end if;
  if not exists (select 1 from public.areas where id = p_area) then
    raise exception 'area not found' using errcode = 'P0002';
  end if;
  insert into public.area_advisories (area_id, first_day, last_day, level, message, raised_by)
  values (p_area, p_first_day, p_last_day, p_level, msg, p_actor)
  returning id into aid;
  perform private.admin_log('advisory.raise', 'area_advisories', aid::text, v_role,
    jsonb_build_object('area_id', p_area, 'level', p_level, 'first_day', p_first_day, 'last_day', p_last_day, 'message', msg));
  return jsonb_build_object('id', aid, 'area_id', p_area, 'level', p_level, 'first_day', p_first_day, 'last_day', p_last_day);
end $$;

create or replace function private.admin_advisory_lift(p_actor uuid, p_advisory uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  a public.area_advisories;
begin
  select * into a from public.area_advisories where id = p_advisory for update;
  if not found then
    raise exception 'advisory not found' using errcode = 'P0002';
  end if;
  if a.lifted_at is not null then
    raise exception 'this advisory is already lifted' using errcode = '55000';
  end if;
  if a.last_day < private.advisory_today() then
    raise exception 'this advisory is already over' using errcode = '55000';
  end if;
  update public.area_advisories
     set lifted_at = now(), lifted_by = p_actor, lift_reason = reason, updated_at = now()
   where id = p_advisory;
  perform private.admin_log('advisory.lift', 'area_advisories', p_advisory::text, v_role,
    jsonb_build_object('area_id', a.area_id, 'level', a.level, 'first_day', a.first_day, 'last_day', a.last_day, 'reason', reason));
  return jsonb_build_object('id', p_advisory, 'lifted', true);
end $$;

-- 4. Rights on the functions ---------------------------------------------------------------------------

revoke execute on function
  private.advisory_today(),
  private.admin_advisory_raise(uuid, uuid, date, date, text, text),
  private.admin_advisory_lift(uuid, uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function
  private.advisory_today(),
  private.admin_advisory_raise(uuid, uuid, date, date, text, text),
  private.admin_advisory_lift(uuid, uuid, text)
  to service_role;

-- 5. Area readers shared by the API and the notify jobs (fix round 1) ------------------------------------
-- One rule for "which area is this?": a place's own area, else the area whose polygon covers its
-- location (lowest priority number wins, as B11's trigger does); an event takes its place's area,
-- and an event with no place takes the area covering its venue point.

create or replace function private.area_of_point(p_city uuid, p_point extensions.geography) returns uuid
language sql stable set search_path = '' as $$
  select a.id from public.areas a
   where p_point is not null and a.polygon is not null
     and (p_city is null or a.city_id = p_city)
     and extensions.st_covers(a.polygon, p_point)
   order by a.priority, a.name limit 1
$$;

create or replace function private.place_area(p_place uuid) returns uuid
language sql stable set search_path = '' as $$
  select coalesce(p.area_id, private.area_of_point(p.city_id, p.location)) from public.places p where p.id = p_place
$$;

create or replace function private.event_area(p_event uuid) returns uuid
language sql stable set search_path = '' as $$
  select coalesce(private.place_area(e.place_id), private.area_of_point(e.city_id, e.venue_location))
    from public.events e where e.id = p_event
$$;

-- Is the area hidden on the Nairobi day of this moment? A null area is never hidden.
create or replace function private.area_hidden_at(p_area uuid, p_at timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select p_area is not null and exists (
    select 1 from public.area_advisories v
     where v.area_id = p_area and v.level = 'hide' and v.lifted_at is null
       and (p_at at time zone 'Africa/Nairobi')::date between v.first_day and v.last_day)
$$;

-- The latest change to any advisory (raise or lift): the finder's answer cache is only good
-- when nothing changed since it was stored.
create or replace function private.advisory_changed_at() returns timestamptz
language sql stable set search_path = '' as $$
  select max(greatest(raised_at, coalesce(lifted_at, raised_at))) from public.area_advisories
$$;

revoke execute on function
  private.area_of_point(uuid, extensions.geography), private.place_area(uuid), private.event_area(uuid),
  private.area_hidden_at(uuid, timestamptz), private.advisory_changed_at()
  from public, anon, authenticated, service_role;
grant execute on function
  private.area_of_point(uuid, extensions.geography), private.place_area(uuid), private.event_area(uuid),
  private.area_hidden_at(uuid, timestamptz), private.advisory_changed_at()
  to service_role;
