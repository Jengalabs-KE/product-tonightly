-- B25 search, feeds and ranking v1, part 1: search documents.
--
-- One search document per place and per event, in schema `ranking`. A document holds what search
-- and the feeds need and what is slow to work out on every read: weighted search text, the facts
-- the hard limits use (diet, allergens), the week's opening times as minute ranges, taste
-- features, the shrunk quality score, tag strength and the embedding.
--
-- Rules:
--   * The listing row stays the truth. Every read joins `places` or `events` for listing status,
--     status, age limit, price and capacity, so a takedown, purge or closure counts at once.
--   * Documents are refreshed from the listing tables. Small writes refresh at once; a bulk write
--     (over 1,000 rows in one statement) queues its rows in `ranking.dirty` and the worker calls
--     `ranking.refresh_dirty()` every minute. A finished purge refreshes everything queued in the
--     same transaction, so no purged text stays searchable.
--   * Embeddings live here, not in `places.embedding`: an update there writes a history row with
--     the old vector every time. A document whose text changes loses its embedding at once.
--   * Schema `ranking` is for the service key only. The app roles cannot see it (they reach search
--     through the API).

create extension if not exists unaccent with schema extensions;

create schema if not exists ranking;
revoke all on schema ranking from public;
grant usage on schema ranking to service_role;
alter default privileges for role postgres in schema ranking revoke execute on functions from public;

-- Text search -------------------------------------------------------------------------------------
-- Two configurations, both accent-blind: `ranking.simple` keeps words whole (names, Swahili, Sheng),
-- `ranking.en` stems English ("rooftops" finds "rooftop").
do $$
begin
  if not exists (select 1 from pg_ts_config c join pg_namespace n on n.oid = c.cfgnamespace
                 where n.nspname = 'ranking' and c.cfgname = 'simple') then
    create text search configuration ranking.simple (copy = pg_catalog.simple);
    alter text search configuration ranking.simple
      alter mapping for asciiword, asciihword, hword_asciipart, word, hword, hword_part
      with extensions.unaccent, pg_catalog.simple;
  end if;
  if not exists (select 1 from pg_ts_config c join pg_namespace n on n.oid = c.cfgnamespace
                 where n.nspname = 'ranking' and c.cfgname = 'en') then
    create text search configuration ranking.en (copy = pg_catalog.english);
    alter text search configuration ranking.en
      alter mapping for asciiword, asciihword, hword_asciipart, word, hword, hword_part
      with extensions.unaccent, pg_catalog.english_stem;
  end if;
end $$;

-- Lower case, no accents, single spaces. Immutable so it can be indexed.
create or replace function ranking.norm(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select btrim(regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, ''))),
                              '[^a-z0-9]+', ' ', 'g'))
$$;

-- Opening hours --------------------------------------------------------------------------------------
-- Hours arrive in two shapes: schema v0's {"0": ["09:00-17:00"], ...} (0 = Monday) and
-- {"mon": [["12:00","00:00"]], ..., "special": [...]} (B33 fixtures, discovery). Either becomes one
-- multirange of minutes in the week, 0 = Monday 00:00 local, 10080 = the next Monday. An end at or
-- before the start runs past midnight. A range past Sunday midnight wraps to Monday.
create or replace function ranking.hhmm(t text) returns integer
language sql immutable parallel safe set search_path = '' as $$
  select case when t ~ '^\d{1,2}:\d{2}$'
              then least(split_part(t, ':', 1)::int, 24) * 60 + least(split_part(t, ':', 2)::int, 59) end
$$;

create or replace function ranking.week_ranges(hours jsonb) returns int4multirange
language plpgsql immutable parallel safe set search_path = '' as $$
declare
  out int4multirange := '{}'::int4multirange;
  day_keys text[] := array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  d int;
  item jsonb;
  s int;
  e int;
  base int;
  ranges jsonb;
