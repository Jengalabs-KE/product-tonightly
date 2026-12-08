-- ps29 (plan/17 T29, plan/19 P2): the editorial lane.
--
-- A curator hand-picks 10 to 20 places per area for a month, each with a reason, and publishes them.
-- The app reads the current month's published picks for an area (GET /editorial). Method and rules:
-- docs/product/24-editorial-lane.md. The admin preview (apps/admin/src/editorial/rules.ts) uses the
-- same numbers and sentences; this file is the authority.
--
-- What it adds
--   * public.editorial_picks: area, month (first day, in the city's time zone), place, reason,
--     position, published. Anyone may read published picks of live places; curators and the founder
--     read every row. No app role writes: only the service key, through the functions below.
--   * Five staff actions in `private`, service key only, written like B21 part 1: each checks the
--     role and the account (private.admin_begin), checks the rules and writes one audit_log row
--     (`admin.editorial.<verb>`, private.admin_log) in the same transaction.
--       admin_editorial_add        curator, founder   add a place with its reason
--       admin_editorial_edit       curator, founder   change a pick's reason
--       admin_editorial_remove     curator, founder   take a pick out (a published month stays live)
--       admin_editorial_publish    curator, founder   publish an area's month (10 to 20 picks)
--       admin_editorial_unpublish  curator, founder   take an area's month down
--   * A place whose listing goes to removed loses its picks at once, with an audit row; a purged place
--     (row deleted) loses them by the foreign key. A hidden listing keeps its picks: hidden can be
--     undone (appeal, merge undone, takedown rejected), and the read leaves a non-live place out.
--   * private.editorial_showable: the read-time check the API uses (live, open, in the area, no
--     takedown, venue not opted out or paused).
--
-- Rules the database enforces, whatever admin shows:
--   * a reason is required: spaces trimmed, 10 to 200 characters (check constraint and functions);
--   * no place twice in one area and month (unique key); at most 20 picks (trigger);
--   * the place is in that area (trigger) and passes the venue checks of the curated collections:
--     live listing, no takedown request, not closed, venue not opted out, checked by a person within
--     90 days (functions);
--   * the month is the calendar month in the city's time zone (Africa/Nairobi for Nairobi); a curator
--     works on this month and the next 2 only; publish needs 10 to 20 picks that all pass again.
--   * No paid slot: nothing here reads money, partners or promotions (plan/17 T32).
--
-- Errors: 42501 not allowed, P0002 not found, 55000 wrong state, 22023 bad input or a refused place.

create extension if not exists unaccent with schema extensions;

-- Helpers -------------------------------------------------------------------------------------------

-- The reason as stored: runs of white space made one space, both ends trimmed.
create or replace function private.editorial_clean_reason(p_reason text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'))
$$;

create or replace function private.editorial_need_reason(p_reason text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  r text := private.editorial_clean_reason(p_reason);
begin
  if r = '' then
    raise exception 'a reason is required' using errcode = '22023';
  end if;
  if char_length(r) < 10 then
    raise exception 'the reason is too short (10 characters at least)' using errcode = '22023';
  end if;
  if char_length(r) > 200 then
    raise exception 'the reason is too long (200 characters at most)' using errcode = '22023';
  end if;
  return r;
end $$;

-- The table -----------------------------------------------------------------------------------------

create table public.editorial_picks (
  id            uuid primary key default gen_random_uuid(),
  area_id       uuid not null references public.areas (id) on delete cascade,
  month         date not null check (extract(day from month) = 1),
  place_id      uuid not null references public.places (id) on delete cascade,
  reason        text not null check (reason = private.editorial_clean_reason(reason) and char_length(reason) between 10 and 200),
  position      smallint not null check (position between 1 and 20),
  published     boolean not null default false,
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint editorial_picks_published_at check (published = (published_at is not null)),
  constraint editorial_picks_once unique (area_id, month, place_id),
  constraint editorial_picks_position_key unique (area_id, month, position) deferrable initially deferred
);
create index editorial_picks_read_idx on public.editorial_picks (area_id, month, position) where published;
create index editorial_picks_place_idx on public.editorial_picks (place_id);

comment on table public.editorial_picks is
  'ps29 editorial lane: 10 to 20 hand-picked places per area per month, each with a reason. No paid slot.';

-- The month in the area's city's time zone ("now" by default).
create or replace function private.editorial_month(p_area uuid, p_at timestamptz default now()) returns date
language sql stable security definer set search_path = '' as $$
  select date_trunc('month', p_at at time zone c.time_zone)::date
    from public.areas a join public.cities c on c.id = a.city_id
   where a.id = p_area
$$;

-- Why a month cannot be worked on now (null when it can): this month and the next 2.
create or replace function private.editorial_month_problem(p_area uuid, p_month date) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_month is null or extract(day from p_month) <> 1 then 'pick a month'
    when p_month < private.editorial_month(p_area) then 'that month has ended'
    when p_month > (private.editorial_month(p_area) + interval '2 months')::date then 'you can prepare at most 2 months ahead'
  end
$$;

-- Is the venue on the opt-out lists, or did it say STOP or pause messages? Same reading as the
-- collections check (apps/admin/src/collections/sql) and the vendor importer's `_opted_out`.
create or replace function private.editorial_venue_key(t text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, ''))), '[^a-z0-9]+', ' ', 'g'))
$$;

