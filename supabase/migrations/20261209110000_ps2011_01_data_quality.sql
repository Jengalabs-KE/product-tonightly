-- ps2011 (plan/19 row 2.11; plan/17 T3, N7, T25): the admin Data quality page by area, and the
-- 100-place hand check spread across areas.
--
-- Areas. plan/18 section 3 counts ten rows per city: the nine launch areas, plus "rest of the
-- Nairobi box". public.areas holds both the launch areas (status 'draft' or 'checked') and B11's
-- leftover ward shapes (status 'open_data'). Here a place in a launch area keeps that area; a place
-- in a ward, or with no area but inside the city box, counts under the city's '_rest' row. The key
-- '_rest' cannot clash with a real area: area slugs never start with '_'.
--
-- Everything here is counts and IDs. The views run as their owner and check the caller with
-- private.is_staff (curator, ops or founder; an active account; the second factor), like X9's view.
-- Hand-check answers live in their own tables, never in public.spot_checks, so they cannot move the
-- source breaker (admin_source_stats and admin_spot_check read spot_checks only).
--
-- Idempotent (create if not exists, create or replace), so the admin test harness can apply it again
-- inside its rolled-back transaction.

-- Area rows and place areas (private: read only by the views and functions below) -----------------

create or replace view private.quality_area_rows as
  select a.city_id, a.slug as area_key, a.name as area_name, a.priority::integer as area_order, a.id as area_id
    from public.areas a
   where a.status <> 'open_data'
  union all
  select c.id, '_rest', 'Rest of the ' || c.name || ' box', 32767, null::uuid
    from public.cities c
   where exists (select 1 from public.areas a where a.city_id = c.id);

create or replace view private.quality_place_area as
  select p.id as place_id, p.city_id, p.listing_status, p.status, p.category, p.hours, p.phone, p.website,
         p.price_band, p.last_verified, p.last_seen, p.claimed_by,
         case when a.id is not null and a.status <> 'open_data' and a.city_id = p.city_id then a.slug else '_rest' end as area_key
    from public.places p
    left join public.areas a on a.id = p.area_id
   where p.city_id is not null;

-- What the hand check draws from: live going-out places (any of the ten categories, not "Everyday")
-- that are not marked closed for good, which is what going-out lists show.
create or replace view private.quality_drawable as
  select q.place_id, q.city_id, q.area_key
    from private.quality_place_area q
   where q.listing_status = 'live' and q.category <> 'other' and q.status <> 'closed_permanently';

-- Every event with its city and area row: the place's area, else the launch area its venue point is
-- in (the lowest priority wins where shapes overlap, as in b08_13), else the rest of the city.
create or replace view private.quality_event_area as
  select e.id as event_id, e.listing_status, e.starts_at, e.last_checked,
         coalesce(q.city_id, e.city_id) as city_id,
         coalesce(q.area_key,
                  (select case when a.status <> 'open_data' then a.slug else '_rest' end
                     from public.areas a
                    where e.venue_location is not null and a.city_id = e.city_id and a.polygon is not null
                      and extensions.st_covers(a.polygon, e.venue_location)
                    order by a.priority limit 1),
                  '_rest') as area_key
    from public.events e
    left join private.quality_place_area q on q.place_id = e.place_id
   where coalesce(q.city_id, e.city_id) is not null;

revoke all on private.quality_area_rows, private.quality_place_area, private.quality_drawable, private.quality_event_area
  from public, anon, authenticated;

