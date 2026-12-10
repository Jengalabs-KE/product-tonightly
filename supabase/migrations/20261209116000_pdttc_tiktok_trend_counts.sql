-- pdttc: TikTok Creative Center trend counts (services/ingest/TIKTOK_TRENDS.md).
--
-- How many posts used a hashtag that clearly names one live Nairobi place or upcoming event, per day,
-- from TikTok Creative Center's public trend pages. Counts only: no creator, handle, video or photo.
-- This table is separate from ranking.buzz_observations on purpose: nothing here raises a public label.
-- Whether and how the one trending score reads it is ps208's decision.
--
-- What this adds:
--   * ranking.tiktok_trend_counts: one row per item, hashtag and day, with source, page URL, country
--     and fetch time on every row.
--   * ranking.tiktok_trend_optouts: places, events and hashtags taken down; never stored again.
--   * ranking.tiktok_trend_takedown(): deletes the rows and records the opt-out in one call.
--   * Triggers: the source switch (a paused or opted-out source cannot write, 55000), a guard that
--     silently drops a row for a taken-down, opted-out, removed or held item, and a purge trigger that
--     deletes a purged source's rows in the same transaction as private.purge_source.
--   * ranking.tiktok_venue_opted_out(): the admin console's venue opt-out test (id, outside id, name,
--     domain, url, handle; source_optouts and discovery_optouts), used by the job and the row guard.
--   * Delete triggers: a removed place or event, a takedown request that covers one, and a venue
--     opt-out each delete the rows already stored.
--   * Service role only. Row-level security on; no rights for public, anon or authenticated.
--
-- The job creates its own source row ('tiktok_creative_center', paused) on first use; this migration
-- does not insert it, so a fresh database has no switch to forget.

create table ranking.tiktok_trend_counts (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('place', 'event')),
  item_id     uuid not null,
  hashtag     text not null check (hashtag ~ '^[a-z0-9]{1,100}$'),
  country     char(2) not null check (country ~ '^[A-Z]{2}$'),
  day         date not null,                     -- the local day of the trend list (Nairobi)
  posts       bigint not null check (posts between 0 and 2000000000),
  rank        integer check (rank between 1 and 10000),
  page_url    text not null check (page_url ~ '^https://ads\.tiktok\.com/'),
  source_id   uuid not null references public.sources (id) on delete cascade,
  fetched_at  timestamptz not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (kind, item_id, hashtag, day)
);
create index tiktok_trend_counts_item_idx on ranking.tiktok_trend_counts (kind, item_id, day);
create index tiktok_trend_counts_source_idx on ranking.tiktok_trend_counts (source_id);
create trigger tiktok_trend_counts_touch before update on ranking.tiktok_trend_counts
  for each row execute function public.touch_updated_at();
alter table ranking.tiktok_trend_counts enable row level security;

comment on table ranking.tiktok_trend_counts is
  'pdttc. TikTok Creative Center trend counts for hashtags that clearly name one Nairobi place or event. Counts only. Service role only.';

create table ranking.tiktok_trend_optouts (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('place', 'event', 'hashtag')),
  value       text not null,                     -- item uuid as text, or the normalised hashtag
  request_id  uuid references public.takedown_requests (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (kind, value),
  check (kind = 'hashtag' and value ~ '^[a-z0-9]{1,100}$'
      or kind <> 'hashtag' and value ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
);
alter table ranking.tiktok_trend_optouts enable row level security;

-- The source switch (b08_17): a paused or opted-out source cannot add or move a row (55000).
create trigger tiktok_trend_counts_source_switch before insert or update of source_id on ranking.tiktok_trend_counts
  for each row execute function private.source_accepts_writes();

-- Has this place opted out, in any way the admin console records? The same test as the admin
-- console's private.admin_venue_opted_out (apps/admin b21_02), kept here so this migration does not
-- depend on it: the place id or an outside id, the venue name, or a domain, url or handle that
-- appears in its website or Instagram, in source_optouts or discovery_optouts.
create extension if not exists unaccent with schema extensions;

create or replace function ranking.tiktok_venue_key(t text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, ''))), '[^a-z0-9]+', ' ', 'g'))
$$;

