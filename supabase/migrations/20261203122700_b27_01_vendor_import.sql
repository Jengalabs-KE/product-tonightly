-- B27 vendor import: the founder's bought place and review data goes in cleanly and comes out in
-- one step (plan/04 B27, docs/product/08 option B, DECISIONS 25).
--
-- B08 already holds the vendor's rows (place_field_values, place_ratings_external,
-- place_review_excerpts, place_sources, place_external_ids, candidates), the source kill switch
-- (sources.paused refuses reads and writes) and purge_source(). This file adds only what the
-- importer itself needs:
--   1. the vendor source row, so the kill switch exists before the first file arrives;
--   2. a run log (counts and file hashes only, never vendor content);
--   3. rating holds: monthly refresh values that jumped, kept back until a person looks;
--   4. a purge hook, so a purge also clears holds and closes the vendor's open queue rows;
--   5. the one read the API needs for the place page's Google tile, with every switch applied;
--   6. the review-text plan from DECISIONS 25 and the jump thresholds, in app_config.

-- 1. The vendor source ---------------------------------------------------------------------------
-- One row per vendor, so each can be stopped and purged alone. The importer creates rows for other
-- plug-ins the same way. Whether vendor data is used at all is the `vendor_sources` switch (part 6):
-- off by default (plan/10, 30 Nov 2026).
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule)
values ('vendor.apify', 'vendor', 'Apify Google Maps export (bought data, founder''s risk)',
        'https://apify.com/compass/crawler-google-places', 'vendor', 4, 0.75, 'monthly ratings refresh')
on conflict (key) do nothing;

-- 2. Run log -------------------------------------------------------------------------------------
create table public.vendor_import_runs (
  id            uuid primary key default gen_random_uuid(),
  source_id     uuid not null references public.sources (id) on delete restrict,
  mode          text not null check (mode in ('import', 'refresh', 'reviews', 'decisions', 'purge', 'source_switch',
                                    'text_switch', 'drill', 'takedown')),
  format        text,
  file_name     text,
  file_sha256   text check (file_sha256 ~ '^[0-9a-f]{64}$'),
  dry_run       boolean not null default false,
  state         text not null default 'running' check (state in ('running', 'done', 'failed', 'stopped')),
  counts        jsonb not null default '{}'::jsonb,
  errors        jsonb not null default '[]'::jsonb,       -- record numbers and reasons only
  purge_run_id  uuid references public.purge_runs (id) on delete set null,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index vendor_import_runs_source_idx on public.vendor_import_runs (source_id, started_at desc);
comment on table public.vendor_import_runs is
  'B27: one row per vendor import, refresh, purge or switch. Counts and file hashes only; no vendor content.';

-- 3. Rating holds --------------------------------------------------------------------------------
-- docs/product/08: monthly refresh of ratings and counts, "big jumps flagged (possible fraud or
-- change of owner)". A jumped value is not served until a person accepts it; the old one stays.
create table public.vendor_rating_holds (
  id          uuid primary key default gen_random_uuid(),
  place_id    uuid not null references public.places (id) on delete cascade,
  source_id   uuid not null references public.sources (id) on delete restrict,
  run_id      uuid references public.vendor_import_runs (id) on delete set null,
  old_rating  numeric(3, 2),
  old_count   integer,
  new_rating  numeric(3, 2) check (new_rating between 0 and 5),
  new_count   integer check (new_count >= 0),
  new_spread  jsonb,
  new_as_of   date not null,
  reasons     text[] not null check (cardinality(reasons) > 0
                and reasons <@ array['rating_jump', 'count_jump', 'count_drop']::text[]),
  -- superseded: a later refresh wrote a newer value, so this held one must never be applied.
  state       text not null default 'open' check (state in ('open', 'accepted', 'rejected', 'superseded')),
  decided_by  uuid,
  decided_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((state = 'open') = (decided_at is null))
);
create unique index vendor_rating_holds_one_open on public.vendor_rating_holds (place_id, source_id) where state = 'open';
create index vendor_rating_holds_source_idx on public.vendor_rating_holds (source_id);
-- A stopped source writes nothing here either (B08 part 17).
create trigger vendor_rating_holds_source_switch before insert or update of source_id on public.vendor_rating_holds
  for each row execute function private.source_accepts_writes();

