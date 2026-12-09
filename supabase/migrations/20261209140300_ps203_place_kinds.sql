-- ps203: a Plansy kind for every place (plan/19 row 2.3; plan/17 T21 and F2).
--
-- One going-out list on top of the 10 categories: restaurant, bar, club, lounge, cafe, rooftop,
-- live_music, event_venue, everyday. The sorting job (services/ingest, `python -m
-- tonightly_ingest.categorise`) maps the source's own category first, asks a small model about the
-- unclear ones, and sends the doubtful ones to the admin review queue (console page "Categories").
--
-- How a kind changes what the app shows (the reading used for T21, see the ps203 hand-over):
--   * `places.category` stays what screens and filters read; it is not renamed or replaced.
--   * everyday -> category 'other' (the app hides 'other').
--   * a going-out kind on a place in 'other' -> the matching one of the 10 (bar -> drinks, ...).
--   * museums, parks, spas, hotels, getaways: going out, but T21's list has no word for them. They
--     get no kind, keep their category, and are marked 'outside' so they are not asked again.
--   Category changes are written as OUR value (source `staff`, licence `ours`) in
--   place_field_values and put in the row by private.recompute_place_fields, so a source reload
--   does not undo them and a venue's own answer still wins.
--
-- A place with no row here is pending: new places from any loader or the app are picked up by the
-- next run without changing a loader. A person's decision is never overwritten by the job.
--
-- Idempotent (create or replace / if not exists), like the other admin migrations.

-- 1. The table ------------------------------------------------------------------------------------

create table if not exists public.place_kinds (
  place_id          uuid primary key references public.places (id) on delete cascade,
  -- sorted: has a kind; outside: going out, no kind in the list; review: waits for a person.
  state             text not null check (state in ('sorted', 'outside', 'review')),
  kind              text check (kind in ('restaurant', 'bar', 'club', 'lounge', 'cafe', 'rooftop',
                                         'live_music', 'event_venue', 'everyday')),
  method            text not null check (method in ('mapped', 'model', 'person')),
  confidence        real check (confidence between 0 and 1),
  -- For review rows: what the mapping or the model thought, if anything.
  suggested         text check (suggested in ('restaurant', 'bar', 'club', 'lounge', 'cafe', 'rooftop',
                                              'live_music', 'event_venue', 'everyday', 'outside')),
  why               text check (length(why) <= 300),
  -- The source category words the decision used (no personal data: categories and tags only).
  source_words      text[] not null default '{}',
  -- places.subcategory when decided: if a source changes it, the job sorts the place again.
  seen_subcategory  text,
  -- True while a category value of ours, written by this table's functions, is in place_field_values.
  category_written  boolean not null default false,
  decided_by        uuid references public.users (id) on delete set null,
  decided_at        timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check ((state = 'sorted') = (kind is not null)),
  check (method <> 'person' or state <> 'review')
);
create index if not exists place_kinds_review_idx on public.place_kinds (decided_at) where state = 'review';
create index if not exists place_kinds_kind_idx on public.place_kinds (kind);