-- X9 coverage by area (T3, N7, T25) -------------------------------------------------------------
-- One row per area row, even an area with no places (zeros, never a missing row).
-- Maximum ages (T25, admin side): an event is past its age once it has started and is still live;
-- a Take or a photo once it is older than 90 days (a Take's age counts from its last edit).
create or replace view public.admin_quality_coverage with (security_barrier = true) as
  with pa as (
    select q.city_id, q.area_key,
           count(*) filter (where q.listing_status = 'live')                                          as live_places,
           count(*) filter (where q.listing_status = 'live' and q.category <> 'other')                as going_out,
           count(*) filter (where q.listing_status = 'live' and q.category = 'other')                 as everyday,
           count(*) filter (where q.listing_status = 'live' and q.hours is not null)                  as with_hours,
           count(*) filter (where q.listing_status = 'live' and (q.phone is not null or q.website is not null)) as with_contact,
           count(*) filter (where q.listing_status = 'live' and q.price_band is not null)             as with_price,
           count(*) filter (where q.listing_status = 'live'
                              and exists (select 1 from public.place_photos f where f.place_id = q.place_id)) as with_photos,
           count(distinct q.category) filter (where q.listing_status = 'live' and q.category <> 'other') as going_out_categories,
           count(*) filter (where q.listing_status = 'live' and q.last_verified > now() - interval '90 days') as checked_90d,
           count(*) filter (where q.listing_status = 'live' and q.last_seen < now() - interval '60 days')     as stale_60d,
           count(*) filter (where q.listing_status = 'live' and q.status = 'unverified')              as status_unverified,
           count(*) filter (where q.listing_status = 'live' and q.category <> 'other' and q.status <> 'closed_permanently') as drawable
      from private.quality_place_area q
     group by q.city_id, q.area_key
  ), ev as (
    select e.city_id, e.area_key,
           count(*) filter (where e.starts_at >= now() and e.starts_at < now() + interval '14 days')  as events_next_14d,
           count(*) filter (where e.starts_at between now() and now() + interval '3 days'
                              and (e.last_checked is null or e.last_checked < now() - interval '48 hours')) as events_not_rechecked,
           count(*) filter (where e.starts_at < now())                                                as events_past_start
      from private.quality_event_area e
     where e.listing_status = 'live'
     group by e.city_id, e.area_key
  ), tk as (
    select coalesce(q.city_id, e.city_id) as city_id, coalesce(q.area_key, e.area_key) as area_key, count(*) as takes_over_90d
      from public.takes t
      left join private.quality_place_area q on q.place_id = t.place_id
      left join private.quality_event_area e on e.event_id = t.event_id
     where t.status = 'live' and t.deleted_at is null
       and coalesce(t.edited_at, t.created_at) < now() - interval '90 days'
       and coalesce(q.city_id, e.city_id) is not null
     group by 1, 2
  ), ph as (
    select q.city_id, q.area_key, count(*) as photos_over_90d
      from public.place_photos f
      join private.quality_place_area q on q.place_id = f.place_id
     where q.listing_status = 'live' and f.created_at < now() - interval '90 days'
     group by q.city_id, q.area_key
  )
  select r.city_id, r.area_key, r.area_name, r.area_order, r.area_id,
         coalesce(pa.live_places, 0)          as live_places,
         coalesce(pa.going_out, 0)            as going_out,
         coalesce(pa.everyday, 0)             as everyday,
         coalesce(pa.with_hours, 0)           as with_hours,
         coalesce(pa.with_contact, 0)         as with_contact,
         coalesce(pa.with_price, 0)           as with_price,
         coalesce(pa.with_photos, 0)          as with_photos,
         coalesce(pa.going_out_categories, 0) as going_out_categories,
         coalesce(pa.checked_90d, 0)          as checked_90d,
         coalesce(pa.stale_60d, 0)            as stale_60d,
         coalesce(pa.status_unverified, 0)    as status_unverified,
         coalesce(pa.drawable, 0)             as drawable,
         coalesce(ev.events_next_14d, 0)      as events_next_14d,
         coalesce(ev.events_not_rechecked, 0) as events_not_rechecked,
         coalesce(ev.events_past_start, 0)    as events_past_start,
         coalesce(tk.takes_over_90d, 0)       as takes_over_90d,
         coalesce(ph.photos_over_90d, 0)      as photos_over_90d
    from private.quality_area_rows r
    left join pa on pa.city_id = r.city_id and pa.area_key = r.area_key
    left join ev on ev.city_id = r.city_id and ev.area_key = r.area_key
    left join tk on tk.city_id = r.city_id and tk.area_key = r.area_key
    left join ph on ph.city_id = r.city_id and ph.area_key = r.area_key
   where private.is_staff(array['curator', 'ops', 'founder']) and true /* active account and second factor: checked inside private.is_staff */;

-- Live places per area row and top-level category; "Everyday" ('other') is flagged so the page shows
-- it apart from the going-out ten. Every area row × category, zeros included.
create or replace view public.admin_quality_area_categories with (security_barrier = true) as
  select r.city_id, r.area_key, c.slug as category, c.name as category_name, c.position::integer as category_order,
         (c.slug = 'other') as everyday,
         count(q.place_id) as live_places
    from private.quality_area_rows r
    cross join public.categories c
    left join private.quality_place_area q
           on q.city_id = r.city_id and q.area_key = r.area_key and q.category = c.slug and q.listing_status = 'live'
   where c.is_top_level and private.is_staff(array['curator', 'ops', 'founder']) and true /* active account and second factor: checked inside private.is_staff */
   group by r.city_id, r.area_key, c.slug, c.name, c.position;

-- Live places per area row and source (plan/18 section 3's "not measured" cells): outside IDs
-- (Overture, OSM, Foursquare, Google place IDs, vendors), the sources of stored values, and venue
-- claims. A place with several sources counts once under each.
create or replace view public.admin_quality_area_sources with (security_barrier = true) as
  with ps as (
    select x.place_id, x.system as source from public.place_external_ids x
    union
    select s.place_id, s.source from public.place_sources s
    union
    select v.place_id, so.key from public.place_field_values v join public.sources so on so.id = v.source_id
    union
    select p.id, 'venue_claim' from public.places p where p.claimed_by is not null
  )
  select q.city_id, q.area_key, ps.source, count(distinct q.place_id) as live_places
    from ps
    join private.quality_place_area q on q.place_id = ps.place_id
   where q.listing_status = 'live'
     and private.is_staff(array['curator', 'ops', 'founder']) and true /* active account and second factor: checked inside private.is_staff */
   group by q.city_id, q.area_key, ps.source;

revoke all on public.admin_quality_coverage, public.admin_quality_area_categories, public.admin_quality_area_sources
  from public, anon, authenticated;
grant select on public.admin_quality_coverage, public.admin_quality_area_categories, public.admin_quality_area_sources
  to authenticated;

-- The 100-place hand check (N7; plan/17 "Data" done check) --------------------------------------
-- A run is one draw. A new draw adds a run; it never touches an earlier run's places or answers.

create table if not exists public.hand_check_runs (
  id          uuid primary key default gen_random_uuid(),
  city_id     uuid not null references public.cities (id) on delete restrict,
  target      integer not null check (target between 1 and 500),
  drawn       integer not null default 0 check (drawn >= 0),
  founder_picks integer not null default 0 check (founder_picks >= 0),
  shares      jsonb not null default '[]'::jsonb,     -- [{area_key, area_name, available, quota}] at draw time
  drawn_by    uuid not null references public.users (id) on delete restrict,
  drawn_at    timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists hand_check_runs_city_idx on public.hand_check_runs (city_id, drawn_at desc);

create table if not exists public.hand_check_items (
  id             uuid primary key default gen_random_uuid(),
  run_id         uuid not null references public.hand_check_runs (id) on delete cascade,
  place_id       uuid not null references public.places (id) on delete cascade,
  area_key       text not null,
  area_name      text not null,
  area_order     integer not null,
  position       integer not null,
  founder_pick   boolean not null default false,      -- one in five, spread across areas: the founder checks these
  is_open        boolean,
  right_spot     boolean,
  right_category boolean,
  hours_right    boolean,
  passed         boolean generated always as (is_open and right_spot and right_category and hours_right) stored,
  note           text check (note is null or length(note) <= 500),
  checked_by     uuid references public.users (id) on delete set null,
  checked_at     timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (run_id, place_id),
  -- All four answers are given together, or none yet.
  check (num_nulls(is_open, right_spot, right_category, hours_right) in (0, 4)),
  check ((checked_at is null) = (is_open is null))
);
create index if not exists hand_check_items_run_idx on public.hand_check_items (run_id, position);

alter table public.hand_check_runs enable row level security;
alter table public.hand_check_items enable row level security;
drop policy if exists hand_check_runs_staff_read on public.hand_check_runs;
create policy hand_check_runs_staff_read on public.hand_check_runs for select to authenticated
  using (private.is_staff(array['curator', 'ops', 'founder']));
drop policy if exists hand_check_items_staff_read on public.hand_check_items;
create policy hand_check_items_staff_read on public.hand_check_items for select to authenticated
  using (private.is_staff(array['curator', 'ops', 'founder']));
revoke all on public.hand_check_runs, public.hand_check_items from anon, authenticated;
grant select on public.hand_check_runs, public.hand_check_items to authenticated;

-- Draw: share `p_size` places equally across the city's area rows; an area with too few gives what
-- it cannot fill to the others (equal shares again, row order breaking ties); fewer in all than
-- `p_size` draws them all. Keep in step with apps/admin/src/lib/handcheck.ts (allocate).
create or replace function private.admin_hand_check_draw(p_actor uuid, p_city uuid default null, p_size integer default 100)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  v_city uuid := coalesce(p_city, (select id from public.cities where slug = 'nairobi'));
  v_size integer := coalesce(p_size, 100);
  v_keys text[];
  v_names text[];
  v_orders integer[];
  v_avail integer[];
  v_quota integer[];
  v_n integer;
  v_remaining integer;
  v_open integer;
  v_base integer;
  v_add integer;
  v_run uuid;
  v_drawn integer;
  v_founder integer;
  v_shares jsonb;
  i integer;
begin
  if v_city is null or not exists (select 1 from public.cities where id = v_city) then
    raise exception 'city not found' using errcode = 'P0002';
  end if;
  if v_size < 1 or v_size > 500 then
    raise exception 'the sample size must be between 1 and 500' using errcode = '22023';
  end if;
  select array_agg(r.area_key order by r.area_order, r.area_key), array_agg(r.area_name order by r.area_order, r.area_key),
         array_agg(r.area_order order by r.area_order, r.area_key), array_agg(coalesce(d.n, 0) order by r.area_order, r.area_key)
    into v_keys, v_names, v_orders, v_avail
    from private.quality_area_rows r
    left join (select q.area_key, count(*)::integer as n from private.quality_drawable q where q.city_id = v_city group by q.area_key) d
           on d.area_key = r.area_key
   where r.city_id = v_city;
  v_n := coalesce(cardinality(v_keys), 0);
  if v_n = 0 then
    raise exception 'this city has no areas' using errcode = '22023';
  end if;

  v_quota := array_fill(0, array[v_n]);
  select least(v_size, coalesce(sum(x), 0))::integer into v_remaining from unnest(v_avail) as x;
  while v_remaining > 0 loop
    v_open := 0;
    for i in 1 .. v_n loop
      if v_quota[i] < v_avail[i] then v_open := v_open + 1; end if;
    end loop;
    v_base := v_remaining / v_open;
    for i in 1 .. v_n loop
      exit when v_remaining = 0;
      if v_quota[i] < v_avail[i] then
        v_add := least(greatest(v_base, 1), v_avail[i] - v_quota[i]);
        v_quota[i] := v_quota[i] + v_add;
        v_remaining := v_remaining - v_add;
      end if;
    end loop;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('area_key', k, 'area_name', nm, 'available', av, 'quota', qu) order by o), '[]'::jsonb)
    into v_shares
    from unnest(v_keys, v_names, v_avail, v_quota) with ordinality as s(k, nm, av, qu, o);

  insert into public.hand_check_runs (city_id, target, shares, drawn_by)
  values (v_city, v_size, v_shares, p_actor) returning id into v_run;

  insert into public.hand_check_items (run_id, place_id, area_key, area_name, area_order, position)
  select v_run, d.place_id, s.k, s.nm, s.ao, row_number() over (order by s.o, d.rnd)
    from unnest(v_keys, v_names, v_orders, v_quota) with ordinality as s(k, nm, ao, qu, o)
    cross join lateral (
      select q.place_id, random() as rnd
        from private.quality_drawable q
       where q.city_id = v_city and q.area_key = s.k
       order by random()
       limit s.qu
    ) d;
  get diagnostics v_drawn = row_count;

  -- The founder's share: one in five, taken round-robin across the areas (first of each area, then
  -- the second of each, …) so it is spread like the whole sample.
  v_founder := ceil(v_drawn / 5.0)::integer;
  update public.hand_check_items h set founder_pick = true
   where h.id in (
     select x.id from (
       select i2.id, i2.area_order, row_number() over (partition by i2.area_key order by i2.position) as rn
         from public.hand_check_items i2 where i2.run_id = v_run
     ) x
     order by x.rn, x.area_order
     limit v_founder);

  update public.hand_check_runs set drawn = v_drawn, founder_picks = v_founder where id = v_run;
  perform private.admin_log('hand_check.draw', 'hand_check_runs', v_run::text, v_role,
                            jsonb_build_object('city_id', v_city, 'target', v_size, 'drawn', v_drawn));
  return jsonb_build_object('runId', v_run, 'target', v_size, 'drawn', v_drawn, 'short', v_drawn < v_size,
                            'founderPicks', v_founder, 'shares', v_shares);
