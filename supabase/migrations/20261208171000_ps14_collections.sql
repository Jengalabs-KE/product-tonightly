-- ps14: the curated collections can be built and published (the curator tools of B21, part 2).
--
-- This SQL was written for the admin console (pladmin-curate) but never added to the migrations, so
-- on a deployed database the console's collection buttons had nothing to call and no collection
-- could be published. It also had no way to fill the two collections that hold events. Both are
-- fixed here. It builds on 20261202170000_b21_01_admin_actions.sql and is idempotent
-- (create or replace, add column if not exists), so it is safe on a database that has the old copy.
--
-- What it adds
--   * curated_collections.slug (the id from ops/collections/collections.toml) and .published_at.
--   * Staff actions in `private`, callable by the service key only, written like part 1: each
--     checks the role and the account, locks the row, checks its state and writes one audit_log row
--     (`admin.collection.<verb>`) in the same transaction.
--       admin_collection_define       founder  load the rules of the 12 collections (from collections.toml)
--       admin_collection_start        curator, founder   open an empty, unpublished collection
--       admin_collection_add          curator, founder   add one venue, only if it passes every rule
--       admin_collection_add_event    curator, founder   add one event to an events collection
--       admin_collection_remove       curator, founder   drop a venue (below the minimum: unpublishes)
--       admin_collection_remove_event curator, founder   drop an event (the same rule)
--       admin_collection_publish      curator, founder   publish, writes the publish date
--       admin_collection_unpublish    curator, founder   hide it from the feed table
--   * The rules live in app_config (key collections.def.<slug with _>), written only by the founder's
--     action, so a curator cannot loosen them. The feed (B25) reads curated_collections where
--     published, so unpublishing hides a collection at once.
--   * A demo collection (slug 'demo-<id>', written only by infra/staging/seed-demo-collections.sh on
--     staging or a local database) comes down when a person publishes the real one.
--
-- The rules the database enforces, whatever the console shows (collections.toml header and docs 05/06):
--   * only a live listing, with no takedown request on it, not closed, in the collection's city;
--   * only a venue a person has checked (places.last_verified) within the collection's recheck_days;
--   * none of the collection's `never` rules that can be read from the venue's own fields
--     (walk-in only, 18+, alcohol as the main business, a club); the others, and every `must`,
--     are things a person asked or saw, so the curator has to confirm each one, and the audit row
--     keeps which ones they confirmed;
--   * at most max_items; a publish needs at least min_items and re-checks every member again;
--   * an event only if it is live, not cancelled, not over, in the collection's city, with no
--     takedown on it or its venue and a venue that did not opt out. Its `must` and `never` rules are
--     confirmed by the curator, as for a venue.
--
-- Errors: 42501 not allowed, P0002 not found, 55000 wrong state, 22023 bad input or a refused venue.

alter table public.curated_collections
  add column if not exists slug text,
  add column if not exists published_at timestamptz;
create unique index if not exists curated_collections_slug_key on public.curated_collections (slug) where slug is not null;

-- Rules ---------------------------------------------------------------------------------------------

create or replace function private.admin_collection_def(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  d jsonb;
begin
  select c.value into d from public.app_config c
   where c.scope = 'global' and c.key = 'collections.def.' || replace(coalesce(p_slug, ''), '-', '_');
  if d is null then
    raise exception 'the rules for collection "%" are not loaded; the founder loads them from collections.toml', coalesce(p_slug, '(none)')
      using errcode = 'P0002';
  end if;
  return d;
end $$;

-- One 'never' rule that can be read from the venue's own fields. Null when the venue passes.
create or replace function private.admin_collection_never_check(p_check text, p public.places) returns text
language sql immutable set search_path = '' as $$
  select case p_check
    when 'walk_in_only' then case when p.booking_method = 'walk_in' then 'it is walk-in only' end
    when 'adults_only'  then case when p.age_limit >= 18 then 'it is 18+' end
    when 'alcohol_main' then case when p.category in ('drinks', 'nightlife') then 'its main business is alcohol' end
    when 'club'         then case when p.category = 'nightlife' and p.subcategory in ('clubs', 'nightlife-clubs') then 'it is a club' end
  end
$$;

-- Is the venue on the discovery or source opt-out lists? Follows the vendor importer's `_opted_out`:
-- a venue opt-out may name our id, an outside id (the Google place id the discovery takedown writes)
-- or the name (same key as `venue_key`); a domain, url or handle opt-out may sit inside the venue's
-- own website or Instagram.
create extension if not exists unaccent with schema extensions;

create or replace function private.admin_venue_key(t text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, ''))), '[^a-z0-9]+', ' ', 'g'))
$$;