-- A person's decision is never overwritten by the job: an update that would replace a person's row
-- with a mapped or model one is dropped (the job's own function checks this too).
create or replace function private.place_kinds_keep_person() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.method = 'person' and new.method <> 'person' then
    return null;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists place_kinds_keep_person on public.place_kinds;
create trigger place_kinds_keep_person before update on public.place_kinds
  for each row execute function private.place_kinds_keep_person();

-- Staff read; nobody else (no screen needs the kind yet). Only the functions below write.
alter table public.place_kinds enable row level security;
drop policy if exists place_kinds_staff_read on public.place_kinds;
create policy place_kinds_staff_read on public.place_kinds for select to authenticated
  using (private.is_staff());
revoke all on public.place_kinds from anon, authenticated;
grant select on public.place_kinds to authenticated;

-- 2. Helpers --------------------------------------------------------------------------------------

create or replace function private.place_kind_list() returns text[]
language sql immutable set search_path = '' as $$
  select array['restaurant', 'bar', 'club', 'lounge', 'cafe', 'rooftop', 'live_music', 'event_venue', 'everyday']
$$;

-- The category a kind needs, given the category the place has now; null when it keeps its own.
create or replace function private.place_kind_target_category(p_kind text, p_category text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_kind = 'everyday' then case when p_category = 'other' then null else 'other' end
    when p_category <> 'other' then null
    else case p_kind
      when 'restaurant' then 'food' when 'cafe' then 'food'
      when 'bar' then 'drinks' when 'rooftop' then 'drinks'
      when 'club' then 'nightlife' when 'lounge' then 'nightlife' when 'live_music' then 'nightlife'
      when 'event_venue' then 'events'
    end
  end
$$;

-- The core: record one decision and move the category if the kind needs it.
-- Returns the state written, or 'kept' when a person's decision is already there (and p_method is
-- not 'person'), or 'missing' when the place is gone or removed.
create or replace function private.place_kind_apply(
  p_place uuid, p_verdict text, p_method text, p_confidence real, p_why text,
  p_words text[] default '{}', p_suggested text default null, p_actor uuid default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  staff_src uuid := (select id from public.sources where key = 'staff');
  pl record;
  k public.place_kinds;
  v_state text;
  v_kind text;
  v_suggested text := p_suggested;
  v_why text := left(p_why, 300);
  target text;
  written boolean;
begin
  if p_method not in ('mapped', 'model', 'person') then
    raise exception 'unknown method %', p_method using errcode = '22023';
  end if;
  if p_verdict is null or (p_verdict <> all (private.place_kind_list()) and p_verdict not in ('outside', 'review')) then
    raise exception 'unknown kind %', p_verdict using errcode = '22023';
  end if;
  if p_suggested is not null and p_suggested <> all (private.place_kind_list()) and p_suggested <> 'outside' then
    v_suggested := null;
  end if;
  if staff_src is null then
    raise exception 'the staff source is missing' using errcode = 'P0002';
  end if;

  select id, category, subcategory, listing_status into pl from public.places where id = p_place for update;
  if not found or pl.listing_status = 'removed' then
    return 'missing';
  end if;
  select * into k from public.place_kinds where place_id = p_place for update;
  if found and k.method = 'person' and p_method <> 'person' then
    return 'kept';
  end if;
  written := coalesce(k.category_written, false);

  -- A new decision starts from the source's category: take back the category value this table's
  -- functions wrote before. The job removes only the job's (stored below 1; a person's, here or on
  -- the Places screen, is stored at 1). A person's decision takes back the earlier kind ruling too.
  -- A category set on the Places screen with no kind ruling is never removed here.
  if written then
    delete from public.place_field_values
     where place_id = p_place and source_id = staff_src and field = 'category'
       and (p_method = 'person' or coalesce(confidence, 0) < 1);
    if found then
      perform private.recompute_place_fields(p_place, '{}', false);
      select category into pl.category from public.places where id = p_place;
    end if;
  end if;
  written := false;

  if p_verdict = 'review' then
    v_state := 'review';
  elsif p_verdict = 'outside' then
    if pl.category = 'other' then
      -- Going out, but nothing says which of the 10 it is: a person picks.
      v_state := 'review';
      v_suggested := 'outside';
      v_why := left(coalesce(v_why || '; ', '') || 'sits in other', 300);
    else
      v_state := 'outside';
    end if;
  else
    target := private.place_kind_target_category(p_verdict, pl.category);
    if target is not null and p_method <> 'person' and exists (
         select 1 from public.place_field_values
          where place_id = p_place and source_id = staff_src and field = 'category') then
      -- A person set this category on the Places screen: the job does not change it.
      v_state := 'review';
      v_suggested := p_verdict;
      v_why := left(coalesce(v_why || '; ', '') || 'a person set the category', 300);
    else
      v_state := 'sorted';
      v_kind := p_verdict;
      if target is not null then
        insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence, is_current)
        values (p_place, 'category', to_jsonb(target), staff_src, 'ours',
                case when p_method = 'person' then 1 else least(greatest(coalesce(p_confidence, 0.5), 0), 0.99) end, false);
        perform private.recompute_place_fields(p_place, '{}', false);
        written := true;
      end if;
    end if;
  end if;

  insert into public.place_kinds as t (place_id, state, kind, method, confidence, suggested, why, source_words,
                                       seen_subcategory, category_written, decided_by, decided_at)
  values (p_place, v_state, v_kind, p_method, p_confidence,
          case when v_state = 'review' then v_suggested end, v_why, coalesce(p_words, '{}'),
          pl.subcategory, written, case when p_method = 'person' then p_actor end, now())
  on conflict (place_id) do update set
    state = excluded.state, kind = excluded.kind, method = excluded.method, confidence = excluded.confidence,
    suggested = excluded.suggested, why = excluded.why, source_words = excluded.source_words,
    seen_subcategory = excluded.seen_subcategory, category_written = excluded.category_written,
    decided_by = excluded.decided_by, decided_at = excluded.decided_at;
  return v_state;