-- 3b. Vendor data off means off ---------------------------------------------------------------------
-- The global `vendor_sources` switch (B21's admin console, or `vendor-import source off|on`) is the
-- master: off pauses every vendor source, which stops their values being served at once (B08) and
-- refuses new rows (55000). City or country switches can only turn vendor data off locally (the
-- importer and the API read honour them). On unpauses only the sources the switch paused: a purged
-- source stays paused until someone switches that source on by name.
create table public.vendor_flag_paused (
  source_id   uuid primary key references public.sources (id) on delete cascade,
  paused_at   timestamptz not null default now()
);

-- One rule decides whether a place may be live while vendor data is off somewhere: a running
-- source that is allowed in the place's market must give it a name. Otherwise a place known only
-- (by name) from a paused vendor, or from a vendor switched off in that city or country, or a row a
-- purge emptied, would be served with the vendor's name and location. The rule is used when the
-- switch goes off (hide), when it comes back on (show again), and by a guard on places, so no other
-- door (a rejected takedown, the listing switch, a merge undo) can put such a place live.

-- Vendor data switched off for one city or country (B21's console writes these rows). A city's
-- own row wins over its country's; the global row is the master switch and works by pausing.
create or replace function private.b27_market_vendor_off(p_city uuid, p_country text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select c.value = 'false'::jsonb from public.app_config c
    left join public.cities ci on ci.id = p_city
    where c.key = 'vendor_sources'
      and (c.scope = 'city:' || ci.slug or c.scope = 'country:' || coalesce(ci.country, p_country))
    order by case when c.scope like 'city:%' then 0 else 1 end limit 1), false)
$$;

-- Rows a purge emptied ("Listing removed"): never shown again unless a running source names them.
create table public.vendor_scrubbed_places (
  place_id    uuid primary key references public.places (id) on delete cascade,
  source_id   uuid references public.sources (id) on delete set null,
  scrubbed_at timestamptz not null default now()
);

create or replace function private.b27_needs_hiding(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                  where v.place_id = p and s.licence_class = 'vendor')
          or exists (select 1 from public.vendor_scrubbed_places x where x.place_id = p))
     and not exists (
       select 1 from public.place_field_values v
       join public.sources s on s.id = v.source_id
       join public.places pl on pl.id = v.place_id
       where v.place_id = p and v.field = 'name' and not s.paused and not s.opted_out
         and (s.licence_class <> 'vendor' or not private.b27_market_vendor_off(pl.city_id, pl.country)))
$$;

-- Places kept hidden by a vendor switch (or by the guard below), so switching anything back on
-- can show them again. `source_id` or `scope` says which switch hid them, for the record only:
-- every "on" tries every row, because switches overlap (global off, then a city off, then global
-- on must not lose the place).
create table public.vendor_switched_off_places (
  place_id    uuid primary key references public.places (id) on delete cascade,
  source_id   uuid references public.sources (id) on delete set null,
  scope       text,
  hidden_at   timestamptz not null default now()
);
create index vendor_switched_off_places_source_idx on public.vendor_switched_off_places (source_id);

-- Shows again every place a switch hid that the rule now allows, unless a takedown holds it or
-- staff merged it away. Rows stay for places still kept hidden (or held by a takedown); rows for
-- places no longer hidden, removed or merged away go.
create or replace function private.b27_show_again() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  with back as (
    update public.places p set listing_status = 'live'
      from public.vendor_switched_off_places h
     where h.place_id = p.id and p.listing_status = 'hidden'
       and private.admin_takedown_hold('places', p.id) is null
       and not exists (select 1 from public.merges m where m.merged_id = p.id and m.undone_at is null)
       and not private.b27_needs_hiding(p.id)
    returning p.id)
  select count(*) into n from back;
  delete from public.vendor_switched_off_places h
   using public.places p
   where p.id = h.place_id
     and (p.listing_status <> 'hidden'
          or exists (select 1 from public.merges m where m.merged_id = p.id and m.undone_at is null));
  return n;
