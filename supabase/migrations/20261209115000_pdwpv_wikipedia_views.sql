-- pdwpv: daily Wikipedia pageviews for Nairobi places and events that have their own article.
--
-- A trend count, not a review and not a rating. It lives apart from ranking.buzz_observations (whose
-- rows count mentions for a public label; a page view is not a mention) and changes no rating.
--
-- What this adds (all service-only, row-level security on, no rights for public, anon, authenticated):
--   * ranking.wikipedia_article_links: one row per place or event and language that has its own
--     article, with how it matched, the distance, the source and when it was fetched. `blocked` marks a
--     link whose item went under a takedown hold or a venue opt-out after it was linked: no views are
--     fetched for it and readers must skip it.
--   * ranking.wikipedia_views: views by people (agent=user) per link and day, with the API URL that
--     gave the count. One row per link and day: a rerun replaces the count, it never adds a row.
--   * ranking.wikipedia_optouts: items and articles taken down. A row here stops the link coming back
--     (the job checks it, and the insert trigger below refuses it).
--   * ranking.wikipedia_runs: one row per command run, with the coverage counts for `status`.
-- Writes from the source while it is paused or opted out are refused (private.source_accepts_writes,
-- error 55000). A purge of the source (private.purge_source) deletes every link and view it wrote.
-- The source row itself (key wikipedia_pageviews) is created, paused, by the job on first use.

create table ranking.wikipedia_article_links (
  id               uuid primary key default gen_random_uuid(),
  kind             text not null check (kind in ('place', 'event')),
  place_id         uuid references public.places (id) on delete cascade,
  event_id         uuid references public.events (id) on delete cascade,
  item_id          uuid generated always as (coalesce(place_id, event_id)) stored,
  lang             text not null check (lang in ('en', 'sw')),
  title            text not null check (length(title) between 1 and 300 and title !~ '[_\r\n]'),
  page_id          bigint not null check (page_id > 0),
  how              text not null check (how in ('geo+name', 'geo+exact_name')),
  distance_m       real not null check (distance_m >= 0),
  name_score       real check (name_score between 0 and 1),
  source_id        uuid not null references public.sources (id) on delete cascade,
  fetched_at       timestamptz not null,
  checked_through  date,                    -- the newest day the API returned a count for (a 404 or empty answer does not move it)
  blocked          boolean not null default false,
  active           boolean not null default true,  -- false: `link` no longer finds the article; views kept, nothing fetched
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check ((kind = 'place') = (place_id is not null) and (kind = 'event') = (event_id is not null))
);
-- The two rules hold for active links only, so a dropped (inactive) link keeps its row and its views
-- while the item or the article is linked to something else; nothing ever has to delete it.
create unique index wikipedia_article_links_item_idx on ranking.wikipedia_article_links (kind, item_id, lang)
  where active;                             -- one article per item and language
create unique index wikipedia_article_links_article_idx on ranking.wikipedia_article_links (lang, page_id)
  where active;                             -- one item per article
create index wikipedia_article_links_source_idx on ranking.wikipedia_article_links (source_id);
create trigger wikipedia_article_links_touch before update on ranking.wikipedia_article_links
  for each row execute function public.touch_updated_at();
alter table ranking.wikipedia_article_links enable row level security;

create table ranking.wikipedia_views (
  link_id     uuid not null references ranking.wikipedia_article_links (id) on delete cascade,
  day         date not null,
  views       integer not null check (views >= 0),
  api_url     text not null check (api_url ~ '^https://wikimedia\.org/api/rest_v1/metrics/pageviews/per-article/[a-z]{2,3}\.wikipedia\.org/all-access/user/'),
  source_id   uuid not null references public.sources (id) on delete cascade,
  fetched_at  timestamptz not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (link_id, day)
);
create index wikipedia_views_source_idx on ranking.wikipedia_views (source_id);
create index wikipedia_views_day_idx on ranking.wikipedia_views (day);
create trigger wikipedia_views_touch before update on ranking.wikipedia_views
  for each row execute function public.touch_updated_at();
