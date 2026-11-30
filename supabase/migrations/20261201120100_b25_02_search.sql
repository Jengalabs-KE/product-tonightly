-- B25 search, feeds and ranking v1, part 2: who is asking, hard limits, and search.
--
-- Search and every feed start from one context (ranking.context): the city and time, where the
-- person starts from, their taste, and their hard limits. Hard limits always come from the database
-- (the person's sensitive profile, or every "in" member of a Plan) and the request can only add to
-- them, never take any away. A place or event that breaks a hard limit is never returned. Unknown
-- data is allowed, flagged and loses a little score (docs/product/04: "not confirmed for X").
--
-- These functions are for the service key (the API and the worker). The API passes the signed-in
-- person's ID as `viewer` after checking the session; null means signed out.

-- Load the trigram and vector libraries in this session, so the search function may set their
-- settings (word similarity threshold, HNSW search width) for its own run.
select extensions.similarity('a', 'b'),
       '[1,2]'::extensions.vector operator(extensions.<=>) '[1,2]'::extensions.vector;

-- Context ------------------------------------------------------------------------------------------

create type ranking.ctx as (
  viewer        uuid,
  plan_id       uuid,
  city_id       uuid,
  tz            text,
  at            timestamptz,
  week_min      integer,      -- minutes since Monday 00:00 local at `at`
  -- hard limits
  diets         text[],
  allergies     text[],
  intolerances  text[],       -- not hard limits: flagged only
  not_tonight   text[],
  nt_feats      text[],       -- "not tonight" as document features ('t:sushi', 'cat:nightlife')
  cap_minor     bigint,       -- lowest budget cap, before the 10% margin
  group_size    integer,
  min_age       integer,      -- lowest age we can vouch for (date of birth, else 18 if declared, else 0); null signed out
  ages_known    boolean,      -- every person's date of birth is known
  signed_in     boolean,
  -- taste
  feats         jsonb,        -- {"cat:food": 0.9, "t:rooftop": 0.8}; null = no personal taste
  feats_sv      extensions.sparsevec(65536),  -- the same, hashed like the documents' feat_sv
  feat_norm     real,         -- sum of the top three positive weights
  taste_vec     extensions.vector(1024),
  personal      boolean,
  top_categories text[],      -- the person's top three categories by weight
  -- place in the world
  origin        extensions.geography(Point, 4326),
  origin_kind   text,         -- device, plan_area, home, city
  usual_spend   bigint,
  min_takes     integer,      -- Takes needed before a Tonightly rating is shown
  actions       integer,      -- saves, Takes, visits and votes so far (cold start)
  speed_kmh     real,
  overhead_min  real,
  detour        real
);

-- Slim rows for scoring. Search and feeds pass these around instead of whole table rows: a whole row
-- would read the embedding (4 KB) and the long text of every candidate.
create type ranking.pdoc as (place_id uuid, city_id uuid, area_id uuid, category text, subcategory text, location extensions.geography(Point, 4326), name_norm text, features text[], feat_sv extensions.sparsevec(65536), tag_slugs text[], tag_strength jsonb, diet_yes text[], diet_no text[], allergen_safe text[], allergen_unsafe text[], week_open int4multirange, specials jsonb, own_rating real, take_count integer, quality real, source_label text, is_bulk boolean);
create type ranking.prow as (id uuid, name text, category text, subcategory text, location extensions.geography(Point, 4326), area_id uuid, city_id uuid, price_band smallint, price_per_head_minor bigint, currency char(3), status text, booking_method text, is_claimed boolean, age_limit smallint, group_capacity integer, first_seen timestamptz, last_seen timestamptz, last_verified timestamptz, confidence real, opens_on date, listing_status text);
create type ranking.edoc as (event_id uuid, city_id uuid, place_id uuid, area_id uuid, category text, subcategories text[], location extensions.geography(Point, 4326), starts_at timestamptz, ends_at timestamptz, name_norm text, features text[], feat_sv extensions.sparsevec(65536), organiser_norm text, organiser_events integer, source_reliability real);
create type ranking.erow as (id uuid, title text, category text, subcategories text[], place_id uuid, venue_text text, starts_at timestamptz, ends_at timestamptz, time_zone text, price_from_minor bigint, currency char(3), ticket_url text, status text, label text, confidence real, last_checked timestamptz, first_seen timestamptz, age_limit smallint, organiser_name text, series_id uuid, listing_status text, venue_age_limit smallint);

create or replace function ranking.pdoc_by_id(id uuid) returns ranking.pdoc
language sql stable parallel safe as $$
  select row(d.place_id, d.city_id, d.area_id, d.category, d.subcategory, d.location, d.name_norm, d.features, d.feat_sv, d.tag_slugs, d.tag_strength, d.diet_yes, d.diet_no, d.allergen_safe, d.allergen_unsafe, d.week_open, d.specials, d.own_rating, d.take_count, d.quality, d.source_label, d.is_bulk)::ranking.pdoc from ranking.place_docs d where d.place_id = id
$$;
create or replace function ranking.prow_by_id(id uuid) returns ranking.prow
language sql stable parallel safe as $$
  select row(p.id, p.name, p.category, p.subcategory, p.location, p.area_id, p.city_id, p.price_band, p.price_per_head_minor, p.currency, p.status, p.booking_method, p.is_claimed, p.age_limit, p.group_capacity, p.first_seen, p.last_seen, p.last_verified, p.confidence, p.opens_on, p.listing_status)::ranking.prow from public.places p where p.id = id
$$;

-- Request fields come from the API as JSON. These read them without raising on bad input.
create or replace function ranking.as_uuid(t text) returns uuid
language sql immutable parallel safe as $$
  select case when t ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then t::uuid end
$$;
create or replace function ranking.as_num(t text) returns float8
language sql immutable parallel safe as $$
  select case when t ~ '^\s*-?[0-9]{1,12}(\.[0-9]{1,6})?\s*$' then t::float8 end
$$;
-- Bounds that keep a missing value missing (greatest() and least() skip nulls).
create or replace function ranking.clamp(x float8, lo float8, hi float8) returns float8
language sql immutable parallel safe as $$
  select case when x is null then null else least(greatest(x, lo), hi) end
$$;
create or replace function ranking.as_time(t text) returns timestamptz
language plpgsql stable parallel safe set search_path = '' as $$
declare
  v timestamptz;
begin
  if t is null or t = '' then return null; end if;
  v := t::timestamptz;
  -- A sanity window only: ages never use a future date, so a wide window is safe.
  if not isfinite(v) or v < now() - interval '3 years' or v > now() + interval '3 years' then
    raise exception 'time % is out of range', t using errcode = 'invalid_parameter_value';
  end if;
  return v;
exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
  raise exception 'time % is not a time', t using errcode = 'invalid_parameter_value';
end $$;

-- Age on a date from a date of birth.
create or replace function ranking.age_on(dob date, on_day date) returns integer
language sql immutable parallel safe as $$
  select case when dob is null then null else extract(year from age(on_day, dob))::int end
$$;

-- Words in a JSON array, normalised to the keys the documents use.
create or replace function ranking.json_words(j jsonb) returns text[]
language sql immutable parallel safe as $$
  select coalesce(array(select distinct lower(btrim(x)) from jsonb_array_elements_text(
           case when jsonb_typeof(j) = 'array' then j else '[]'::jsonb end) x where btrim(x) <> ''), '{}')
$$;

-- Taste features from a taste profile: category weights as 'cat:', everything else as 't:' (a tag or
-- a subcategory, written the same way the documents write them). Top tags weigh 0.8, then 0.1 less
-- each, at least 0.4. Keys that are not categories in category_weights count as 't:' too (onboarding
-- picks such as "rooftop" or "nyama-choma"). The same key twice keeps its highest weight.
create or replace function ranking.profile_feats(category_weights jsonb, top_tags text[]) returns jsonb
language sql immutable parallel safe as $$
  select coalesce(jsonb_object_agg(k, w), '{}'::jsonb) from (
    select k, max(w) as w from (
      select case when public.is_category(e.key) then 'cat:' || e.key else 't:' || ranking.norm(e.key) end as k,
             greatest(-1, least(1, (e.value #>> '{}')::real)) as w
      from jsonb_each(case when jsonb_typeof(category_weights) = 'object' then category_weights else '{}'::jsonb end) e
      where jsonb_typeof(e.value) = 'number'
      union all
      select 't:' || ranking.norm(t), greatest(0.4, 0.8 - 0.1 * (o - 1))
      from unnest(coalesce(top_tags, '{}')) with ordinality as x(t, o)
    ) y where k not in ('t:', 'cat:') group by k
  ) f
$$;

create or replace function ranking.context(viewer uuid, req jsonb) returns ranking.ctx
language plpgsql stable security definer set search_path = '' as $$
declare
  c ranking.ctx;
  r jsonb := coalesce(req, '{}'::jsonb);
  lim jsonb := coalesce(r -> 'limits', '{}'::jsonb);
  tr jsonb := coalesce(r -> 'travel', '{}'::jsonb);
  plan_city uuid;
  plan_area uuid;
  u record;
  f jsonb;
  members uuid[];
begin
  c.viewer := viewer;
  c.signed_in := viewer is not null;
  -- The moment to rank for, within 400 days of now. Ages are always worked out on today's date (or
  -- earlier): a date in the future must never make anyone older.
  c.at := coalesce(ranking.as_time(r ->> 'at'), now());

  if r ? 'plan_id' and nullif(r ->> 'plan_id', '') is not null then
    select p.id, p.city_id, p.area_id into c.plan_id, plan_city, plan_area from public.plans p where p.id = ranking.as_uuid(r ->> 'plan_id');
    if c.plan_id is null then
      raise exception 'plan not found' using errcode = 'no_data_found';
    end if;
    -- An approved member who has not said they are out (B08's is_plan_member, and not "out").
    if viewer is null or not exists (select 1 from public.plan_members m where m.plan_id = c.plan_id and m.user_id = viewer
                                       and m.join_approved and m.state <> 'out') then
      raise exception 'not a member of this plan' using errcode = 'insufficient_privilege';
    end if;
  end if;

  -- City: asked for, the Plan's, the person's, or the first launched city.
  c.city_id := coalesce(
    (select id from public.cities where slug = r ->> 'city'),
    ranking.as_uuid(r ->> 'city_id'),
    plan_city,
    (select city_id from public.users where id = viewer),
    (select id from public.cities where launched order by created_at limit 1));
  select time_zone into c.tz from public.cities where id = c.city_id;
  c.tz := coalesce(c.tz, 'Africa/Nairobi');
  c.week_min := ranking.week_minute(c.at, c.tz);
  c.min_takes := coalesce((private.config_value('ratings.min_takes_for_number', c.city_id) #>> '{}')::int, 5);

  -- Hard limits: from the database, then what the request adds.
  if c.plan_id is not null then
    select array_agg(m.user_id) into members from public.plan_members m
     where m.plan_id = c.plan_id and m.state = 'in' and m.join_approved;
    members := coalesce(members, '{}');
    -- The group is the members who are in. The person asking always gets their own limits too.
    c.group_size := cardinality(members);
    if viewer is not null and not (viewer = any (members)) then
      members := members || viewer;
    end if;
  elsif viewer is not null then
    members := array[viewer];
  else
    members := '{}';
  end if;

  -- A diet word we do not know is kept as it is: it can never be confirmed, so it is always flagged.
  select coalesce(array_agg(distinct d) filter (where d is not null and d <> ''), '{}'),
         coalesce(array_agg(distinct a) filter (where a is not null and a <> ''), '{}'),
         coalesce(array_agg(distinct i) filter (where i is not null and i <> ''), '{}')
    into c.diets, c.allergies, c.intolerances
  from (select coalesce(ranking.diet_key(x), replace(lower(btrim(x)), ' ', '_')) as d, null::text as a, null::text as i
          from public.user_sensitive s, unnest(s.diet || s.faith_rules) x where s.user_id = any (members)
        union all
        select null, ranking.allergen_key(x), null
          from public.user_sensitive s, unnest(s.allergies) x where s.user_id = any (members)
        union all
        select null, null, ranking.allergen_key(x)
          from public.user_sensitive s, unnest(s.intolerances) x where s.user_id = any (members)) z;

  if cardinality(members) > 0 then
    select min(coalesce(ranking.age_on(s.date_of_birth, (least(c.at, now()) at time zone c.tz)::date),
                        case when u2.declared_18_plus then 18 else 0 end)),
           bool_and(s.date_of_birth is not null)
      into c.min_age, c.ages_known
    from unnest(members) m(id)
    join public.users u2 on u2.id = m.id
    left join public.user_sensitive s on s.user_id = m.id;
  end if;

  if c.plan_id is not null then
    select min(n.budget_cap_minor), coalesce(array_agg(distinct lower(x)) filter (where x is not null), '{}')
      into c.cap_minor, c.not_tonight
    from public.plan_private_needs n left join lateral unnest(n.not_tonight) x on true
    where n.plan_id = c.plan_id and n.user_id = any (members);
  end if;
  c.not_tonight := coalesce(c.not_tonight, '{}');

  -- What the request adds (only ever stricter).
  c.diets := array(select distinct x from unnest(c.diets || array(select coalesce(ranking.diet_key(w), replace(w, ' ', '_'))
                                                                  from unnest(ranking.json_words(lim -> 'diets')) w)) x
                   where x is not null and x <> '' order by 1);
  c.allergies := array(select distinct x from unnest(c.allergies || array(select ranking.allergen_key(w) from unnest(ranking.json_words(lim -> 'allergies')) w)) x
                       where x is not null order by 1);
  c.not_tonight := array(select distinct x from unnest(c.not_tonight || ranking.json_words(lim -> 'not_tonight')) x order by 1);
  c.nt_feats := array(select 't:' || ranking.norm(x) from unnest(c.not_tonight) x)
             || array(select 'cat:' || x from unnest(c.not_tonight) x);
  if jsonb_typeof(lim -> 'max_price_minor') = 'number' and (lim ->> 'max_price_minor')::numeric between 0 and 1e12 then
    c.cap_minor := least(coalesce(c.cap_minor, (lim ->> 'max_price_minor')::bigint), (lim ->> 'max_price_minor')::bigint);
  end if;
  if jsonb_typeof(lim -> 'group_size') = 'number' and (lim ->> 'group_size')::numeric between 1 and 1000 then
    c.group_size := greatest(coalesce(c.group_size, 0), round((lim ->> 'group_size')::numeric)::int);
  end if;
  if jsonb_typeof(lim -> 'min_age') = 'number' and (lim ->> 'min_age')::numeric between 0 and 120 then
    c.min_age := least(coalesce(c.min_age, round((lim ->> 'min_age')::numeric)::int), round((lim ->> 'min_age')::numeric)::int);
  end if;

  -- Taste: the person's profile, or the Plan's members merged (a plain average of their features).
  if cardinality(members) > 0 then
    select coalesce(jsonb_object_agg(k, w), '{}'::jsonb), bool_or(personal)
      into f, c.personal
    from (select k, (sum(w) / cardinality(members))::real as w, true as personal
          from public.taste_profiles t
          cross join lateral jsonb_each_text(ranking.profile_feats(t.category_weights, t.top_tags)) e(k, wtext)
          cross join lateral (select e.wtext::real as w) ww
          where t.user_id = any (members) and t.personalisation
          group by k) z;
    if c.personal then
      c.feats := f;
      c.feat_norm := (select coalesce(sum(v), 0) from (select (value #>> '{}')::real as v from jsonb_each(f)
                       where (value #>> '{}')::real > 0 order by 1 desc limit 3) t);
      c.top_categories := array(select substr(key, 5) from jsonb_each(f) where key like 'cat:%' and (value #>> '{}')::real > 0
                                order by (value #>> '{}')::real desc, key limit 3);
      select extensions.avg(t.taste_vector::extensions.vector(1024)) into c.taste_vec
        from public.taste_profiles t
       where t.user_id = any (members) and t.personalisation and t.taste_vector is not null
         and extensions.vector_dims(t.taste_vector) = 1024;
    end if;
  end if;
  c.personal := coalesce(c.personal, false);
  if c.feat_norm is not null and c.feat_norm <= 0 then
    c.feats := null; c.personal := false;
  end if;
  if c.feats is not null then
    select ('{' || coalesce(string_agg(i || ':' || w, ',' order by i), '') || '}/65536')::extensions.sparsevec(65536)
      into c.feats_sv
      from (select ranking.feature_index(key) as i, sum((value #>> '{}')::real) as w
              from jsonb_each(c.feats) group by 1 having sum((value #>> '{}')::real) <> 0) x;
  end if;

  if viewer is not null then
    select s.usual_spend_minor into c.usual_spend from public.user_sensitive s where s.user_id = viewer;
    select (select count(*) from public.saves where user_id = viewer)
         + (select count(*) from public.takes where author_id = viewer and deleted_at is null)
         + (select count(*) from public.visits where user_id = viewer)
         + (select count(*) from public.votes where user_id = viewer)
      into c.actions;
  end if;
  c.actions := coalesce(c.actions, 0);

  -- Where from: the device (sent with consent by the app), the Plan's area, the person's home or usual
  -- start area, or the city centre. Area level only for anything we hold.
  if jsonb_typeof(r -> 'lat') = 'number' and jsonb_typeof(r -> 'lng') = 'number'
     and (r ->> 'lat')::numeric between -90 and 90 and (r ->> 'lng')::numeric between -180 and 180 then
    c.origin := extensions.st_setsrid(extensions.st_makepoint((r ->> 'lng')::float8, (r ->> 'lat')::float8), 4326)::extensions.geography;
    c.origin_kind := 'device';
  end if;
  if c.origin is null and plan_area is not null then
    select extensions.st_pointonsurface(a.polygon::extensions.geometry)::extensions.geography into c.origin
      from public.areas a where a.id = plan_area and a.polygon is not null;
    if c.origin is not null then c.origin_kind := 'plan_area'; end if;
  end if;
  if c.origin is null and viewer is not null then
    select extensions.st_pointonsurface(a.polygon::extensions.geometry)::extensions.geography into c.origin
      from public.areas a
     where a.polygon is not null and a.id = coalesce(
             (select home_area_id from public.user_profiles where user_id = viewer),
             (select s.usual_start_areas[1] from public.user_sensitive s where s.user_id = viewer));
    if c.origin is not null then c.origin_kind := 'home'; end if;
  end if;
  if c.origin is null then
    select centre into c.origin from public.cities where id = c.city_id;
    c.origin_kind := 'city';
  end if;

  -- Travel: the API passes the time-of-day speed from packages/geo; these are its daytime values.
  c.speed_kmh := least(80, greatest(5, coalesce(ranking.as_num(tr ->> 'speed_kmh')::real, 22)));
  c.overhead_min := least(30, greatest(0, coalesce(ranking.as_num(tr ->> 'overhead_min')::real, 4)));
  c.detour := least(3, greatest(1, coalesce(ranking.as_num(tr ->> 'detour')::real, 1.35)));
  return c;
end $$;

-- Small pieces, inlined into the queries (plain SQL, no settings, so the planner can inline them) --

-- Within m metres. The same answer as st_dwithin, written as a box test (uses the GiST index) and an
-- exact distance: on geography, st_dwithin makes the planner expect one row, and it then picks joins
-- that are slow for thousands.
create or replace function ranking.within(loc extensions.geography, origin extensions.geography, m float8) returns boolean
language sql immutable parallel safe as $$
  select loc operator(extensions.&&) extensions._st_expand(origin, m) and extensions.st_distance(loc, origin) <= m
$$;

-- Open for `mins` minutes from minute `t` of the week (worked out once per call). Plain SQL so it is
-- inlined; only places with special days fall back to ranking.open_for.
create or replace function ranking.open_from(week int4multirange, specials jsonb, t integer, mins integer,
                                            at timestamptz, tz text) returns boolean
language sql immutable parallel safe as $$
  select case when specials is not null then ranking.open_for(week, specials, at, mins, tz)
              when week is null then null
              when t + greatest(mins, 1) <= 10080 then week @> int4range(t, t + greatest(mins, 1))
              else week @> int4range(t, 10080) and week @> int4range(0, t + greatest(mins, 1) - 10080) end
$$;

create or replace function ranking.travel_min(km float8, c ranking.ctx) returns real
language sql immutable parallel safe as $$
  select case when km is null then null else (2 * c.overhead_min + km * c.detour / c.speed_kmh * 60)::real end
$$;

create or replace function ranking.taste_of(fsv extensions.sparsevec, c ranking.ctx) returns real
language sql immutable parallel safe as $$
  -- How much of what the person likes the item has: the weights of its features over the sum of the
  -- person's top three. One sparse inner product. Null when there is no personal taste.
  select case when c.feats_sv is null then null
              else least(1, greatest(0, -(fsv operator(extensions.<#>) c.feats_sv) / nullif(c.feat_norm, 0)))::real end
$$;

create or replace function ranking.freshness(checked timestamptz, at timestamptz) returns real
language sql immutable parallel safe as $$
  select case when checked is null then 0.5
              when at - checked <= interval '30 days' then 1
              when at - checked >= interval '180 days' then 0.2
              else 1 - 0.8 * extract(epoch from (at - checked - interval '30 days')) / extract(epoch from interval '150 days')
         end::real
$$;

-- A place breaks a hard limit. Diet and allergen "no" come from the document; age, price, size and
-- "not tonight" from the listing row.
create or replace function ranking.place_breaks(diet_no text[], allergen_unsafe text[], features text[],
    age_limit smallint, price bigint, capacity integer, c ranking.ctx) returns boolean
language sql immutable parallel safe as $$
  -- Each test is skipped outright when the person has no such limit, so the planner sees no filter
  -- at all (an always-false filter on an empty list wrecks its row estimates).
  select (cardinality(c.diets) > 0 and diet_no && c.diets)
      or (cardinality(c.allergies) > 0 and allergen_unsafe && c.allergies)
      or (cardinality(c.nt_feats) > 0 and features && c.nt_feats)
      or (age_limit is not null and age_limit > 0 and c.min_age is not null and c.min_age < age_limit)
      or (c.cap_minor is not null and price is not null and price > c.cap_minor * 1.1)
      or (c.group_size is not null and capacity is not null and capacity < c.group_size)
$$;

-- An event breaks a limit: the stricter of its own and its venue's age limit, the budget cap, and
-- "not tonight" on its own or its venue's features.
create or replace function ranking.event_breaks(age_limit smallint, venue_age smallint, price bigint, features text[],
                                               venue_features text[], c ranking.ctx) returns boolean
language sql immutable parallel safe as $$
  select (coalesce(greatest(age_limit, venue_age), 0) > 0 and c.min_age is not null and c.min_age < greatest(age_limit, venue_age))
      or (c.cap_minor is not null and price is not null and price > c.cap_minor * 1.1)
      or (cardinality(c.nt_feats) > 0 and (features && c.nt_feats or coalesce(venue_features, '{}') && c.nt_feats))
$$;

-- What is not known about a place for these limits. Only computed for rows being returned.
create or replace function ranking.place_flags(d ranking.pdoc, p ranking.prow, c ranking.ctx) returns text[]
language sql immutable parallel safe as $$
  select array_remove(array_remove(
      array(select 'unconfirmed:diet:' || x from unnest(c.diets) x where not (x = any (d.diet_yes)) order by 1)
   || array(select 'unconfirmed:allergy:' || x from unnest(c.allergies) x where not (x = any (d.allergen_safe)) order by 1)
   || array(select 'unconfirmed:intolerance:' || x from unnest(c.intolerances) x
             where not (x = any (d.allergen_safe)) and not (x = any (c.allergies)) order by 1)
   || array[
        case when p.age_limit >= 18 and c.min_age is null then 'adults_only' end,
        case when p.age_limit >= 18 and c.min_age is not null and not coalesce(c.ages_known, false) then 'age_unconfirmed' end,
        case when c.cap_minor is not null and p.price_per_head_minor is null then 'price_unknown' end,
        case when c.group_size is not null and p.group_capacity is null then 'capacity_unknown' end,
        case when p.status = 'closed_temporarily' then 'closed_temporarily' end,
        case when p.status = 'opening_soon' then 'opening_soon' end,
        case when d.week_open is null and d.specials is null then 'hours_unknown' end
      ], null), null)
$$;

create or replace function ranking.unconfirmed(d ranking.pdoc, c ranking.ctx) returns boolean
language sql immutable parallel safe as $$
  select (cardinality(c.diets) > 0 and not (c.diets <@ d.diet_yes))
      or (cardinality(c.allergies) > 0 and not (c.allergies <@ d.allergen_safe))
$$;

create or replace function ranking.place_display(d ranking.pdoc, p ranking.prow, c ranking.ctx) returns jsonb
language sql stable parallel safe as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'name', p.name, 'category', p.category, 'subcategory', p.subcategory,
    'area', (select a.name from public.areas a where a.id = p.area_id),
    'lat', extensions.st_y(p.location::extensions.geometry), 'lng', extensions.st_x(p.location::extensions.geometry),
    'distance_km', round((extensions.st_distance(p.location, c.origin) / 1000)::numeric, 2),
    'travel_min', round(ranking.travel_min(extensions.st_distance(p.location, c.origin) / 1000, c)),
    'from', c.origin_kind,
    'price_band', p.price_band, 'price_per_head_minor', p.price_per_head_minor, 'currency', p.currency,
    'status', p.status, 'booking_method', p.booking_method, 'is_claimed', p.is_claimed,
    'rating', case when d.take_count >= c.min_takes then round(d.own_rating::numeric, 1) end,
    'take_count', d.take_count,
    'open_now', ranking.open_from(d.week_open, d.specials, c.week_min, 1, c.at, c.tz),
    'checked_at', coalesce(p.last_verified, p.last_seen),
    'source', d.source_label,
    'is_new', p.first_seen > c.at - interval '30 days' and not d.is_bulk))
$$;

create or replace function ranking.event_display(d ranking.edoc, e ranking.erow, c ranking.ctx) returns jsonb
language sql stable parallel safe as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'title', e.title, 'category', e.category, 'subcategories', to_jsonb(e.subcategories),
    'starts_at', e.starts_at, 'ends_at', e.ends_at, 'time_zone', e.time_zone,
    'venue', coalesce((select p.name from public.places p where p.id = e.place_id), e.venue_text),
    'place_id', e.place_id,
    'area', (select a.name from public.areas a where a.id = d.area_id),
    'distance_km', round((extensions.st_distance(d.location, c.origin) / 1000)::numeric, 2),
    'travel_min', round(ranking.travel_min(extensions.st_distance(d.location, c.origin) / 1000, c)),
    'from', c.origin_kind,
    'price_from_minor', e.price_from_minor, 'currency', e.currency, 'ticket_url', e.ticket_url,
    'status', e.status, 'label', e.label, 'checked_at', e.last_checked, 'age_limit', greatest(e.age_limit, e.venue_age_limit),
    'organiser', e.organiser_name))
$$;

-- Nearest documents by meaning. The planner picks the vector index or a plain scan by table size (a
-- plain scan wins below about 20,000 rows); the index settings apply only inside this call.
create or replace function ranking.vector_neighbours(doc_kind text, qv extensions.vector, city uuid, n integer)
returns table (id uuid, sim real)
language sql stable security definer
set search_path = ''
set hnsw.ef_search = 80
set hnsw.iterative_scan = relaxed_order
as $$
  (select d.place_id, (1 - (d.embedding operator(extensions.<=>) qv::extensions.vector(1024)))::real
     from ranking.place_docs d
    where doc_kind = 'place' and qv is not null and d.embedding is not null and d.city_id = city
    order by d.embedding operator(extensions.<=>) qv::extensions.vector(1024) limit n)
  union all
  (select d.event_id, (1 - (d.embedding operator(extensions.<=>) qv::extensions.vector(1024)))::real
     from ranking.event_docs d
    where doc_kind = 'event' and qv is not null and d.embedding is not null and d.city_id = city
    order by d.embedding operator(extensions.<=>) qv::extensions.vector(1024) limit n)
$$;

-- The n nearest documents to a point, by the location index.
create or replace function ranking.nearest_places(c ranking.ctx, radius_km float8, n integer) returns setof uuid
language sql stable as $$
  select d.place_id from ranking.place_docs d
   where d.city_id = c.city_id and (radius_km is null or ranking.within(d.location, c.origin, radius_km * 1000))
   order by d.location operator(extensions.<->) c.origin limit n
$$;

-- Search -------------------------------------------------------------------------------------------
-- req: {
--   q, q_embedding (1024 numbers, optional), kinds ["place","event"], city, at, lat, lng, plan_id,
--   limits {diets, allergies, max_price_minor, group_size, not_tonight},
--   filters {categories, subcategories, tags_all, tags_any, area_ids, radius_km, max_travel_min,
--            open_now, open_at, open_for_min, min_rating, max_price_minor, max_price_band,
--            diets, allergen_free, bookable, from, to},
--   boost {subcategories, categories}  (what the parser read from the words: lifts, never filters),
--   limit (max 50), offset }
-- Filters narrow what the person asked for; limits are hard. Explicit diet and allergen filters (a
-- "Vegetarian" chip) need a confirmed yes; profile limits only need "not a known no".

create or replace function ranking.search(viewer uuid, req jsonb)
returns table (kind text, id uuid, score real, relevance real, parts jsonb, flags text[], display jsonb)
language plpgsql stable security definer
set search_path = ''
set pg_trgm.word_similarity_threshold = 0.45
set hnsw.ef_search = 100
set hnsw.iterative_scan = relaxed_order
as $$
declare
  c ranking.ctx := ranking.context(viewer, req);
  f jsonb := coalesce(req -> 'filters', '{}'::jsonb);
  w jsonb := coalesce(private.config_value('search.weights', c.city_id), '{}'::jsonb);
  q text := left(coalesce(req ->> 'q', ''), 200);
  qn text := ranking.norm(left(coalesce(req ->> 'q', ''), 200));
  words text[];
  q_or tsquery;
  q_and tsquery;
  qv extensions.vector(1024);
  kinds text[] := coalesce(ranking.json_words(req -> 'kinds'), '{}');
  lim integer := least(greatest(coalesce(ranking.as_num(req ->> 'limit'), 20), 1), 50)::int;
  off integer := least(greatest(coalesce(ranking.as_num(req ->> 'offset'), 0), 0), 500)::int;
  cats text[] := ranking.json_words(f -> 'categories');
  subs text[] := array(select ranking.norm(x) from unnest(ranking.json_words(f -> 'subcategories')) x);
  tags_all text[] := ranking.json_words(f -> 'tags_all');
  tags_any text[] := ranking.json_words(f -> 'tags_any');
  boost_subs text[] := array(select ranking.norm(x) from unnest(ranking.json_words(req -> 'boost' -> 'subcategories')) x);
  boost_cats text[] := ranking.json_words(req -> 'boost' -> 'categories');
  want_diets text[] := array(select ranking.diet_key(x) from unnest(ranking.json_words(f -> 'diets')) x);
  want_free text[] := array(select ranking.allergen_key(x) from unnest(ranking.json_words(f -> 'allergen_free')) x);
  area_ids uuid[];
  exclude_ids uuid[] := array(select ranking.as_uuid(x) from jsonb_array_elements_text(
                          case when jsonb_typeof(req -> 'exclude_ids') = 'array' then req -> 'exclude_ids' else '[]'::jsonb end) x
                        where ranking.as_uuid(x) is not null limit 100);
  radius_m float8 := ranking.clamp(ranking.as_num(f ->> 'radius_km'), 0.05, 200) * 1000;
  max_travel real := ranking.clamp(ranking.as_num(f ->> 'max_travel_min'), 1, 600);
  open_at timestamptz := case when f ->> 'open_now' = 'true' then c.at else ranking.as_time(f ->> 'open_at') end;
  open_for integer := least(greatest(coalesce(ranking.as_num(f ->> 'open_for_min'), 60), 1), 1440)::int;
  open_min integer;
  min_q real := ranking.clamp(ranking.as_num(f ->> 'min_rating'), 0, 5) / 5;
  max_price bigint := ranking.clamp(ranking.as_num(f ->> 'max_price_minor'), 0, 1e12)::bigint;
  max_band smallint := ranking.clamp(ranking.as_num(f ->> 'max_price_band'), 1, 4)::smallint;
  bookable boolean := coalesce(f ->> 'bookable' = 'true', false);
  ev_from timestamptz := coalesce(ranking.as_time(f ->> 'from'), c.at - interval '3 hours');
  ev_to timestamptz := coalesce(ranking.as_time(f ->> 'to'), c.at + interval '60 days');
  -- Filters only places have: with any of these set, events are left out.
  place_only boolean := jsonb_typeof(f -> 'tags_all') = 'array' and jsonb_array_length(f -> 'tags_all') > 0
                        or ranking.as_num(f ->> 'min_rating') > 0 or ranking.as_num(f ->> 'max_price_band') > 0
                        or f ->> 'bookable' = 'true'
                        or (jsonb_typeof(f -> 'diets') = 'array' and jsonb_array_length(f -> 'diets') > 0)
                        or (jsonb_typeof(f -> 'allergen_free') = 'array' and jsonb_array_length(f -> 'allergen_free') > 0);
  has_filters boolean;
  w_rel real := coalesce((w ->> 'relevance')::real, 0.55);
  w_q real := coalesce((w ->> 'quality')::real, 0.15);
  w_t real := coalesce((w ->> 'taste')::real, 0.15);
  w_d real := coalesce((w ->> 'distance')::real, 0.15);
  w_tag real := coalesce((w ->> 'tag_boost')::real, 0.25);
  w_sub real := coalesce((w ->> 'type_boost')::real, 0.25);
  pen real := coalesce((w ->> 'unconfirmed_penalty')::real, 0.10);
  browse boolean;
  use_vec boolean := false;
begin
  if cardinality(kinds) = 0 then kinds := array['place', 'event']; end if;
  if place_only then kinds := array_remove(kinds, 'event'); end if;
  if open_at is not null then open_min := ranking.week_minute(open_at, c.tz); end if;
  area_ids := array(select ranking.as_uuid(x) from jsonb_array_elements_text(case when jsonb_typeof(f -> 'area_ids') = 'array' then f -> 'area_ids' else '[]'::jsonb end) x
                    where ranking.as_uuid(x) is not null);
  if jsonb_typeof(req -> 'q_embedding') = 'array' and jsonb_array_length(req -> 'q_embedding') = 1024 then
    begin
      qv := (req ->> 'q_embedding')::extensions.vector(1024);
    exception when others then
      qv := null;  -- a broken vector: search on the words
    end;
  end if;
  has_filters := cardinality(area_ids) > 0 or cardinality(cats) > 0 or cardinality(subs) > 0 or cardinality(tags_all) > 0
                 or cardinality(want_diets) > 0 or cardinality(want_free) > 0;
  words := array(select x from unnest(string_to_array(qn, ' ')) x where length(x) >= 2 limit 12);
  browse := cardinality(words) = 0 and qv is null;
  if not browse and cardinality(words) > 0 then
    -- Every word, stemmed or whole; the last word also as a prefix while it is being typed.
    q_or := to_tsquery('ranking.en', array_to_string(words, ' | '))
         || to_tsquery('ranking.simple', array_to_string(words[1:cardinality(words) - 1]
              || case when length(words[cardinality(words)]) >= 4 then words[cardinality(words)] || ':*'
                      else words[cardinality(words)] end, ' | '));
    q_and := to_tsquery('ranking.en', array_to_string(words, ' & '));
  end if;
  -- Meaning search earns its cost when the words alone find little ("somewhere cosy for a first date").
  if qv is not null then
    select count(*) < 20 into use_vec from (
      select 1 from ranking.place_docs d
       where d.city_id = c.city_id
         and ((q_or is not null and d.doc operator(pg_catalog.@@) q_or) or (length(qn) >= 3 and qn operator(extensions.<%) d.name_norm))
       limit 20) x;
  end if;

  if 'place' = any (kinds) then
    return query
    with cand as (
      -- Word matches: the 1,000 best by text rank go on to the full score.
      (select d.place_id from ranking.place_docs d
        where d.city_id = c.city_id and q_or is not null and d.doc operator(pg_catalog.@@) q_or
        order by ts_rank_cd('{0.1, 0.3, 0.5, 1.0}', d.doc, q_or, 32) desc limit 1000)
      union
      select d.place_id from ranking.place_docs d
       where d.city_id = c.city_id and length(qn) >= 3 and qn operator(extensions.<%) d.name_norm
      union
      select vn.id from ranking.vector_neighbours('place', case when use_vec then qv end, c.city_id, 60) vn
      union
      -- Browsing (no words): the 2,000 nearest by the location index, and, when chips are set, up to
      -- 5,000 that match the chips anywhere in the city (an area chip far away, a rare type).
      (select d.place_id from ranking.place_docs d
        where browse and d.city_id = c.city_id
          and (radius_m is null or ranking.within(d.location, c.origin, radius_m))
        order by d.location operator(extensions.<->) c.origin limit 2000)
      union
      (select d.place_id from ranking.place_docs d
        where browse and has_filters and d.city_id = c.city_id
          and (cardinality(area_ids) = 0 or d.area_id = any (area_ids))
          and (cardinality(cats) = 0 or d.category = any (cats))
          and (cardinality(subs) = 0 or d.features && array(select 't:' || x from unnest(subs) x))
          and (cardinality(tags_all) = 0 or d.features @> array(select 't:' || ranking.norm(x) from unnest(tags_all) x))
          and (cardinality(want_diets) = 0 or d.diet_yes @> want_diets)
          and (cardinality(want_free) = 0 or d.allergen_safe @> want_free)
          and (radius_m is null or ranking.within(d.location, c.origin, radius_m))
        order by d.location operator(extensions.<->) c.origin limit 5000)
      union
      select d.place_id from ranking.place_docs d
       where d.city_id = c.city_id and cardinality(tags_any) > 0
         and d.tag_slugs && tags_any
      union
      -- A word that leans to a category ("dinner", "sundowners"): the nearest places of that category.
      (select d.place_id from ranking.place_docs d
        where cardinality(boost_cats) > 0 and d.city_id = c.city_id and d.category = any (boost_cats)
        order by d.location operator(extensions.<->) c.origin limit 300)
      union
      select d.place_id from ranking.place_docs d
       where d.city_id = c.city_id and cardinality(boost_subs) > 0
         and d.features && array(select 't:' || s from unnest(boost_subs) s)
    ),
    rows as (
      select row(d.place_id, d.city_id, d.area_id, d.category, d.subcategory, d.location, d.name_norm, d.features, d.feat_sv, d.tag_slugs, d.tag_strength, d.diet_yes, d.diet_no, d.allergen_safe, d.allergen_unsafe, d.week_open, d.specials, d.own_rating, d.take_count, d.quality, d.source_label, d.is_bulk)::ranking.pdoc as d,
             row(p.id, p.name, p.category, p.subcategory, p.location, p.area_id, p.city_id, p.price_band, p.price_per_head_minor, p.currency, p.status, p.booking_method, p.is_claimed, p.age_limit, p.group_capacity, p.first_seen, p.last_seen, p.last_verified, p.confidence, p.opens_on, p.listing_status)::ranking.prow as p,
             extensions.st_distance(p.location, c.origin) / 1000 as km,
             case when browse then null else
               (0.45 * case when q_or is null then 0
                            else ts_rank_cd('{0.1, 0.3, 0.5, 1.0}', d.doc, q_or, 32)
                                 + case when q_and is not null and d.doc operator(pg_catalog.@@) q_and then 0.25 else 0 end end
                + 0.35 * case when length(qn) < 2 then 0
                              when d.name_norm = qn then 1
                              else extensions.word_similarity(qn, d.name_norm) end
                -- A close name match is what the person meant ("cinamon cafe").
                + case when length(qn) >= 4 and extensions.word_similarity(qn, d.name_norm) >= 0.7 then 0.2 else 0 end
                + 0.20 * case when qv is null or d.embedding is null then 0
                              else greatest(0, 1 - (d.embedding operator(extensions.<=>) qv)) end
                -- A type the words name lifts in proportion to how much of the query it explains.
                + case when cardinality(boost_subs) > 0 and ranking.norm(d.subcategory) = any (boost_subs)
                       then w_sub * least(1, cardinality(string_to_array(ranking.norm(d.subcategory), ' '))::real / greatest(cardinality(words), 1))
                       else 0 end
                + case when cardinality(boost_cats) > 0 and d.category = any (boost_cats) then 0.10 else 0 end)::real
             end as rel,
             ranking.taste_of(d.feat_sv, c) as taste
      from cand join ranking.place_docs d on d.place_id = cand.place_id
      join public.places p on p.id = d.place_id
      where p.listing_status = 'live' and p.status <> 'closed_permanently'
        and not (p.id = any (exclude_ids))
        and not ranking.place_breaks(d.diet_no, d.allergen_unsafe, d.features, p.age_limit, p.price_per_head_minor, p.group_capacity, c)
        and (cardinality(cats) = 0 or p.category = any (cats))
        and (cardinality(subs) = 0 or ranking.norm(p.subcategory) = any (subs))
        and (cardinality(tags_all) = 0 or d.tag_slugs @> tags_all)
        and (cardinality(area_ids) = 0 or p.area_id = any (area_ids))
        and (cardinality(want_diets) = 0 or d.diet_yes @> want_diets)
        and (cardinality(want_free) = 0 or d.allergen_safe @> want_free)
        and (radius_m is null or ranking.within(p.location, c.origin, radius_m))
        and (max_price is null or p.price_per_head_minor <= max_price)
        and (max_band is null or p.price_band <= max_band)
        and (min_q is null or d.quality >= min_q)
        and (not bookable or p.booking_method in ('whatsapp', 'partner', 'tickets', 'call'))
        and (open_at is null or ranking.open_from(d.week_open, d.specials, open_min, open_for, open_at, c.tz))
    ),
    scored as (
      select r.*,
             least(1, greatest(0, 1 - r.km / 15))::real as dist,
             ranking.travel_min(r.km, c) as travel,
             case when cardinality(tags_any) = 0 then 0
                  else (select count(*) from unnest(tags_any) t where t = any ((r.d).tag_slugs))::real / cardinality(tags_any) end as tagm,
             ranking.unconfirmed(r.d, c) as unconf
      from rows r
      where max_travel is null or ranking.travel_min(r.km, c) <= max_travel
    ),
    final as (
      select s.*,
             (case when browse
                   then 0.40 * (s.d).quality + 0.30 * coalesce(s.taste, 0.5) + 0.30 * s.dist
                   else w_rel * s.rel + w_q * (s.d).quality + w_t * coalesce(s.taste, 0.5) + w_d * s.dist
              end
              + w_tag * s.tagm
              - case when s.unconf then pen else 0 end
              -- Closed for now goes down, unless the person typed its name (they want its page).
              - case when (s.p).status = 'closed_temporarily'
                          and (length(qn) < 2 or extensions.word_similarity(qn, (s.d).name_norm) < 0.7) then 0.3 else 0 end)::real as total
      from scored s
      where browse or s.rel >= 0.05
    )
    select 'place'::text, (x.p).id, x.total, x.rel,
           jsonb_strip_nulls(jsonb_build_object('relevance', round(x.rel::numeric, 3), 'quality', round(((x.d).quality)::numeric, 3),
             'taste', round(x.taste::numeric, 3), 'distance', round(x.dist::numeric, 3), 'tags', round(x.tagm::numeric, 3),
             'unconfirmed_penalty', case when x.unconf then pen end)),
           ranking.place_flags(x.d, x.p, c),
           ranking.place_display(x.d, x.p, c)
    -- Flags and display only for the rows returned.
    from (select * from final f order by f.total desc, (f.p).id
          limit case when 'event' = any (kinds) then lim + off else lim end
          offset case when 'event' = any (kinds) then 0 else off end) x
    order by x.total desc, (x.p).id;
  end if;

  if 'event' = any (kinds) then
    return query
    with cand as (
      select d.event_id from ranking.event_docs d
       where d.city_id = c.city_id and d.starts_at < ev_to and coalesce(d.ends_at, d.starts_at) >= ev_from
         and q_or is not null and d.doc operator(pg_catalog.@@) q_or
      union
      select d.event_id from ranking.event_docs d
       where d.city_id = c.city_id and d.starts_at < ev_to and coalesce(d.ends_at, d.starts_at) >= ev_from
         and length(qn) >= 3 and qn operator(extensions.<%) d.name_norm
      union
      select vn.id from ranking.vector_neighbours('event', case when use_vec then qv end, c.city_id, 60) vn
      union
      select d.event_id from ranking.event_docs d
       where browse and d.city_id = c.city_id and d.starts_at < ev_to and coalesce(d.ends_at, d.starts_at) >= ev_from
    ),
    rows as (
      select row(d.event_id, d.city_id, d.place_id, d.area_id, d.category, d.subcategories, d.location, d.starts_at, d.ends_at, d.name_norm, d.features, d.feat_sv, d.organiser_norm, d.organiser_events, d.source_reliability)::ranking.edoc as d,
             row(e.id, e.title, e.category, e.subcategories, e.place_id, e.venue_text, e.starts_at, e.ends_at, e.time_zone, e.price_from_minor, e.currency, e.ticket_url, e.status, e.label, e.confidence, e.last_checked, e.first_seen, e.age_limit, e.organiser_name, e.series_id, e.listing_status, vp.age_limit)::ranking.erow as e,
             case when d.location is null then null else extensions.st_distance(d.location, c.origin) / 1000 end as km,
             case when browse then null else
               (0.45 * case when q_or is null then 0
                            else ts_rank_cd('{0.1, 0.3, 0.5, 1.0}', d.doc, q_or, 32)
                                 + case when q_and is not null and d.doc operator(pg_catalog.@@) q_and then 0.25 else 0 end end
                + 0.35 * case when length(qn) < 2 then 0 when d.name_norm = qn then 1
                              else extensions.word_similarity(qn, d.name_norm) end
                + case when length(qn) >= 4 and extensions.word_similarity(qn, d.name_norm) >= 0.7 then 0.2 else 0 end
                + 0.20 * case when qv is null or d.embedding is null then 0
                              else greatest(0, 1 - (d.embedding operator(extensions.<=>) qv)) end
                + case when cardinality(boost_subs) > 0 and d.features && array(select 't:' || s from unnest(boost_subs) s)
                       then w_sub * least(1, (select max(cardinality(string_to_array(s, ' '))) from unnest(boost_subs) s
                                              where ('t:' || s) = any (d.features))::real / greatest(cardinality(words), 1))
                       else 0 end
                + case when cardinality(boost_cats) > 0 and d.category = any (boost_cats) then 0.10 else 0 end)::real
             end as rel,
             ranking.taste_of(d.feat_sv, c) as taste
      from cand join ranking.event_docs d on d.event_id = cand.event_id
      join public.events e on e.id = d.event_id
      left join public.places vp on vp.id = e.place_id
      left join ranking.place_docs vd on vd.place_id = e.place_id
      where e.listing_status = 'live' and e.status <> 'cancelled'
        and not (e.id = any (exclude_ids))
        -- An event at a place that is not live (taken down, purged) is not shown.
        and (e.place_id is null or vp.listing_status = 'live')
        and not ranking.event_breaks(e.age_limit, vp.age_limit, e.price_from_minor, d.features, vd.features, c)
        and (cardinality(cats) = 0 or e.category = any (cats))
        and (cardinality(subs) = 0 or d.features && array(select 't:' || s from unnest(subs) s))
        and (cardinality(area_ids) = 0 or d.area_id = any (area_ids))
        and (radius_m is null or (d.location is not null and ranking.within(d.location, c.origin, radius_m)))
        and (max_price is null or coalesce(e.price_from_minor, 0) <= max_price)
        and (open_at is null or (e.starts_at <= open_at + make_interval(mins => open_for) and coalesce(e.ends_at, e.starts_at + interval '3 hours') >= open_at))
    ),
    final as (
      select r.*,
             (case when browse
                   then 0.35 * greatest(0, 1 - extract(epoch from ((r.e).starts_at - c.at)) / 86400 / 14)
                        + 0.25 * coalesce(r.taste, 0.5)
                        + 0.20 * case (r.e).label when 'verified' then 1 when 'found' then 0.7 else 0.4 end
                        + 0.20 * coalesce(least(1, greatest(0, 1 - r.km / 15)), 0.5)
                   else w_rel * r.rel
                        + w_q * case (r.e).label when 'verified' then 1 when 'found' then 0.7 else 0.4 end
                        + w_t * coalesce(r.taste, 0.5)
                        + w_d * coalesce(least(1, greatest(0, 1 - r.km / 15)), 0.5)
              end
              - case when (r.e).status = 'sold_out' then 0.2 else 0 end)::real as total
      from rows r
      where (browse or r.rel >= 0.05)
        and (max_travel is null or r.km is null or ranking.travel_min(r.km, c) <= max_travel)
    )
    select 'event'::text, (x.e).id, x.total, x.rel,
           jsonb_strip_nulls(jsonb_build_object('relevance', round(x.rel::numeric, 3), 'taste', round(x.taste::numeric, 3))),
           array_remove(array_remove(array[
             case when (x.e).status = 'sold_out' then 'sold_out' end,
             case when (x.e).status in ('postponed', 'moved', 'expected') then (x.e).status end,
             case when greatest((x.e).age_limit, (x.e).venue_age_limit) >= 18 and c.min_age is null then 'adults_only' end,
             case when (x.e).label = 'unconfirmed' then 'unconfirmed' end], null), null),
           ranking.event_display(x.d, x.e, c)
    from (select * from final f order by f.total desc, (f.e).id
          limit case when 'place' = any (kinds) then lim + off else lim end
          offset case when 'place' = any (kinds) then 0 else off end) x
    order by x.total desc, (x.e).id;
  end if;
end $$;