end $$;

create or replace function private.b27_source_switched() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.type <> 'vendor' then
    return null;
  end if;
  if (new.paused or new.opted_out) and not (old.paused or old.opted_out) then
    with hid as (
      update public.places p set listing_status = 'hidden'
       where p.id in (select v.place_id from public.place_field_values v where v.source_id = new.id)
         and p.listing_status = 'live' and private.b27_needs_hiding(p.id)
      returning p.id)
    insert into public.vendor_switched_off_places (place_id, source_id) select id, new.id from hid
    on conflict (place_id) do nothing;
  elsif not (new.paused or new.opted_out) and (old.paused or old.opted_out) then
    perform private.b27_show_again();
  end if;
  return null;
end $$;
create trigger sources_b27_vendor_switched after update of paused, opted_out on public.sources
  for each row when (old.paused is distinct from new.paused or old.opted_out is distinct from new.opted_out)
  execute function private.b27_source_switched();

-- The guard: nothing puts such a place live. The listing stays as it was and is noted, so the
-- vendor switch coming back on can show it.
create or replace function private.b27_keep_vendor_off() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  paused_vendor uuid;
begin
  if private.b27_needs_hiding(new.id) then
    new.listing_status := old.listing_status;
    select s.id into paused_vendor from public.place_field_values v join public.sources s on s.id = v.source_id
     where v.place_id = new.id and v.field = 'name' and s.licence_class = 'vendor' and (s.paused or s.opted_out) limit 1;
    insert into public.vendor_switched_off_places (place_id, source_id, scope)
    values (new.id, paused_vendor, case when paused_vendor is null then 'guard' end)
    on conflict (place_id) do nothing;
  end if;
  return new;
end $$;
create trigger places_b27_keep_vendor_off before update of listing_status on public.places
  for each row when (new.listing_status = 'live' and old.listing_status <> 'live')
  execute function private.b27_keep_vendor_off();

-- The same rule for places created live (B21's publish of a vendor candidate inserts the row first
-- and its vendor values after): checked at commit, when the values are there.
create or replace function private.b27_check_new_place() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.places p where p.id = new.id and p.listing_status = 'live')
     and private.b27_needs_hiding(new.id) then
    update public.places set listing_status = 'hidden' where id = new.id;
    insert into public.vendor_switched_off_places (place_id, scope) values (new.id, 'new place')
    on conflict (place_id) do nothing;
  end if;
  return null;
end $$;
create constraint trigger places_b27_check_new after insert on public.places
  deferrable initially deferred for each row when (new.listing_status = 'live')
  execute function private.b27_check_new_place();

create or replace function private.b27_vendor_flag_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.scope <> 'global' then
    -- A city or country: hide the places the rule now forbids there, or show them again.
    if new.value = 'false'::jsonb then
      with hid as (
        update public.places p set listing_status = 'hidden'
          from public.cities ci
         where p.listing_status = 'live'
           and (new.scope = 'city:' || ci.slug and p.city_id = ci.id
                or new.scope = 'country:' || ci.country and (p.city_id = ci.id or p.country = ci.country))
           and exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                       where v.place_id = p.id and s.licence_class = 'vendor')
           and private.b27_needs_hiding(p.id)
        returning p.id)
      insert into public.vendor_switched_off_places (place_id, scope) select distinct id, new.scope from hid
      on conflict (place_id) do nothing;
    else
      perform private.b27_show_again();
    end if;
    return null;
  end if;
  if new.value = 'false'::jsonb then
    with p as (update public.sources set paused = true where type = 'vendor' and not paused returning id)
    insert into public.vendor_flag_paused (source_id) select id from p on conflict (source_id) do nothing;
  elsif new.value = 'true'::jsonb then
    update public.sources s set paused = false
      from public.vendor_flag_paused f where f.source_id = s.id and s.paused;
    delete from public.vendor_flag_paused;
  end if;
  return null;