create or replace function ranking.tiktok_venue_opted_out(p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with p as (select id, name, lower(coalesce(website, '')) as web, lower(coalesce(instagram, '')) as ig
               from public.places where id = p_place),
  ids as (select p_place::text as v union select lower(e.external_id) from public.place_external_ids e where e.place_id = p_place)
  select exists (
    select 1 from p, public.discovery_optouts d
     where (d.kind = 'place_ids' and lower(d.value) in (select v from ids))
        or (d.kind = 'venues' and ranking.tiktok_venue_key(d.value) <> '' and ranking.tiktok_venue_key(d.value) = ranking.tiktok_venue_key(p.name))
        or (d.kind in ('domains', 'urls') and d.value <> '' and position(lower(d.value) in p.web) > 0)
  ) or exists (
    select 1 from p, public.source_optouts s
     where (s.scope = 'venue' and (lower(s.pattern) in (select v from ids)
              or (ranking.tiktok_venue_key(s.pattern) <> '' and ranking.tiktok_venue_key(s.pattern) = ranking.tiktok_venue_key(p.name))))
        or (s.scope in ('domain', 'url', 'handle') and s.pattern <> ''
              and (position(lower(s.pattern) in p.web) > 0 or position(lower(s.pattern) in p.ig) > 0))
  )
$$;

-- A row for a taken-down hashtag or item, a venue that opted out of buzz, a venue opt-out, or an item
-- that is not live or is under an open takedown, is dropped without an error: a batch keeps going and
-- the item is never added again. For a place, "venue opt-out" is the full test above; for an event it
-- stays the event's own id in source_optouts.
create or replace function ranking.tiktok_trend_row_allowed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from ranking.tiktok_trend_optouts o
              where (o.kind = 'hashtag' and o.value = new.hashtag)
                 or (o.kind = new.kind and o.value = new.item_id::text))
     or exists (select 1 from ranking.buzz_optouts b where b.kind = new.kind and b.id = new.item_id)
     or exists (select 1 from public.source_optouts s where s.scope = 'venue' and s.pattern = new.item_id::text)
     or (new.kind = 'place' and ranking.tiktok_venue_opted_out(new.item_id))
     or private.admin_takedown_hold(case new.kind when 'place' then 'places' else 'events' end, new.item_id) is not null
     or (new.kind = 'place' and not exists (select 1 from public.places p where p.id = new.item_id and p.listing_status = 'live'))
     or (new.kind = 'event' and not exists (select 1 from public.events e where e.id = new.item_id and e.listing_status = 'live'))
  then
    return null;
  end if;
  return new;
end $$;
create trigger tiktok_trend_counts_allowed before insert or update on ranking.tiktok_trend_counts
  for each row execute function ranking.tiktok_trend_row_allowed();