create or replace function private.editorial_venue_opted_out(p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with p as (select id, name, lower(coalesce(website, '')) as web, lower(coalesce(instagram, '')) as ig from public.places where id = p_place),
  ids as (select p_place::text as v union select lower(e.external_id) from public.place_external_ids e where e.place_id = p_place)
  select exists (
    select 1 from public.venue_messaging_optins o where o.place_id = p_place and (o.opted_out_at is not null or o.paused)
  ) or exists (
    select 1 from p, public.discovery_optouts d
     where (d.kind = 'place_ids' and lower(d.value) in (select v from ids))
        or (d.kind = 'venues' and private.editorial_venue_key(d.value) <> '' and private.editorial_venue_key(d.value) = private.editorial_venue_key(p.name))
        or (d.kind in ('domains', 'urls') and d.value <> '' and position(lower(d.value) in p.web) > 0)
  ) or exists (
    select 1 from p, public.source_optouts s
     where (s.scope = 'venue' and (lower(s.pattern) in (select v from ids)
              or (private.editorial_venue_key(s.pattern) <> '' and private.editorial_venue_key(s.pattern) = private.editorial_venue_key(p.name))))
        or (s.scope in ('domain', 'url', 'handle') and s.pattern <> ''
              and (position(lower(s.pattern) in p.web) > 0 or position(lower(s.pattern) in p.ig) > 0))
  )
$$;

-- Why a place may not be a pick in this area, as plain sentences. Empty means it may. Same sentences
-- as placeProblems in apps/admin/src/editorial/rules.ts, plus the takedown only the database sees.
create or replace function private.editorial_problems(p_place uuid, p_area uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.places;
  out_ text[] := '{}';
begin
  select * into p from public.places where id = p_place;
  if not found then
    return array['the place does not exist'];
  end if;
  if p.listing_status <> 'live' then
    out_ := out_ || format('its listing is %s', p.listing_status);
  end if;
  if private.admin_takedown_hold('places', p_place) is not null then
    out_ := out_ || 'a takedown request covers it'::text;
  end if;
  if private.editorial_venue_opted_out(p_place) then
    out_ := out_ || 'the venue opted out or paused'::text;
  end if;
  if p.status in ('closed_temporarily', 'closed_permanently') then
    out_ := out_ || format('it is %s', replace(p.status, '_', ' '));
  end if;
  if p.area_id is distinct from p_area then
    out_ := out_ || 'it is not in this area'::text;
  end if;
  if p.last_verified is null then
    out_ := out_ || 'no person has checked it yet'::text;
  elsif p.last_verified < now() - interval '90 days' then
    out_ := out_ || format('its last check was %s days ago, and picks need a check within 90 days',
                           floor(extract(epoch from now() - p.last_verified) / 86400)::int);
  end if;
  return out_;
end $$;

-- The read-time check: may this pick show in the app right now?
create or replace function private.editorial_showable(p_place uuid, p_area uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.places p
                  where p.id = p_place and p.listing_status = 'live' and p.area_id = p_area
                    and p.status not in ('closed_temporarily', 'closed_permanently'))
     and private.admin_takedown_hold('places', p_place) is null
     and not private.editorial_venue_opted_out(p_place)
$$;

-- The table's own guard: whatever writes a row (the functions, or a service-key script), the place
-- is in the area and the month holds at most 20 picks.
create or replace function private.editorial_picks_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  -- Checked when a pick is made or pointed elsewhere; a renumber or a reason edit leaves it alone.
  if (tg_op = 'INSERT' or new.place_id <> old.place_id or new.area_id <> old.area_id)
     and not exists (select 1 from public.places p where p.id = new.place_id and p.area_id = new.area_id) then
    raise exception 'that place is not in this area' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' or new.area_id <> old.area_id or new.month <> old.month then
    perform pg_advisory_xact_lock(hashtextextended('editorial:' || new.area_id::text || ':' || new.month::text, 0));
    select count(*) into n from public.editorial_picks e
     where e.area_id = new.area_id and e.month = new.month and e.id <> new.id;
    if n >= 20 then
      raise exception 'the month is full (20 picks at most)' using errcode = '55000';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger editorial_picks_guard before insert or update on public.editorial_picks
  for each row execute function private.editorial_picks_guard();

-- A place whose listing is removed loses its picks the same moment. The rest of a published
-- month keeps showing, even below 10 (the curator is warned in admin and adds a replacement).
-- Hidden is not removed: the listing may come back, so its picks stay. The read (editorial_showable
-- and the read policy) leaves the place out while it is hidden, and publish refuses it until the
-- listing is live again or the curator removes the pick.
create or replace function private.editorial_drop_on_takedown() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  for r in delete from public.editorial_picks where place_id = new.id returning id, area_id, month, position, published loop
    perform private.log('editorial.auto_remove', 'editorial_picks', r.id::text,
      jsonb_build_object('place_id', new.id, 'area_id', r.area_id, 'month', r.month, 'published', r.published,
                         'listing_status', new.listing_status));
    update public.editorial_picks set position = position - 1
     where area_id = r.area_id and month = r.month and position > r.position;
  end loop;
  return null;
end $$;

create trigger places_editorial_drop after update of listing_status on public.places
  for each row when (new.listing_status = 'removed' and old.listing_status is distinct from new.listing_status)
  execute function private.editorial_drop_on_takedown();

-- Who reads what ------------------------------------------------------------------------------------

alter table public.editorial_picks enable row level security;
revoke all on public.editorial_picks from public, anon, authenticated;
grant select on public.editorial_picks to anon, authenticated;
grant select, insert, update, delete on public.editorial_picks to service_role;

create policy editorial_picks_read on public.editorial_picks for select to anon, authenticated
  using ((published and private.place_is_live(place_id)) or private.is_staff(array['curator', 'founder']));

-- Actions -------------------------------------------------------------------------------------------

create or replace function private.admin_editorial_add(p_actor uuid, p_area uuid, p_month date, p_place uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'founder']);
  v_reason text := private.editorial_need_reason(p_reason);
  v_problem text;
  problems text[];
  n int;
  v_pub boolean;
  v_pos int;
  v_id uuid;
begin
  if not exists (select 1 from public.areas where id = p_area) then
    raise exception 'area not found' using errcode = 'P0002';
  end if;
  v_problem := private.editorial_month_problem(p_area, p_month);
  if v_problem is not null then
    raise exception '%', v_problem using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('editorial:' || p_area::text || ':' || p_month::text, 0));
  if exists (select 1 from public.editorial_picks where area_id = p_area and month = p_month and place_id = p_place) then
    raise exception 'that place is already picked for this area and month' using errcode = '55000';
  end if;
  select count(*), bool_and(published), coalesce(max(position), 0) into n, v_pub, v_pos
    from public.editorial_picks where area_id = p_area and month = p_month;
  if n >= 20 then
    raise exception 'the month is full (20 picks at most)' using errcode = '55000';
  end if;
  problems := private.editorial_problems(p_place, p_area);
  if cardinality(problems) > 0 then
    raise exception 'place refused: %', array_to_string(problems, '; ') using errcode = '22023';
  end if;
  -- A pick added to a published month (a replacement) shows at once, like the rest of the month.
  v_pub := coalesce(v_pub, false);
  insert into public.editorial_picks (area_id, month, place_id, reason, position, published, published_at)
  values (p_area, p_month, p_place, v_reason, v_pos + 1, v_pub, case when v_pub then now() end)
  returning id into v_id;
  perform private.admin_log('editorial.add', 'editorial_picks', v_id::text, v_role,
    jsonb_build_object('area_id', p_area, 'month', p_month, 'place_id', p_place, 'reason', v_reason,
                       'position', v_pos + 1, 'published', v_pub));
  return jsonb_build_object('id', v_id, 'count', n + 1, 'position', v_pos + 1, 'published', v_pub);