end $$;
-- The read policies below run as the reader, who sees only public settings: a vendor switch row is
-- always public (B21's console writes it so; a row written another way must not leak).
create or replace function private.b27_vendor_flag_public() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.is_public := true;
  return new;
end $$;
create trigger app_config_b27_vendor_flag_public before insert or update on public.app_config
  for each row when (new.key = 'vendor_sources') execute function private.b27_vendor_flag_public();

create trigger app_config_b27_vendor_flag after insert or update of value on public.app_config
  for each row when (new.key = 'vendor_sources')
  execute function private.b27_vendor_flag_changed();
-- A city or country row removed: as if switched back on there.
create or replace function private.b27_vendor_flag_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.scope <> 'global' then
    perform private.b27_show_again();
  end if;
  return null;
end $$;
create trigger app_config_b27_vendor_flag_removed after delete on public.app_config
  for each row when (old.key = 'vendor_sources')
  execute function private.b27_vendor_flag_removed();

-- Signed-out and signed-in readers: no vendor rating or excerpt where vendor data is off for the
-- place's city or country (the global switch works by pausing, which B08's policies already obey).
-- Restrictive, so it narrows B08's policies without replacing them. Only helpers the app roles may
-- already call are used (supabase/tests/001_coverage_test.sql pins that list).
create policy place_ratings_external_b27_market on public.place_ratings_external as restrictive
  for select to anon, authenticated
  using (not exists (
    select 1 from public.places pl
    left join public.cities ci on ci.id = pl.city_id
    join lateral (select c.value from public.app_config c
                  where c.key = 'vendor_sources'
                    and (c.scope = 'city:' || ci.slug or c.scope = 'country:' || coalesce(ci.country, pl.country))
                  order by case when c.scope like 'city:%' then 0 else 1 end limit 1) f on true
    where pl.id = place_id and f.value = 'false'::jsonb));
create policy place_review_excerpts_b27_market on public.place_review_excerpts as restrictive
  for select to anon, authenticated
  using (not exists (
    select 1 from public.places pl
    left join public.cities ci on ci.id = pl.city_id
    join lateral (select c.value from public.app_config c
                  where c.key = 'vendor_sources'
                    and (c.scope = 'city:' || ci.slug or c.scope = 'country:' || coalesce(ci.country, pl.country))
                  order by case when c.scope like 'city:%' then 0 else 1 end limit 1) f on true
    where pl.id = place_id and f.value = 'false'::jsonb));

do $$
declare t text;
begin
  foreach t in array array['vendor_import_runs', 'vendor_rating_holds'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()',
                   t || '_touch', t);
  end loop;
end $$;

-- 4. Purge hooks ---------------------------------------------------------------------------------
-- purge_source() writes its purge_runs row after pausing the source and before deleting anything.
-- At the start: holds carry the vendor's numbers, so they go; the vendor's candidates are about to
-- be deleted, so their open queue rows are closed (they would otherwise wait with nothing behind
-- them); a purged source must not come back by the global switch, so it leaves the switch's lists;
-- and the places only this vendor knew are noted.
-- At the end: those places are hidden by the purge but would still hold the vendor's name, location
-- and details in their own row. Their content is replaced (the row stays, so links and Plans that
-- point at it do not break) and their old versions are deleted.
create or replace function private.b27_on_purge_started() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  src public.sources;
begin
  delete from public.vendor_rating_holds where source_id = new.source_id;
  update public.verification_queue q
     set state = 'decided', decision = 'reject', decided_at = now(),
         edit_diff = coalesce(q.edit_diff, '{}'::jsonb) || jsonb_build_object('closed_by', 'source purge')
   where q.state <> 'decided'
     and q.candidate_id in (select c.id from public.candidates c where c.source_id = new.source_id);
  select * into src from public.sources where id = new.source_id;
  if src.licence_class = 'vendor' then
    delete from public.vendor_flag_paused where source_id = src.id;
    delete from public.vendor_switched_off_places where source_id = src.id;
    create temp table if not exists b27_purge_touched (
      place_id uuid primary key, source_id uuid not null, had_name boolean not null, had_location boolean not null
    ) on commit drop;
    -- Every place the vendor named or placed, and every removed listing still linked to it (B21's
    -- removal deletes the vendor's field values but keeps the row's name and the outside IDs).
    insert into pg_temp.b27_purge_touched (place_id, source_id, had_name, had_location)
    select x.place_id, src.id, bool_or(x.had_name), bool_or(x.had_location) from (
      select v.place_id, v.field = 'name' as had_name, v.field = 'location' as had_location
        from public.place_field_values v where v.source_id = src.id and v.field in ('name', 'location')
      union all
      select p.id, true, true from public.places p
       where p.listing_status = 'removed'
         and (p.source_ids ? src.key or exists (select 1 from public.place_external_ids e
                                                where e.place_id = p.id and e.system = src.key))) x
    group by x.place_id
    on conflict (place_id) do nothing;
  end if;
  return null;
