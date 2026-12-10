-- pex20: things to do (docs/product/20, parts 1 and 7).
-- A thing to do is something a place offers on most days: a forest walk, a museum visit, a pottery
-- class. It is not a dated event. It may have no place row, only an area and a point.
--
-- What this file adds:
--   public.activities             one row per thing to do; the public reads live rows that have a source
--   public.activity_field_values  the source of each field, as place_field_values (staff read)
--   public.activity_sources       links each thing to do to its rows in sources, with page link and check time (staff read)
--   ranking.activity_docs         the search document, as ranking.place_docs (service only, through functions)
--   the ten kinds                 in categories, listed in app_config 'activities.kinds'
--   purge and takedown            a purge of a source deletes its facts here in the same transaction; takedown by
--                                 item, source, venue or domain; a removed source cannot write back
--
-- Left out on purpose (named in the hand-over): saves.activity_id, wh_export.activities, day-part
-- computing (pex24) and routes.

-- 1. The ten kinds --------------------------------------------------------------------------------
-- 'wellness' already exists as a top-level category and serves as the Wellness kind.
insert into public.categories (slug, name, is_top_level, position, launched_in)
select v.slug, v.name, false, v.pos, array[(select id from public.cities where slug = 'nairobi')]
from (values ('outdoors', 'Outdoors', 21), ('wildlife', 'Wildlife', 22), ('sights_and_culture', 'Sights and culture', 23),
             ('active_and_sport', 'Active and sport', 24), ('games_and_fun', 'Games and fun', 25),
             ('classes_and_making', 'Classes and making', 26), ('family_and_kids', 'Family and kids', 28),
             ('shows_and_screens', 'Shows and screens', 29), ('views_and_sundowners', 'Views and sundowners', 30)) as v(slug, name, pos)
on conflict (slug) do nothing;

insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'activities.kinds',
   '["outdoors","wildlife","sights_and_culture","active_and_sport","games_and_fun","classes_and_making","wellness","family_and_kids","shows_and_screens","views_and_sundowners"]',
   true, 'pex20. The kinds of thing to do, each a row in categories. A new kind is a new category plus an entry here: no release.')
on conflict (scope, key) do nothing;

-- 2. Helpers --------------------------------------------------------------------------------------

-- The columns that keep their own source. Field names are column names, as for places.
create or replace function private.activity_field_columns() returns text[]
language sql immutable set search_path = '' as $$
  select array['title', 'kind', 'area_id', 'point', 'place_id', 'day_parts', 'duration_min_minutes', 'duration_max_minutes',
               'best_at', 'price_min_minor', 'price_max_minor', 'currency', 'booking_method', 'booking_url', 'setting',
               'weather_matters', 'group_min', 'group_max', 'age_limit', 'good_with_kids', 'open_rule']
$$;

-- The host of a link ("https://www.Example.com:8080/a?b" gives "www.example.com").
create or replace function private.activity_url_host(u text) returns text
language sql immutable set search_path = '' as $$
  select lower(substring(u from '^(?:[a-zA-Z][a-zA-Z0-9+.-]*://)?(?:[^/@?#]*@)?([^/:?#]+)'))
$$;

-- 3. Things to do ---------------------------------------------------------------------------------

create table public.activities (
  id                    uuid primary key default gen_random_uuid(),
  city_id               uuid not null references public.cities (id) on delete restrict,
  area_id               uuid not null references public.areas (id) on delete restrict,    -- always set, from the place or by hand
  title                 text not null check (char_length(btrim(title)) between 2 and 120), -- our own words, never copied
  kind                  text not null references public.categories (slug) on update cascade on delete restrict,
  place_id              uuid references public.places (id) on delete set null,             -- none for a hike that starts at a gate
  point                 extensions.geography(Point, 4326) not null,
  day_parts             text[] not null default '{}'
                        check (day_parts <@ array['morning', 'afternoon', 'sundowner', 'evening', 'late']::text[]),
  duration_min_minutes  integer check (duration_min_minutes > 0),
  duration_max_minutes  integer check (duration_max_minutes > 0),
  best_at               text check (best_at in ('sunrise', 'sunset')),                     -- null: any time
  price_min_minor       bigint check (price_min_minor >= 0),                                -- a head, city currency; Free when both 0
  price_max_minor       bigint check (price_max_minor >= 0),
  currency              char(3),
  booking_method        text check (booking_method in ('walk_in', 'link', 'call', 'partner')),
  booking_url           text check (booking_url ~ '^https?://'),
  setting               text check (setting in ('indoor', 'outdoor', 'both')),
  weather_matters       boolean,                                                           -- true when rain spoils it
  group_min             smallint check (group_min > 0),
  group_max             smallint check (group_max > 0),
  age_limit             smallint check (age_limit between 0 and 25),                       -- lowest age allowed; null: none
  good_with_kids        boolean,                                                           -- null: not known
  open_rule             text check (open_rule in ('place_hours', 'own_hours', 'daylight', 'by_booking')),
  listing_status        text not null default 'hidden' check (listing_status in ('live', 'hidden', 'removed')),
  review_reason         text check (review_reason in ('source_purged', 'source_paused', 'domain_removed', 'takedown', 'not_found', 'stale')),
  confidence            real check (confidence between 0 and 1),
  last_checked          timestamptz,                                                       -- re-checked every 90 days
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
comment on table public.activities is
  'pex20: a thing to do (docs/product/20). Public reads live rows that have a readable source; only the service writes.';
comment on column public.activities.review_reason is
  'Set when the row was hidden or removed and a person must look at it (a purge left it with no source, a takedown).';
create index activities_city_kind_idx on public.activities (city_id, kind, listing_status);
create index activities_area_idx on public.activities (area_id);
create index activities_place_idx on public.activities (place_id) where place_id is not null;
create index activities_point_idx on public.activities using gist (point);
create index activities_recheck_idx on public.activities (last_checked nulls first) where listing_status = 'live';
create index activities_review_idx on public.activities (updated_at) where review_reason is not null;
create trigger activities_touch before update on public.activities
  for each row execute function public.touch_updated_at();

-- A new thing to do without a city or area gets them from its point, as a place does.
create or replace function private.activity_set_city_area() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.city_id is null then
    select c.id into new.city_id from public.cities c
     where c.bbox is not null and extensions.st_covers(c.bbox, new.point) limit 1;
  end if;
  if new.area_id is null and new.city_id is not null then
    select a.id into new.area_id from public.areas a
     where a.city_id = new.city_id and a.polygon is not null and extensions.st_covers(a.polygon, new.point)
     limit 1;
  end if;
  if new.currency is null and new.price_max_minor is not null then
    select c.currency into new.currency from public.cities c where c.id = new.city_id;
  end if;
  return new;
end $$;
create trigger activities_city_area before insert or update on public.activities
  for each row execute function private.activity_set_city_area();

-- The kind must be one the settings list (a category alone is not enough: 'food' is not a thing to do).
create or replace function private.activity_kind_ok() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from jsonb_array_elements_text(coalesce(private.config_value('activities.kinds'), '[]'::jsonb)) k
                 where k = new.kind) then
    raise exception 'kind % is not a thing-to-do kind', new.kind using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger activities_kind before insert or update of kind on public.activities
  for each row execute function private.activity_kind_ok();