end $$;

-- Record one place's four answers. A place passes only when all four are yes. Answers can be
-- corrected later (the audit log keeps each one); other runs are never touched.
create or replace function private.admin_hand_check_record(p_actor uuid, p_item uuid, p_open boolean, p_spot boolean,
                                                           p_category boolean, p_hours boolean, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  it public.hand_check_items;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_passed boolean;
begin
  if p_open is null or p_spot is null or p_category is null or p_hours is null then
    raise exception 'answer all four questions (open, right spot, right category, hours right)' using errcode = '22023';
  end if;
  if v_note is not null and length(v_note) > 500 then
    raise exception 'the note is too long (500 characters at most)' using errcode = '22023';
  end if;
  select * into it from public.hand_check_items where id = p_item for update;
  if not found then
    raise exception 'hand-check place not found' using errcode = 'P0002';
  end if;
  update public.hand_check_items
     set is_open = p_open, right_spot = p_spot, right_category = p_category, hours_right = p_hours,
         note = v_note, checked_by = p_actor, checked_at = now(), updated_at = now()
   where id = p_item;
  v_passed := p_open and p_spot and p_category and p_hours;
  perform private.admin_log('hand_check.record', 'hand_check_items', p_item::text, v_role,
                            jsonb_build_object('run_id', it.run_id, 'place_id', it.place_id, 'passed', v_passed,
                                               'answers', jsonb_build_object('open', p_open, 'spot', p_spot, 'category', p_category, 'hours', p_hours),
                                               'corrected', it.checked_at is not null));
  return jsonb_build_object('itemId', p_item, 'passed', v_passed);
end $$;

revoke execute on function
  private.admin_hand_check_draw(uuid, uuid, integer),
  private.admin_hand_check_record(uuid, uuid, boolean, boolean, boolean, boolean, text)
  from public, anon, authenticated, service_role;
grant execute on function
  private.admin_hand_check_draw(uuid, uuid, integer),
  private.admin_hand_check_record(uuid, uuid, boolean, boolean, boolean, boolean, text)
  to service_role;