end $$;
create trigger b27_purge_started after insert on public.purge_runs
  for each row execute function private.b27_on_purge_started();

-- Any place the vendor named or placed whose name (or location) now has no value from any source
-- keeps the vendor's in its own row: replaced, whether the row is hidden, removed or (should a
-- writer have missed it) live, which is then hidden. Old versions of those rows go too.
create or replace function private.b27_on_purge_finished() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  was text := current_setting('tonightly.recompute', true);
  was_admin text := current_setting('tonightly.admin_listing', true);
begin
  if new.finished_at is null or old.finished_at is not null or to_regclass('pg_temp.b27_purge_touched') is null then
    return null;
  end if;
  perform set_config('tonightly.recompute', 'on', true);    -- no field capture: nothing here is a source's value
  perform set_config('tonightly.admin_listing', 'on', true); -- B21's removed-row guard: this is the purge itself
  -- A column is the vendor's if no remaining source gives that value (a paused other source's
  -- value does not count: B08 would not show it either; it returns when that source is on).
  with no_name as (
    select t.place_id from pg_temp.b27_purge_touched t join public.places p on p.id = t.place_id
    where t.source_id = new.source_id and t.had_name and p.name <> 'Listing removed'
      and not exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                      where v.place_id = t.place_id and v.field = 'name' and v.value = to_jsonb(p.name)
                        and not s.paused and not s.opted_out)),
  scrubbed as (
    update public.places p
       set name = 'Listing removed', subcategory = null, address = null, locality = null, phone = null, whatsapp = null,
           website = null, instagram = null, hours = null, description = null, price_band = null,
           price_per_head_minor = null, opens_on = null, status = 'unverified',
           listing_status = case when p.listing_status = 'live' then 'hidden' else p.listing_status end
      from no_name n where n.place_id = p.id
    returning p.id)
  insert into public.vendor_scrubbed_places (place_id, source_id) select id, new.source_id from scrubbed
  on conflict (place_id) do nothing;
  update public.places p
     set location = coalesce((select extensions.st_centroid(c.bbox::extensions.geometry)::extensions.geography
                              from public.cities c where c.id = p.city_id and c.bbox is not null),
                             extensions.st_setsrid(extensions.st_makepoint(0, 0), 4326)::extensions.geography),
         listing_status = case when p.listing_status = 'live' then 'hidden' else p.listing_status end
    from pg_temp.b27_purge_touched t
   where t.place_id = p.id and t.source_id = new.source_id and t.had_location
     and not exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                     where v.place_id = p.id and v.field = 'location' and v.value = to_jsonb(p.location)
                       and not s.paused and not s.opted_out);
  -- B08's purge already dropped these places' old versions; the scrub above wrote new ones holding
  -- the vendor's values as "before". They go too.
  delete from public.places_history h using pg_temp.b27_purge_touched t
   where h.row_id = t.place_id and t.source_id = new.source_id;
  delete from pg_temp.b27_purge_touched where source_id = new.source_id;
  perform set_config('tonightly.admin_listing', coalesce(was_admin, ''), true);
  perform set_config('tonightly.recompute', coalesce(was, 'off'), true);
  return null;
