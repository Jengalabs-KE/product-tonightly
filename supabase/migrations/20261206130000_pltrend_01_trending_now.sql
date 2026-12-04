-- Trending now (founder ask, 2 Dec): new and trending events and places, by city, published through the
-- admin queue.
--
-- How it works, every hour:
--   1. ranking.trending_inputs(as_of) hands the job the real counts of the last 7 days, per item, signal
--      and hour: saves, Takes, people "in" on a Plan that picked the item (RSVPs), ticket and venue link
--      taps, outside mentions (B46 buzz observations) and, for events, new listing sources found by
--      discovery (B26). Only people with a normal trust score count, one per person, item, signal and
--      day, as for Trending (momentum) and buzz. Outside mentions count people, never self, paid or
--      suspect posts.
--   2. The job scores them (packages/ranking/src/trending.ts: half-life decay, a floor of real activity)
--      and calls ranking.store_trending(hour, lists, queue). That keeps the lists, puts new and rising
--      items in the queue with their reasons, and logs the run. Safe to repeat: pinned to the hour, one
--      run at a time, an older hour never overwrites a newer one, a future hour is refused.
--   3. Staff publish or reject each queued item with one tap (private.admin_trending_decide). Nothing is
--      published without a person unless app_config ranking.trending_now.auto_publish_score is set
--      (default null: off) and the item's score reaches it. The database checks that rule itself.
--   4. The app's Trending feed (ranking.trending_feed) shows published items that are still on the
--      current list, best rank first. No activity gives no list, so a new city shows an empty feed.
--
-- Everything is in schema ranking (service key only, as B25) except the admin functions in private.

insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'ranking.trending_now', $j${
     "window_hours": 168, "min_trust": 0.3, "auto_publish_score": null, "rejected_quiet_days": 7
   }$j$::jsonb, false,
   'Trending now (pltrend). auto_publish_score null = every item waits for a person (human queue first, DPIA 03).')
on conflict (scope, key) do nothing;

-- The current lists, replaced by each run.
create table ranking.trending_lists (
  kind        text not null check (kind in ('place', 'event')),
  id          uuid not null,
  city_id     uuid not null,
  rank        integer not null check (rank > 0),
  score       real not null check (score > 0),
  reasons     jsonb not null,          -- [{"signal": "rsvp", "count": 12}, ...] largest first
  total       integer not null,
  last24h     integer not null,
  is_new      boolean not null,
  hour        timestamptz not null,
  -- Where the item stood in the run of an earlier hour, so a repeat of this hour compares with the
  -- same "before" (null: not on that list).
  prev_rank   integer,
  prev_score  real,
  primary key (kind, id)
);
create index trending_lists_city_idx on ranking.trending_lists (city_id, kind, rank);
alter table ranking.trending_lists enable row level security;

-- The admin queue and what was published.
--   waiting   in the queue
--   published shown in the feed while the item stays on the list
--   rejected  a person said no; not queued again for rejected_quiet_days
--   ended     left the list (or the event ended) before or after it was published
--   withdrawn a person took a published item down
create table ranking.trending_entries (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('place', 'event')),
  item_id       uuid not null,
  city_id       uuid not null,
  rank          integer not null check (rank > 0),
  score         real not null,
  why           text not null check (why in ('new_event', 'entered', 'rising')),
  reason_text   text not null check (length(reason_text) between 1 and 300),
  reasons       jsonb not null,
  status        text not null default 'waiting' check (status in ('waiting', 'published', 'rejected', 'ended', 'withdrawn')),
  hour          timestamptz not null,
  created_at    timestamptz not null default now(),
  decided_at    timestamptz,
  decided_by    uuid references public.users (id) on delete set null,
  decided_how   text check (decided_how in ('staff', 'auto')),
  decide_reason text,
  published_at  timestamptz,
  ended_at      timestamptz,
  check (status <> 'published' or published_at is not null)
);
-- One open entry per item: never queued twice while it waits or shows.
create unique index trending_entries_open_key on ranking.trending_entries (kind, item_id) where status in ('waiting', 'published');
create index trending_entries_status_idx on ranking.trending_entries (status, city_id, kind, rank);
alter table ranking.trending_entries enable row level security;

create table ranking.trending_runs (
  hour         timestamptz primary key check (hour = date_trunc('hour', hour)),
  items        integer not null,
  queued       integer not null,
  published    integer not null,
  ended        integer not null,
  runs         integer not null default 1,
  first_run_at timestamptz not null default now(),
  last_run_at  timestamptz not null default now()
);
alter table ranking.trending_runs enable row level security;