create or replace function private.admin_venue_opted_out(p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with p as (select id, name, lower(coalesce(website, '')) as web, lower(coalesce(instagram, '')) as ig from public.places where id = p_place),
  ids as (select p_place::text as v union select lower(e.external_id) from public.place_external_ids e where e.place_id = p_place)
  select exists (
    select 1 from p, public.discovery_optouts d
     where (d.kind = 'place_ids' and lower(d.value) in (select v from ids))
        or (d.kind = 'venues' and private.admin_venue_key(d.value) <> '' and private.admin_venue_key(d.value) = private.admin_venue_key(p.name))
        or (d.kind in ('domains', 'urls') and d.value <> '' and position(lower(d.value) in p.web) > 0)
  ) or exists (
    select 1 from p, public.source_optouts s
     where (s.scope = 'venue' and (lower(s.pattern) in (select v from ids)
              or (private.admin_venue_key(s.pattern) <> '' and private.admin_venue_key(s.pattern) = private.admin_venue_key(p.name))))
        or (s.scope in ('domain', 'url', 'handle') and s.pattern <> ''
              and (position(lower(s.pattern) in p.web) > 0 or position(lower(s.pattern) in p.ig) > 0))
  )
$$;

-- Why a venue may not be in this collection, as plain sentences. Empty means it may. The console
-- computes the same sentences for its preview (src/collections/rules.ts); a test keeps the two equal.
create or replace function private.admin_collection_problems(p_def jsonb, p_place uuid, p_city uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.places;
  found_out text[] := '{}';
  v_days int := (p_def ->> 'recheck_days')::int;
  n jsonb;
  msg text;
  age_days int;
begin
  select * into p from public.places where id = p_place;
  if not found then
    return array['the venue does not exist'];
  end if;
  if p.listing_status <> 'live' then
    found_out := found_out || format('its listing is %s', p.listing_status);
  end if;
  if private.admin_takedown_hold('places', p_place) is not null then
    found_out := found_out || 'a takedown request covers it'::text;
  end if;
  -- The venue opted out: it said STOP or paused messages, or it is on the opt-out lists (never featured).
  if exists (select 1 from public.venue_messaging_optins o where o.place_id = p_place and (o.opted_out_at is not null or o.paused))
     or private.admin_venue_opted_out(p_place) then
    found_out := found_out || 'the venue opted out'::text;
  end if;
  if p.status in ('closed_temporarily', 'closed_permanently') then
    found_out := found_out || format('it is %s', replace(p.status, '_', ' '));
  end if;
  if p_city is not null and p.city_id is distinct from p_city then
    found_out := found_out || 'it is in another city than this collection'::text;
  end if;
  if p.last_verified is null then
    found_out := found_out || 'no person has checked it yet'::text;
  elsif p.last_verified < now() - make_interval(days => v_days) then
    age_days := floor(extract(epoch from now() - p.last_verified) / 86400)::int;
    found_out := found_out || format('its last check was %s days ago, and this collection needs a check within %s days', age_days, v_days);
  end if;
  for n in select value from jsonb_array_elements(coalesce(p_def -> 'never', '[]'::jsonb)) loop
    msg := private.admin_collection_never_check(n ->> 'check', p);
    if msg is not null then
      found_out := found_out || format('it breaks a "never" rule (%s): %s', n ->> 'text', msg);
    end if;
  end loop;
  return found_out;
end $$;

-- The rules a person must confirm: every `must`, and each `never` the database cannot read from the
-- venue's fields. Keys are 'must:<n>' and 'never:<n>' (the position in the rules).
create or replace function private.admin_collection_manual_keys(p_def jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(k order by k), '{}'::text[]) from (
    select 'must:' || (i - 1) as k from generate_series(1, jsonb_array_length(coalesce(p_def -> 'must', '[]'::jsonb))) i
    union all
    select 'never:' || (t.ord - 1) from jsonb_array_elements(coalesce(p_def -> 'never', '[]'::jsonb)) with ordinality t(v, ord)
     where t.v ->> 'check' is null
  ) s
$$;

create or replace function private.admin_collection_member_ids(p_items jsonb) returns uuid[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg((it ->> 'place_id')::uuid), '{}'::uuid[])
    from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) it
   where jsonb_typeof(it) = 'object' and it ->> 'place_id' is not null
$$;

-- Actions -------------------------------------------------------------------------------------------

-- Founder only: the rules of the collections, from ops/collections/collections.toml. The console reads
-- the file; the rules are written here so the database, not the browser, is the authority on them.
create or replace function private.admin_collection_define(p_actor uuid, p_defs jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['founder']);
  d jsonb;
  slugs text[] := '{}';
  n jsonb;
begin
  if p_defs is null or jsonb_typeof(p_defs) <> 'array' or jsonb_array_length(p_defs) = 0 then
    raise exception 'give the list of collection rules' using errcode = '22023';
  end if;
  for d in select value from jsonb_array_elements(p_defs) loop
    if jsonb_typeof(d) <> 'object' then
      raise exception 'each collection rule must be an object' using errcode = '22023';
    end if;
    if coalesce(d ->> 'slug', '') !~ '^[a-z0-9-]+$' then
      raise exception 'a collection needs an id of lowercase letters, digits and dashes' using errcode = '22023';
    end if;
    if length(btrim(coalesce(d ->> 'title', ''))) = 0 or length(d ->> 'title') > 80 then
      raise exception 'collection %: the title is empty or over 80 characters', d ->> 'slug' using errcode = '22023';
    end if;
    if length(btrim(coalesce(d ->> 'occasion', ''))) = 0 then
      raise exception 'collection %: the occasion is empty', d ->> 'slug' using errcode = '22023';
    end if;
    if d ->> 'kind' not in ('places', 'events') then
      raise exception 'collection %: kind must be places or events', d ->> 'slug' using errcode = '22023';
    end if;
    if jsonb_typeof(d -> 'min_items') <> 'number' or jsonb_typeof(d -> 'max_items') <> 'number' or jsonb_typeof(d -> 'recheck_days') <> 'number'
       or (d ->> 'min_items')::numeric < 1 or (d ->> 'max_items')::numeric < (d ->> 'min_items')::numeric
       or (d ->> 'recheck_days')::numeric < 1 or (d ->> 'recheck_days')::numeric <> floor((d ->> 'recheck_days')::numeric) then
      raise exception 'collection %: size and re-check days must be whole numbers, minimum at least 1 and not above the maximum', d ->> 'slug'
        using errcode = '22023';
    end if;
    if jsonb_typeof(coalesce(d -> 'must', '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(d -> 'never', '[]'::jsonb)) <> 'array' then
      raise exception 'collection %: must and never are lists', d ->> 'slug' using errcode = '22023';
    end if;
    for n in select value from jsonb_array_elements(coalesce(d -> 'never', '[]'::jsonb)) loop
      if jsonb_typeof(n) <> 'object' or length(btrim(coalesce(n ->> 'text', ''))) = 0
         or (n ? 'check' and jsonb_typeof(n -> 'check') <> 'null'
             and n ->> 'check' not in ('walk_in_only', 'adults_only', 'alcohol_main', 'club')) then
        raise exception 'collection %: each never rule needs its text and a known check or none', d ->> 'slug' using errcode = '22023';
      end if;
    end loop;
    if d ->> 'slug' = any (slugs) then
      raise exception 'collection % is listed twice', d ->> 'slug' using errcode = '22023';
    end if;
    slugs := slugs || (d ->> 'slug');
  end loop;
  for d in select value from jsonb_array_elements(p_defs) loop
    insert into public.app_config (scope, key, value, is_public, note)
    values ('global', 'collections.def.' || replace(d ->> 'slug', '-', '_'), d, false,
            'Rules of a curated collection. Loaded from ops/collections/collections.toml by the founder.')
    on conflict (scope, key) do update set value = excluded.value, updated_at = now();
    update public.curated_collections set title = d ->> 'title', occasion = d ->> 'occasion', updated_at = now()
     where slug = d ->> 'slug' and (title is distinct from d ->> 'title' or occasion is distinct from d ->> 'occasion');
  end loop;
  perform private.admin_log('collection.define', 'app_config', 'collections.def', v_role,
    jsonb_build_object('slugs', to_jsonb(slugs), 'count', cardinality(slugs)));
  return jsonb_build_object('count', cardinality(slugs));
end $$;

create or replace function private.admin_collection_start(p_actor uuid, p_slug text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'founder']);
  d jsonb := private.admin_collection_def(p_slug);
  v_city uuid;
  v_id uuid;
begin
  if exists (select 1 from public.curated_collections where slug = p_slug) then
    raise exception 'this collection is already started' using errcode = '55000';
  end if;
  select id into v_city from public.cities where slug = 'nairobi';
  if v_city is null then
    raise exception 'the launch city is not set up' using errcode = 'P0002';
  end if;
  insert into public.curated_collections (city_id, occasion, title, items, published, slug)
  values (v_city, d ->> 'occasion', d ->> 'title', '[]'::jsonb, false, p_slug)
  returning id into v_id;
  perform private.admin_log('collection.start', 'curated_collections', v_id::text, v_role, jsonb_build_object('slug', p_slug));
  return jsonb_build_object('id', v_id, 'slug', p_slug);
end $$;

create or replace function private.admin_collection_add(p_actor uuid, p_collection uuid, p_place uuid, p_confirmed text[] default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'founder']);
  c public.curated_collections;
  d jsonb;
  problems text[];
  missing text[];
  v_members uuid[];
  v_verified timestamptz;
  v_texts text;
begin
  select * into c from public.curated_collections where id = p_collection for update;
  if not found then
    raise exception 'collection not found' using errcode = 'P0002';
  end if;
  d := private.admin_collection_def(c.slug);
  if d ->> 'kind' <> 'places' then
    raise exception 'this collection holds events, not venues: add an event' using errcode = '22023';
  end if;
  v_members := private.admin_collection_member_ids(c.items);
  if p_place = any (v_members) then
    raise exception 'that venue is already in this collection' using errcode = '55000';
  end if;
  if cardinality(v_members) >= (d ->> 'max_items')::int then
    raise exception 'the collection is full (% venues at most)', d ->> 'max_items' using errcode = '55000';
  end if;
  problems := private.admin_collection_problems(d, p_place, c.city_id);
  if cardinality(problems) > 0 then
    raise exception 'venue refused: %', array_to_string(problems, '; ') using errcode = '22023';
  end if;
  select coalesce(array_agg(k), '{}') into missing
    from unnest(private.admin_collection_manual_keys(d)) k
   where k <> all (coalesce(p_confirmed, '{}'));
  if cardinality(missing) > 0 then
    select string_agg(txt, '; ' order by ord) into v_texts from (
      select 'must: ' || (m.v #>> '{}') as txt, m.ord + 0 as ord
        from jsonb_array_elements(coalesce(d -> 'must', '[]'::jsonb)) with ordinality m(v, ord)
       where 'must:' || (m.ord - 1) = any (missing)
      union all
      select 'never: ' || (n.v ->> 'text'), 1000 + n.ord
        from jsonb_array_elements(coalesce(d -> 'never', '[]'::jsonb)) with ordinality n(v, ord)
       where 'never:' || (n.ord - 1) = any (missing)
    ) t;
    raise exception 'confirm each rule you checked by hand before adding the venue (%)', v_texts using errcode = '22023';
  end if;
  select last_verified into v_verified from public.places where id = p_place;
  update public.curated_collections
     set items = (case when jsonb_typeof(items) = 'array' then items else '[]'::jsonb end)
                 || jsonb_build_array(jsonb_build_object('place_id', p_place, 'added_at', now())),
         updated_at = now()
   where id = p_collection;
  perform private.admin_log('collection.add', 'curated_collections', p_collection::text, v_role,
    jsonb_build_object('slug', c.slug, 'place_id', p_place, 'last_verified', v_verified, 'confirmed', to_jsonb(coalesce(p_confirmed, '{}'))));
  return jsonb_build_object('id', p_collection, 'items', cardinality(v_members) + 1);
end $$;

create or replace function private.admin_collection_remove(p_actor uuid, p_collection uuid, p_place uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  c public.curated_collections;
  d jsonb;
  v_left int;
  v_unpublished boolean := false;
begin
  select * into c from public.curated_collections where id = p_collection for update;
  if not found then
    raise exception 'collection not found' using errcode = 'P0002';
  end if;
  -- Taking a bad venue out must work even if the rules were never loaded or were lost.
  select value into d from public.app_config
   where scope = 'global' and key = 'collections.def.' || replace(coalesce(c.slug, ''), '-', '_');
  if not (p_place = any (private.admin_collection_member_ids(c.items))) then
    raise exception 'that venue is not in this collection' using errcode = 'P0002';
  end if;
  update public.curated_collections
     set items = coalesce((select jsonb_agg(it order by o) from jsonb_array_elements(items) with ordinality t(it, o)
                            where not (jsonb_typeof(it) = 'object' and it ->> 'place_id' = p_place::text)), '[]'::jsonb),
         updated_at = now()
   where id = p_collection
  returning cardinality(private.admin_collection_member_ids(items)) into v_left;
  perform private.admin_log('collection.remove', 'curated_collections', p_collection::text, v_role,
    jsonb_build_object('slug', c.slug, 'place_id', p_place, 'reason', reason, 'items_left', v_left));
  -- A bad venue goes the same day, even when that leaves too few: then the collection comes down
  -- until it is full again, rather than staying live below its minimum.
  if c.published and (d is null or v_left < (d ->> 'min_items')::int) then
    update public.curated_collections set published = false, published_at = null, updated_at = now() where id = p_collection;
    perform private.admin_log('collection.unpublish', 'curated_collections', p_collection::text, v_role,
      jsonb_build_object('slug', c.slug, 'automatic', true, 'items_left', v_left,
        'reason', case when d is null then 'the collection rules are not loaded, so the minimum cannot be checked'
                       else 'fell below the minimum of ' || (d ->> 'min_items') || ' venues' end));
    v_unpublished := true;
  end if;
  return jsonb_build_object('id', p_collection, 'items', v_left, 'unpublished', v_unpublished);
end $$;

create or replace function private.admin_collection_publish(p_actor uuid, p_collection uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'founder']);
  c public.curated_collections;
  d jsonb;
  v_members uuid[];
  m uuid;
  problems text[];
  v_all text[] := '{}';
  v_name text;
  v_when timestamptz := now();
  v_events boolean;
  v_what text;
begin
  select * into c from public.curated_collections where id = p_collection for update;
  if not found then
    raise exception 'collection not found' using errcode = 'P0002';
  end if;
  d := private.admin_collection_def(c.slug);
  if c.published then
    raise exception 'this collection is already published' using errcode = '55000';
  end if;
  v_events := d ->> 'kind' = 'events';
  v_what := case when v_events then 'events' else 'venues' end;
  v_members := case when v_events then private.admin_collection_event_ids(c.items)
                    else private.admin_collection_member_ids(c.items) end;
  if cardinality(v_members) < (d ->> 'min_items')::int then
    raise exception 'too few % to publish: % of at least %', v_what, cardinality(v_members), d ->> 'min_items' using errcode = '55000';
  end if;
  if cardinality(v_members) > (d ->> 'max_items')::int then
    raise exception 'too many % to publish: % of at most %', v_what, cardinality(v_members), d ->> 'max_items' using errcode = '22023';
  end if;
  -- Members go stale, venues close and events pass: check every one again at the moment of publishing.
  foreach m in array v_members loop
    problems := case when v_events then private.admin_collection_event_problems(m, c.city_id)
                     else private.admin_collection_problems(d, m, c.city_id) end;
    if cardinality(problems) > 0 then
      if v_events then
        select title into v_name from public.events where id = m;
      else
        select name into v_name from public.places where id = m;
      end if;
      v_all := v_all || format('%s (%s)', coalesce(v_name, m::text), array_to_string(problems, ', '));
    end if;
  end loop;
  if cardinality(v_all) > 0 then
    raise exception 'cannot publish; remove or re-check: %', array_to_string(v_all, '; ') using errcode = '55000';
  end if;
  update public.curated_collections set published = true, published_at = v_when, updated_at = v_when where id = p_collection;
  -- The demo stand-in for this collection (staging only) must not sit beside the real one.
  update public.curated_collections set published = false, published_at = null, updated_at = v_when
   where slug = 'demo-' || c.slug and published;
  perform private.admin_log('collection.publish', 'curated_collections', p_collection::text, v_role,
    jsonb_build_object('slug', c.slug, 'items', cardinality(v_members), 'published_at', v_when));
  return jsonb_build_object('id', p_collection, 'published_at', v_when, 'items', cardinality(v_members));
end $$;

create or replace function private.admin_collection_unpublish(p_actor uuid, p_collection uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  c public.curated_collections;
begin
  select * into c from public.curated_collections where id = p_collection for update;
  if not found then
    raise exception 'collection not found' using errcode = 'P0002';
  end if;
  if not c.published then
    raise exception 'this collection is not published' using errcode = '55000';
  end if;
  update public.curated_collections set published = false, published_at = null, updated_at = now() where id = p_collection;
  perform private.admin_log('collection.unpublish', 'curated_collections', p_collection::text, v_role,
    jsonb_build_object('slug', c.slug, 'reason', reason, 'was_published_at', c.published_at));
  return jsonb_build_object('id', p_collection, 'published', false);
end $$;

-- Events --------------------------------------------------------------------------------------------

create or replace function private.admin_collection_event_ids(p_items jsonb) returns uuid[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg((it ->> 'event_id')::uuid), '{}'::uuid[])
    from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) it
   where jsonb_typeof(it) = 'object' and it ->> 'event_id' is not null
$$;

-- Why an event may not be in a collection, as plain sentences. Empty means it may. These are the
-- same things that make the feed leave an event out, so a published collection shows what it holds.
create or replace function private.admin_collection_event_problems(p_event uuid, p_city uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  e public.events;
  found_out text[] := '{}';
begin
  select * into e from public.events where id = p_event;
  if not found then
    return array['the event does not exist'];
  end if;
  if e.listing_status <> 'live' then
    found_out := found_out || format('its listing is %s', e.listing_status);
  end if;
  if private.admin_takedown_hold('events', p_event) is not null then
    found_out := found_out || 'a takedown request covers it'::text;
  end if;
  if e.status = 'cancelled' then
    found_out := found_out || 'it is cancelled'::text;
  end if;
  if coalesce(e.ends_at, e.starts_at + interval '3 hours') <= now() then
    found_out := found_out || 'it is over'::text;
  end if;
  if p_city is not null and e.city_id is distinct from p_city then
    found_out := found_out || 'it is in another city than this collection'::text;
  end if;
  if e.place_id is not null then
    if exists (select 1 from public.places p where p.id = e.place_id and p.listing_status <> 'live') then
      found_out := found_out || 'its venue is not listed'::text;
    end if;
    if private.admin_takedown_hold('places', e.place_id) is not null then
      found_out := found_out || 'a takedown request covers its venue'::text;
    end if;
    if exists (select 1 from public.venue_messaging_optins o where o.place_id = e.place_id and (o.opted_out_at is not null or o.paused))
       or private.admin_venue_opted_out(e.place_id) then
      found_out := found_out || 'the venue opted out'::text;
    end if;
  end if;
  return found_out;
end $$;

create or replace function private.admin_collection_add_event(p_actor uuid, p_collection uuid, p_event uuid, p_confirmed text[] default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'founder']);
  c public.curated_collections;
  d jsonb;
  problems text[];
  missing text[];
  v_members uuid[];
  v_texts text;
begin
  select * into c from public.curated_collections where id = p_collection for update;
  if not found then
    raise exception 'collection not found' using errcode = 'P0002';
  end if;
  d := private.admin_collection_def(c.slug);
  if d ->> 'kind' <> 'events' then
    raise exception 'this collection holds venues, not events: add a venue' using errcode = '22023';
  end if;
  v_members := private.admin_collection_event_ids(c.items);
  if p_event = any (v_members) then
    raise exception 'that event is already in this collection' using errcode = '55000';
  end if;
  if cardinality(v_members) >= (d ->> 'max_items')::int then
    raise exception 'the collection is full (% events at most)', d ->> 'max_items' using errcode = '55000';
  end if;
  problems := private.admin_collection_event_problems(p_event, c.city_id);
  if cardinality(problems) > 0 then
    raise exception 'event refused: %', array_to_string(problems, '; ') using errcode = '22023';
  end if;
  select coalesce(array_agg(k), '{}') into missing
    from unnest(private.admin_collection_manual_keys(d)) k
   where k <> all (coalesce(p_confirmed, '{}'));
  if cardinality(missing) > 0 then
    select string_agg(txt, '; ' order by ord) into v_texts from (
      select 'must: ' || (m.v #>> '{}') as txt, m.ord + 0 as ord
        from jsonb_array_elements(coalesce(d -> 'must', '[]'::jsonb)) with ordinality m(v, ord)
       where 'must:' || (m.ord - 1) = any (missing)
      union all
      select 'never: ' || (n.v ->> 'text'), 1000 + n.ord
        from jsonb_array_elements(coalesce(d -> 'never', '[]'::jsonb)) with ordinality n(v, ord)
       where 'never:' || (n.ord - 1) = any (missing)
    ) t;
    raise exception 'confirm each rule you checked by hand before adding the event (%)', v_texts using errcode = '22023';
  end if;
  update public.curated_collections
     set items = (case when jsonb_typeof(items) = 'array' then items else '[]'::jsonb end)
                 || jsonb_build_array(jsonb_build_object('event_id', p_event, 'added_at', now())),
         updated_at = now()
   where id = p_collection;
  perform private.admin_log('collection.add', 'curated_collections', p_collection::text, v_role,
    jsonb_build_object('slug', c.slug, 'event_id', p_event, 'confirmed', to_jsonb(coalesce(p_confirmed, '{}'))));
  return jsonb_build_object('id', p_collection, 'items', cardinality(v_members) + 1);
end $$;

create or replace function private.admin_collection_remove_event(p_actor uuid, p_collection uuid, p_event uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  c public.curated_collections;
  d jsonb;
  v_left int;
  v_unpublished boolean := false;
begin
  select * into c from public.curated_collections where id = p_collection for update;
  if not found then
    raise exception 'collection not found' using errcode = 'P0002';
  end if;
  select value into d from public.app_config
   where scope = 'global' and key = 'collections.def.' || replace(coalesce(c.slug, ''), '-', '_');
  if not (p_event = any (private.admin_collection_event_ids(c.items))) then
    raise exception 'that event is not in this collection' using errcode = 'P0002';
  end if;
  update public.curated_collections
     set items = coalesce((select jsonb_agg(it order by o) from jsonb_array_elements(items) with ordinality t(it, o)
                            where not (jsonb_typeof(it) = 'object' and it ->> 'event_id' = p_event::text)), '[]'::jsonb),
         updated_at = now()
   where id = p_collection
  returning cardinality(private.admin_collection_event_ids(items)) into v_left;
  perform private.admin_log('collection.remove', 'curated_collections', p_collection::text, v_role,
    jsonb_build_object('slug', c.slug, 'event_id', p_event, 'reason', reason, 'items_left', v_left));
  if c.published and (d is null or v_left < (d ->> 'min_items')::int) then
    update public.curated_collections set published = false, published_at = null, updated_at = now() where id = p_collection;
    perform private.admin_log('collection.unpublish', 'curated_collections', p_collection::text, v_role,
      jsonb_build_object('slug', c.slug, 'automatic', true, 'items_left', v_left,
        'reason', case when d is null then 'the collection rules are not loaded, so the minimum cannot be checked'
                       else 'fell below the minimum of ' || (d ->> 'min_items') || ' events' end));
    v_unpublished := true;
  end if;
  return jsonb_build_object('id', p_collection, 'items', v_left, 'unpublished', v_unpublished);
end $$;

-- Who may call what: the service key only, like part 1.
revoke all on function
  private.admin_collection_def(text), private.admin_collection_never_check(text, public.places),
  private.admin_venue_key(text), private.admin_venue_opted_out(uuid),
  private.admin_collection_problems(jsonb, uuid, uuid), private.admin_collection_manual_keys(jsonb),
  private.admin_collection_member_ids(jsonb), private.admin_collection_event_ids(jsonb),
  private.admin_collection_event_problems(uuid, uuid),
  private.admin_collection_define(uuid, jsonb), private.admin_collection_start(uuid, text),
  private.admin_collection_add(uuid, uuid, uuid, text[]), private.admin_collection_remove(uuid, uuid, uuid, text),
  private.admin_collection_add_event(uuid, uuid, uuid, text[]), private.admin_collection_remove_event(uuid, uuid, uuid, text),
  private.admin_collection_publish(uuid, uuid), private.admin_collection_unpublish(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function
  private.admin_collection_define(uuid, jsonb), private.admin_collection_start(uuid, text),
  private.admin_collection_add(uuid, uuid, uuid, text[]), private.admin_collection_remove(uuid, uuid, uuid, text),
  private.admin_collection_add_event(uuid, uuid, uuid, text[]), private.admin_collection_remove_event(uuid, uuid, uuid, text),
  private.admin_collection_publish(uuid, uuid), private.admin_collection_unpublish(uuid, uuid, text)
  to service_role;