end $$;
-- Named to run before B25's b25_purge_finished, which then refreshes search for the scrubbed rows.
create trigger a_b27_purge_finished after update of finished_at on public.purge_runs
  for each row execute function private.b27_on_purge_finished();

-- 4b. Takedown of one review excerpt ---------------------------------------------------------------
-- docs/product/08: a notice from a reviewer (or Google) about one review is answered within 24 hours.
-- Deleting the excerpt is not enough: the next vendor file carries the same review and would put it
-- back. A block keeps only a hash of the excerpt's text (never the text) for that place, and any
-- writer's copy of it is dropped at the door. Blocks hold no vendor content and outlive a purge, so
-- data bought again later cannot bring the review back either.
create table public.vendor_excerpt_blocks (
  place_id            uuid not null references public.places (id) on delete cascade,
  body_sha256         text not null check (body_sha256 ~ '^[0-9a-f]{64}$'),
  takedown_request_id uuid references public.takedown_requests (id) on delete set null,
  created_at          timestamptz not null default now(),
  primary key (place_id, body_sha256)
);
comment on table public.vendor_excerpt_blocks is
  'B27: review excerpts taken down (hash of the text only); never stored or shown again for that place.';

create or replace function private.b27_excerpt_hash(p_body text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(lower(regexp_replace(btrim(p_body), '\s+', ' ', 'g')), 'UTF8')), 'hex')
$$;

create or replace function private.b27_excerpt_blocked() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.vendor_excerpt_blocks b
             where b.place_id = new.place_id and b.body_sha256 = private.b27_excerpt_hash(new.body)) then
    return null;   -- dropped quietly: a bulk load goes on with the other rows
  end if;
  return new;
end $$;
create trigger place_review_excerpts_b27_blocked before insert or update of body, place_id
  on public.place_review_excerpts for each row execute function private.b27_excerpt_blocked();

-- Removes one excerpt (and any copy of the same text for that place, from any source) and blocks it.
create or replace function private.vendor_excerpt_takedown(p_excerpt uuid, p_request uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  e public.place_review_excerpts;
  h text;
  n integer;
begin
  select * into e from public.place_review_excerpts where id = p_excerpt;
  if e.id is null then
    raise exception 'no review excerpt %', p_excerpt using errcode = 'no_data_found';
  end if;
  h := private.b27_excerpt_hash(e.body);
  insert into public.vendor_excerpt_blocks (place_id, body_sha256, takedown_request_id)
  values (e.place_id, h, p_request) on conflict (place_id, body_sha256) do nothing;
  delete from public.place_review_excerpts x where x.place_id = e.place_id and private.b27_excerpt_hash(x.body) = h;
  get diagnostics n = row_count;
  return jsonb_build_object('excerpt', p_excerpt, 'place', e.place_id, 'source', e.source_id, 'removed', n,
                            'blocked', true, 'takedown', p_request);
end $$;

-- DECISIONS 25 at read time: from a dated "off" step (public launch), review text is off for that
-- market even if no job has run yet, unless someone switched it on by hand after that date.
create or replace function private.b27_plan_text_off(p_market char(2)) returns boolean
language sql stable security definer set search_path = '' as $$
  with step as (
    select (s ->> 'from')::date as d, (s ->> 'on')::boolean as is_on
    from public.app_config c cross join lateral jsonb_array_elements(c.value -> upper(p_market)) s
    where c.scope = 'global' and c.key = 'vendor_review_text.plan'
      and (s ->> 'from')::date <= (now() at time zone 'Africa/Nairobi')::date
    order by 1 desc limit 1)
  select coalesce((select not step.is_on
                          and coalesce((select f.updated_at < (step.d::timestamp at time zone 'Africa/Nairobi')
                                         from public.app_config f
                                        where f.scope = 'country:' || upper(p_market) and f.key = 'vendor_review_text'
                                          and f.value = 'true'::jsonb), true)
                   from step), false)
$$;

-- B08's review-text check, now with the dated plan too, so the row policy on excerpts, the importer
-- and B08's nightly deletion all follow DECISIONS 25 even if no job has run (same signature; B08's
-- body plus the plan).
create or replace function private.review_text_on(p uuid, market char(2)) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.flag_on('vendor_review_text', pl.city_id)
                   from public.places pl where pl.id = p), false)
     and private.flag_on_country('vendor_review_text', market)
     and not private.b27_plan_text_off(market)