begin
  if hours is null or jsonb_typeof(hours) <> 'object' then
    return null;
  end if;
  for d in 0..6 loop
    ranges := coalesce(hours -> day_keys[d + 1], hours -> d::text);
    if ranges is null or jsonb_typeof(ranges) <> 'array' then
      continue;
    end if;
    base := d * 1440;
    for item in select * from jsonb_array_elements(ranges) loop
      if jsonb_typeof(item) = 'array' then
        s := ranking.hhmm(item ->> 0);
        e := ranking.hhmm(item ->> 1);
      elsif jsonb_typeof(item) = 'string' then
        s := ranking.hhmm(split_part(item #>> '{}', '-', 1));
        e := ranking.hhmm(split_part(item #>> '{}', '-', 2));
      else
        continue;
      end if;
      if s is null or e is null then
        continue;
      end if;
      if e <= s then
        e := e + 1440;
      end if;
      s := base + s;
      e := base + e;
      if e <= 10080 then
        out := out + int4multirange(int4range(s, e));
      else
        out := out + int4multirange(int4range(s, 10080)) + int4multirange(int4range(0, e - 10080));
      end if;
    end loop;
  end loop;
  -- No weekday key at all means we do not know the hours (not "closed all week").
  if not exists (select 1 from jsonb_object_keys(hours) k
                 where k = any (day_keys) or k in ('0', '1', '2', '3', '4', '5', '6')) then
    return null;
  end if;
  return out;
end $$;

-- Minutes since Monday 00:00 in a time zone.
create or replace function ranking.week_minute(at timestamptz, tz text) returns integer
language sql stable parallel safe set search_path = '' as $$
  select ((extract(isodow from (at at time zone tz))::int - 1) * 1440
          + extract(hour from (at at time zone tz))::int * 60
          + extract(minute from (at at time zone tz))::int)
$$;

-- Open for the whole of [at, at + minutes]? Null when the hours are unknown. Special days (a date
-- with its own ranges, or closed) are checked when the place has any.
create or replace function ranking.open_for(week int4multirange, specials jsonb, at timestamptz,
                                            minutes integer, tz text) returns boolean
language plpgsql stable parallel safe set search_path = '' as $$
declare
  t int;
  e int;
  local_date date;
  sp jsonb;
  r jsonb;
  s int;
  f int;
  mins int := greatest(coalesce(minutes, 0), 1);
begin
  if specials is not null and jsonb_typeof(specials) = 'array' and jsonb_array_length(specials) > 0 then
    local_date := (at at time zone tz)::date;
    select x into sp from jsonb_array_elements(specials) x where x ->> 'date' = local_date::text limit 1;
    if sp is not null then
      t := extract(hour from (at at time zone tz))::int * 60 + extract(minute from (at at time zone tz))::int;
      for r in select * from jsonb_array_elements(coalesce(sp -> 'ranges', '[]'::jsonb)) loop
        s := ranking.hhmm(r ->> 0);
        f := ranking.hhmm(r ->> 1);
        if s is null or f is null then continue; end if;
        if f <= s then f := f + 1440; end if;
        if t >= s and t + mins <= f then
          return true;
        end if;
      end loop;
      return false;
    end if;
  end if;
  if week is null then
    return null;
  end if;
  t := ranking.week_minute(at, tz);
  e := t + mins;
  if e <= 10080 then
    return week @> int4range(t, e);
  end if;
  return week @> int4range(t, 10080) and week @> int4range(0, e - 10080);
end $$;

-- Diet and allergen words ----------------------------------------------------------------------------
-- The diet keys the Huddle engine uses. Tags and menu labels are mapped onto them.
create or replace function ranking.diet_key(word text) returns text
language sql immutable parallel safe set search_path = '' as $$
  -- "vegan-options", "halal-friendly" and "vegetarian menu" name the same diet as the bare word.
  select case regexp_replace(replace(replace(lower(btrim(coalesce(word, ''))), '-', '_'), ' ', '_'),
                             '_(options?|friendly|menu|available)$', '')
    when 'vegetarian' then 'vegetarian' when 'veg' then 'vegetarian'
    when 'vegan' then 'vegan' when 'plant_based' then 'vegan'
    when 'pescatarian' then 'pescatarian'
    when 'jain' then 'jain'
    when 'hindu_vegetarian' then 'hindu_vegetarian'
    when 'halal' then 'halal'
    when 'kosher' then 'kosher'
    when 'no_pork' then 'no_pork' when 'pork_free' then 'no_pork'
    when 'no_alcohol' then 'no_alcohol' when 'alcohol_free' then 'no_alcohol'
    else null end
$$;

create or replace function ranking.allergen_key(word text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select case replace(replace(lower(btrim(coalesce(word, ''))), '-', '_'), ' ', '_')
    when 'peanut' then 'peanut' when 'peanuts' then 'peanut'
    when 'tree_nut' then 'tree_nut' when 'tree_nuts' then 'tree_nut' when 'nuts' then 'tree_nut'
    when 'gluten' then 'gluten' when 'wheat' then 'gluten'
    when 'dairy' then 'dairy' when 'milk' then 'dairy' when 'lactose' then 'dairy'
    when 'egg' then 'egg' when 'eggs' then 'egg'
    when 'fish' then 'fish'
    when 'shellfish' then 'shellfish' when 'crustacean' then 'shellfish'
    when 'soy' then 'soy' when 'soya' then 'soy'
    when 'sesame' then 'sesame'
    else replace(replace(lower(btrim(coalesce(word, ''))), '-', '_'), ' ', '_') end
$$;

-- What a set of known answers implies, in the same way as huddle-engine dietSupport():
-- vegan, Jain or Hindu vegetarian options mean vegetarian options; vegetarian or vegan options mean
-- pescatarian options; halal or kosher means pork-free options; "no vegetarian options" rules out
-- vegan, Jain and Hindu vegetarian. "No" always beats "yes" for the same key.
create or replace function ranking.diet_closure(yes text[], no text[], out diet_yes text[], out diet_no text[])
language plpgsql immutable parallel safe set search_path = '' as $$
declare
  y text[] := coalesce(yes, '{}');
  n text[] := coalesce(no, '{}');
begin
  if y && array['vegan', 'jain', 'hindu_vegetarian'] then y := y || array['vegetarian']; end if;
  if y && array['vegetarian', 'vegan'] then y := y || array['pescatarian']; end if;
  if y && array['halal', 'kosher'] then y := y || array['no_pork']; end if;
  if n && array['vegetarian'] then n := n || array['vegan', 'jain', 'hindu_vegetarian']; end if;
  diet_no := array(select distinct x from unnest(n) x where x is not null order by 1);
  diet_yes := array(select distinct x from unnest(y) x where x is not null and not (x = any (diet_no)) order by 1);
end $$;

-- Taste features as a sparse vector: each feature name hashed to one of 65,536 slots. Taste match is
-- then one inner product per row in C, instead of a lookup per feature.
create or replace function ranking.feature_index(f text) returns integer
language sql immutable parallel safe as $$
  select (abs(hashtextextended(f, 0)) % 65536)::int + 1
$$;

create or replace function ranking.features_sv(features text[]) returns extensions.sparsevec
language sql immutable parallel safe as $$
  select ('{' || coalesce(string_agg(i || ':1', ',' order by i), '') || '}/65536')::extensions.sparsevec(65536)
  from (select distinct ranking.feature_index(f) as i from unnest(coalesce(features, '{}')) f) x
$$;

-- Documents ------------------------------------------------------------------------------------------

create table ranking.place_docs (
  place_id         uuid primary key references public.places (id) on delete cascade,
  city_id          uuid,
  area_id          uuid,
  category         text not null,
  subcategory      text,
  location         extensions.geography(Point, 4326) not null,
  name_norm        text not null,
  doc              tsvector not null,
  features         text[] not null default '{}',     -- 'cat:food', then 't:' + each tag and the subcategory ('t:rooftop', 't:nyama choma')
  feat_sv          extensions.sparsevec(65536) not null default '{}/65536',  -- the same, hashed (ranking.features_sv)
  tag_slugs        text[] not null default '{}',
  tag_strength     jsonb not null default '{}'::jsonb, -- {slug: share of Takes using it}
  diet_yes         text[] not null default '{}',
  diet_no          text[] not null default '{}',
  allergen_safe    text[] not null default '{}',
  allergen_unsafe  text[] not null default '{}',
  week_open        int4multirange,                   -- null: hours unknown
  specials         jsonb,
  own_rating       real,                             -- Tonightly rating (0-5) from Takes, unshrunk
  own_weight       real not null default 0,          -- sum of Take weights behind it
  take_count       integer not null default 0,
  quality          real not null,                    -- 0-1, shrunk towards the city average
  source_label     text,
  is_bulk          boolean not null default false,   -- known only from open data or a vendor
  embed_text       text not null,
  text_hash        text not null,
  embedding        extensions.vector(1024),
  embedding_model  text,
  embedded_hash    text,
  refreshed_at     timestamptz not null default now()
);
create index place_docs_doc_idx on ranking.place_docs using gin (doc);
create index place_docs_name_trgm_idx on ranking.place_docs using gin (name_norm extensions.gin_trgm_ops);
create index place_docs_location_idx on ranking.place_docs using gist (location);
create index place_docs_city_cat_idx on ranking.place_docs (city_id, category);
create index place_docs_features_idx on ranking.place_docs using gin (features);
create index place_docs_embedding_idx on ranking.place_docs
  using hnsw (embedding extensions.vector_cosine_ops) where embedding is not null;
create index place_docs_backlog_idx on ranking.place_docs (refreshed_at)
  where embedded_hash is null or embedded_hash <> text_hash;

create table ranking.event_docs (
  event_id         uuid primary key references public.events (id) on delete cascade,
  city_id          uuid,
  place_id         uuid,
  area_id          uuid,
  category         text not null,
  subcategories    text[] not null default '{}',
  location         extensions.geography(Point, 4326),
  starts_at        timestamptz not null,
  ends_at          timestamptz,
  name_norm        text not null,
  doc              tsvector not null,
  features         text[] not null default '{}',
  feat_sv          extensions.sparsevec(65536) not null default '{}/65536',
  organiser_norm   text,
  organiser_events integer not null default 0,       -- other live events by the same organiser
  source_reliability real,                           -- best reliability among readable sources
  embed_text       text not null,
  text_hash        text not null,
  embedding        extensions.vector(1024),
  embedding_model  text,
  embedded_hash    text,
  refreshed_at     timestamptz not null default now()
);
create index event_docs_doc_idx on ranking.event_docs using gin (doc);
create index event_docs_name_trgm_idx on ranking.event_docs using gin (name_norm extensions.gin_trgm_ops);
create index event_docs_city_starts_idx on ranking.event_docs (city_id, starts_at);
create index event_docs_location_idx on ranking.event_docs using gist (location);
create index event_docs_embedding_idx on ranking.event_docs
  using hnsw (embedding extensions.vector_cosine_ops) where embedding is not null;
create index event_docs_backlog_idx on ranking.event_docs (refreshed_at)
  where embedded_hash is null or embedded_hash <> text_hash;

create index place_docs_area_idx on ranking.place_docs (area_id);
create index events_organiser_norm_b25_idx on public.events (ranking.norm(organiser_name))
  where listing_status = 'live' and organiser_name is not null;

-- New this week reads places by first sighting.
create index if not exists places_city_first_seen_b25_idx on public.places (city_id, first_seen);

-- Rows waiting for a refresh (bulk writes).
create table ranking.dirty (
  kind      text not null check (kind in ('place', 'event')),
  id        uuid not null,
  queued_at timestamptz not null default now(),
  primary key (kind, id)
);

alter table ranking.place_docs enable row level security;
alter table ranking.event_docs enable row level security;
alter table ranking.dirty enable row level security;

-- Settings read by this file. The rest are in part 4.
insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'ranking.quality', '{"city_average":3.8,"virtual_reviews":10,"min_author_trust":0.2}', false,
   'B25. Shrunk average like the Huddle engine (docs/product/04, Q). Authors below min trust do not count.'),
  ('global', 'ranking.refresh', '{"inline_max_rows":1000}', false,
   'B25. A statement touching more rows than this queues them for ranking.refresh_dirty().'),
  ('global', 'search.embedding', '{"model":"hash-v1","dims":1024}', false,
   'B25. The embedding model in use. Changing the model re-embeds everything. The size is fixed by the column (1024); another size needs a migration.')
on conflict (scope, key) do nothing;

-- Refresh ----------------------------------------------------------------------------------------------

create or replace function ranking.cfg(config_key text, for_city uuid default null) returns jsonb
language sql stable set search_path = '' as $$
  select private.config_value(config_key, for_city)
$$;

create or replace function ranking.refresh_places(ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
  q jsonb := coalesce(ranking.cfg('ranking.quality'), '{}'::jsonb);
  city_avg real := coalesce((q ->> 'city_average')::real, 3.8);
  virt real := coalesce((q ->> 'virtual_reviews')::real, 10);
  min_trust real := coalesce((q ->> 'min_author_trust')::real, 0.2);
  prior jsonb := coalesce(ranking.cfg('huddle.vendor_prior'), '{}'::jsonb);
  zero_at real := coalesce((prior ->> 'zero_at_takes')::real, 30);
  prior_w real := coalesce((prior ->> 'weight_at_zero_takes')::real, 1);
begin
  if ids is null or cardinality(ids) = 0 then
    return 0;
  end if;
  delete from ranking.place_docs d where d.place_id = any (ids)
    and not exists (select 1 from public.places p where p.id = d.place_id);

  with p as (
    select pl.*, a.name as area_name, a.aliases as area_aliases, c.name as category_label
    from public.places pl
    left join public.areas a on a.id = pl.area_id
    left join public.categories c on c.slug = pl.category
    where pl.id = any (ids)
  ),
  tg as (
    select pt.place_id,
           array_agg(t.slug order by t.slug) as slugs,
           string_agg(t.label, ' ' order by t.slug) as labels,
           array_agg(ranking.diet_key(t.slug)) filter (where t.tag_group = 'diet' and ranking.diet_key(t.slug) is not null) as diets
    from public.place_tags pt join public.tags t on t.id = pt.tag_id
    where pt.place_id = any (ids) and t.status <> 'rejected' and pt.weight > 0
    group by pt.place_id
  ),
  -- The latest venue-confirmed menu per place is the only allergen evidence (plan/03 G4).
  menu as (
    select distinct on (m.place_id) m.place_id, m.id
    from public.menus m
    where m.place_id = any (ids) and m.confirmed_by_venue_at is not null
    order by m.place_id, m.confirmed_by_venue_at desc, m.fetched_at desc
  ),
  mi as (
    select menu.place_id,
           count(*) filter (where i.section is distinct from 'Drinks') as food_items,
           array_agg(distinct ranking.diet_key(l)) filter (where ranking.diet_key(l) is not null) as labels
    from menu join public.menu_items i on i.menu_id = menu.id
    left join lateral unnest(i.diet_labels) l on true
    group by menu.place_id
  ),
  allerg as (
    select menu.place_id, a.k,
           bool_or(i.allergens_confirmed and i.section is distinct from 'Drinks'
                   and not (a.k = any (array(select ranking.allergen_key(x) from unnest(i.allergens) x)))
                   and not (a.k = any (array(select ranking.allergen_key(x) from unnest(i.may_contain) x)))) as safe_item,
           bool_or(i.allergens_confirmed and i.section is distinct from 'Drinks') as any_confirmed
    from menu join public.menu_items i on i.menu_id = menu.id
    cross join unnest(array['peanut', 'tree_nut', 'gluten', 'dairy', 'egg', 'fish', 'shellfish', 'soy', 'sesame']) a(k)
    group by menu.place_id, a.k
  ),
  al as (
    select place_id,
           array_agg(k order by k) filter (where any_confirmed and safe_item) as safe,
           array_agg(k order by k) filter (where any_confirmed and not safe_item) as unsafe
    from allerg group by place_id
  ),
  tk as (
    select k.place_id,
           sum(k.overall * k.weight) filter (where coalesce(u.trust_score, 0.5) >= min_trust) as rsum,
           sum(k.weight) filter (where coalesce(u.trust_score, 0.5) >= min_trust) as wsum,
           count(*) as n
    from public.takes k left join public.users u on u.id = k.author_id
    where k.place_id = any (ids) and k.status = 'live' and k.deleted_at is null and k.weight > 0
    group by k.place_id
  ),
  tag_use as (
    select x.place_id, jsonb_object_agg(x.slug, round(x.cnt::numeric / tot.n, 3)) as strength
    from (select k2.place_id, t.slug, count(*) as cnt
          from public.takes k2 cross join lateral unnest(k2.tags) t(slug)
          where k2.place_id = any (ids) and k2.status = 'live' and k2.deleted_at is null
          group by k2.place_id, t.slug) x
    join (select place_id, count(*) as n from public.takes
          where place_id = any (ids) and status = 'live' and deleted_at is null group by place_id) tot
      on tot.place_id = x.place_id
    group by x.place_id
  ),
  vendor as (
    select r.place_id, sum(r.rating * least(r.rating_count, 50)) / nullif(sum(least(r.rating_count, 50)), 0) as rating
    from public.place_ratings_external r
    join public.sources s on s.id = r.source_id and not s.paused and not s.opted_out
    where r.place_id = any (ids) and r.rating is not null and coalesce(r.rating_count, 0) > 0
    group by r.place_id
  ),
  src as (
    select distinct on (fv.place_id) fv.place_id, s.name
    from public.place_field_values fv join public.sources s on s.id = fv.source_id and not s.paused and not s.opted_out
    where fv.place_id = any (ids) and fv.field = 'name' and fv.is_current
    order by fv.place_id
  ),
  -- Known only from bulk data (open data or a vendor): its first sighting is when we loaded it, not
  -- when it opened, so it is never "new" on that alone.
  bulk as (
    select pl.id,
           not exists (select 1 from public.place_field_values fv where fv.place_id = pl.id
                        and fv.licence_class not in ('open', 'vendor'))
           and (pl.source_ids ?| array['overture', 'osm'] or exists (select 1 from public.place_field_values fv where fv.place_id = pl.id)) as is_bulk
    from public.places pl where pl.id = any (ids)
  ),
  built as (
    select p.id, p.city_id, p.area_id, p.category, p.subcategory, p.location,
           ranking.norm(p.name) as name_norm,
           setweight(to_tsvector('ranking.simple', coalesce(p.name, '')), 'A')
             || setweight(to_tsvector('ranking.en', coalesce(p.name, '')), 'A')
             || setweight(to_tsvector('ranking.en', coalesce(p.subcategory, '') || ' ' || coalesce(p.category_label, '')
                                                    || ' ' || coalesce(tg.labels, '')), 'B')
             || setweight(to_tsvector('ranking.simple', coalesce(p.area_name, '') || ' '
                                                        || coalesce(array_to_string(p.area_aliases, ' '), '') || ' '
                                                        || coalesce(p.locality, '')), 'C')
             || setweight(to_tsvector('ranking.en', left(coalesce(p.description, ''), 2000)), 'D') as doc,
           array(select distinct f from unnest(
                   array['cat:' || p.category]
                   || case when p.subcategory is not null then array['t:' || ranking.norm(p.subcategory)] else '{}'::text[] end
                   || coalesce(array(select 't:' || ranking.norm(s) from unnest(tg.slugs) s), '{}')) f order by 1) as features,
           coalesce(tg.slugs, '{}') as tag_slugs,
           coalesce(tu.strength, '{}'::jsonb) as tag_strength,
           dc.diet_yes, dc.diet_no,
           coalesce(al.safe, '{}') as allergen_safe,
           coalesce(al.unsafe, '{}') as allergen_unsafe,
           ranking.week_ranges(p.hours) as week_open,
           case when jsonb_typeof(p.hours -> 'special') = 'array' and jsonb_array_length(p.hours -> 'special') > 0
                then p.hours -> 'special' end as specials,
           case when coalesce(tk.wsum, 0) > 0 then (tk.rsum / tk.wsum)::real end as own_rating,
           coalesce(tk.wsum, 0)::real as own_weight,
           coalesce(tk.n, 0)::int as take_count,
           -- Prior: the city average, moved towards a readable vendor rating while we have few Takes.
           least(1, greatest(0,
             ((city_avg + case when v.rating is not null
                               then prior_w * greatest(0, 1 - coalesce(tk.n, 0) / zero_at) * (v.rating - city_avg) else 0 end) * virt
              + coalesce(tk.rsum, 0)) / (virt + coalesce(tk.wsum, 0)) / 5))::real as quality,
           src.name as source_label,
           coalesce(bulk.is_bulk, false) as is_bulk,
           left(concat_ws(' | ', p.name, p.category_label, p.subcategory, tg.labels, p.area_name, p.description), 2000) as embed_text
    from p
    left join tg on tg.place_id = p.id
    left join mi on mi.place_id = p.id
    left join al on al.place_id = p.id
    left join tk on tk.place_id = p.id
    left join tag_use tu on tu.place_id = p.id
    left join vendor v on v.place_id = p.id
    left join src on src.place_id = p.id
    left join bulk on bulk.id = p.id
    cross join lateral ranking.diet_closure(
      coalesce(tg.diets, '{}') || coalesce(mi.labels, '{}'),
      -- A venue-confirmed menu with food on it and no vegetarian dish means no vegetarian options.
      case when coalesce(mi.food_items, 0) >= 5
                and not (coalesce(mi.labels, '{}') && array['vegetarian', 'vegan', 'jain', 'hindu_vegetarian'])
                and not (coalesce(tg.diets, '{}') && array['vegetarian', 'vegan', 'jain', 'hindu_vegetarian'])
           then array['vegetarian'] else '{}'::text[] end) dc
  )
  insert into ranking.place_docs as d (place_id, city_id, area_id, category, subcategory, location, name_norm, doc,
    features, feat_sv, tag_slugs, tag_strength, diet_yes, diet_no, allergen_safe, allergen_unsafe, week_open, specials,
    own_rating, own_weight, take_count, quality, source_label, is_bulk, embed_text, text_hash, refreshed_at)
  select id, city_id, area_id, category, subcategory, location, name_norm, doc, features, ranking.features_sv(features), tag_slugs, tag_strength,
         diet_yes, diet_no, allergen_safe, allergen_unsafe, week_open, specials, own_rating, own_weight, take_count,
         quality, source_label, is_bulk, embed_text, md5(embed_text), now()
  from built
  on conflict (place_id) do update set
    city_id = excluded.city_id, area_id = excluded.area_id, category = excluded.category,
    subcategory = excluded.subcategory, location = excluded.location, name_norm = excluded.name_norm,
    doc = excluded.doc, features = excluded.features, feat_sv = excluded.feat_sv, tag_slugs = excluded.tag_slugs,
    tag_strength = excluded.tag_strength, diet_yes = excluded.diet_yes, diet_no = excluded.diet_no,
    allergen_safe = excluded.allergen_safe, allergen_unsafe = excluded.allergen_unsafe,
    week_open = excluded.week_open, specials = excluded.specials, own_rating = excluded.own_rating,
    own_weight = excluded.own_weight, take_count = excluded.take_count, quality = excluded.quality,
    source_label = excluded.source_label, is_bulk = excluded.is_bulk, embed_text = excluded.embed_text, text_hash = excluded.text_hash,
    -- New text: the old vector no longer describes the place (and may carry purged text).
    embedding = case when d.text_hash = excluded.text_hash then d.embedding end,
    embedding_model = case when d.text_hash = excluded.text_hash then d.embedding_model end,
    embedded_hash = case when d.text_hash = excluded.text_hash then d.embedded_hash end,
    refreshed_at = now();
  get diagnostics n = row_count;
  delete from ranking.dirty where kind = 'place' and id = any (ids);
  return n;
end $$;

create or replace function ranking.refresh_events(ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if ids is null or cardinality(ids) = 0 then
    return 0;
  end if;
  delete from ranking.event_docs d where d.event_id = any (ids)
    and not exists (select 1 from public.events e where e.id = d.event_id);

  with e as (
    select ev.*, pl.location as place_location, pl.area_id as place_area_id, pl.name as place_name,
           a.name as area_name, c.name as category_label
    from public.events ev
    left join public.places pl on pl.id = ev.place_id
    left join public.areas a on a.id = pl.area_id
    left join public.categories c on c.slug = ev.category
    where ev.id = any (ids)
  ),
  -- Other live events by the same organiser (organiser reliability in Business this month).
  org_counts as (
    select ranking.norm(o.organiser_name) as k, count(*) as n
    from public.events o
    where o.listing_status = 'live' and o.organiser_name is not null
      and ranking.norm(o.organiser_name) in (select ranking.norm(organiser_name) from e where organiser_name is not null)
    group by 1
  ),
  org as (
    select e.id, greatest(0, coalesce(oc.n, 0) - case when e.listing_status = 'live' then 1 else 0 end) as n
    from e left join org_counts oc on oc.k = ranking.norm(e.organiser_name)
  ),
  rel as (
    select es.event_id, max(s.reliability) as r
    from public.event_sources es join public.sources s on s.id = es.source_id and not s.paused and not s.opted_out
    where es.event_id = any (ids)
    group by es.event_id
  ),
  built as (
    select e.id, e.city_id, e.place_id,
           coalesce(e.place_area_id,
                    (select a.id from public.areas a where a.city_id = e.city_id and a.polygon is not null
                       and e.venue_location is not null and extensions.st_covers(a.polygon, e.venue_location) limit 1)) as area_id,
           e.category, e.subcategories, coalesce(e.place_location, e.venue_location) as location,
           e.starts_at, e.ends_at, ranking.norm(e.title) as name_norm,
           setweight(to_tsvector('ranking.simple', coalesce(e.title, '')), 'A')
             || setweight(to_tsvector('ranking.en', coalesce(e.title, '')), 'A')
             || setweight(to_tsvector('ranking.en', coalesce(e.category_label, '') || ' '
                                                    || array_to_string(e.subcategories, ' ') || ' '
                                                    || array_to_string(e.performers, ' ')), 'B')
             || setweight(to_tsvector('ranking.simple', coalesce(e.area_name, '') || ' ' || coalesce(e.organiser_name, '')), 'C')
             -- The venue's name only weighs like the description: "comedy" should find comedy nights,
             -- not every event held at a place called "Comedy Cellar".
             || setweight(to_tsvector('ranking.simple', coalesce(e.place_name, '') || ' ' || coalesce(e.venue_text, '')), 'D')
             || setweight(to_tsvector('ranking.en', left(coalesce(e.description, ''), 2000)), 'D') as doc,
           array(select distinct f from unnest(array['cat:' || e.category]
                   || array(select 't:' || ranking.norm(s) from unnest(e.subcategories) s)) f order by 1) as features,
           ranking.norm(e.organiser_name) as organiser_norm,
           coalesce(org.n, 0)::int as organiser_events,
           rel.r as source_reliability,
           left(concat_ws(' | ', e.title, e.category_label, array_to_string(e.subcategories, ', '),
                          array_to_string(e.performers, ', '), coalesce(e.place_name, e.venue_text), e.area_name,
                          e.description), 2000) as embed_text
    from e left join org on org.id = e.id left join rel on rel.event_id = e.id
  )
  insert into ranking.event_docs as d (event_id, city_id, place_id, area_id, category, subcategories, location,
    starts_at, ends_at, name_norm, doc, features, feat_sv, organiser_norm, organiser_events, source_reliability,
    embed_text, text_hash, refreshed_at)
  select id, city_id, place_id, area_id, category, subcategories, location, starts_at, ends_at, name_norm, doc,
         features, ranking.features_sv(features), organiser_norm, organiser_events, source_reliability, embed_text, md5(embed_text), now()
  from built
  on conflict (event_id) do update set
    city_id = excluded.city_id, place_id = excluded.place_id, area_id = excluded.area_id,
    category = excluded.category, subcategories = excluded.subcategories, location = excluded.location,
    starts_at = excluded.starts_at, ends_at = excluded.ends_at, name_norm = excluded.name_norm, doc = excluded.doc,
    features = excluded.features, feat_sv = excluded.feat_sv, organiser_norm = excluded.organiser_norm,
    organiser_events = excluded.organiser_events, source_reliability = excluded.source_reliability,
    embed_text = excluded.embed_text, text_hash = excluded.text_hash,
    embedding = case when d.text_hash = excluded.text_hash then d.embedding end,
    embedding_model = case when d.text_hash = excluded.text_hash then d.embedding_model end,
    embedded_hash = case when d.text_hash = excluded.text_hash then d.embedded_hash end,
    refreshed_at = now();
  get diagnostics n = row_count;
  delete from ranking.dirty where kind = 'event' and id = any (ids);
  return n;
end $$;

-- Refresh what is queued, oldest first. The worker calls this every minute; it returns the number of
-- documents written.
create or replace function ranking.refresh_dirty(max_rows integer default 5000) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  p uuid[];
  e uuid[];
begin
  -- One queue drainer at a time (the worker, a purge or a source switch). A purge takes this lock
  -- when it starts (b25_purge_started), before it refreshes anything, so it cannot deadlock with
  -- the worker. The worker must commit straight after this call and should use a lock timeout.
  perform pg_advisory_xact_lock(hashtext('ranking.refresh'));
  select array_agg(id) into p from (select id from ranking.dirty where kind = 'place'
                                     order by queued_at limit greatest(max_rows, 1)
                                     for update skip locked) x;
  select array_agg(id) into e from (select id from ranking.dirty where kind = 'event'
                                     order by queued_at limit greatest(max_rows, 1)
                                     for update skip locked) x;
  return ranking.refresh_places(coalesce(p, '{}')) + ranking.refresh_events(coalesce(e, '{}'));
end $$;

-- Everything, in batches (a first build or after a model or settings change).
create or replace function ranking.refresh_all(batch integer default 2000) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  total integer := 0;
  ids uuid[];
  last uuid := '00000000-0000-0000-0000-000000000000';
begin
  loop
    select array_agg(id order by id) into ids from
      (select id from public.places where id > last order by id limit batch) x;
    exit when ids is null;
    total := total + ranking.refresh_places(ids);
    last := ids[cardinality(ids)];
  end loop;
  last := '00000000-0000-0000-0000-000000000000';
  loop
    select array_agg(id order by id) into ids from
      (select id from public.events where id > last order by id limit batch) x;
    exit when ids is null;
    total := total + ranking.refresh_events(ids);
    last := ids[cardinality(ids)];
  end loop;
  return total;
end $$;

-- Triggers --------------------------------------------------------------------------------------------
-- Statement-level, with transition tables, so a bulk load pays one call per statement.

-- Queue instead of refreshing now: a write made inside another trigger (B08's winning values putting
-- a column back), a write while B08's jobs recompute or purge (one place at a time: inline refreshes
-- would double a purge), or a bulk job that says so with set_config('ranking.defer', 'on', true).
-- The worker, a finished purge or a source switch drains the queue.
create or replace function ranking.defer_now() returns boolean
language sql stable set search_path = '' as $$
  select pg_trigger_depth() > 1
      or coalesce(current_setting('tonightly.recompute', true), '') = 'on'
      or coalesce(current_setting('ranking.defer', true), '') = 'on'
$$;

create or replace function ranking.touch(doc_kind text, ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  lim integer;
  todo uuid[];
begin
  select array_agg(distinct x) into todo from unnest(ids) x where x is not null;
  if todo is null then
    return;
  end if;
  if not ranking.defer_now() then
    lim := coalesce((ranking.cfg('ranking.refresh') ->> 'inline_max_rows')::int, 1000);
    if cardinality(todo) <= lim then
      if doc_kind = 'place' then perform ranking.refresh_places(todo); else perform ranking.refresh_events(todo); end if;
      return;
    end if;
  end if;
  insert into ranking.dirty (kind, id) select doc_kind, x from unnest(todo) x
  on conflict (kind, id) do nothing;
end $$;

create or replace function ranking.on_places() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    return null;  -- the document goes with the place (foreign key)
  end if;
  if ranking.defer_now() then
    insert into ranking.dirty (kind, id) select 'place', id from new_rows on conflict (kind, id) do nothing;
    insert into ranking.dirty (kind, id) select 'event', e.id from public.events e
     where e.place_id in (select id from new_rows) on conflict (kind, id) do nothing;
    return null;
  end if;
  perform ranking.touch('place', array(select id from new_rows));
  -- Events carry their venue's name, area and location in their own documents.
  perform ranking.touch('event', array(select e.id from public.events e where e.place_id in (select id from new_rows)));
  return null;
end $$;
create trigger b25_places_ins after insert on public.places
  referencing new table as new_rows for each statement execute function ranking.on_places();
create trigger b25_places_upd after update on public.places
  referencing new table as new_rows for each statement execute function ranking.on_places();

create or replace function ranking.on_events() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform ranking.touch('event', array(select id from new_rows));
  return null;
end $$;
create trigger b25_events_ins after insert on public.events
  referencing new table as new_rows for each statement execute function ranking.on_events();
create trigger b25_events_upd after update on public.events
  referencing new table as new_rows for each statement execute function ranking.on_events();

-- Child tables: the place (or event) they belong to. One function per shape of row.
create or replace function ranking.on_place_child() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[] := '{}';
begin
  if tg_op in ('INSERT', 'UPDATE') then
    ids := ids || array(select place_id from new_rows);
  end if;
  if tg_op in ('UPDATE', 'DELETE') then
    ids := ids || array(select place_id from old_rows);
  end if;
  -- Skip places being deleted in the same statement (their documents go with them).
  perform ranking.touch('place', array(select x from unnest(ids) x where exists (select 1 from public.places p where p.id = x)));
  return null;
end $$;

create or replace function ranking.on_menu_items() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  menus uuid[] := '{}';
begin
  if tg_op in ('INSERT', 'UPDATE') then menus := menus || array(select menu_id from new_rows); end if;
  if tg_op in ('UPDATE', 'DELETE') then menus := menus || array(select menu_id from old_rows); end if;
  perform ranking.touch('place', array(select m.place_id from public.menus m where m.id = any (menus)));
  return null;
end $$;

create or replace function ranking.on_event_child() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[] := '{}';
begin
  if tg_op in ('INSERT', 'UPDATE') then ids := ids || array(select event_id from new_rows); end if;
  if tg_op in ('UPDATE', 'DELETE') then ids := ids || array(select event_id from old_rows); end if;
  perform ranking.touch('event', array(select x from unnest(ids) x where exists (select 1 from public.events e where e.id = x)));
  return null;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array['place_tags', 'menus', 'takes', 'place_ratings_external'] loop
    execute format('create trigger b25_%1$s_ins after insert on public.%1$I referencing new table as new_rows
                    for each statement execute function ranking.on_place_child()', t);
    execute format('create trigger b25_%1$s_upd after update on public.%1$I referencing new table as new_rows old table as old_rows
                    for each statement execute function ranking.on_place_child()', t);
    execute format('create trigger b25_%1$s_del after delete on public.%1$I referencing old table as old_rows
                    for each statement execute function ranking.on_place_child()', t);
  end loop;
  execute 'create trigger b25_menu_items_ins after insert on public.menu_items referencing new table as new_rows
           for each statement execute function ranking.on_menu_items()';
  execute 'create trigger b25_menu_items_upd after update on public.menu_items referencing new table as new_rows old table as old_rows
           for each statement execute function ranking.on_menu_items()';
  execute 'create trigger b25_menu_items_del after delete on public.menu_items referencing old table as old_rows
           for each statement execute function ranking.on_menu_items()';
  execute 'create trigger b25_event_sources_ins after insert on public.event_sources referencing new table as new_rows
           for each statement execute function ranking.on_event_child()';
  execute 'create trigger b25_event_sources_upd after update on public.event_sources referencing new table as new_rows old table as old_rows
           for each statement execute function ranking.on_event_child()';
  execute 'create trigger b25_event_sources_del after delete on public.event_sources referencing old table as old_rows
           for each statement execute function ranking.on_event_child()';
end $$;

-- Takes on events do not change an event document; on_place_child ignores null place IDs.

-- A finished purge: refresh everything still queued, in the purge's own transaction.
-- Refresh everything queued now, waiting for any row another session is refreshing (a real lock
-- wait, which deadlock detection sees), at most `rounds` passes.
create or replace function ranking.drain(rounds integer default 3, only_places uuid[] default null,
                                         only_events uuid[] default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  total integer := 0;
  p uuid[];
  e uuid[];
begin
  perform pg_advisory_xact_lock(hashtext('ranking.refresh'));
  for i in 1..greatest(rounds, 1) loop
    -- Everything queued, or only the given rows (a source switch refreshes its own places, not a
    -- large deferred load that happens to be waiting).
    select array_agg(id) into p from ranking.dirty where kind = 'place' and (only_places is null or id = any (only_places));
    select array_agg(id) into e from ranking.dirty where kind = 'event' and (only_events is null or id = any (only_events));
    exit when p is null and e is null;
    total := total + ranking.refresh_places(coalesce(p, '{}')) + ranking.refresh_events(coalesce(e, '{}'));
  end loop;
  return total;
end $$;

create or replace function ranking.on_purge_finished() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.finished_at is not null and old.finished_at is null then
    perform ranking.drain(3);
  end if;
  return null;
end $$;
create trigger b25_purge_finished after update of finished_at on public.purge_runs
  for each row execute function ranking.on_purge_finished();

-- A purge starts (B08 writes its purge_runs row before it deletes anything): take the refresh lock
-- now, so the purge never holds document rows the worker waits for while it waits for the lock.
create or replace function ranking.on_purge_started() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('ranking.refresh'));
  return null;
end $$;
create trigger b25_purge_started after insert on public.purge_runs
  for each row execute function ranking.on_purge_started();

-- A source switched off (paused or opted out) changes what its ratings may do to quality.
-- It fires after B08's sources_pause_changed (triggers run in name order), which puts the winning
-- values back on every place; those writes were queued, so the switch drains the queue at once:
-- "stops being served at once" holds for search text and hours too.
create or replace function ranking.on_source_switch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.paused, new.opted_out) is distinct from (old.paused, old.opted_out) then
    insert into ranking.dirty (kind, id)
    select 'place', place_id from public.place_ratings_external where source_id = new.id
    union select 'place', place_id from public.place_field_values where source_id = new.id
    union select 'event', event_id from public.event_sources where source_id = new.id
    on conflict (kind, id) do nothing;
    perform ranking.drain(3,
      array(select place_id from public.place_ratings_external where source_id = new.id
            union select place_id from public.place_field_values where source_id = new.id),
      array(select event_id from public.event_sources where source_id = new.id
            union select e.id from public.events e join public.place_field_values fv on fv.place_id = e.place_id where fv.source_id = new.id));
  end if;
  return null;
end $$;
create trigger zz_b25_source_switch after update of paused, opted_out on public.sources
  for each row execute function ranking.on_source_switch();

-- Documents for what exists already.
select ranking.refresh_all();