-- Takedown of one place, event or hashtag: record the opt-out, then delete the rows. Returns
-- {"deleted": n, "optout": "<uuid>"}.
create or replace function ranking.tiktok_trend_takedown(p_kind text, p_value text, p_request uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v text := lower(btrim(p_value));
  oid uuid;
  n integer;
begin
  if p_kind not in ('place', 'event', 'hashtag') then
    raise exception 'kind must be place, event or hashtag' using errcode = '22023';
  end if;
  if p_kind = 'hashtag' then
    v := regexp_replace(v, '[^a-z0-9]+', '', 'g');
  end if;
  insert into ranking.tiktok_trend_optouts (kind, value, request_id) values (p_kind, v, p_request)
  on conflict (kind, value) do update set request_id = coalesce(excluded.request_id, ranking.tiktok_trend_optouts.request_id)
  returning id into oid;
  if p_kind = 'hashtag' then
    delete from ranking.tiktok_trend_counts where hashtag = v;
  else
    delete from ranking.tiktok_trend_counts where kind = p_kind and item_id = v::uuid;
  end if;
  get diagnostics n = row_count;
  return jsonb_build_object('deleted', n, 'optout', oid);
end $$;

-- A purge of a source takes its trend counts with it (private.purge_source starts by writing its
-- purge_runs row), as b46_01 does for buzz.
create or replace function ranking.on_purge_run_tiktok_trends() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from ranking.tiktok_trend_counts where source_id = new.source_id;
  return null;
end $$;
create trigger pdttc_purge_tiktok_trends after insert on public.purge_runs
  for each row execute function ranking.on_purge_run_tiktok_trends();

-- Rows already stored go when the item is taken down by any route, not only by the CLI. These
-- triggers never fail the admin's own write: security definer, empty search path, and deleting
-- nothing is not an error.
--   * a place or event whose listing_status becomes 'removed'
create or replace function ranking.on_item_removed_tiktok_trends() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from ranking.tiktok_trend_counts
   where kind = case tg_table_name when 'places' then 'place' else 'event' end and item_id = new.id;
  return null;
end $$;
create trigger places_pdttc_removed after update of listing_status on public.places
  for each row when (new.listing_status = 'removed' and old.listing_status is distinct from 'removed')
  execute function ranking.on_item_removed_tiktok_trends();
create trigger events_pdttc_removed after update of listing_status on public.events
  for each row when (new.listing_status = 'removed' and old.listing_status is distinct from 'removed')
  execute function ranking.on_item_removed_tiktok_trends();

--   * a takedown request that covers a place or event (opened, or its targets or state changed):
--     delete the rows of its targets that private.admin_takedown_hold now holds
create or replace function ranking.on_takedown_request_tiktok_trends() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(new.targets) = 'array' then
    delete from ranking.tiktok_trend_counts c
     using jsonb_array_elements(new.targets) t
     where (t ->> 'table') in ('places', 'events')
       and c.item_id::text = t ->> 'id'
       and c.kind = case t ->> 'table' when 'places' then 'place' else 'event' end
       and private.admin_takedown_hold(t ->> 'table', c.item_id) is not null;
  end if;
  return null;
end $$;
create trigger takedown_requests_pdttc after insert or update of targets, state on public.takedown_requests
  for each row execute function ranking.on_takedown_request_tiktok_trends();

--   * a venue opt-out (source_optouts, discovery_optouts, buzz_optouts): delete the rows of every
--     place that now tests as opted out, and of every item with its own buzz or id opt-out
create or replace function ranking.on_optout_tiktok_trends() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from ranking.tiktok_trend_counts c
   where (c.kind = 'place' and ranking.tiktok_venue_opted_out(c.item_id))
      or exists (select 1 from ranking.buzz_optouts b where b.kind = c.kind and b.id = c.item_id)
      or exists (select 1 from public.source_optouts s where s.scope = 'venue' and s.pattern = c.item_id::text);
  return null;
end $$;
create trigger source_optouts_pdttc after insert or update on public.source_optouts
  for each statement execute function ranking.on_optout_tiktok_trends();
create trigger discovery_optouts_pdttc after insert or update on public.discovery_optouts
  for each statement execute function ranking.on_optout_tiktok_trends();
create trigger buzz_optouts_pdttc after insert or update on ranking.buzz_optouts
  for each statement execute function ranking.on_optout_tiktok_trends();

-- Rights: as the rest of schema ranking, the service key only.
revoke all on ranking.tiktok_trend_counts, ranking.tiktok_trend_optouts from public, anon, authenticated;
grant select, insert, update, delete on ranking.tiktok_trend_counts, ranking.tiktok_trend_optouts to service_role;
revoke execute on function ranking.tiktok_trend_takedown(text, text, uuid), ranking.tiktok_trend_row_allowed(),
  ranking.on_purge_run_tiktok_trends(), ranking.tiktok_venue_key(text), ranking.tiktok_venue_opted_out(uuid),
  ranking.on_item_removed_tiktok_trends(), ranking.on_takedown_request_tiktok_trends(),
  ranking.on_optout_tiktok_trends()
  from public, anon, authenticated;
grant execute on function ranking.tiktok_venue_opted_out(uuid) to service_role;
grant execute on function ranking.tiktok_trend_takedown(text, text, uuid) to service_role;