-- 4. Sources per field ----------------------------------------------------------------------------
-- One row per thing to do x field x source. All versions kept; is_current marks the winner.

create table public.activity_field_values (
  id             uuid primary key default gen_random_uuid(),
  activity_id    uuid not null references public.activities (id) on delete cascade,
  field          text not null check (field in ('title', 'kind', 'area_id', 'point', 'place_id', 'day_parts', 'duration_min_minutes',
                   'duration_max_minutes', 'best_at', 'price_min_minor', 'price_max_minor', 'currency', 'booking_method',
                   'booking_url', 'setting', 'weather_matters', 'group_min', 'group_max', 'age_limit', 'good_with_kids',
                   'open_rule')),   -- the same list as private.activity_field_columns()
  value          jsonb not null,
  source_id      uuid not null references public.sources (id) on delete restrict,
  licence_class  text not null check (licence_class in ('open', 'ours', 'venue', 'vendor', 'partner', 'public_page')),
  fetched_at     timestamptz not null default now(),
  confidence     real check (confidence between 0 and 1),
  is_current     boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index activity_field_values_activity_field_idx on public.activity_field_values (activity_id, field);
create index activity_field_values_source_idx on public.activity_field_values (source_id);
create unique index activity_field_values_one_current on public.activity_field_values (activity_id, field) where is_current;
create trigger activity_field_values_touch before update on public.activity_field_values
  for each row execute function public.touch_updated_at();

-- Links each thing to do to its source: the page it came from and when it was last looked at. A
-- source with no page (a call or a visit our team made) has no link.
create table public.activity_sources (
  id            uuid primary key default gen_random_uuid(),
  activity_id   uuid not null references public.activities (id) on delete cascade,
  source_id     uuid not null references public.sources (id) on delete restrict,
  url           text check (url ~ '^https?://'),
  first_seen    timestamptz not null default now(),
  last_checked  timestamptz not null default now(),
  confidence    real check (confidence between 0 and 1),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index activity_sources_one_link on public.activity_sources (activity_id, source_id, coalesce(url, ''));
create index activity_sources_source_idx on public.activity_sources (source_id);
create trigger activity_sources_touch before update on public.activity_sources
  for each row execute function public.touch_updated_at();

-- A card with no source is never shown: a live row is readable only while one link points at a
-- source that is not paused or opted out.
create or replace function private.activity_has_source(a uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.activity_sources l join public.sources s on s.id = l.source_id
                 where l.activity_id = a and not s.paused and not s.opted_out)
$$;

-- A paused, opted-out or purged source cannot write back (B08's shared check; error 55000).
create trigger activity_field_values_source_switch before insert or update of source_id on public.activity_field_values
  for each row execute function private.source_accepts_writes();
create trigger activity_sources_source_switch before insert or update of source_id on public.activity_sources
  for each row execute function private.source_accepts_writes();

-- A removed thing to do stays removed: no loader, report or job may bring it back or refill it.
-- Only the actions in this file (which set tonightly.admin_listing) change a removed row.
create or replace function private.activity_keep_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  kept jsonb;
begin
  if old.listing_status <> 'removed' or current_setting('tonightly.admin_listing', true) = 'on' then
    return new;
  end if;
  select jsonb_object_agg(k, to_jsonb(old) -> k) into kept
    from unnest(private.activity_field_columns() || array['listing_status']) k;
  new := jsonb_populate_record(new, kept);
  return new;
end $$;
create trigger activities_keep_removed before update on public.activities
  for each row execute function private.activity_keep_removed();

create or replace function private.activity_keep_removed_children() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_setting('tonightly.admin_listing', true) = 'on' then
    return new;
  end if;
  if exists (select 1 from public.activities where id = new.activity_id and listing_status = 'removed') then
    return null;   -- skipped quietly: a bulk load goes on with the other rows
  end if;
  return new;
end $$;
create trigger activity_field_values_keep_removed before insert or update on public.activity_field_values
  for each row execute function private.activity_keep_removed_children();
create trigger activity_sources_keep_removed before insert or update on public.activity_sources
  for each row execute function private.activity_keep_removed_children();

-- 5. Search document ------------------------------------------------------------------------------

create table ranking.activity_docs (
  activity_id      uuid primary key references public.activities (id) on delete cascade,
  city_id          uuid not null,
  area_id          uuid not null,
  place_id         uuid,
  kind             text not null,
  location         extensions.geography(Point, 4326) not null,
  name_norm        text not null,
  doc              tsvector not null,
  features         text[] not null default '{}',     -- 'kind:outdoors', 'dp:morning', 'setting:outdoor', 'kids:yes', 'booking:walk_in', 'best:sunset', 'free'
  feat_sv          extensions.sparsevec(65536) not null default '{}/65536',
  day_parts        text[] not null default '{}',
  price_min_minor  bigint,
  price_max_minor  bigint,
  currency         char(3),
  duration_min_minutes integer,
  duration_max_minutes integer,
  setting          text,
  weather_matters  boolean,
  good_with_kids   boolean,
  age_limit        smallint,
  group_min        smallint,
  group_max        smallint,
  open_rule        text,
  best_at          text,
  source_reliability real,                           -- best reliability among readable sources
  last_checked     timestamptz,
  embed_text       text not null,
  text_hash        text not null,
  embedding        extensions.vector(1024),
  embedding_model  text,
  embedded_hash    text,
  refreshed_at     timestamptz not null default now()
);
create index activity_docs_doc_idx on ranking.activity_docs using gin (doc);
create index activity_docs_name_trgm_idx on ranking.activity_docs using gin (name_norm extensions.gin_trgm_ops);
create index activity_docs_city_kind_idx on ranking.activity_docs (city_id, kind);
create index activity_docs_area_idx on ranking.activity_docs (area_id);
create index activity_docs_location_idx on ranking.activity_docs using gist (location);
create index activity_docs_features_idx on ranking.activity_docs using gin (features);
create index activity_docs_embedding_idx on ranking.activity_docs
  using hnsw (embedding extensions.vector_cosine_ops) where embedding is not null;
create index activity_docs_backlog_idx on ranking.activity_docs (refreshed_at)
  where embedded_hash is null or embedded_hash <> text_hash;
alter table ranking.activity_docs enable row level security;
revoke all on ranking.activity_docs from public, anon, authenticated, service_role;

-- Rebuilds the documents of the given things to do from their current columns (which are the
-- winning values of sources that are still readable). A thing to do that is not live, or has no
-- readable source, has no document.
create or replace function ranking.refresh_activities(ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer := 0;
begin
  if ids is null or cardinality(ids) = 0 then
    return 0;
  end if;
  delete from ranking.activity_docs d
   where d.activity_id = any (ids)
     and not exists (select 1 from public.activities a
                     where a.id = d.activity_id and a.listing_status = 'live' and private.activity_has_source(a.id));

  with src as (
    select a.*, ar.name as area_name, coalesce(ar.aliases, '{}') as area_aliases, k.name as kind_label,
           case when pl.listing_status = 'live' then pl.name end as place_name,
           (select max(s.reliability) from public.activity_sources l join public.sources s on s.id = l.source_id
             where l.activity_id = a.id and not s.paused and not s.opted_out) as reliability
    from public.activities a
    left join public.areas ar on ar.id = a.area_id
    left join public.categories k on k.slug = a.kind
    left join public.places pl on pl.id = a.place_id
    where a.id = any (ids) and a.listing_status = 'live' and private.activity_has_source(a.id)
  ),
  feat as (
    select src.*,
           array_remove(array['kind:' || src.kind]
             || array(select 'dp:' || dp from unnest(src.day_parts) dp)
             || array[case when src.setting is not null then 'setting:' || src.setting end,
                      case when src.good_with_kids then 'kids:yes' end,
                      case when src.booking_method is not null then 'booking:' || src.booking_method end,
                      case when src.best_at is not null then 'best:' || src.best_at end,
                      case when src.price_min_minor = 0 and src.price_max_minor = 0 then 'free' end], null) as features,
           concat_ws(' ', src.title, src.kind_label, src.area_name, array_to_string(src.area_aliases, ' '), src.place_name) as text_a,
           concat_ws(' ', src.setting, array_to_string(src.day_parts, ' '), src.best_at,
                     case when src.good_with_kids then 'kids family' end,
                     case when src.price_min_minor = 0 and src.price_max_minor = 0 then 'free' end) as text_b
    from src
  )
  insert into ranking.activity_docs as d
    (activity_id, city_id, area_id, place_id, kind, location, name_norm, doc, features, feat_sv, day_parts, price_min_minor,
     price_max_minor, currency, duration_min_minutes, duration_max_minutes, setting, weather_matters, good_with_kids,
     age_limit, group_min, group_max, open_rule, best_at, source_reliability, last_checked, embed_text, text_hash, refreshed_at)
  select f.id, f.city_id, f.area_id, f.place_id, f.kind, f.point, ranking.norm(f.title),
         setweight(to_tsvector('simple', coalesce(f.title, '')), 'A')
           || setweight(to_tsvector('simple', coalesce(f.text_a, '')), 'B')
           || setweight(to_tsvector('simple', coalesce(f.text_b, '')), 'C'),
         f.features, ranking.features_sv(f.features), f.day_parts, f.price_min_minor, f.price_max_minor, f.currency,
         f.duration_min_minutes, f.duration_max_minutes, f.setting, f.weather_matters, f.good_with_kids, f.age_limit,
         f.group_min, f.group_max, f.open_rule, f.best_at, f.reliability, f.last_checked,
         f.text_a || ' ' || f.text_b, md5(f.text_a || ' ' || f.text_b), now()
  from feat f
  on conflict (activity_id) do update set
    city_id = excluded.city_id, area_id = excluded.area_id, place_id = excluded.place_id, kind = excluded.kind,
    location = excluded.location, name_norm = excluded.name_norm, doc = excluded.doc, features = excluded.features,
    feat_sv = excluded.feat_sv, day_parts = excluded.day_parts, price_min_minor = excluded.price_min_minor,
    price_max_minor = excluded.price_max_minor, currency = excluded.currency,
    duration_min_minutes = excluded.duration_min_minutes, duration_max_minutes = excluded.duration_max_minutes,
    setting = excluded.setting, weather_matters = excluded.weather_matters, good_with_kids = excluded.good_with_kids,
    age_limit = excluded.age_limit, group_min = excluded.group_min, group_max = excluded.group_max,
    open_rule = excluded.open_rule, best_at = excluded.best_at, source_reliability = excluded.source_reliability,
    last_checked = excluded.last_checked, embed_text = excluded.embed_text, text_hash = excluded.text_hash,
    -- A stored embedding belongs to the old text: it is dropped when the text changes (a purge
    -- must not leave a vector made from removed facts).
    embedding = case when d.text_hash = excluded.text_hash then d.embedding end,
    embedding_model = case when d.text_hash = excluded.text_hash then d.embedding_model end,
    embedded_hash = case when d.text_hash = excluded.text_hash then d.embedded_hash end,
    refreshed_at = now();
  get diagnostics n = row_count;
  return n;
end $$;

-- A write to a thing to do or to its links refreshes its document in the same statement. Recomputing
-- winners (below) writes many columns and refreshes once at the end, so it switches this off.
create or replace function private.activity_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('tonightly.recompute', true) = 'on' then
    return null;
  end if;
  perform ranking.refresh_activities(array[coalesce(new.id, old.id)]);
  return null;
end $$;
create trigger activities_refresh after insert or update on public.activities
  for each row execute function private.activity_changed();

create or replace function private.activity_link_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform ranking.refresh_activities(array[coalesce(new.activity_id, old.activity_id)]);
  return null;
end $$;
create trigger activity_sources_refresh after insert or update or delete on public.activity_sources
  for each row execute function private.activity_link_changed();

-- 6. Winning values -------------------------------------------------------------------------------
-- The value shown is the winner among activity_field_values from sources that are not paused or
-- opted out: venue claim, our checks, open data, partner, public page, vendor; then higher
-- confidence, then newer. Losers stay, so a purge never leaves a hole where another source exists.
-- `lost_fields` lost values (purge, pause, takedown): with no value left a column is cleared. A
-- required column (title, kind, area) stays and hides the thing to do if `hide_on_required`; a
-- point with no value left goes back to the city centre, so a removed source's place is not kept.
-- All columns change in one statement, so pairs such as price low and high are never checked in between.
-- Returns true if the thing to do was hidden.
create or replace function private.activity_recompute_fields(p uuid, lost_fields text[] default '{}',
                                                             hide_on_required boolean default true)
returns boolean language plpgsql security definer set search_path = '' set plan_cache_mode = force_custom_plan as $$
declare
  cur public.activities;
  winners jsonb;
  doc jsonb;
  f text;
  hide boolean := false;
  centre extensions.geography;
  was text := current_setting('tonightly.recompute', true);
begin
  select * into cur from public.activities where id = p;
  if not found then
    return false;
  end if;
  perform set_config('tonightly.recompute', 'on', true);
  update public.activity_field_values set is_current = false where activity_id = p and is_current;
  update public.activity_field_values v set is_current = true
    from (select fv.id, row_number() over (partition by fv.field
                   order by private.licence_rank(fv.licence_class), fv.confidence desc nulls last, fv.fetched_at desc) as rn
          from public.activity_field_values fv join public.sources s on s.id = fv.source_id
          where fv.activity_id = p and not s.paused and not s.opted_out) r
   where r.id = v.id and r.rn = 1;
  select coalesce(jsonb_object_agg(field, value), '{}'::jsonb) into winners
    from public.activity_field_values where activity_id = p and is_current;

  doc := to_jsonb(cur);
  foreach f in array private.activity_field_columns() loop
    if winners ? f then
      if f = 'point' and jsonb_typeof(winners -> f) = 'object' then
        doc := doc || jsonb_build_object(f, to_jsonb(extensions.st_geomfromgeojson((winners -> f)::text)::extensions.geography));
      else
        doc := doc || jsonb_build_object(f, winners -> f);
      end if;
    elsif f = any (lost_fields) then
      if f in ('title', 'kind', 'area_id') then
        hide := hide or hide_on_required;
      elsif f = 'point' then
        select coalesce(c.centre, extensions.st_centroid(c.bbox::extensions.geometry)::extensions.geography,
                        extensions.st_setsrid(extensions.st_makepoint(0, 0), 4326)::extensions.geography)
          into centre from public.cities c where c.id = cur.city_id;
        doc := doc || jsonb_build_object(f, to_jsonb(centre));
        hide := hide or hide_on_required;
      elsif f = 'day_parts' then
        doc := doc || jsonb_build_object(f, '[]'::jsonb);
      else
        doc := doc || jsonb_build_object(f, null::jsonb);
      end if;
    end if;
  end loop;

  update public.activities a
     set title = n.title, kind = n.kind, area_id = n.area_id, point = n.point, place_id = n.place_id,
         day_parts = n.day_parts, duration_min_minutes = n.duration_min_minutes, duration_max_minutes = n.duration_max_minutes,
         best_at = n.best_at, price_min_minor = n.price_min_minor, price_max_minor = n.price_max_minor,
         currency = n.currency, booking_method = n.booking_method, booking_url = n.booking_url, setting = n.setting,
         weather_matters = n.weather_matters, group_min = n.group_min, group_max = n.group_max, age_limit = n.age_limit,
         good_with_kids = n.good_with_kids, open_rule = n.open_rule
    from jsonb_populate_record(null::public.activities, doc) n
   where a.id = p;
  if hide then
    update public.activities
       set listing_status = 'hidden',
           review_reason = coalesce(nullif(current_setting('tonightly.activity_hide_reason', true), ''), 'source_purged')
     where id = p and listing_status = 'live';
  end if;
  perform set_config('tonightly.recompute', coalesce(was, 'off'), true);
  perform ranking.refresh_activities(array[p]);
  return hide;
end $$;

-- New values for a thing to do are applied at once: the winners are recomputed for the ones touched.
create or replace function private.activity_values_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a uuid;
begin
  for a in select distinct activity_id from new_rows loop
    perform private.activity_recompute_fields(a, '{}', false);
  end loop;
  return null;
end $$;
create trigger activity_field_values_applied after insert on public.activity_field_values
  referencing new table as new_rows for each statement execute function private.activity_values_changed();

-- Is a required fact (title, kind, area, point) of this card held only by sources that are stopped?
-- Null when every required fact that has a value row also has one from a readable source (a purge
-- deletes its rows, and writes its own reason on the card). Otherwise the reason that fits: opted
-- out wins over paused. A hidden card is shown again only when this is null.
create or replace function private.activity_unreadable_facts(p uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when count(*) = 0 then null when bool_or(s.opted_out) then 'source_purged' else 'source_paused' end
    from public.activity_field_values v
    join public.sources s on s.id = v.source_id
   where v.activity_id = p and v.field in ('title', 'kind', 'area_id', 'point') and (s.paused or s.opted_out)
     and not exists (select 1 from public.activity_field_values w join public.sources ws on ws.id = w.source_id
                      where w.activity_id = p and w.field = v.field and not ws.paused and not ws.opted_out)
$$;

-- Pausing or opting out a source stops its values being served at once; unpausing brings them back.
create or replace function private.activity_source_switch() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  stopped boolean := new.paused or new.opted_out;
  was text := current_setting('tonightly.activity_hide_reason', true);
  lost boolean;
begin
  -- A stopped source's values stop being served. A card whose title, kind, area or point came only
  -- from it is hidden and goes to a person, as a purge does (it is not left live on a city-centre point).
  perform set_config('tonightly.activity_hide_reason', case when new.opted_out then 'source_purged' else 'source_paused' end, true);
  for r in select activity_id, array_agg(distinct field) as fields
           from public.activity_field_values where source_id = new.id group by activity_id loop
    lost := private.activity_recompute_fields(r.activity_id, case when stopped then r.fields else '{}' end, stopped);
    -- An opt-out is as strong as a purge: a card already hidden (paused, or held for a takedown) that
    -- loses a required fact to it is sent to a person for that, so no later unpause or reject shows it.
    if lost and new.opted_out then
      update public.activities set review_reason = 'source_purged'
       where id = r.activity_id and listing_status = 'hidden' and review_reason in ('source_paused', 'takedown');
    end if;
  end loop;
  perform set_config('tonightly.activity_hide_reason', coalesce(was, ''), true);
  if not stopped then
    -- Back on: a card that only a pause hid is shown again, if no takedown request holds it and every
    -- required fact is still held by a readable source (another source may be paused or opted out).
    update public.activities a set listing_status = 'live', review_reason = null
     where a.listing_status = 'hidden' and a.review_reason = 'source_paused'
       and a.id in (select activity_id from public.activity_field_values where source_id = new.id)
       and private.admin_takedown_hold('activities', a.id) is null
       and private.activity_unreadable_facts(a.id) is null;
  end if;
  perform ranking.refresh_activities(array(select activity_id from public.activity_sources where source_id = new.id
                                           union select activity_id from public.activity_field_values where source_id = new.id));
  return null;
end $$;
create trigger sources_activity_switch after update of paused, opted_out on public.sources
  for each row when (old.paused is distinct from new.paused or old.opted_out is distinct from new.opted_out)
  execute function private.activity_source_switch();

-- 7. Purge and takedown ---------------------------------------------------------------------------

-- Deletes the facts of some sources and some links from every activity table, in the caller's
-- transaction: values and links go, winners are recomputed, a thing to do left with no readable
-- source is hidden at once and goes to a person (review_reason), documents are rebuilt without the
-- removed facts (and deleted for a thing to do that is hidden or removed). Returns a report.
create or replace function private.activity_drop_facts(p_sources uuid[], p_links uuid[], p_reason text default 'source_purged')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  was text := current_setting('tonightly.admin_listing', true);
  lost jsonb;
  hit uuid[];
  lost_req uuid[] := '{}';
  r record;
  n bigint;
  hidden bigint;
  rep jsonb := '{}'::jsonb;
begin
  select coalesce(jsonb_object_agg(activity_id::text, fields), '{}'::jsonb) into lost
    from (select activity_id, to_jsonb(array_agg(distinct field)) as fields
            from public.activity_field_values where source_id = any (p_sources) group by activity_id) s;
  select coalesce(array_agg(distinct x), '{}') into hit from (
    select activity_id as x from public.activity_field_values where source_id = any (p_sources)
    union select activity_id from public.activity_sources where source_id = any (p_sources) or id = any (p_links)) s;

  perform set_config('tonightly.admin_listing', 'on', true);   -- this is the purge itself, even for a removed row
  perform set_config('tonightly.activity_hide_reason', p_reason, true);   -- a lost title, kind, area or point hides the card
  delete from public.activity_field_values where source_id = any (p_sources);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('activity_field_values', n);
  delete from public.activity_sources where source_id = any (p_sources) or id = any (p_links);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('activity_sources', n);

  for r in select key as activity_id, array(select jsonb_array_elements_text(value)) as fields from jsonb_each(lost) loop
    if private.activity_recompute_fields(r.activity_id::uuid, r.fields, true) then
      lost_req := lost_req || r.activity_id::uuid;
    end if;
  end loop;
  perform set_config('tonightly.activity_hide_reason', '', true);

  update public.activities a set listing_status = 'hidden', review_reason = p_reason
   where a.id = any (hit) and a.listing_status = 'live' and not private.activity_has_source(a.id);
  -- A purge pauses the source first, which may already have hidden a card (reason: paused): the
  -- purge is the reason that counts, and the card goes to a person for it.
  update public.activities a set review_reason = p_reason
   where a.id = any (hit) and a.listing_status = 'hidden' and a.review_reason = 'source_paused';
  -- A card already hidden for a takedown that loses its title, kind, area or point to the purge is
  -- the purge's too: a later reject or correct must not show it on the removed facts.
  update public.activities a set review_reason = p_reason
   where a.id = any (lost_req) and a.listing_status = 'hidden' and a.review_reason = 'takedown';
  select count(*) into hidden from public.activities a
   where a.id = any (hit) and a.listing_status = 'hidden' and a.review_reason = p_reason;

  perform ranking.refresh_activities(hit);
  perform set_config('tonightly.admin_listing', coalesce(was, 'off'), true);
  return rep || jsonb_build_object('activities_affected', cardinality(hit), 'activities_hidden', hidden);
end $$;

-- A purge of a source (private.purge_source writes its purge_runs row first, after pausing the
-- source): this thing's facts from that source go in the same transaction. The report is kept for
-- the purge's own report row.
create or replace function private.activity_on_purge_started() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rep jsonb;
begin
  rep := private.activity_drop_facts(array[new.source_id], '{}', 'source_purged');
  perform set_config('tonightly.activity_purge_report', rep::text, true);
  return null;
end $$;
create trigger pex20_purge_started after insert on public.purge_runs
  for each row execute function private.activity_on_purge_started();

create or replace function private.activity_on_purge_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rep text := nullif(current_setting('tonightly.activity_purge_report', true), '');
begin
  if rep is not null and new.finished_at is not null and old.finished_at is null then
    new.report := coalesce(new.report, '{}'::jsonb) || jsonb_build_object('activities', rep::jsonb);
    perform set_config('tonightly.activity_purge_report', '', true);
  end if;
  return new;
end $$;
create trigger pex20_purge_report before update of finished_at, report on public.purge_runs
  for each row execute function private.activity_on_purge_report();

-- Removal of one thing to do (a takedown by item, or by venue). It is set to removed and loses what
-- it holds from outside sources (values, links, document, cached answers). Our own checks stay, so
-- the row keeps working for links that point at it. Never a hard delete.
create or replace function private.admin_remove_activity(p_id uuid, p_why text default 'takedown') returns void
language plpgsql security definer set search_path = '' as $$
declare
  was text := current_setting('tonightly.admin_listing', true);
begin
  if not exists (select 1 from public.activities where id = p_id) then
    raise exception 'activity % was not found', p_id using errcode = 'P0002';
  end if;
  perform set_config('tonightly.admin_listing', 'on', true);
  update public.activities set listing_status = 'removed', review_reason = 'takedown' where id = p_id;
  delete from public.activity_field_values v using public.sources s
   where v.activity_id = p_id and s.id = v.source_id and s.key <> 'staff';
  delete from public.activity_sources where activity_id = p_id;
  perform private.activity_recompute_fields(p_id, private.activity_field_columns(), false);
  delete from ranking.activity_docs where activity_id = p_id;
  delete from public.answer_cache where p_id = any (result_ids);
  perform private.log('activity_removed', 'activities', p_id::text, jsonb_build_object('why', p_why));
  perform set_config('tonightly.admin_listing', coalesce(was, 'off'), true);
end $$;

-- Removal of a venue removes every thing to do linked to it (the place itself is removed by
-- B21's removal, which sets it to removed and fires this).
create or replace function private.activity_place_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a uuid;
begin
  for a in select id from public.activities where place_id = new.id and listing_status <> 'removed' loop
    perform private.admin_remove_activity(a, 'venue removed');
  end loop;
  return null;
end $$;
create trigger places_remove_activities after update of listing_status on public.places
  for each row when (new.listing_status = 'removed' and old.listing_status is distinct from 'removed')
  execute function private.activity_place_removed();

-- Removal by domain: every link to a page on the domain and every value from a source of the domain
-- goes, with the same effects as a purge (a thing to do left with no source is hidden and goes to a
-- person; one with another source stays, without the domain's facts).
create or replace function private.activity_remove_by_domain(p_domain text, p_request uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d text := lower(btrim(p_domain));
  src uuid[];
  links uuid[];
  rep jsonb;
begin
  d := regexp_replace(d, '^(https?://)?(www\.)?', '');
  d := regexp_replace(d, '[/:?#].*$', '');
  if d !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' then
    raise exception 'give a domain such as example.com' using errcode = 'invalid_parameter_value';
  end if;
  src := array(select id from public.sources
                where private.activity_url_host(url_or_handle) = d or private.activity_url_host(url_or_handle) like '%.' || d);
  links := array(select id from public.activity_sources
                  where private.activity_url_host(url) = d or private.activity_url_host(url) like '%.' || d);
  -- The domain is written down first, so nothing can be added to it from now on (the opt-out list
  -- is the one B21's opt-out and the nightly check use); then the facts go; then its sources stop.
  perform private.admin_add_optout(d, 'domain', p_request);
  rep := private.activity_drop_facts(src, links, 'domain_removed');
  update public.sources set paused = true where id = any (src) and not paused;
  perform private.log('activity_domain_removed', 'sources', d, rep || jsonb_build_object('request', p_request));
  return rep || jsonb_build_object('domain', d);
end $$;

-- One entry for the four takedown scopes (takedown_requests.scope), for the service key:
--   item             p_target is the activity ID
--   source           p_target is the source key; runs B08's purge, whose hook is above
--   venue            p_target is the place ID; the place and every thing to do linked to it are removed
--   all_from_domain  p_target is the domain
create or replace function private.activity_takedown(p_scope text, p_target text, p_request uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  a uuid;
  hit uuid[];
  sid uuid;
begin
  if p_scope = 'item' then
    perform private.admin_remove_activity(p_target::uuid, 'takedown');
    return jsonb_build_object('scope', p_scope, 'activities_removed', 1);
  elsif p_scope = 'source' then
    select id into sid from public.sources where key = p_target;
    if sid is null then
      raise exception 'no source %', p_target using errcode = 'P0002';
    end if;
    return jsonb_build_object('scope', p_scope, 'purge', private.purge_source(sid, p_request));
  elsif p_scope = 'venue' then
    hit := array(select id from public.activities where place_id = p_target::uuid and listing_status <> 'removed');
    perform private.admin_remove_listing('places', p_target::uuid, 'takedown');
    -- The place trigger removed them already unless the place was removed before.
    for a in select id from public.activities where place_id = p_target::uuid and listing_status <> 'removed' loop
      perform private.admin_remove_activity(a, 'venue removed');
    end loop;
    return jsonb_build_object('scope', p_scope, 'activities_removed', cardinality(hit));
  elsif p_scope in ('all_from_domain', 'domain') then
    return jsonb_build_object('scope', 'all_from_domain') || private.activity_remove_by_domain(p_target, p_request);
  end if;
  raise exception 'scope must be item, source, venue or all_from_domain' using errcode = 'invalid_parameter_value';
end $$;

-- Is this a public suffix (co.ke, com, org.uk) and so a whole country's or kind's websites, not one
-- business's site? The list covers the usual second-level suffixes under a two-letter country code
-- and the generic top-level domains; the founder alone may opt one out.
create or replace function private.activity_is_public_suffix(dom text) returns boolean
language sql immutable set search_path = '' as $$
  select d !~ '\.' or d ~ '^(co|com|org|net|gov|edu|ac|or|ne|go|sc|me|mil|ltd|plc|sch|nic|info|biz)\.[a-z]{2}$'
         or d ~ '^(com|org|net|info|biz|mobi|io|app|dev|xyz|online|site|club|shop|store|tech)$'
    from (select regexp_replace(regexp_replace(lower(btrim(dom)), '^(https?://)?(www\.)?', ''), '[/:?#].*$', '') as d) x
$$;

-- Is this host the domain or a subdomain of it? The domain may be given as a link or with www.
-- Compared as plain text (no wildcards), in lower case.
create or replace function private.activity_host_in_domain(h text, dom text) returns boolean
language sql immutable set search_path = '' as $$
  select h is not null and d <> '' and (h = d or right(h, length(d) + 1) = '.' || d)
    from (select regexp_replace(regexp_replace(lower(btrim(dom)), '^(https?://)?(www\.)?', ''), '[/:?#].*$', '') as d) x
$$;

-- A domain that was removed stays removed: no link to it or to a subdomain may be written, by any
-- source (error 55000), in any letter case. The list is public.source_optouts, scope 'domain'.
create or replace function private.activity_refuse_optout_domain() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  h text;
  hit text;
begin
  if new.url is null then
    return new;
  end if;
  h := private.activity_url_host(new.url);
  select o.pattern into hit
    from public.source_optouts o
   where o.scope = 'domain' and private.activity_host_in_domain(h, o.pattern)
   limit 1;
  if hit is not null then
    raise exception 'the domain % was removed: no link to it can be added', hit using errcode = 'object_not_in_prerequisite_state';
  end if;
  return new;
end $$;
create trigger activity_sources_domain_removed before insert or update of url on public.activity_sources
  for each row execute function private.activity_refuse_optout_domain();

-- The nightly opt-out check (B08) also looks at things to do: a live one with a link that matches an
-- opt-out pattern. Same signature and the same two checks as before.
create or replace function private.optout_violations()
returns table (kind text, item_id uuid, pattern text)
language sql stable security definer set search_path = '' as $$
  select 'event', e.id, o.pattern
  from public.events e
  join public.event_sources s on s.event_id = e.id
  join public.source_optouts o on s.url ilike '%' || o.pattern || '%'
  where e.listing_status = 'live'
  union all
  select 'place', p.id, o.pattern
  from public.places p
  join public.source_optouts o on p.website ilike '%' || o.pattern || '%'
                               or p.instagram ilike '%' || o.pattern || '%'
  where p.listing_status = 'live'
  union all
  select 'activity', a.id, o.pattern
  from public.activities a
  join public.activity_sources l on l.activity_id = a.id
  join public.source_optouts o on case when o.scope = 'domain' then private.activity_host_in_domain(private.activity_url_host(l.url), o.pattern)
                                       else l.url ilike '%' || o.pattern || '%' end
  where a.listing_status = 'live'
$$;

-- B21's takedown tools take a thing to do as a target ({table: activities, id}): staff can hide and
-- remove one, and a domain takedown or a domain opt-out removes the links on that domain. Targets
-- are checked here; the decision is below.
create or replace function private.admin_takedown_targets(p_actor uuid, p_request uuid, p_targets jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  t public.takedown_requests;
  item jsonb;
  clean jsonb := '[]'::jsonb;
  hid jsonb := '[]'::jsonb;
  hit uuid;
begin
  select * into t from public.takedown_requests where id = p_request for update;
  if not found then
    raise exception 'takedown request not found' using errcode = 'P0002';
  end if;
  if t.state in ('removed', 'corrected', 'rejected') then
    raise exception 'this request is closed' using errcode = '55000';
  end if;
  if p_targets is null or jsonb_typeof(p_targets) <> 'array' then
    raise exception 'targets must be a list' using errcode = '22023';
  end if;
  for item in select * from jsonb_array_elements(p_targets) loop
    if jsonb_typeof(item) = 'string' then
      clean := clean || jsonb_build_array(item);       -- a link, kept as given
      continue;
    end if;
    if jsonb_typeof(item) <> 'object' or item ->> 'table' is null or item ->> 'table' not in ('places', 'events', 'activities')
       or (item ->> 'id') !~ '^[0-9a-fA-F-]{36}$' then
      raise exception 'each target is a link or {table: places|events|activities, id}' using errcode = '22023';
    end if;
    if (item ->> 'table' = 'places' and not exists (select 1 from public.places where id = (item ->> 'id')::uuid))
       or (item ->> 'table' = 'events' and not exists (select 1 from public.events where id = (item ->> 'id')::uuid))
       or (item ->> 'table' = 'activities' and not exists (select 1 from public.activities where id = (item ->> 'id')::uuid)) then
      raise exception 'target % was not found', item ->> 'id' using errcode = 'P0002';
    end if;
    clean := clean || jsonb_build_array(jsonb_build_object('table', item ->> 'table', 'id', lower(item ->> 'id')));
    -- The same venue or event under every record it is merged with is covered too (things to do are not merged).
    if item ->> 'table' <> 'activities' then
      clean := clean || coalesce((
        select jsonb_agg(jsonb_build_object('table', item ->> 'table', 'id', f::text))
          from unnest(private.admin_merge_family(rtrim(item ->> 'table', 's'), (item ->> 'id')::uuid)) f
         where not clean @> jsonb_build_array(jsonb_build_object('table', item ->> 'table', 'id', f::text))), '[]'::jsonb);
    end if;
  end loop;
  if t.hidden_at is not null then
    if exists (select 1 from jsonb_array_elements(t.targets) o where jsonb_typeof(o) = 'object' and not clean @> jsonb_build_array(o)) then
      raise exception 'a hidden listing cannot be dropped from the request; reject or correct the request to show it again'
        using errcode = '55000';
    end if;
    -- Listings added now are hidden at once, like the first ones.
    for item in select * from jsonb_array_elements(clean) loop
      continue when jsonb_typeof(item) <> 'object' or t.targets @> jsonb_build_array(item);
      if item ->> 'table' = 'activities' then
        update public.activities set listing_status = 'hidden', review_reason = 'takedown'
         where id = (item ->> 'id')::uuid
           and (listing_status = 'live' or (listing_status = 'hidden' and review_reason = 'source_paused')) returning id into hit;
      else
        execute format('update public.%I set listing_status = ''hidden'' where id = $1 and listing_status in (''live'', ''candidate'') returning id',
                       item ->> 'table') into hit using (item ->> 'id')::uuid;
      end if;
      if hit is not null then
        hid := hid || jsonb_build_array(item);
      end if;
      hit := null;
    end loop;
  end if;
  update public.takedown_requests set targets = clean where id = p_request;
  perform private.admin_log('takedown.targets', 'takedown_requests', p_request::text, v_role,
                            jsonb_build_object('targets', clean, 'before', t.targets, 'hid', hid));
  return jsonb_build_object('id', p_request, 'targets', clean);
end $$;

create or replace function private.admin_takedown_act(p_actor uuid, p_request uuid, p_action text, p_reason text default null,
                                                      p_optout_pattern text default null, p_optout_scope text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  t public.takedown_requests;
  item jsonb;
  new_state text;
  n integer := 0;
  hit uuid;
  hid jsonb := '[]'::jsonb;
  shown jsonb := '[]'::jsonb;
  reason text;
  founders_call boolean;
  dom text;
  why text;
begin
  if p_action is null or p_action not in ('hide', 'remove', 'correct', 'reject', 'escalate') then
    raise exception 'unknown action' using errcode = '22023';
  end if;
  select * into t from public.takedown_requests where id = p_request for update;
  if not found then
    raise exception 'takedown request not found' using errcode = 'P0002';
  end if;
  if t.state in ('removed', 'corrected', 'rejected') then
    raise exception 'this request is closed (%)', t.state using errcode = '55000';
  end if;
  if p_action = 'hide' and (t.state not in ('received', 'escalated') or t.hidden_at is not null) then
    raise exception 'this request is already %', t.state using errcode = '55000';
  end if;
  -- Legal notices, platform requests and whole-source requests are the founder's the same day
  -- (plan/03 section 11.2). Others may hide them first and escalate; only the founder closes them.
  founders_call := t.legal_notice or t.channel = 'legal' or t.scope in ('source', 'all_from_domain') or t.state = 'escalated';
  if founders_call and v_role <> 'founder' and p_action not in ('hide', 'escalate') then
    raise exception 'only the founder can close a legal notice, a platform or whole-source request, or an escalated request'
      using errcode = '42501';
  end if;
  if p_action in ('reject', 'escalate') then
    reason := private.admin_need_reason(p_reason);
  elsif p_reason is not null then
    reason := private.admin_need_reason(p_reason);
  end if;
  if p_action = 'reject' and p_optout_pattern is not null then
    raise exception 'a rejected request adds no opt-out' using errcode = '22023';
  end if;
  if (p_optout_pattern is null) <> (p_optout_scope is null) then
    raise exception 'give the opt-out pattern and its scope together' using errcode = '22023';
  end if;
  if p_optout_scope = 'domain' and v_role <> 'founder' and private.activity_is_public_suffix(p_optout_pattern) then
    raise exception 'only the founder can opt out a whole public suffix such as co.ke' using errcode = '42501';
  end if;

  new_state := case p_action when 'hide' then 'hidden' when 'remove' then 'removed' when 'correct' then 'corrected'
                             when 'reject' then 'rejected' else 'escalated' end;
  if p_action in ('hide', 'remove')
     and not exists (select 1 from jsonb_array_elements(t.targets) x where jsonb_typeof(x) = 'object') then
    raise exception 'set the listings this request covers first' using errcode = '22023';
  end if;
  if p_action = 'hide' and t.state = 'escalated' then
    new_state := 'escalated';
  end if;
  update public.takedown_requests
     set state = new_state,
         hidden_at = case when p_action in ('hide', 'remove') then coalesce(hidden_at, now()) else hidden_at end,
         decided_by = case when p_action in ('remove', 'correct', 'reject') then p_actor else decided_by end,
         decision_reason = coalesce(reason, decision_reason)
   where id = p_request;

  for item in select * from jsonb_array_elements(t.targets) loop
    continue when jsonb_typeof(item) <> 'object';
    if item ->> 'table' not in ('places', 'events', 'activities') then
      raise exception 'a target must be a place, an event or a thing to do' using errcode = '22023';
    end if;
    if p_action = 'hide' then
      if item ->> 'table' = 'activities' then
        update public.activities set listing_status = 'hidden', review_reason = 'takedown'
         where id = (item ->> 'id')::uuid
           and (listing_status = 'live' or (listing_status = 'hidden' and review_reason = 'source_paused')) returning id into hit;
      else
        execute format('update public.%I set listing_status = ''hidden'' where id = $1 and listing_status in (''live'', ''candidate'') returning id',
                       item ->> 'table') into hit using (item ->> 'id')::uuid;
      end if;
      if hit is not null then
        hid := hid || jsonb_build_array(item);
        n := n + 1;
      end if;
      hit := null;
    elsif p_action = 'remove' then
      if item ->> 'table' = 'activities' then
        perform private.admin_remove_activity((item ->> 'id')::uuid, 'takedown');
      else
        perform private.admin_remove_listing(item ->> 'table', (item ->> 'id')::uuid, 'takedown');
      end if;
      n := n + 1;
    end if;
  end loop;

  if p_action in ('reject', 'correct') then
    -- Show again what this request hid (plan/03 section 11.4: a real, open business stays listed),
    -- unless another open request still covers it.
    for item in
      select distinct x from public.audit_log a, jsonb_array_elements(coalesce(a.detail -> 'hid', '[]')) x
       where a.action in ('admin.takedown.hide', 'admin.takedown.targets') and a.target_table = 'takedown_requests'
         and a.target_id = p_request::text
    loop
      continue when item ->> 'table' not in ('places', 'events', 'activities');
      continue when private.admin_takedown_hold(item ->> 'table', (item ->> 'id')::uuid) = 'open';
      continue when item ->> 'table' <> 'activities'
                    and exists (select 1 from public.merges mg where mg.merged_id = (item ->> 'id')::uuid and mg.undone_at is null);
      if item ->> 'table' = 'activities' then
        -- Shown only if its title, kind, area and point are still held by a readable source. If a
        -- paused or opted-out source took one, the card stays hidden under that reason (a person, or
        -- the unpause of the source, decides), and it is not counted as shown.
        why := private.activity_unreadable_facts((item ->> 'id')::uuid);
        if why is not null then
          update public.activities set review_reason = why
           where id = (item ->> 'id')::uuid and listing_status = 'hidden' and review_reason = 'takedown';
        else
          update public.activities set listing_status = 'live', review_reason = null
           where id = (item ->> 'id')::uuid and listing_status = 'hidden' and review_reason = 'takedown' returning id into hit;
        end if;
      else
        execute format('update public.%I set listing_status = ''live'' where id = $1 and listing_status = ''hidden'' returning id',
                       item ->> 'table') into hit using (item ->> 'id')::uuid;
      end if;
      if hit is not null then
        shown := shown || jsonb_build_array(item);
        n := n + 1;
      end if;
      hit := null;
    end loop;
  end if;

  if p_optout_pattern is not null then
    perform private.admin_add_optout(p_optout_pattern, p_optout_scope, p_request);
  end if;
  -- A whole-domain removal also takes the domain's links off every thing to do. It pauses sources that
  -- places and events share, so it is the founder's call and only on `remove`. A curator's domain
  -- opt-out deletes nothing: the opt-out list (source_optouts) already refuses new links.
  if p_action = 'remove' and v_role = 'founder' then
    for dom in
      select x from (
        select p_optout_pattern as x where p_optout_scope = 'domain'
        union
        select x #>> '{}' from jsonb_array_elements(t.targets) x where t.scope = 'all_from_domain' and p_action = 'remove'
                                                                       and jsonb_typeof(x) = 'string') s
       where x is not null
    loop
      dom := regexp_replace(regexp_replace(lower(btrim(dom)), '^(https?://)?(www\.)?', ''), '[/:?#].*$', '');
      if dom ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' then
        perform private.activity_remove_by_domain(dom, p_request);
      end if;
    end loop;
  end if;
  perform private.admin_log('takedown.' || p_action, 'takedown_requests', p_request::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('from', t.state, 'to', new_state, 'listings_changed', n, 'reason', reason,
                                         'hid', case when jsonb_array_length(hid) > 0 then hid end,
                                         'shown_again', case when jsonb_array_length(shown) > 0 then shown end,
                                         'optout', p_optout_pattern, 'legal_notice', t.legal_notice,
                                         'hours_since_received', round(extract(epoch from now() - t.received_at) / 3600.0, 2))));
  return jsonb_build_object('id', p_request, 'state', new_state, 'listings_changed', n);
end $$;

-- 8. Rights and row-level security ----------------------------------------------------------------

alter table public.activities             enable row level security;
alter table public.activity_field_values  enable row level security;
alter table public.activity_sources       enable row level security;

-- Everyone reads live rows that have a source. Staff read all. Only the service writes.
create policy activities_read on public.activities for select to anon, authenticated
  using ((listing_status = 'live' and private.activity_has_source(id)) or private.is_staff());
create policy activity_field_values_staff_read on public.activity_field_values for select to authenticated
  using (private.is_staff());
create policy activity_sources_staff_read on public.activity_sources for select to authenticated
  using (private.is_staff());
grant select on public.activities to anon, authenticated;
grant select on public.activity_field_values, public.activity_sources to authenticated;

revoke execute on function
  private.activity_field_columns(), private.activity_url_host(text), private.activity_has_source(uuid),
  private.activity_recompute_fields(uuid, text[], boolean), private.activity_drop_facts(uuid[], uuid[], text),
  private.admin_remove_activity(uuid, text), private.activity_remove_by_domain(text, uuid),
  private.activity_takedown(text, text, uuid), ranking.refresh_activities(uuid[]),
  private.activity_host_in_domain(text, text), private.activity_refuse_optout_domain(),
  private.activity_unreadable_facts(uuid), private.activity_is_public_suffix(text)
  from public, anon, authenticated, service_role;
-- The policy helper answers yes or no.
grant execute on function private.activity_has_source(uuid) to anon, authenticated, service_role;
-- Jobs for the service key (API and worker).
grant execute on function
  private.activity_recompute_fields(uuid, text[], boolean),
  private.activity_remove_by_domain(text, uuid),
  private.activity_takedown(text, text, uuid),
  ranking.refresh_activities(uuid[])
  to service_role;
-- private.admin_remove_activity gets no grant: only security definer functions call it.