end $$;

-- 3. The sorting job's reads and writes (service key or database owner only) -----------------------

-- Places to sort: no row yet, or sorted by the job before a source changed its subcategory. Only
-- category words come out (Overture taxonomy, a few OSM tags, Foursquare labels): never a phone,
-- address, Take or anything about a person.
create or replace function private.place_kind_pending(
  p_min_lng double precision default null, p_min_lat double precision default null,
  p_max_lng double precision default null, p_max_lat double precision default null,
  p_limit integer default 5000
) returns table (place_id uuid, name text, category text, subcategory text, area text,
                 overture_nodes text[], osm_tags jsonb, foursquare text[])
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.category, p.subcategory, coalesce(a.name, c.name),
         (select array_agg(n order by o) from public.place_sources ps,
                 jsonb_array_elements_text(case jsonb_typeof(ps.raw_facts -> 'taxonomy' -> 'hierarchy')
                                             when 'array' then ps.raw_facts -> 'taxonomy' -> 'hierarchy'
                                             else '[]'::jsonb end) with ordinality as h(n, o)
           where ps.place_id = p.id and ps.source = 'overture'),
         (select jsonb_object_agg(t.key, t.value) from public.place_sources ps,
                 jsonb_each_text(case jsonb_typeof(ps.raw_facts -> 'tags') when 'object' then ps.raw_facts -> 'tags'
                                      else '{}'::jsonb end) t
           where ps.place_id = p.id and ps.source = 'osm'
             and t.key in ('amenity', 'leisure', 'tourism', 'shop', 'office', 'craft', 'healthcare', 'rooftop')),
         (select array_agg(coalesce(e ->> 'name', e ->> 'label', e #>> '{}')) from public.place_sources ps,
                 jsonb_array_elements(case jsonb_typeof(coalesce(ps.raw_facts -> 'category_labels', ps.raw_facts -> 'categories', ps.raw_facts -> 'fsq_category_labels'))
                                        when 'array' then coalesce(ps.raw_facts -> 'category_labels', ps.raw_facts -> 'categories', ps.raw_facts -> 'fsq_category_labels')
                                        else '[]'::jsonb end) e
           where ps.place_id = p.id and ps.source in ('foursquare', 'fsq', 'fsq_os'))
    from public.places p
    left join public.place_kinds k on k.place_id = p.id
    left join public.areas a on a.id = p.area_id
    left join public.cities c on c.id = p.city_id
   where p.listing_status <> 'removed'
     and private.admin_takedown_hold('places', p.id) is null
     and (k.place_id is null
          or (k.method <> 'person' and k.seen_subcategory is distinct from p.subcategory))
     and (p_min_lng is null or p.location operator(extensions.&&)
          extensions.st_makeenvelope(p_min_lng, p_min_lat, p_max_lng, p_max_lat, 4326)::extensions.geography)
   order by p.first_seen nulls last, p.id
   limit greatest(coalesce(p_limit, 5000), 0)
$$;

-- One decision from the job ('mapped' or 'model'). Never touches a person's decision.
create or replace function private.place_kind_record(
  p_place uuid, p_verdict text, p_method text, p_confidence real, p_why text,
  p_words text[] default '{}', p_suggested text default null
) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if p_method not in ('mapped', 'model') then
    raise exception 'the job records mapped or model decisions only' using errcode = '22023';
  end if;
  return private.place_kind_apply(p_place, p_verdict, p_method, p_confidence, p_why, p_words, p_suggested, null);
end $$;

-- 4. The review queue (console page "Categories") -------------------------------------------------

create or replace view public.admin_place_kind_queue with (security_barrier = true) as
  select k.place_id, p.name, p.category, p.subcategory, coalesce(a.name, c.name) as area_name,
         k.suggested, k.confidence, k.method, k.why, k.source_words, k.decided_at as queued_at
    from public.place_kinds k
    join public.places p on p.id = k.place_id
    left join public.areas a on a.id = p.area_id
    left join public.cities c on c.id = p.city_id
   where k.state = 'review' and p.listing_status <> 'removed'
     and private.is_staff(array['curator', 'ops', 'founder']);

-- How far sorting has got, for the page's tiles.
create or replace view public.admin_place_kind_counts with (security_barrier = true) as
  select coalesce(k.state, 'pending') as state, k.kind, k.method, count(*)::bigint as places
    from public.places p
    left join public.place_kinds k on k.place_id = p.id
   where p.listing_status <> 'removed'
     and private.is_staff(array['curator', 'ops', 'founder'])
   group by 1, 2, 3;

grant select on public.admin_place_kind_queue, public.admin_place_kind_counts to authenticated;

-- 5. The staff action: accept the suggestion or pick another --------------------------------------

-- p_kind: one of the nine kinds, or 'outside' (going out, but none of the nine: museum, park, spa).
create or replace function private.admin_place_kind_set(p_actor uuid, p_place uuid, p_kind text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  pl record;
  before public.place_kinds;
  v_state text;
  after_category text;
begin
  if p_kind is null or (p_kind <> all (private.place_kind_list()) and p_kind <> 'outside') then
    raise exception 'pick one of the nine kinds, or outside the list' using errcode = '22023';
  end if;
  if p_reason is not null and length(p_reason) > 500 then
    raise exception 'the reason is too long (500 characters at most)' using errcode = '22023';
  end if;
  select id, category, listing_status into pl from public.places where id = p_place for update;
  if not found then
    raise exception 'place not found' using errcode = 'P0002';
  end if;
  if pl.listing_status = 'removed' then
    raise exception 'this place is removed' using errcode = '55000';
  end if;
  select * into before from public.place_kinds where place_id = p_place;
  if p_kind = 'outside' and pl.category = 'other'
     and not coalesce(before.category_written, false) then
    raise exception 'this place is in other: set its category on the Places screen first' using errcode = '22023';
  end if;
  v_state := private.place_kind_apply(p_place, p_kind, 'person', 1, 'set by staff', coalesce(before.source_words, '{}'),
                                      null, p_actor);
  if v_state not in ('sorted', 'outside') then
    -- 'outside' on a place whose category only our earlier ruling set: nothing says which of the 10.
    raise exception 'this place is in other: set its category on the Places screen first' using errcode = '22023';
  end if;
  select category into after_category from public.places where id = p_place;
  perform private.admin_log('place_kind.set', 'places', p_place::text, v_role,
    jsonb_strip_nulls(jsonb_build_object(
      'kind', p_kind, 'state', v_state, 'reason', nullif(btrim(coalesce(p_reason, '')), ''),
      'before', case when before.place_id is not null then jsonb_build_object(
                  'state', before.state, 'kind', before.kind, 'suggested', before.suggested, 'method', before.method) end,
      'category_before', pl.category, 'category_after', after_category)));
  return jsonb_build_object('id', p_place, 'kind', case when p_kind = 'outside' then null else p_kind end,
                            'state', v_state, 'category', after_category);
end $$;

-- 6. Rights ---------------------------------------------------------------------------------------

revoke execute on function
  private.place_kinds_keep_person(), private.place_kind_list(), private.place_kind_target_category(text, text),
  private.place_kind_apply(uuid, text, text, real, text, text[], text, uuid),
  private.place_kind_pending(double precision, double precision, double precision, double precision, integer),
  private.place_kind_record(uuid, text, text, real, text, text[], text),
  private.admin_place_kind_set(uuid, uuid, text, text)
  from public, anon, authenticated, service_role;

-- The sorting job (service key) reads the pending list and records decisions; the API's admin
-- module (service key) runs the staff action.
grant execute on function
  private.place_kind_pending(double precision, double precision, double precision, double precision, integer),
  private.place_kind_record(uuid, text, text, real, text, text[], text),
  private.admin_place_kind_set(uuid, uuid, text, text)
  to service_role;