-- A place or event that may trend: live, not closed or cancelled, not opted out of buzz, and (events)
-- not over yet.
create or replace function ranking.trending_live(p_kind text, p_id uuid, as_of timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from ranking.buzz_optouts x where x.kind = p_kind and x.id = p_id)
     and case p_kind
           when 'place' then exists (select 1 from public.places p where p.id = p_id and p.listing_status = 'live'
                                        and p.status <> 'closed_permanently' and p.city_id is not null)
           when 'event' then exists (select 1 from public.events e where e.id = p_id and e.listing_status = 'live'
                                        and e.status <> 'cancelled' and e.city_id is not null
                                        and coalesce(e.ends_at, e.starts_at + interval '6 hours') > as_of)
           else false
         end
$$;

-- Step 1: the job's inputs ---------------------------------------------------------------------------------

create or replace function ranking.trending_inputs(as_of timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  cfg jsonb := coalesce(private.config_value('ranking.trending_now'), '{}'::jsonb);
  win_h int := least(greatest(coalesce((cfg ->> 'window_hours')::int, 168), 1), 24 * 60);
  min_trust real := coalesce((cfg ->> 'min_trust')::real, 0.3);
  quiet int := greatest(coalesce((cfg ->> 'rejected_quiet_days')::int, 7), 0);
  since timestamptz := as_of - make_interval(hours => win_h);
  auto jsonb := cfg -> 'auto_publish_score';
  obs jsonb;
  evs jsonb;
  prev jsonb;
  queued jsonb;
begin
  if as_of is null then
    raise exception 'trending_inputs needs a time' using errcode = '22023';
  end if;

  with own as (
    select case when s.place_id is not null then 'place' else 'event' end as kind, coalesce(s.place_id, s.event_id) as id,
           s.user_id, s.created_at as t, 'save' as signal
      from public.saves s
     where s.collection_id is null and s.created_at > since and s.created_at <= as_of
    union all
    select case when k.place_id is not null then 'place' else 'event' end, coalesce(k.place_id, k.event_id), k.author_id,
           k.created_at, 'take'
      from public.takes k
     where k.status = 'live' and k.deleted_at is null and k.created_at > since and k.created_at <= as_of
    union all
    -- RSVPs: people "in" on a Plan whose result picked this place or event.
    select case when pi.place_id is not null then 'place' else 'event' end, coalesce(pi.event_id, pi.place_id), pm.user_id,
           r.created_at, 'rsvp'
      from public.plan_results r
      join public.pitches pi on pi.id = r.winning_pitch_id
      join public.plan_members pm on pm.plan_id = r.plan_id and pm.state = 'in'
     where r.created_at > since and r.created_at <= as_of
    union all
    select case when e.event_id is not null then 'event' else 'place' end, coalesce(e.event_id, e.place_id), pk.user_id,
           e.occurred_at, 'link_out'
      from public.events_raw e join pseudo.pseudonym_keys pk on pk.pseudo_id = e.pseudo_user_id
     where e.name in ('outbound_link_tapped', 'ticket_link_tapped')
       and e.occurred_at > since and e.occurred_at <= as_of and coalesce(e.place_id, e.event_id) is not null
  ),
  -- One per trusted person, item, signal and day (days counted back from the run).
  own_one as (
    select o.kind, o.id, o.signal, max(o.t) as t
      from own o join public.users u on u.id = o.user_id
     where o.id is not null and u.trust_score >= min_trust and u.status = 'active'
     group by o.kind, o.id, o.signal, o.user_id, floor(extract(epoch from (as_of - o.t)) / 86400)
  ),
  sig as (
    select kind, id, signal, 1 as n, t from own_one
    union all
    -- Outside mentions: people (voices), never the venue itself, paid posts or suspect rows.
    select o.kind, o.item_id, 'buzz_mention', greatest(o.voices, 0), least(o.observed_at, as_of)
      from ranking.buzz_observations o
      join public.sources s on s.id = o.source_id and not s.opted_out and not s.paused
     where o.channel in ('mention', 'poster') and not o.is_self and not o.is_paid and not o.suspect
       and o.first_observed_at <= as_of and least(o.observed_at, as_of) > since
    union all
    -- Newly found event listings (discovery), from sources still allowed.
    select 'event', es.event_id, 'new_source', 1, es.first_seen
      from public.event_sources es
      join public.sources s on s.id = es.source_id and not s.opted_out and not s.paused
     where es.first_seen > since and es.first_seen <= as_of
  ),
  live as (
    select distinct g.kind, g.id from sig g where ranking.trending_live(g.kind, g.id, as_of)
  ),
  per_hour as (
    select g.kind, g.id, g.signal, date_trunc('hour', g.t) as at, sum(g.n)::int as n
      from sig g join live l on l.kind = g.kind and l.id = g.id
     where g.n > 0
     group by 1, 2, 3, 4
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'kind', h.kind, 'id', h.id, 'signal', h.signal, 'count', h.n, 'at', h.at,
           'cityId', coalesce((select p.city_id from public.places p where h.kind = 'place' and p.id = h.id),
                              (select e.city_id from public.events e where h.kind = 'event' and e.id = h.id)))
           order by h.kind, h.id, h.signal, h.at), '[]'::jsonb)
    into obs from per_hour h;

  select coalesce(jsonb_object_agg(e.id, jsonb_build_object('startsAt', e.starts_at,
           'endsAt', coalesce(e.ends_at, e.starts_at + interval '6 hours'),
           'firstSeenAt', least(e.first_seen, coalesce((select min(es.first_seen) from public.event_sources es where es.event_id = e.id), e.first_seen)))),
         '{}'::jsonb)
    into evs
    from public.events e
   where e.id in (select (x ->> 'id')::uuid from jsonb_array_elements(obs) x where x ->> 'kind' = 'event');

  -- The list before this hour: the stored list if it is from an earlier hour, or, when this hour is run
  -- again, the "before" that the first run of the hour kept.
  select coalesce(jsonb_object_agg(x.k, jsonb_build_object('rank', x.rank, 'score', x.score)), '{}'::jsonb)
    into prev
    from (select l.kind || ':' || l.id as k,
                 case when l.hour < date_trunc('hour', as_of) then l.rank else l.prev_rank end as rank,
                 case when l.hour < date_trunc('hour', as_of) then l.score else l.prev_score end as score
            from ranking.trending_lists l) x
   where x.rank is not null;

  select coalesce(jsonb_agg(distinct q.kind || ':' || q.item_id), '[]'::jsonb)
    into queued from ranking.trending_entries q
   where q.status in ('waiting', 'published')
      or (q.status in ('rejected', 'withdrawn') and q.decided_at > as_of - make_interval(days => quiet));

  return jsonb_build_object(
    'asOf', as_of, 'windowHours', win_h, 'observations', obs, 'events', evs, 'previous', prev, 'queued', queued,
    'autoPublishScore', case when jsonb_typeof(auto) = 'number' and (auto #>> '{}')::real > 0 then auto else 'null'::jsonb end);
end $$;

-- Step 2: storing a run ------------------------------------------------------------------------------------

-- lists: [{"kind","id","cityId","rank","score","reasons","total","last24h","isNew"}], the job's lists.
-- queue: [{"kind","id","cityId","rank","score","why","reasonText","reasons"}], its new and rising items.
create or replace function ranking.store_trending(p_hour timestamptz, p_lists jsonb, p_queue jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  h timestamptz := date_trunc('hour', p_hour);
  cfg jsonb := coalesce(private.config_value('ranking.trending_now'), '{}'::jsonb);
  auto real := case when jsonb_typeof(cfg -> 'auto_publish_score') = 'number' then (cfg ->> 'auto_publish_score')::real end;
  newest timestamptz;
  n_items integer;
  n_queued integer;
  n_pub integer;
  n_ended integer;
  n_runs integer;
begin
  if p_hour is null then
    raise exception 'store_trending needs an hour' using errcode = '22023';
  end if;
  if h > now() then
    raise exception 'store_trending: % is in the future', h using errcode = '22023';
  end if;
  if jsonb_typeof(p_lists) is distinct from 'array' or jsonb_typeof(p_queue) is distinct from 'array' then
    raise exception 'store_trending expects two JSON arrays' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('pltrend.store_trending'));
  select max(r.hour) into newest from ranking.trending_runs r;
  if newest is not null and newest > h then
    return jsonb_build_object('hour', h, 'skipped', 'a newer hour has already run', 'newest', newest);
  end if;

  drop table if exists pg_temp.pltrend_before;
  create temp table pltrend_before on commit drop as
  select l.kind, l.id,
         case when l.hour < h then l.rank else l.prev_rank end as rank,
         case when l.hour < h then l.score else l.prev_score end as score
    from ranking.trending_lists l;
  delete from ranking.trending_lists;
  insert into ranking.trending_lists (kind, id, city_id, rank, score, reasons, total, last24h, is_new, hour, prev_rank, prev_score)
  select x.kind, x.id, x."cityId", x.rank, x.score, coalesce(x.reasons, '[]'), coalesce(x.total, 0), coalesce(x.last24h, 0),
         coalesce(x."isNew", false), h, b.rank, b.score
    from jsonb_to_recordset(p_lists) as x(kind text, id uuid, "cityId" uuid, rank int, score real, reasons jsonb, total int,
                                          last24h int, "isNew" boolean)
    left join pltrend_before b on b.kind = x.kind and b.id = x.id
   where x.score > 0 and x.rank > 0 and x."cityId" is not null and ranking.trending_live(x.kind, x.id, h);
  get diagnostics n_items = row_count;

  -- Entries whose item left the list end; a published one leaves the feed with it.
  with gone as (
    update ranking.trending_entries q set status = 'ended', ended_at = now()
     where q.status in ('waiting', 'published')
       and not exists (select 1 from ranking.trending_lists l where l.kind = q.kind and l.id = q.item_id)
    returning 1)
  select count(*) into n_ended from gone;

  -- New and rising items. Only items on this run's list, never one already open; auto-publish only
  -- when the threshold is set and reached.
  with ins as (
    insert into ranking.trending_entries as q (kind, item_id, city_id, rank, score, why, reason_text, reasons, status, hour,
                                               decided_at, decided_how, published_at)
    select x.kind, x.id, l.city_id, l.rank, l.score, x.why, left(x."reasonText", 300), l.reasons,
           case when auto > 0 and l.score >= auto then 'published' else 'waiting' end, h,
           case when auto > 0 and l.score >= auto then now() end,
           case when auto > 0 and l.score >= auto then 'auto' end,
           case when auto > 0 and l.score >= auto then now() end
      from jsonb_to_recordset(p_queue) as x(kind text, id uuid, why text, "reasonText" text)
      join ranking.trending_lists l on l.kind = x.kind and l.id = x.id
    on conflict (kind, item_id) where status in ('waiting', 'published') do nothing
    returning q.status)
  select count(*), count(*) filter (where status = 'published') into n_queued, n_pub from ins;

  -- Open entries follow the item's current rank.
  update ranking.trending_entries q set rank = l.rank, score = l.score
    from ranking.trending_lists l
   where l.kind = q.kind and l.id = q.item_id and q.status in ('waiting', 'published');

  insert into ranking.trending_runs as r (hour, items, queued, published, ended)
  values (h, n_items, n_queued, n_pub, n_ended)
  on conflict (hour) do update set items = excluded.items, queued = r.queued + excluded.queued,
                                   published = r.published + excluded.published, ended = r.ended + excluded.ended,
                                   runs = r.runs + 1, last_run_at = now()
  returning r.runs into n_runs;
  delete from ranking.trending_runs where hour < h - interval '90 days';

  return jsonb_build_object('hour', h, 'items', n_items, 'queued', n_queued, 'published', n_pub, 'ended', n_ended, 'runs', n_runs);
end $$;

-- Step 3: reads ---------------------------------------------------------------------------------------------

-- The app's feed: published entries still on the list, best rank first.
create or replace function ranking.trending_feed(p_city uuid, p_kind text, p_limit integer default 20)
returns table (kind text, id uuid, rank integer, reasons jsonb, is_new boolean, published_at timestamptz, hour timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.kind, l.id, l.rank, l.reasons, l.is_new, q.published_at, l.hour
    from ranking.trending_entries q
    join ranking.trending_lists l on l.kind = q.kind and l.id = q.item_id
   where q.status = 'published' and q.city_id = p_city and q.kind = p_kind
     and ranking.trending_live(l.kind, l.id, now())
   order by l.rank, l.id
   limit least(greatest(coalesce(p_limit, 20), 0), 50)
$$;

-- The queue for staff screens (the API checks the staff role before it calls this).
create or replace function ranking.trending_queue(p_status text default 'waiting', p_city uuid default null, p_limit integer default 100)
returns table (id uuid, kind text, item_id uuid, city_id uuid, rank integer, score real, why text, reason_text text, reasons jsonb,
               status text, created_at timestamptz, decided_at timestamptz, decided_how text, published_at timestamptz,
               title text, on_list boolean)
language sql stable security definer set search_path = '' as $$
  select q.id, q.kind, q.item_id, q.city_id, q.rank, q.score, q.why, q.reason_text, q.reasons, q.status, q.created_at,
         q.decided_at, q.decided_how, q.published_at,
         coalesce((select p.name from public.places p where q.kind = 'place' and p.id = q.item_id),
                  (select e.title from public.events e where q.kind = 'event' and e.id = q.item_id)),
         exists (select 1 from ranking.trending_lists l where l.kind = q.kind and l.id = q.item_id)
    from ranking.trending_entries q
   where q.status = coalesce(p_status, 'waiting') and (p_city is null or q.city_id = p_city)
   order by q.city_id, q.kind, q.rank, q.created_at
   limit least(greatest(coalesce(p_limit, 100), 1), 500)
$$;

-- Step 4: one-tap publish ----------------------------------------------------------------------------------

-- publish: waiting → published. reject: waiting → rejected (a reason is required). withdraw: published →
-- withdrawn (a reason is required). Same rules as every console action: role checked, row locked, state
-- checked, one audit row.
create or replace function private.admin_trending_decide(p_actor uuid, p_entry uuid, p_decision text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  q ranking.trending_entries;
  v_status text;
begin
  if p_decision not in ('publish', 'reject', 'withdraw') then
    raise exception 'decision must be publish, reject or withdraw' using errcode = '22023';
  end if;
  select * into q from ranking.trending_entries where id = p_entry for update;
  if not found then
    raise exception 'trending entry not found' using errcode = 'P0002';
  end if;
  if p_decision in ('publish', 'reject') and q.status <> 'waiting' then
    raise exception 'this item is already decided (%)', q.status using errcode = '55000';
  end if;
  if p_decision = 'withdraw' and q.status <> 'published' then
    raise exception 'only a published item can be taken down' using errcode = '55000';
  end if;
  if p_decision <> 'publish' then
    perform private.admin_need_reason(p_reason);
  end if;
  if p_decision = 'publish' and not ranking.trending_live(q.kind, q.item_id, now()) then
    raise exception 'this listing is no longer live' using errcode = '55000';
  end if;
  v_status := case p_decision when 'publish' then 'published' when 'reject' then 'rejected' else 'withdrawn' end;
  update ranking.trending_entries
     set status = v_status, decided_at = now(), decided_by = p_actor, decided_how = 'staff',
         decide_reason = nullif(btrim(coalesce(p_reason, '')), ''),
         published_at = case when v_status = 'published' then now() else published_at end
   where id = p_entry;
  perform private.admin_log('trending.' || p_decision, 'trending_entries', p_entry::text, v_role,
                            jsonb_build_object('kind', q.kind, 'item_id', q.item_id, 'rank', q.rank, 'why', q.why));
  return jsonb_build_object('id', p_entry, 'status', v_status);
end $$;

-- The console's list, through the same door as its actions.
create or replace function private.admin_trending_list(p_actor uuid, p_status text default 'waiting', p_city uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
begin
  if p_status is not null and p_status not in ('waiting', 'published', 'rejected', 'ended', 'withdrawn') then
    raise exception 'unknown status' using errcode = '22023';
  end if;
  return (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from ranking.trending_queue(coalesce(p_status, 'waiting'), p_city, 200) t);
end $$;

-- Rights: the ranking functions for the service key only; the admin ones as every admin action.
revoke execute on function
  ranking.trending_live(text, uuid, timestamptz), ranking.trending_inputs(timestamptz),
  ranking.store_trending(timestamptz, jsonb, jsonb), ranking.trending_feed(uuid, text, integer),
  ranking.trending_queue(text, uuid, integer),
  private.admin_trending_decide(uuid, uuid, text, text), private.admin_trending_list(uuid, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  ranking.trending_inputs(timestamptz), ranking.store_trending(timestamptz, jsonb, jsonb),
  ranking.trending_feed(uuid, text, integer), ranking.trending_queue(text, uuid, integer),
  private.admin_trending_decide(uuid, uuid, text, text), private.admin_trending_list(uuid, text, uuid)
  to service_role;