end $$;

create or replace function private.admin_editorial_edit(p_actor uuid, p_pick uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'founder']);
  v_reason text := private.editorial_need_reason(p_reason);
  e public.editorial_picks;
begin
  select * into e from public.editorial_picks where id = p_pick for update;
  if not found then
    raise exception 'pick not found' using errcode = 'P0002';
  end if;
  if e.month < private.editorial_month(e.area_id) then
    raise exception 'that month has ended' using errcode = '22023';
  end if;
  update public.editorial_picks set reason = v_reason where id = p_pick;
  perform private.admin_log('editorial.edit', 'editorial_picks', p_pick::text, v_role,
    jsonb_build_object('area_id', e.area_id, 'month', e.month, 'place_id', e.place_id, 'reason', v_reason, 'was', e.reason));
  return jsonb_build_object('id', p_pick, 'reason', v_reason);
end $$;

-- A bad venue goes the same day: removal works on a published month, and the rest keeps showing
-- even below 10. The result says so, and admin warns the curator.
create or replace function private.admin_editorial_remove(p_actor uuid, p_pick uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'founder']);
  v_why text := private.admin_need_reason(p_reason);
  e public.editorial_picks;
  v_left int;
begin
  select * into e from public.editorial_picks where id = p_pick for update;
  if not found then
    raise exception 'pick not found' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('editorial:' || e.area_id::text || ':' || e.month::text, 0));
  delete from public.editorial_picks where id = p_pick;
  update public.editorial_picks set position = position - 1
   where area_id = e.area_id and month = e.month and position > e.position;
  select count(*) into v_left from public.editorial_picks where area_id = e.area_id and month = e.month;
  perform private.admin_log('editorial.remove', 'editorial_picks', p_pick::text, v_role,
    jsonb_build_object('area_id', e.area_id, 'month', e.month, 'place_id', e.place_id, 'reason', v_why,
                       'published', e.published, 'left', v_left));
  return jsonb_build_object('id', p_pick, 'count', v_left, 'published', e.published,
                            'below_minimum', e.published and v_left < 10);