alter table ranking.wikipedia_views enable row level security;

create table ranking.wikipedia_optouts (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('place', 'event', 'article')),
  item_id     uuid,
  lang        text check (lang in ('en', 'sw')),
  title       text,
  request_id  uuid references public.takedown_requests (id) on delete set null,
  reason      text not null default '',
  created_at  timestamptz not null default now(),
  check ((kind = 'article') = (item_id is null)),
  check ((kind = 'article') = (lang is not null and title is not null))
);
create unique index wikipedia_optouts_item_idx on ranking.wikipedia_optouts (kind, item_id) where item_id is not null;
create unique index wikipedia_optouts_article_idx on ranking.wikipedia_optouts (lang, title) where kind = 'article';
alter table ranking.wikipedia_optouts enable row level security;

create table ranking.wikipedia_runs (
  id           bigint generated always as identity primary key,
  command      text not null check (command in ('link', 'run', 'takedown')),
  area         text,
  dry_run      boolean not null default false,
  state        text not null default 'running' check (state in ('running', 'finished', 'stopped', 'failed')),
  counts       jsonb not null default '{}'::jsonb,
  note         text,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz
);
alter table ranking.wikipedia_runs enable row level security;

-- The kill switch: no new or moved row from a paused or opted-out source (b08_17).
create trigger wikipedia_article_links_source_switch before insert or update of source_id on ranking.wikipedia_article_links
  for each row execute function private.source_accepts_writes();
create trigger wikipedia_views_source_switch before insert or update of source_id on ranking.wikipedia_views
  for each row execute function private.source_accepts_writes();

-- A taken-down or opted-out item or article never comes back: Wikipedia opt-outs, venue buzz opt-outs
-- (ranking.buzz_optouts) and URL opt-outs (public.source_optouts) all refuse the link.
create or replace function ranking.wikipedia_link_allowed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  url text := lower('https://' || new.lang || '.wikipedia.org/wiki/' || replace(new.title, ' ', '_'));
  item uuid := coalesce(new.place_id, new.event_id);   -- generated columns are not yet set in a before trigger
begin
  if exists (select 1 from ranking.wikipedia_optouts o where o.kind = new.kind and o.item_id = item)
     or exists (select 1 from ranking.buzz_optouts b where b.kind = new.kind and b.id = item)
     or exists (select 1 from ranking.wikipedia_optouts o where o.kind = 'article' and o.lang = new.lang
                  and o.title = new.title)
     or exists (select 1 from public.source_optouts s where s.scope = 'url' and s.pattern = url)
     or exists (select 1 from public.source_optouts s where s.scope = 'domain'
                  and s.pattern in ('wikipedia.org', new.lang || '.wikipedia.org', 'wikimedia.org')) then
    raise exception 'wikipedia link for % % (%:%) is opted out', new.kind, item, new.lang, new.title
      using errcode = 'P0001', hint = 'wikiviews_opted_out';
  end if;
  return new;
end $$;
create trigger wikipedia_article_links_optout before insert or update of kind, place_id, event_id, lang, title
  on ranking.wikipedia_article_links for each row execute function ranking.wikipedia_link_allowed();

-- A purge of the source takes its links and views with it, in the same transaction
-- (private.purge_source starts by writing its purge_runs row), as b46 does for buzz.
create or replace function ranking.on_purge_run_wikipedia() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from ranking.wikipedia_views where source_id = new.source_id;
  delete from ranking.wikipedia_article_links where source_id = new.source_id;
  return null;
end $$;
create trigger pdwpv_purge_wikipedia after insert on public.purge_runs
  for each row execute function ranking.on_purge_run_wikipedia();

-- Rights: as the rest of schema ranking, the service key only.
revoke all on ranking.wikipedia_article_links, ranking.wikipedia_views, ranking.wikipedia_optouts,
  ranking.wikipedia_runs from public, anon, authenticated, service_role;
revoke execute on function ranking.wikipedia_link_allowed(), ranking.on_purge_run_wikipedia()
  from public, anon, authenticated;