$$;

-- 5. The place page's third-party rating ---------------------------------------------------------
-- What the API serves for the "Google" tile (docs/product/06 C8, design: Ratings by source) when it
-- reads with the service key, which skips row-level security (B08 STATUS note 2). Every switch is
-- applied here so the API cannot forget one:
--   * the place is live, the source is not paused or opted out, vendor sources are on for the city;
--   * excerpts only where the review-text switch is on for the place and the market;
--   * the label is the data plan's: "Google rating 4.4 (1,210), via third-party data, checked 12 Nov";
--   * excerpts are "A Google Maps reviewer", at most 5, newest first, with a link to Google Maps.
create or replace function private.place_vendor_ratings(p uuid, p_market char(2) default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.item order by x.as_of desc), '[]'::jsonb)
  from (
    select r.as_of, jsonb_build_object(
      'source', s.key,
      'label', 'Google',
      'via', 'third-party data',
      'rating', r.rating,
      'count', r.rating_count,
      'spread', r.spread,
      'checkedOn', r.as_of,
      'line', 'Google rating ' || to_char(r.rating, 'FM0.0')
              || coalesce(' (' || to_char(r.rating_count, 'FM999,999,999') || ')', '')
              || ', via third-party data, checked ' || to_char(r.as_of, 'FMDD Mon'),
      'moreUrl', (select 'https://www.google.com/maps/place/?q=place_id:' || e.external_id
                  from public.place_external_ids e where e.place_id = p and e.system = s.key
                  order by e.updated_at desc limit 1),
      'excerpts', case when private.review_text_on(p, coalesce(p_market, pl.country)::char(2)) then
        coalesce((select jsonb_agg(jsonb_build_object('author', 'A Google Maps reviewer', 'text', t.body,
                                                      'rating', t.rating, 'date', t.review_date)
                                   order by t.review_date desc nulls last, t.id)
                  from (select * from public.place_review_excerpts e
                        where e.place_id = p and e.source_id = s.id
                          and e.market = coalesce(p_market, pl.country)::char(2)
                        order by e.review_date desc nulls last, e.id limit 5) t), '[]'::jsonb)
        else '[]'::jsonb end
    ) as item
    from public.place_ratings_external r
    join public.sources s on s.id = r.source_id and s.licence_class = 'vendor' and not s.paused and not s.opted_out
    join public.places pl on pl.id = r.place_id and pl.listing_status = 'live'
    where r.place_id = p and r.rating is not null
      and private.flag_on('vendor_sources', pl.city_id)
      and not private.b27_market_vendor_off(pl.city_id, pl.country)
  ) x
$$;

-- 6. Settings ------------------------------------------------------------------------------------
-- plan/10 (30 Nov 2026): the vendor import stays built but off by default. The founder decides after
-- the coverage test on 10 Jan: either the vendor path or a Google Places key, never both (Google's
-- platform terms bar using Google Maps content obtained outside Google alongside a Maps key).
update public.app_config
   set value = 'false',
       note = 'Off by default (plan/10, 30 Nov 2026). The founder may switch it on after the 10 Jan coverage test, '
              'and only where no Google Places key is configured (vendor-import refuses both).'
 where scope = 'global' and key = 'vendor_sources';

-- Is vendor data switched on anywhere? Start-up checks call this: a service that holds a Google
-- Places key must refuse to start while it is true (plan/10 section 12).
create or replace function private.vendor_source_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_config where key = 'vendor_sources' and value = 'true'::jsonb)
     and exists (select 1 from public.sources where type = 'vendor' and not paused and not opted_out)