end $$;

create or replace function private.admin_editorial_publish(p_actor uuid, p_area uuid, p_month date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'founder']);
  v_problem text;
  n int;
  v_pub boolean;
  r record;
  problems text[];
  v_all text[] := '{}';
  v_when timestamptz := now();
begin
  if not exists (select 1 from public.areas where id = p_area) then
    raise exception 'area not found' using errcode = 'P0002';
  end if;
  v_problem := private.editorial_month_problem(p_area, p_month);
  if v_problem is not null then
    raise exception '%', v_problem using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('editorial:' || p_area::text || ':' || p_month::text, 0));
  select count(*), bool_and(published) into n, v_pub from public.editorial_picks where area_id = p_area and month = p_month;
  if n > 0 and v_pub then
    raise exception 'this month is already published' using errcode = '55000';
  end if;
  if n < 10 then
    raise exception 'too few picks to publish: % of at least 10', n using errcode = '55000';
  end if;
  if n > 20 then
    raise exception 'too many picks to publish: % of at most 20', n using errcode = '22023';
  end if;
  -- Places close and checks go stale: every pick is checked again at the moment of publishing.
  for r in select e.place_id, p.name from public.editorial_picks e left join public.places p on p.id = e.place_id
            where e.area_id = p_area and e.month = p_month order by e.position loop
    problems := private.editorial_problems(r.place_id, p_area);
    if cardinality(problems) > 0 then
      v_all := v_all || format('%s (%s)', coalesce(r.name, r.place_id::text), array_to_string(problems, ', '));
    end if;
  end loop;
  if cardinality(v_all) > 0 then
    raise exception 'cannot publish; remove or re-check: %', array_to_string(v_all, '; ') using errcode = '55000';
  end if;
  update public.editorial_picks set published = true, published_at = v_when where area_id = p_area and month = p_month;
  perform private.admin_log('editorial.publish', 'editorial_picks', p_area::text || ':' || p_month::text, v_role,
    jsonb_build_object('area_id', p_area, 'month', p_month, 'count', n, 'published_at', v_when));
  return jsonb_build_object('area_id', p_area, 'month', p_month, 'count', n, 'published_at', v_when);