$$;

insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'vendor_review_text.plan',
   '{"KE": [{"from": "2027-03-01", "on": true, "why": "closed beta starts"},
            {"from": "2027-04-02", "on": false, "why": "public Nairobi launch"}]}'::jsonb, false,
   'DECISIONS 21 and 25 (30 Nov 2026): vendor review text on in the closed beta, off at public launch. '
   'Applied daily by `vendor-import text-switch --apply-plan`; a step only ever sets the flag on its date.'),
  ('global', 'vendor.refresh_jump',
   '{"rating_delta": 0.5, "min_count_for_rating": 20, "count_up_ratio": 0.5, "count_up_min": 50,
     "count_down_ratio": 0.1, "count_down_min": 10}'::jsonb, false,
   'Monthly vendor refresh: a change past these is held for a person (docs/product/08).')
on conflict (scope, key) do nothing;

-- The Kenya flag row itself stays as B08 seeded it (off): the plan above turns it on for the beta.

-- Rights -----------------------------------------------------------------------------------------
alter table public.vendor_import_runs  enable row level security;
alter table public.vendor_rating_holds enable row level security;
alter table public.vendor_flag_paused  enable row level security;
alter table public.vendor_switched_off_places enable row level security;
alter table public.vendor_scrubbed_places enable row level security;
alter table public.vendor_excerpt_blocks enable row level security;
create policy vendor_excerpt_blocks_staff_read on public.vendor_excerpt_blocks for select to authenticated
  using (private.is_staff(array['ops', 'curator', 'founder']));
create policy vendor_scrubbed_places_staff_read on public.vendor_scrubbed_places for select to authenticated
  using (private.is_staff(array['ops', 'curator', 'founder']));
create policy vendor_flag_paused_staff_read on public.vendor_flag_paused for select to authenticated
  using (private.is_staff(array['ops', 'curator', 'founder']));
create policy vendor_switched_off_places_staff_read on public.vendor_switched_off_places for select to authenticated
  using (private.is_staff(array['ops', 'curator', 'founder']));
create policy vendor_import_runs_staff_read on public.vendor_import_runs for select to authenticated
  using (private.is_staff(array['ops', 'curator', 'founder']));
create policy vendor_rating_holds_staff_read on public.vendor_rating_holds for select to authenticated
  using (private.is_staff(array['ops', 'curator', 'founder']));

-- Writes: the importer (service) only. Reads: staff, through the policies above.
revoke all on public.vendor_import_runs, public.vendor_rating_holds, public.vendor_flag_paused,
  public.vendor_switched_off_places, public.vendor_scrubbed_places, public.vendor_excerpt_blocks from anon, authenticated;
grant select on public.vendor_import_runs, public.vendor_rating_holds, public.vendor_flag_paused,
  public.vendor_switched_off_places, public.vendor_scrubbed_places, public.vendor_excerpt_blocks to authenticated;
grant all on public.vendor_import_runs, public.vendor_rating_holds, public.vendor_flag_paused,
  public.vendor_switched_off_places, public.vendor_scrubbed_places, public.vendor_excerpt_blocks to service_role;

revoke execute on function private.b27_on_purge_started(), private.b27_on_purge_finished(),
  private.b27_source_switched(), private.b27_vendor_flag_changed(), private.b27_vendor_flag_removed(),
  private.b27_plan_text_off(char), private.b27_market_vendor_off(uuid, text), private.b27_needs_hiding(uuid),
  private.b27_show_again(), private.b27_keep_vendor_off(), private.b27_check_new_place(),
  private.b27_vendor_flag_public(), private.b27_excerpt_hash(text), private.b27_excerpt_blocked(),
  private.vendor_excerpt_takedown(uuid, uuid),
  private.place_vendor_ratings(uuid, char), private.vendor_source_on() from public, anon, authenticated, service_role;
grant execute on function private.place_vendor_ratings(uuid, char), private.vendor_source_on(),
  private.vendor_excerpt_takedown(uuid, uuid) to service_role;