end $$;

create or replace function private.admin_editorial_unpublish(p_actor uuid, p_area uuid, p_month date, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'founder']);
  v_why text := private.admin_need_reason(p_reason);
  n int;
begin
  perform pg_advisory_xact_lock(hashtextextended('editorial:' || p_area::text || ':' || coalesce(p_month::text, ''), 0));
  update public.editorial_picks set published = false, published_at = null
   where area_id = p_area and month = p_month and published;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'this month is not published' using errcode = '55000';
  end if;
  perform private.admin_log('editorial.unpublish', 'editorial_picks', p_area::text || ':' || p_month::text, v_role,
    jsonb_build_object('area_id', p_area, 'month', p_month, 'count', n, 'reason', v_why));
  return jsonb_build_object('area_id', p_area, 'month', p_month, 'published', false);
end $$;

-- Who may call what: the service key only. The app roles call none of these.
revoke all on function
  private.editorial_clean_reason(text), private.editorial_need_reason(text),
  private.editorial_month(uuid, timestamptz), private.editorial_month_problem(uuid, date),
  private.editorial_venue_key(text), private.editorial_venue_opted_out(uuid),
  private.editorial_problems(uuid, uuid), private.editorial_showable(uuid, uuid),
  private.editorial_picks_guard(), private.editorial_drop_on_takedown(),
  private.admin_editorial_add(uuid, uuid, date, uuid, text), private.admin_editorial_edit(uuid, uuid, text),
  private.admin_editorial_remove(uuid, uuid, text), private.admin_editorial_publish(uuid, uuid, date),
  private.admin_editorial_unpublish(uuid, uuid, date, text)
  from public, anon, authenticated;
grant execute on function
  private.editorial_clean_reason(text), -- the table's check constraint calls it
  private.editorial_month(uuid, timestamptz), private.editorial_showable(uuid, uuid),
  private.admin_editorial_add(uuid, uuid, date, uuid, text), private.admin_editorial_edit(uuid, uuid, text),
  private.admin_editorial_remove(uuid, uuid, text), private.admin_editorial_publish(uuid, uuid, date),
  private.admin_editorial_unpublish(uuid, uuid, date, text)
  to service_role;
