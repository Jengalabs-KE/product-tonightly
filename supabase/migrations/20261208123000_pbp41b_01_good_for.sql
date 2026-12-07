-- Good-for, step 1: the schema (docs/product/21, row pbp41).
--
-- Good-for answers "what is this place good for?" with ten tags, each with a level per item
-- (Fact, Checked, Strong, Likely or Hidden). This file adds the tables and the rules around them.
-- It does not work out any level (that is the level refresh, pbp46), and it does not collect
-- anything (collectors write through ranking.goodfor_evidence_write()).
--
-- What this adds:
--   * Four tags (birthdays, work-drinks, cheap-eats, quiet-talk) and public.good_for_tags, the ten keys.
--   * public.good_for_evidence: one row per item, tag, family and voice or fact. Tag, direction, link,
--     date and our own short fact line only. Never a caption, a post, a review or a Take's words.
--     Service key only. A voice is a keyed fingerprint (ranking.goodfor_voice), never a person.
--   * public.good_for_levels: one row per item and tag. The public reads only rows that are shown and
--     are Fact, Checked, Strong or Likely, for live items.
--   * public.good_for_reports ("Not right"): one per person, item and tag; the reporter reads their own,
--     staff read all; withdrawable; kept 180 days.
--   * public.good_for_samples: the weekly check of shown chips. Service key only.
--   * Settings goodfor and goodfor.families (part 5 numbers, part 6 families, part 7 bars).
--   * ranking.goodfor_evidence_write(): the one door for evidence rows. Refuses Google-sourced rows and
--     any row carrying text beyond our own fact line. A paused or opted-out source is refused by the
--     source switch (55000), as for every table that records a source.
--   * ranking.goodfor_evidence_public(): the public-safe read for the evidence sheet. Counts, links and
--     dates per family. Never a person, a crew, a fingerprint, a Take or a booking.
--   * private.admin_goodfor_decide(), _list() and _sample(): role checked, row locked, one audit row.
--   * Purge and takedown: a purge of a source deletes its evidence and hides the levels that rested on it;
--     removing or deleting a place or event deletes its evidence, reports, samples and levels; a deleted,
--     hidden or re-tagged Take takes its evidence with it; a Take whose author hides Takes from the
--     public gives no evidence; account deletion removes the person's reports and every evidence row
--     keyed to them (Takes kept as "Former user" keep their rows, re-keyed to the Take).
--   * Reports older than 180 days leave in the nightly retention sweep.
--   * wh_export.good_for_levels: item, tag, level and counts. No voice, no link.
--
-- The level refresh (pbp46) does not exist yet. Until it does, anything that makes a level stale
-- (a purge) hides the affected level rows (level 'hidden') instead of leaving a shown one standing.
-- The refresh restores what still holds.

-- 1. The ten tags ------------------------------------------------------------------------------------------

insert into public.tags (slug, label, tag_group, status) values
  ('birthdays',   'Birthdays',   'company', 'shared'),
  ('work-drinks', 'Work drinks', 'company', 'shared'),
  ('cheap-eats',  'Cheap eats',  'price',   'shared'),
  ('quiet-talk',  'Quiet talk',  'vibe',    'shared')
on conflict (slug) do nothing;

create table public.good_for_tags (
  key         text primary key check (key ~ '^[a-z]+(_[a-z]+)*$'),
  tag_id      uuid not null unique references public.tags (id) on delete restrict,
  label       text not null check (char_length(label) between 1 and 40),
  sort_order  smallint not null unique check (sort_order > 0),
  enabled     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger good_for_tags_touch before update on public.good_for_tags
  for each row execute function public.touch_updated_at();
alter table public.good_for_tags enable row level security;

-- No good-for tag may be on the sensitive list (ranking.sensitive): faith, health, sex, ethnicity,
-- politics, or who a place "is for". The database refuses one, whatever the settings say later.
create or replace function ranking.goodfor_tag_not_sensitive() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_slug text;
begin
  select t.slug into v_slug from public.tags t where t.id = new.tag_id;
  if ranking.is_sensitive(regexp_split_to_array(lower(new.key || ' ' || new.label || ' ' || coalesce(v_slug, '')), '[^a-z0-9]+'))
     or ranking.never_tag(coalesce(v_slug, '')) or ranking.never_tag(replace(new.key, '_', ' ')) or ranking.never_tag(new.label) then
    raise exception 'good-for tag % touches the sensitive list', new.key using errcode = '23514';
  end if;
  return new;
end $$;
create trigger good_for_tags_not_sensitive before insert or update on public.good_for_tags
  for each row execute function ranking.goodfor_tag_not_sensitive();

insert into public.good_for_tags (key, tag_id, label, sort_order)
select v.key, t.id, v.label, v.sort_order
  from (values
    ('date_night',  'good-for-dates', 'Date night',  1),
    ('big_groups',  'big-groups',     'Big groups',  2),
    ('birthdays',   'birthdays',      'Birthdays',   3),
    ('work_drinks', 'work-drinks',    'Work drinks', 4),
    ('families',    'kid-friendly',   'Families',    5),
    ('cheap_eats',  'cheap-eats',     'Cheap eats',  6),
    ('live_music',  'live-music',     'Live music',  7),
    ('late_night',  'late-night',     'Late night',  8),
    ('quiet_talk',  'quiet-talk',     'Quiet talk',  9),
    ('outdoor',     'outdoor',        'Outdoor',    10)) v(key, slug, label, sort_order)
  join public.tags t on t.slug = v.slug
on conflict (key) do nothing;

-- 2. Settings ----------------------------------------------------------------------------------------------

insert into public.app_config (scope, key, value, is_public, note) values
  ('global', 'goodfor', $j${
     "take_tags": {
       "date_night":  {"good-for-dates": 1},
       "big_groups":  {"big-groups": 1},
       "birthdays":   {"birthdays": 1},
       "work_drinks": {"work-drinks": 1, "after-work": 0.5},
       "families":    {"kid-friendly": 1, "with-family": 1},
       "cheap_eats":  {"cheap-eats": 1, "budget": 1},
       "live_music":  {"live-music": 1},
       "late_night":  {"late-night": 1},
       "quiet_talk":  {"quiet-talk": 1},
       "outdoor":     {"outdoor": 1, "rooftop": 0.5}
     },
     "occasions": {"date_night": "date", "birthdays": "birthday", "work_drinks": "team_outing"},
     "date_night_people_in": 2,
     "big_group_size": 8,
     "cheap_line": {"currency": "KES", "per_head_minor": 100000, "city": "nairobi"},
     "live_music_events": {"min": 3, "weeks": 8},
     "late_night_hours": {"open_at": "00:30", "days": ["fri", "sat"], "max_age_days": 30},
     "event_rules": {
       "venue_level_weight": 0.5,
       "late_starts_at": "22:00", "late_ends_after": "00:30",
       "families_min_age_block": 18,
       "cheap_needs_food_or_drink_category": true,
       "free_entry_is_not_cheap_eats": true
     }
   }$j$::jsonb, false,
   'Good-for (pbp41). The tag map: Take tags and weights, occasions, group size, price line, event rules. Per city by a city-scope row holding the whole object.'),
  ('global', 'goodfor.families', $j${
     "families": {
       "1": {"name": "take_picks",  "weight": 1.0, "weight_verified": 1.2, "cap": null, "half_life_days": 365, "floor": 1, "counts": true,  "on": true},
       "2": {"name": "take_text",   "weight_rules": 0.7, "weight_model": 0.6, "cap": 6, "half_life_days": 365, "floor": 3, "counts": true, "on": true, "rules_on": true, "model_on": false},
       "3": {"name": "groups",      "weight": 0.8, "cap": 6, "half_life_days": 180, "floor": 3, "floor_unit": "crews", "counts": true, "on": true},
       "4": {"name": "hard_facts",  "sets_level": "fact", "cap": null, "half_life_days": null, "aged_weight": 1.0, "max_age_days": 30, "floor": 1, "counts": false, "on": true},
       "5": {"name": "venue_says",  "weight": 0, "cap": null, "half_life_days": null, "floor": 1, "counts": false, "on": true},
       "6": {"name": "team_check",  "sets_level": "checked", "cap": null, "half_life_days": 180, "floor": 1, "counts": false, "on": true},
       "7": {"name": "social_posts", "weight": 0.5, "cap": 1.5, "half_life_days": 90, "floor": 3, "floor_unit": "accounts", "counts": true, "on": false},
       "8": {"name": "press",       "weight": 0.8, "cap": 2.4, "half_life_days": 365, "floor": 1, "counts": true, "on": true},
       "9": {"name": "licensed_reviews", "weight": 0.5, "cap": 3, "half_life_days": 365, "floor": 3, "counts": true, "on": false}
     },
     "trust": {"min": 0.3, "half_below": 0.5},
     "levels": {
       "confidence_constant": 3,
       "strong": {"confidence": 0.75, "voices": 5, "families": 2, "max_against_share": 0.25},
       "likely": {"confidence": 0.6, "voices": 3},
       "take_picks_alone_strong": {"voices": 8, "confidence": 0.75}
     },
     "reports": {"hide_after": 3, "min_trust": 0.5, "within_days": 30, "keep_days": 180},
     "curator": {"reject_hold_days": 90, "hold_days": 7, "top_places_wait": 200},
     "sample": {"per_week": 50, "min_share_right": 0.85}
   }$j$::jsonb, false,
   'Good-for (pbp41). Evidence families (part 6): weights, caps, half-lives, floors, on/off. Level bars (part 7). Report and curator rules. Families 7 and 9 are off; the family 2 model is off.')
on conflict (scope, key) do nothing;

-- 3. Evidence ----------------------------------------------------------------------------------------------

-- The key behind voice fingerprints, as private.warehouse_secret: only the migration owner reads it.
create table private.goodfor_secret (
  id          boolean primary key default true check (id),
  hash_key    text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  created_at  timestamptz not null default now()
);
alter table private.goodfor_secret enable row level security;
revoke all on private.goodfor_secret from public, anon, authenticated, service_role;
insert into private.goodfor_secret default values;

-- A voice is one person, crew, account or outlet. Scope is 'person', 'crew', 'account', 'outlet' or
-- 'take'; ref is the thing's own ID or name. The same input always gives the same fingerprint; nothing
-- can be read back from it without the key. Account deletion re-keys or removes a person's rows by it.
create or replace function ranking.goodfor_voice(p_scope text, p_ref text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(extensions.hmac(p_scope || ':' || p_ref, (select s.hash_key from private.goodfor_secret s), 'sha256'), 'hex')
$$;

-- Our own fact line: short, plain, no link, tag or quote marks, no sentence marks. Facts are our words
-- ("Open till 03:00 on Fridays"), never something a person or a site wrote.
create or replace function ranking.goodfor_fact_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p is not null
     and char_length(p) between 3 and 90
     and p ~ '^[A-Za-z0-9][A-Za-z0-9 .,:;()%/+&''–-]*$'
     and p !~* '(https?:|www\.)'
     and cardinality(regexp_split_to_array(btrim(p), '\s+')) <= 12
$$;

create table public.good_for_evidence (
  id          bigint generated always as identity primary key,
  kind        text not null constraint good_for_evidence_kind_check check (kind in ('place', 'event')),
  item_id     uuid not null,
  tag_key     text not null references public.good_for_tags (key) on delete cascade,
  family      smallint not null check (family between 1 and 9),
  direction   text not null default 'for' check (direction in ('for', 'against')),
  weight      real not null default 1 check (weight >= 0 and weight <= 5),
  -- Who said it: a keyed fingerprint. Facts, checks and the venue's own words have no voice.
  voice_fp    text check (voice_fp ~ '^[0-9a-f]{32,128}$'),
  take_id     uuid references public.takes (id) on delete cascade,
  source_id   uuid references public.sources (id) on delete cascade,
  link        text check (link ~ '^https?://[A-Za-z0-9.-]+[A-Za-z0-9](:[0-9]+)?([/?#][^\s\\]*)?$' and char_length(link) <= 500),
  fact        text check (fact is null or ranking.goodfor_fact_ok(fact)),
  observed_at timestamptz not null,
  expires_at  timestamptz,
  created_at  timestamptz not null default now(),
  -- Takes: a pick or a reading of the Take's text. Everything from outside has a source.
  check ((family in (1, 2)) = (take_id is not null)),
  check ((family >= 4) = (source_id is not null)),
  check ((family in (4, 5, 6)) = (voice_fp is null)),
  -- Only a fact, a check or the venue's words may carry a line of ours. A check, a post and a guide
  -- carry a link.
  check ((family in (4, 5, 6)) = (fact is not null)),
  check (family not in (6, 7, 8) or link is not null),
  -- The venue's own words are shown, never counted.
  check (family <> 5 or weight = 0),
  check (expires_at is null or expires_at > observed_at),
  -- Never a Google page. Meta, TikTok and X links only as the credit link of an official-API post (family 7).
  check (link is null or link !~* '^https?://([^/?#:]*\.)?(google\.[a-z.]+|goo\.gl|g\.page|g\.co|share\.google|googleusercontent\.com|youtube\.com|youtu\.be)([:/?#]|$)'),
  check (family = 7 or link is null or link !~* '^https?://([^/?#:]*\.)?(facebook\.com|fb\.com|fb\.me|fb\.watch|m\.me|messenger\.com|instagram\.com|instagr\.am|ig\.me|threads\.net|threads\.com|whatsapp\.com|wa\.me|fbcdn\.net|cdninstagram\.com|tiktok\.com|tiktokv\.com|tiktokcdn\.com|x\.com|twitter\.com|t\.co|twimg\.com)([:/?#]|$)')
);
-- One row per voice, and one per source for a fact (the same person or source can change its mind: the row is replaced).
create unique index good_for_evidence_voice_key on public.good_for_evidence (kind, item_id, tag_key, family, direction, voice_fp)
  where voice_fp is not null;
create unique index good_for_evidence_fact_key on public.good_for_evidence (kind, item_id, tag_key, family, direction, source_id)
  where voice_fp is null;
create index good_for_evidence_item_idx on public.good_for_evidence (kind, item_id, tag_key);
create index good_for_evidence_source_idx on public.good_for_evidence (source_id) where source_id is not null;
create index good_for_evidence_take_idx on public.good_for_evidence (take_id) where take_id is not null;
create index good_for_evidence_voice_idx on public.good_for_evidence (voice_fp) where voice_fp is not null;
alter table public.good_for_evidence enable row level security;

-- Never a Google source, however the row got here.
create or replace function ranking.goodfor_evidence_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s record;
begin
  if new.source_id is not null then
    select key, name, url_or_handle into s from public.sources where id = new.source_id;
    if found and (s.key ~* 'google' or s.name ~* 'google' or s.url_or_handle ~* 'google') then
      raise exception 'good-for evidence is never taken from Google (source %)', s.key using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger a_good_for_evidence_guard before insert or update on public.good_for_evidence
  for each row execute function ranking.goodfor_evidence_guard();
-- A paused or opted-out source refuses new rows (55000), as every table that records a source.
create trigger good_for_evidence_source_switch before insert or update of source_id on public.good_for_evidence
  for each row execute function private.source_accepts_writes();

-- 4. Levels ------------------------------------------------------------------------------------------------

create table public.good_for_levels (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('place', 'event')),
  item_id       uuid not null,
  tag_key       text not null references public.good_for_tags (key) on delete cascade,
  level         text not null check (level in ('fact', 'checked', 'strong', 'likely', 'hidden')),
  confidence    real not null default 0 check (confidence between 0 and 1),
  voices        integer not null default 0 check (voices >= 0),
  families      integer not null default 0 check (families >= 0),
  share_against real not null default 0 check (share_against between 0 and 1),
  state         text not null default 'waiting' check (state in ('shown', 'waiting', 'rejected', 'hidden_reports')),
  held_until    timestamptz,
  held_voices   integer check (held_voices >= 0),          -- voices when a curator rejected it: it returns early only if they double
  decided_by    uuid references public.users (id) on delete set null,
  decided_at    timestamptz,
  worked_out_at timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (kind, item_id, tag_key)
);
create index good_for_levels_state_idx on public.good_for_levels (state, level);
create trigger good_for_levels_touch before update on public.good_for_levels
  for each row execute function public.touch_updated_at();
alter table public.good_for_levels enable row level security;

-- 5. Reports ("Not right") and samples --------------------------------------------------------------------

create table public.good_for_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.users (id) on delete cascade,
  kind        text not null check (kind in ('place', 'event')),
  item_id     uuid not null,
  tag_key     text not null references public.good_for_tags (key) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (reporter_id, kind, item_id, tag_key)
);
create index good_for_reports_item_idx on public.good_for_reports (kind, item_id, tag_key, created_at);
create index good_for_reports_age_idx on public.good_for_reports (created_at);
alter table public.good_for_reports enable row level security;

create table public.good_for_samples (
  id          uuid primary key default gen_random_uuid(),
  week        date not null check (extract(isodow from week) = 1),     -- the Monday
  kind        text not null check (kind in ('place', 'event')),
  item_id     uuid not null,
  tag_key     text not null references public.good_for_tags (key) on delete cascade,
  family      smallint not null check (family between 1 and 9),
  verdict     text check (verdict in ('right', 'wrong')),
  by_user     uuid references public.users (id) on delete set null,
  decided_at  timestamptz,
  created_at  timestamptz not null default now(),
  unique (week, kind, item_id, tag_key, family),
  check ((verdict is null) = (decided_at is null))
);
alter table public.good_for_samples enable row level security;

-- 6. Rights and row-level rules ---------------------------------------------------------------------------

revoke all on public.good_for_tags, public.good_for_evidence, public.good_for_levels,
              public.good_for_reports, public.good_for_samples from public, anon, authenticated;
grant select on public.good_for_tags to anon, authenticated;
-- Levels: named columns only. decided_by (the curator's account) and the curator's working data
-- (held_voices, held_until) are never readable by the browser roles: no public read returns a person
-- (doc 21 part 9; as b08_21 does for venue_changes.checked_by). The service key reads them all.
grant select (id, kind, item_id, tag_key, level, confidence, voices, families, share_against, state,
              decided_at, worked_out_at, created_at, updated_at)
  on public.good_for_levels to anon, authenticated;
grant select on public.good_for_reports to authenticated;
grant select, insert, update, delete on public.good_for_tags, public.good_for_evidence, public.good_for_levels,
  public.good_for_reports, public.good_for_samples to service_role;

-- The ten tags: everyone reads the ones that are on.
create policy good_for_tags_read on public.good_for_tags for select to anon, authenticated
  using (enabled or private.is_staff());

-- Levels: the public reads only a shown Fact, Checked, Strong or Likely, for a live item and an
-- enabled tag. Waiting, rejected, hidden-on-reports and Hidden are never readable.
create policy good_for_levels_public on public.good_for_levels for select to anon, authenticated
  using (state = 'shown' and level in ('fact', 'checked', 'strong', 'likely')
         and case kind when 'place' then private.place_is_live(item_id) else private.event_is_live(item_id) end
         and exists (select 1 from public.good_for_tags t where t.key = tag_key and t.enabled));

-- Reports: the reporter reads their own; staff read all. Writes go through the API (service key).
create policy good_for_reports_read on public.good_for_reports for select to authenticated
  using (reporter_id = auth.uid() or private.is_staff(array['curator', 'ops', 'founder']));

-- Evidence and samples have no policy: no app role reads or writes them.

-- 7. The one door for evidence rows -------------------------------------------------------------------------

-- batch: a JSON array of {kind, item_id, tag, family, direction?, weight?, voice_fp?, take_id?, source_id?,
-- link?, fact?, observed_at, expires_at?}. Any other key (a caption, post text, review words, a title) is
-- refused for the whole batch (22023), as is a row from a Google source (23514) or a family that is switched
-- off (55000). A paused or opted-out source is refused by the source switch (55000). Rows for an item or tag
-- that does not exist are skipped and counted. Re-sending a row replaces it. Returns {"written": n, "skipped": n}.
create or replace function ranking.goodfor_evidence_write(batch jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  allowed constant text[] := array['kind', 'item_id', 'tag', 'family', 'direction', 'weight', 'voice_fp', 'take_id',
                                   'source_id', 'link', 'fact', 'observed_at', 'expires_at'];
  fams jsonb := coalesce(private.config_value('goodfor.families') -> 'families', '{}'::jsonb);
  e jsonb;
  k text;
  fam text;
  total integer;
  written integer := 0;
begin
  if jsonb_typeof(batch) is distinct from 'array' then
    raise exception 'goodfor_evidence_write expects a JSON array' using errcode = '22023';
  end if;
  total := jsonb_array_length(batch);
  for e in select value from jsonb_array_elements(batch) loop
    if jsonb_typeof(e) <> 'object' then
      raise exception 'every evidence row must be an object' using errcode = '22023';
    end if;
    for k in select jsonb_object_keys(e) loop
      if not (k = any (allowed)) then
        raise exception 'good-for evidence holds tag, direction, link, date and our own fact line only: "%" is not allowed', k
          using errcode = '22023';
      end if;
    end loop;
    if (e ->> 'observed_at') is null or (e ->> 'observed_at')::timestamptz > now() + interval '5 minutes' then
      raise exception 'observed_at is required and cannot be in the future' using errcode = '22023';
    end if;
    fam := e ->> 'family';
    if fam is null or fam !~ '^[1-9]$' then
      raise exception 'family must be 1 to 9' using errcode = '22023';
    end if;
    if coalesce((fams -> fam ->> 'on')::boolean, false) is not true then
      raise exception 'good-for family % is switched off', fam using errcode = 'object_not_in_prerequisite_state';
    end if;
  end loop;

  -- One statement: voices (one row each) and facts (one row per source) are two different keys.
  with i as materialized (
    select x.kind, x.item_id, x.tag as tag_key, x.family, coalesce(x.direction, 'for') as direction,
           coalesce(x.weight, case when x.family = 5 then 0 else 1 end) as weight,
           x.voice_fp, x.take_id, x.source_id, x.link, x.fact, x.observed_at, x.expires_at
      from jsonb_to_recordset(batch) as x(kind text, item_id uuid, tag text, family smallint, direction text, weight real,
                                          voice_fp text, take_id uuid, source_id uuid, link text, fact text,
                                          observed_at timestamptz, expires_at timestamptz)
     where exists (select 1 from public.good_for_tags t where t.key = x.tag and t.enabled)
       and ((x.kind = 'place' and exists (select 1 from public.places p where p.id = x.item_id and p.listing_status <> 'removed'))
         or (x.kind = 'event' and exists (select 1 from public.events v where v.id = x.item_id and v.listing_status <> 'removed')))
  ), by_voice as (
    insert into public.good_for_evidence as o (kind, item_id, tag_key, family, direction, weight, voice_fp, take_id, source_id,
                                               link, fact, observed_at, expires_at)
    select i.kind, i.item_id, i.tag_key, i.family, i.direction, i.weight, i.voice_fp, i.take_id, i.source_id, i.link, i.fact,
           i.observed_at, i.expires_at
      from (select distinct on (kind, item_id, tag_key, family, direction, voice_fp) * from i where voice_fp is not null
             order by kind, item_id, tag_key, family, direction, voice_fp, observed_at desc) i
    on conflict (kind, item_id, tag_key, family, direction, voice_fp) where voice_fp is not null do update set
      weight = excluded.weight, take_id = excluded.take_id, source_id = excluded.source_id, link = excluded.link,
      fact = excluded.fact, observed_at = greatest(o.observed_at, excluded.observed_at), expires_at = excluded.expires_at
    returning 1
  ), by_fact as (
    insert into public.good_for_evidence as o (kind, item_id, tag_key, family, direction, weight, voice_fp, take_id, source_id,
                                               link, fact, observed_at, expires_at)
    select i.kind, i.item_id, i.tag_key, i.family, i.direction, i.weight, i.voice_fp, i.take_id, i.source_id, i.link, i.fact,
           i.observed_at, i.expires_at
      from (select distinct on (kind, item_id, tag_key, family, direction, source_id) * from i where voice_fp is null
             order by kind, item_id, tag_key, family, direction, source_id, observed_at desc) i
    on conflict (kind, item_id, tag_key, family, direction, source_id) where voice_fp is null do update set
      weight = excluded.weight, link = excluded.link, fact = excluded.fact,
      observed_at = greatest(o.observed_at, excluded.observed_at), expires_at = excluded.expires_at
    returning 1
  )
  select (select count(*) from by_voice) + (select count(*) from by_fact) into written;

  return jsonb_build_object('written', written, 'skipped', total - written);
end $$;

-- 8. The public-safe evidence read ------------------------------------------------------------------------

-- The evidence rows the public sheet may count: not expired, and from a source that is on.
create or replace function ranking.goodfor_readable_rows(p_kind text, p_item uuid, p_tag text)
returns table (id bigint, family smallint, direction text, voice_fp text, link text, fact text, observed_at timestamptz, source_name text)
language sql stable security definer set search_path = '' as $$
  select e.id, e.family, e.direction, e.voice_fp, e.link, e.fact, e.observed_at, s.name
    from public.good_for_evidence e left join public.sources s on s.id = e.source_id
   where e.kind = p_kind and e.item_id = p_item and e.tag_key = p_tag
     and (e.expires_at is null or e.expires_at > now())
     and (e.source_id is null or (not s.paused and not s.opted_out))
$$;

-- What the "Why good for..." sheet shows for one chip: per family a count, links and dates. Nothing for a
-- chip that is not shown to the public (Hidden, waiting, rejected, hidden on reports, switched off, item
-- not live): the answer is null and the route says "not found". Never returns a person, a crew, a
-- fingerprint, a Take or a booking. A family line shows only when its count reaches its floor and the
-- family is on. The venue's own words come back apart ("venue_says"), never as a line that counts.
create or replace function ranking.goodfor_evidence_public(p_kind text, p_item uuid, p_tag text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  lv public.good_for_levels;
  fams jsonb := coalesce(private.config_value('goodfor.families') -> 'families', '{}'::jsonb);
  v_lines jsonb;
  v_against integer;
  v_venue jsonb;
begin
  select l.* into lv
    from public.good_for_levels l join public.good_for_tags t on t.key = l.tag_key and t.enabled
   where l.kind = p_kind and l.item_id = p_item and l.tag_key = p_tag
     and l.state = 'shown' and l.level in ('fact', 'checked', 'strong', 'likely')
     and case l.kind when 'place' then private.place_is_live(l.item_id) else private.event_is_live(l.item_id) end;
  if not found then
    return null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'family', per.family, 'count', per.n, 'last_seen', per.last_seen,
           'links', (select coalesce(jsonb_agg(l.j order by l.seen desc), '[]'::jsonb) from (
                       select jsonb_build_object('url', r.link, 'source', max(r.source_name), 'on', max(r.observed_at)::date) as j,
                              max(r.observed_at) as seen
                         from ranking.goodfor_readable_rows(p_kind, p_item, p_tag) r
                        where r.family = per.family and r.direction = 'for' and r.link is not null
                        group by r.link order by max(r.observed_at) desc limit 5) l),
           'facts', (select coalesce(jsonb_agg(jsonb_build_object('fact', r.fact, 'on', r.observed_at::date) order by r.observed_at desc), '[]'::jsonb)
                       from ranking.goodfor_readable_rows(p_kind, p_item, p_tag) r where r.family = per.family and r.direction = 'for' and r.fact is not null)
         ) order by per.family), '[]'::jsonb)
    into v_lines
    from (select r.family, count(distinct coalesce(r.voice_fp, 'fact:' || r.id::text)) as n, max(r.observed_at)::date as last_seen
            from ranking.goodfor_readable_rows(p_kind, p_item, p_tag) r where r.direction = 'for' and r.family <> 5 group by r.family) per
   where coalesce((fams -> per.family::text ->> 'on')::boolean, false)
     and per.n >= coalesce((fams -> per.family::text ->> 'floor')::integer, 1);

  select count(distinct r.voice_fp) into v_against
    from ranking.goodfor_readable_rows(p_kind, p_item, p_tag) r where r.direction = 'against' and r.family in (1, 2);

  select coalesce(jsonb_agg(jsonb_build_object('fact', r.fact, 'on', r.observed_at::date) order by r.observed_at desc), '[]'::jsonb)
    into v_venue from ranking.goodfor_readable_rows(p_kind, p_item, p_tag) r where r.family = 5;

  return jsonb_build_object('kind', p_kind, 'item_id', p_item, 'tag', p_tag, 'level', lv.level,
                            'confidence', lv.confidence, 'voices', lv.voices, 'families', lv.families,
                            'share_against', lv.share_against, 'worked_out_at', lv.worked_out_at,
                            'lines', v_lines, 'against', coalesce(v_against, 0), 'venue_says', v_venue);
end $$;

-- 9. Reports ("Not right") -------------------------------------------------------------------------------

-- One report per person, item and tag; a second one changes nothing. Only a chip the public can see
-- can be reported. Rate limits are the API's. Returns {"id": ..., "added": true|false}.
create or replace function ranking.goodfor_report_add(p_user uuid, p_kind text, p_item uuid, p_tag text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_added boolean := true;
begin
  if p_user is null or not exists (select 1 from public.users u where u.id = p_user and u.status = 'active') then
    raise exception 'a signed-in member is required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.good_for_levels l join public.good_for_tags t on t.key = l.tag_key and t.enabled
                  where l.kind = p_kind and l.item_id = p_item and l.tag_key = p_tag
                    and l.state = 'shown' and l.level in ('fact', 'checked', 'strong', 'likely')
                    and case l.kind when 'place' then private.place_is_live(l.item_id) else private.event_is_live(l.item_id) end) then
    raise exception 'no such chip' using errcode = 'P0002';
  end if;
  insert into public.good_for_reports (reporter_id, kind, item_id, tag_key) values (p_user, p_kind, p_item, p_tag)
  on conflict (reporter_id, kind, item_id, tag_key) do nothing
  returning id into v_id;
  if v_id is null then
    v_added := false;
    select r.id into v_id from public.good_for_reports r
     where r.reporter_id = p_user and r.kind = p_kind and r.item_id = p_item and r.tag_key = p_tag;
  end if;
  return jsonb_build_object('id', v_id, 'added', v_added);
end $$;

-- A person withdraws their own report. Anyone else's is untouched. True when a row went.
create or replace function ranking.goodfor_report_withdraw(p_user uuid, p_report uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.good_for_reports where id = p_report and reporter_id = p_user;
  return found;
end $$;

-- Reports older than the keep time (180 days) leave. Called by the nightly retention sweep.
create or replace function ranking.goodfor_reports_sweep() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
  keep integer := coalesce((private.config_value('goodfor.families') -> 'reports' ->> 'keep_days')::integer, 180);
begin
  delete from public.good_for_reports where created_at < now() - make_interval(days => keep);
  get diagnostics n = row_count;
  return n;
end $$;

-- 10. Staff: decide, list, sample ------------------------------------------------------------------------

-- confirm: waiting or hidden on reports -> shown (a Hidden level cannot be confirmed).
-- reject: waiting, hidden on reports or shown -> rejected; hidden for the reject time (90 days) unless the
--   evidence for it doubles (held_voices keeps the voices it had).
-- hold: waiting -> waiting, looked at again after the hold time. A reason is required for reject and hold.
-- Same rules as every console action: role checked, row locked, state checked, one audit row.
create or replace function private.admin_goodfor_decide(p_actor uuid, p_level uuid, p_decision text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  cur jsonb := coalesce(private.config_value('goodfor.families') -> 'curator', '{}'::jsonb);
  l public.good_for_levels;
  v_state text;
  v_until timestamptz;
  v_reason text;
begin
  if p_decision not in ('confirm', 'reject', 'hold') then
    raise exception 'decision must be confirm, reject or hold' using errcode = '22023';
  end if;
  select * into l from public.good_for_levels where id = p_level for update;
  if not found then
    raise exception 'good-for level not found' using errcode = 'P0002';
  end if;
  if p_decision = 'confirm' then
    if l.state not in ('waiting', 'hidden_reports') then
      raise exception 'this chip is already decided (%)', l.state using errcode = '55000';
    end if;
    if l.level not in ('fact', 'checked', 'strong', 'likely') then
      raise exception 'a Hidden level cannot be confirmed' using errcode = '55000';
    end if;
    if p_reason is not null then
      v_reason := private.admin_need_reason(p_reason);
    end if;
    v_state := 'shown';
    v_until := null;
  elsif p_decision = 'reject' then
    if l.state not in ('waiting', 'hidden_reports', 'shown') then
      raise exception 'this chip is already rejected' using errcode = '55000';
    end if;
    v_reason := private.admin_need_reason(p_reason);
    v_state := 'rejected';
    v_until := now() + make_interval(days => coalesce((cur ->> 'reject_hold_days')::integer, 90));
  else
    if l.state <> 'waiting' then
      raise exception 'only a waiting chip can be held (%)', l.state using errcode = '55000';
    end if;
    v_reason := private.admin_need_reason(p_reason);
    v_state := 'waiting';
    v_until := now() + make_interval(days => coalesce((cur ->> 'hold_days')::integer, 7));
  end if;
  update public.good_for_levels
     set state = v_state, held_until = v_until,
         held_voices = case when p_decision = 'reject' then l.voices else held_voices end,
         decided_by = p_actor, decided_at = now()
   where id = p_level;
  perform private.admin_log('goodfor.' || p_decision, 'good_for_levels', p_level::text, v_role,
                            jsonb_build_object('kind', l.kind, 'item_id', l.item_id, 'tag', l.tag_key, 'level', l.level,
                                               'from', l.state, 'to', v_state, 'reason', v_reason));
  return jsonb_build_object('id', p_level, 'state', v_state, 'held_until', v_until);
end $$;

-- The curator's list: chips in one state with their numbers and how many people said "Not right". No voice.
create or replace function private.admin_goodfor_list(p_actor uuid, p_state text default 'waiting', p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
begin
  if p_state not in ('shown', 'waiting', 'rejected', 'hidden_reports') then
    raise exception 'unknown state' using errcode = '22023';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(t)) from (
    select l.id, l.kind, l.item_id,
           coalesce((select p.name from public.places p where l.kind = 'place' and p.id = l.item_id),
                    (select e.title from public.events e where l.kind = 'event' and e.id = l.item_id)) as item_name,
           l.tag_key as tag, l.level, l.confidence, l.voices, l.families, l.share_against, l.state, l.held_until,
           l.worked_out_at,
           (select count(*)::integer from public.good_for_reports r
             where r.kind = l.kind and r.item_id = l.item_id and r.tag_key = l.tag_key) as reports
      from public.good_for_levels l
     where l.state = p_state
     order by reports desc, l.worked_out_at desc
     limit least(greatest(coalesce(p_limit, 100), 1), 500)) t), '[]'::jsonb);
end $$;

-- The weekly sample. With no sample given: the week's list (default: the latest week) and the share right per
-- family. With a sample and a verdict ('right' or 'wrong'): records it once, with who and when, one audit row.
create or replace function private.admin_goodfor_sample(p_actor uuid, p_sample uuid default null, p_verdict text default null,
                                                         p_week date default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  s public.good_for_samples;
  v_week date;
begin
  if p_sample is null then
    v_week := coalesce(p_week, (select max(week) from public.good_for_samples));
    return jsonb_build_object(
      'week', v_week,
      'samples', coalesce((select jsonb_agg(to_jsonb(t) order by t.family, t.item_name) from (
          select x.id, x.kind, x.item_id,
                 coalesce((select p.name from public.places p where x.kind = 'place' and p.id = x.item_id),
                          (select e.title from public.events e where x.kind = 'event' and e.id = x.item_id)) as item_name,
                 x.tag_key as tag, x.family, x.verdict, x.decided_at
            from public.good_for_samples x where x.week = v_week) t), '[]'::jsonb),
      'precision', coalesce((select jsonb_agg(jsonb_build_object(
          'family', f.family, 'right', f.r, 'wrong', f.w,
          'share_right', case when f.r + f.w = 0 then null else round(f.r::numeric / (f.r + f.w), 3) end) order by f.family)
        from (select x.family, count(*) filter (where x.verdict = 'right') as r, count(*) filter (where x.verdict = 'wrong') as w
                from public.good_for_samples x where x.week = v_week group by x.family) f), '[]'::jsonb));
  end if;
  if p_verdict not in ('right', 'wrong') then
    raise exception 'verdict must be right or wrong' using errcode = '22023';
  end if;
  select * into s from public.good_for_samples where id = p_sample for update;
  if not found then
    raise exception 'sample not found' using errcode = 'P0002';
  end if;
  if s.verdict is not null then
    raise exception 'this sample already has a verdict' using errcode = '55000';
  end if;
  update public.good_for_samples set verdict = p_verdict, by_user = p_actor, decided_at = now() where id = p_sample;
  perform private.admin_log('goodfor.sample', 'good_for_samples', p_sample::text, v_role,
                            jsonb_build_object('week', s.week, 'kind', s.kind, 'item_id', s.item_id, 'tag', s.tag_key,
                                               'family', s.family, 'verdict', p_verdict));
  return jsonb_build_object('id', p_sample, 'verdict', p_verdict);
end $$;

-- 11. Purge, takedown, removal, Takes and accounts ------------------------------------------------------------

-- Hide the levels of the given item and tags until the level refresh (pbp46) works them out again.
create or replace function ranking.goodfor_hide_levels(p_kind text, p_item uuid, p_tags text[] default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  update public.good_for_levels
     set level = 'hidden', confidence = 0, voices = 0, families = 0, share_against = 0, worked_out_at = now()
   where kind = p_kind and item_id = p_item and level <> 'hidden' and (p_tags is null or tag_key = any (p_tags));
  get diagnostics n = row_count;
  return n;
end $$;

-- A purge of a source deletes its evidence in the same transaction (private.purge_source starts by writing
-- its purge_runs row) and hides every level that had evidence from it: no shown chip rests on a purged source.
create or replace function ranking.on_purge_run_goodfor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with gone as (
    delete from public.good_for_evidence e where e.source_id = new.source_id returning e.kind, e.item_id, e.tag_key)
  update public.good_for_levels l
     set level = 'hidden', confidence = 0, voices = 0, families = 0, share_against = 0, worked_out_at = now()
   where l.level <> 'hidden'
     and exists (select 1 from gone g where g.kind = l.kind and g.item_id = l.item_id and g.tag_key = l.tag_key);
  return null;
end $$;
create trigger pbp41_purge_goodfor after insert on public.purge_runs
  for each row execute function ranking.on_purge_run_goodfor();

-- Takedown and opt-out by domain or URL. Every path that records one writes public.source_optouts
-- (private.admin_add_optout, which main's private.activity_takedown('all_from_domain', ...) also calls),
-- so that table is the hook. Same matching rules as main's activity_host_in_domain: lower case, www.
-- stripped, a plain-text suffix compare on the host, no wildcards. Defined here under good-for names.

-- The host of a link ("https://www.Example.com:8080/a?b" gives "www.example.com").
create or replace function ranking.goodfor_link_host(u text) returns text
language sql immutable set search_path = '' as $$
  select lower(substring(u from '^(?:[a-zA-Z][a-zA-Z0-9+.-]*://)?(?:[^/@?#]*@)?([^/:?#]+)'))
$$;

-- Is this host the domain or a subdomain of it? The domain may be given as a link or with www.
create or replace function ranking.goodfor_host_in_domain(h text, dom text) returns boolean
language sql immutable set search_path = '' as $$
  select h is not null and d <> '' and (h = d or right(h, length(d) + 1) = '.' || d)
    from (select regexp_replace(regexp_replace(lower(btrim(dom)), '^(https?://)?(www\.)?', ''), '[/:?#].*$', '') as d) x
$$;

-- One page, compared as plain text: lower case; no scheme (optional), no www., no :80 or :443, no fragment, no closing
-- slash. The query stays, as it names the page (?p=1 is not ?p=2), but without tracking parameters (utm_*, fbclid, gclid)
-- and with the other parameters sorted, so their order does not matter.
create or replace function ranking.goodfor_url_key(u text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(regexp_replace(s.path, '^(https?://)?(www\.)?', ''), '^([^/:]+):(80|443)(/|$)', '\1\3'), '/+$', '')
         || coalesce('?' || nullif((select string_agg(p, '&' order by p)
                                      from unnest(string_to_array(s.q, '&')) p
                                     where p <> '' and p !~ '^(utm_[^=]*|fbclid|gclid)(=|$)'), ''), '')
    from (select split_part(split_part(lower(btrim(u)), '#', 1), '?', 1) as path,
                 nullif(substring(split_part(lower(btrim(u)), '#', 1) from '\?(.*)$'), '') as q) s
$$;

-- Does this link fall under a domain or URL opt-out? Returns the pattern, or null.
create or replace function ranking.goodfor_link_optout(p_link text) returns text
language sql stable security definer set search_path = '' as $$
  select o.pattern
    from public.source_optouts o
   where p_link is not null
     and ((o.scope = 'domain' and ranking.goodfor_host_in_domain(ranking.goodfor_link_host(p_link), o.pattern))
       or (o.scope = 'url' and ranking.goodfor_url_key(p_link) = ranking.goodfor_url_key(o.pattern)))
   limit 1
$$;

-- Delete the evidence whose link falls under one opt-out, and hide the levels it touched (as a purge does).
create or replace function ranking.goodfor_apply_optout(p_scope text, p_pattern text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer := 0;
  r record;
begin
  if p_scope not in ('domain', 'url') then
    return 0;
  end if;
  for r in
    with gone as (
      delete from public.good_for_evidence e
       where e.link is not null
         and case p_scope when 'domain' then ranking.goodfor_host_in_domain(ranking.goodfor_link_host(e.link), p_pattern)
                          else ranking.goodfor_url_key(e.link) = ranking.goodfor_url_key(p_pattern) end
      returning e.kind, e.item_id, e.tag_key)
    select kind, item_id, array_agg(distinct tag_key) as tags, count(*) as c from gone group by kind, item_id
  loop
    perform ranking.goodfor_hide_levels(r.kind, r.item_id, r.tags);
    n := n + r.c;
  end loop;
  return n;
end $$;

create or replace function ranking.goodfor_on_optout() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform ranking.goodfor_apply_optout(new.scope, new.pattern);
  return null;
end $$;
create trigger pbp41_optout_goodfor after insert or update of pattern, scope on public.source_optouts
  for each row when (new.scope in ('domain', 'url'))
  execute function ranking.goodfor_on_optout();

-- No link on an opted-out domain or URL may be written, by any source, insert or update (55000).
create or replace function ranking.goodfor_refuse_optout_link() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  hit text;
begin
  hit := ranking.goodfor_link_optout(new.link);
  if hit is not null then
    raise exception 'the link is under a removal (%): it cannot be added', hit using errcode = 'object_not_in_prerequisite_state';
  end if;
  return new;
end $$;
create trigger good_for_evidence_link_optout before insert or update of link on public.good_for_evidence
  for each row when (new.link is not null)
  execute function ranking.goodfor_refuse_optout_link();

-- Opt-outs that exist already take effect now.
select ranking.goodfor_apply_optout(o.scope, o.pattern) from public.source_optouts o where o.scope in ('domain', 'url');

-- Removing (or deleting) a place or an event deletes its evidence, reports, samples and levels.
create or replace function ranking.goodfor_item_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_kind text := case tg_table_name when 'places' then 'place' else 'event' end;
  v_id uuid := case tg_op when 'DELETE' then old.id else new.id end;
begin
  delete from public.good_for_evidence where kind = v_kind and item_id = v_id;
  delete from public.good_for_reports where kind = v_kind and item_id = v_id;
  delete from public.good_for_samples where kind = v_kind and item_id = v_id;
  delete from public.good_for_levels where kind = v_kind and item_id = v_id;
  return null;
end $$;
create trigger places_pbp41_removed after update of listing_status on public.places
  for each row when (new.listing_status = 'removed' and old.listing_status is distinct from 'removed')
  execute function ranking.goodfor_item_removed();
create trigger places_pbp41_deleted after delete on public.places
  for each row execute function ranking.goodfor_item_removed();
create trigger events_pbp41_removed after update of listing_status on public.events
  for each row when (new.listing_status = 'removed' and old.listing_status is distinct from 'removed')
  execute function ranking.goodfor_item_removed();
create trigger events_pbp41_deleted after delete on public.events
  for each row execute function ranking.goodfor_item_removed();

-- A Take that is deleted, not live any more, or loses a tag takes its evidence with it. (A hard delete is
-- the foreign key's cascade.)
create or replace function ranking.goodfor_take_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null or new.status <> 'live' then
    delete from public.good_for_evidence where take_id = new.id;
  elsif new.tags is distinct from old.tags then
    delete from public.good_for_evidence e
     where e.take_id = new.id and e.family = 1
       and not exists (select 1 from jsonb_object_keys(coalesce(private.config_value('goodfor') -> 'take_tags' -> e.tag_key, '{}'::jsonb)) s(slug)
                        where s.slug = any (new.tags));
  end if;
  return null;
end $$;
create trigger takes_pbp41_changed after update of status, deleted_at, tags on public.takes
  for each row execute function ranking.goodfor_take_changed();

-- A person who sets their Takes to friends or only me gives no evidence: its count would show what they
-- chose not to show.
create or replace function ranking.goodfor_takes_audience() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.good_for_evidence e using public.takes t where e.take_id = t.id and t.author_id = new.user_id;
  return null;
end $$;
create trigger user_profiles_pbp41_audience after insert or update of privacy on public.user_profiles
  for each row when (coalesce(new.privacy ->> 'takes', 'everyone') <> 'everyone')
  execute function ranking.goodfor_takes_audience();

-- Account deletion. Reports go with the account (foreign key). Evidence keyed to the person goes too: with no
-- Take it is deleted; with a Take that is kept as "Former user" the row stays, re-keyed to the Take, so
-- nothing links it to the person. A deleted Take took its rows already.
create or replace function ranking.goodfor_user_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  fp text := ranking.goodfor_voice('person', old.id::text);
begin
  delete from public.good_for_evidence where voice_fp = fp and take_id is null;
  update public.good_for_evidence set voice_fp = ranking.goodfor_voice('take', take_id::text)
   where voice_fp = fp and take_id is not null;
  return old;
end $$;
create trigger users_pbp41_deleted before delete on public.users
  for each row execute function ranking.goodfor_user_deleted();

-- Retention: the nightly sweep as built (private.retention_sweep, b08_09) with one step more: reports older than
-- 180 days leave.
create or replace function private.retention_sweep()
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  rep jsonb := '{}'::jsonb;
  step record;
begin
  perform set_config('tonightly.audit_retention', 'on', true);   -- lets the 7-year proof rules run
  for step in select * from (values
    -- Accounts marked for deletion are completed at the next nightly run: well inside the 14 days
    -- of reg. 12 (Data Protection (General) Regulations 2021). The API sets deleted_at on request.
    -- Each account is deleted on its own, so one that fails does not hold the others back; what is
    -- still due afterwards is reported as failed.
    ('users.deleted', $q$select private.delete_due_accounts()$q$),
    ('users.deletion_failed', $q$select count(*) from public.users where deleted_at is not null and deleted_at <= now()$q$),
    -- Places and sources
    ('place_sources.raw_facts', $q$update public.place_sources set raw_facts = '{}'::jsonb
        where fetched_at < now() - interval '24 months' and raw_facts <> '{}'::jsonb$q$),
    ('place_review_excerpts', $q$select private.delete_switched_off_excerpts()$q$),
    ('menus', $q$delete from public.menus m using (select id, row_number() over (partition by place_id order by fetched_at desc) as rn
        from public.menus) r where m.id = r.id and r.rn > 5$q$),
    ('deals', $q$delete from public.deals where valid_to < current_date - interval '12 months'$q$),
    ('venue_claims', $q$delete from public.venue_claims where ended_at < now() - interval '7 years'$q$),
    ('venue_messaging_optins', $q$delete from public.venue_messaging_optins where opted_out_at < now() - interval '7 years'$q$),
    -- Site forms (B05): the waitlist goes 90 days after launch unless the person joined; contact
    -- details on claims, events and takedowns go 12 months after the last contact.
    ('waitlist', $q$delete from public.waitlist where converted_user_id is null
        and exists (select 1 from public.cities c where c.launched_on is not null
                    and c.launched_on + coalesce((private.config_value('waitlist.keep_days_after_launch') #>> '{}')::int, 90) < current_date)$q$),
    ('venue_claims.contact', $q$update public.venue_claims set contact_enc = null, contact_hash = null
        where channel = 'site' and contact_enc is not null and updated_at < now() - interval '12 months'$q$),
    ('event_submissions.contact', $q$update public.event_submissions set contact_enc = null, contact_hash = null
        where channel = 'site' and contact_enc is not null and updated_at < now() - interval '12 months'$q$),
    ('takedown_requests.contact', $q$update public.takedown_requests set requester_contact_enc = null, contact_hash = null
        where requester_contact_enc is not null and state in ('removed', 'corrected', 'rejected')
          and updated_at < now() - interval '12 months'$q$),
    -- Events
    ('event_submissions.poster_path', $q$update public.event_submissions set poster_path = null
        where poster_path is not null and not consent_reuse_poster and decided_at < now() - interval '30 days'$q$),
    -- People
    ('devices', $q$delete from public.devices where last_seen < now() - interval '90 days'$q$),
    ('data_requests', $q$delete from public.data_requests where created_at < now() - interval '3 years'$q$),
    ('consents', $q$delete from public.consents where created_at < now() - interval '7 years'$q$),
    ('user_approvals', $q$delete from public.user_approvals where created_at < now() - interval '7 years'$q$),
    -- Plans: private needs 30 days after the date; party answers and the address 90 days after;
    -- chat 12 months after; the Plan 12 months after unless saved as a memory.
    ('plan_private_needs', $q$delete from public.plan_private_needs n using public.plans p
        where p.id = n.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - 30$q$),
    ('party_rsvps', $q$delete from public.party_rsvps r using public.plans p
        where p.id = r.plan_id and not p.saved_as_memory and coalesce(p.plan_date, p.created_at::date) < current_date - 90$q$),
    ('party_details.answers_and_address', $q$update public.party_details d set questions = '[]'::jsonb, private_address_enc = null
        from public.plans p where p.id = d.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - 90
          and (d.questions <> '[]'::jsonb or d.private_address_enc is not null)$q$),
    ('plan_messages', $q$delete from public.plan_messages m using public.plans p
        where p.id = m.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - interval '12 months'$q$),
    ('plans', $q$delete from public.plans
        where not saved_as_memory and coalesce(plan_date, created_at::date) < current_date - interval '12 months'$q$),
    ('crews.deleted', $q$delete from public.crews where deleted_at < now() - interval '14 days'$q$),
    -- Bookings and payments
    ('booking_messages.body', $q$update public.booking_messages set body = null
        where body is not null and created_at < now() - interval '90 days'$q$),
    ('bookings', $q$delete from public.bookings where created_at < now() - interval '24 months'$q$),
    ('job_timers', $q$delete from public.job_timers where fired_at < now() - interval '30 days'$q$),
    ('square_ups', $q$delete from public.square_ups where created_at < now() - interval '24 months'$q$),
    ('refunds', $q$delete from public.refunds where created_at < now() - interval '7 years'$q$),
    ('payment_txn_refs', $q$delete from public.payment_txn_refs where delete_after < now()$q$),
    ('payment_intents', $q$delete from public.payment_intents i where created_at < now() - interval '7 years'
        and not exists (select 1 from public.refunds r where r.intent_id = i.id)$q$),
    -- Takes and social
    ('takes.deleted', $q$select private.hard_delete_takes(array(select id from public.takes
        where deleted_at < now() - interval '14 days'))$q$),
    ('take_drafts', $q$delete from public.take_drafts where created_at < now() - interval '7 days'$q$),
    ('visits', $q$delete from public.visits where visit_date < current_date - interval '24 months'$q$),
    ('reports', $q$delete from public.reports where created_at < now() - interval '3 years'$q$),
    ('moderation_actions', $q$delete from public.moderation_actions where created_at < now() - interval '3 years'$q$),
    -- Good-for "Not right" reports: 180 days (pbp41)
    ('good_for_reports', $q$select ranking.goodfor_reports_sweep()$q$),
    -- Notifications and messaging (opt-outs are kept: they are what stops us messaging again)
    ('notifications', $q$delete from public.notifications where created_at < now() - interval '90 days'$q$),
    ('whatsapp_messages.body', $q$update public.whatsapp_messages set body = null
        where body is not null and created_at < now() - interval '30 days'$q$),
    ('whatsapp_messages', $q$delete from public.whatsapp_messages where created_at < now() - interval '12 months'$q$),
    ('whatsapp_contacts', $q$delete from public.whatsapp_contacts
        where not opted_out and coalesce(last_inbound_at, created_at) < now() - interval '12 months'$q$),
    -- Verification and data operations
    ('discovery_runs', $q$delete from public.discovery_runs where started_at < now() - interval '12 months'$q$),
    ('candidates', $q$delete from public.candidates where (decision = 'held' and created_at < now() - interval '7 days')
        or created_at < now() - interval '12 months'$q$),
    ('verification_queue', $q$delete from public.verification_queue where created_at < now() - interval '24 months'$q$),
    ('spot_checks', $q$delete from public.spot_checks where created_at < now() - interval '24 months'$q$),
    ('field_reports', $q$delete from public.field_reports where created_at < now() - interval '12 months'$q$),
    ('takedown_requests', $q$delete from public.takedown_requests where created_at < now() - interval '7 years'$q$),
    ('purge_runs', $q$delete from public.purge_runs where created_at < now() - interval '7 years'$q$),
    ('warehouse_tombstones', $q$delete from public.warehouse_tombstones where exported_at < now() - interval '90 days'$q$),
    -- Agents and caches
    ('ask_texts', $q$delete from public.ask_texts where created_at < now() - interval '90 days'$q$),
    ('agent_runs', $q$delete from public.agent_runs where started_at < now() - interval '12 months'$q$),
    ('usage_counters', $q$delete from public.usage_counters where day < current_date - interval '13 months'$q$),
    ('answer_cache', $q$delete from public.answer_cache where expires_at < now()$q$),
    ('page_cache', $q$delete from public.page_cache where fetched_at < now() - interval '24 hours'$q$),
    -- Files already deleted from Storage: the record goes after 30 days. Files still waiting stay.
    ('storage_deletions', $q$delete from public.storage_deletions where done_at < now() - interval '30 days'$q$),
    -- Audit chains: 7 years, with an anchor
    ('agent_actions', $q$select private.trim_audit('agent_actions')$q$),
    ('booking_events', $q$select private.trim_audit('booking_events')$q$),
    ('payment_events', $q$select private.trim_audit('payment_events')$q$),
    ('audit_log', $q$select private.trim_audit('audit_log')$q$),
    -- Analytics: 30 days in Postgres, then make the coming days' partitions
    ('events_raw', $q$select private.drop_old_events_raw(30)$q$),
    ('events_raw_partitions_made', $q$select private.ensure_events_raw_partitions(7)$q$)
  ) as s(label, sql) loop
    begin
      rep := rep || jsonb_build_object(step.label, private.sweep_step(step.sql));
    exception when others then
      rep := rep || jsonb_build_object(step.label, 'failed: ' || sqlerrm);
    end;
  end loop;
  perform set_config('tonightly.audit_retention', 'off', true);
  perform private.log('retention_sweep', null, null, rep);
  return rep;
end $function$;

-- 12. The warehouse ----------------------------------------------------------------------------------------

-- Item, tag, level and counts. No voice, no link, no evidence.
create view wh_export.good_for_levels with (security_barrier = true) as
  select l.id, l.kind, l.item_id, case when l.kind = 'place' then l.item_id end as place_id,
         case when l.kind = 'event' then l.item_id end as event_id, l.tag_key as tag, l.level, l.confidence,
         l.voices, l.families, l.share_against, l.state, l.worked_out_at, l.created_at,
         l.worked_out_at as _changed_at
    from public.good_for_levels l;
grant select on wh_export.good_for_levels to tonightly_warehouse;

-- 13. Rights on the functions ------------------------------------------------------------------------------

revoke execute on function
  ranking.goodfor_voice(text, text), ranking.goodfor_fact_ok(text), ranking.goodfor_tag_not_sensitive(),
  ranking.goodfor_evidence_guard(), ranking.goodfor_evidence_write(jsonb), ranking.goodfor_evidence_public(text, uuid, text),
  ranking.goodfor_readable_rows(text, uuid, text),
  ranking.goodfor_report_add(uuid, text, uuid, text), ranking.goodfor_report_withdraw(uuid, uuid),
  ranking.goodfor_reports_sweep(), ranking.goodfor_hide_levels(text, uuid, text[]),
  ranking.on_purge_run_goodfor(), ranking.goodfor_item_removed(), ranking.goodfor_take_changed(),
  ranking.goodfor_takes_audience(), ranking.goodfor_user_deleted(),
  ranking.goodfor_link_host(text), ranking.goodfor_host_in_domain(text, text), ranking.goodfor_url_key(text),
  ranking.goodfor_link_optout(text), ranking.goodfor_apply_optout(text, text), ranking.goodfor_on_optout(),
  ranking.goodfor_refuse_optout_link(),
  private.admin_goodfor_decide(uuid, uuid, text, text), private.admin_goodfor_list(uuid, text, integer),
  private.admin_goodfor_sample(uuid, uuid, text, date), private.retention_sweep()
  from public, anon, authenticated, service_role;
grant execute on function
  ranking.goodfor_voice(text, text), ranking.goodfor_fact_ok(text), ranking.goodfor_evidence_write(jsonb), ranking.goodfor_evidence_public(text, uuid, text),
  ranking.goodfor_report_add(uuid, text, uuid, text), ranking.goodfor_report_withdraw(uuid, uuid),
  ranking.goodfor_reports_sweep(), ranking.goodfor_hide_levels(text, uuid, text[]),
  private.admin_goodfor_decide(uuid, uuid, text, text), private.admin_goodfor_list(uuid, text, integer),
  private.admin_goodfor_sample(uuid, uuid, text, date), private.retention_sweep()
  to service_role;

comment on table public.good_for_evidence is
  'Good-for (pbp41). Tag, direction, link, date and our own fact line only; never a caption, post, review or Take words. Service key only. Written through ranking.goodfor_evidence_write().';
comment on table public.good_for_levels is
  'Good-for (pbp41). One row per item and tag. The public reads only shown Fact, Checked, Strong or Likely rows of live items.';
comment on table public.good_for_reports is
  'Good-for (pbp41). "Not right": one per person, item and tag, kept 180 days. The reporter reads their own; staff read all.';
comment on table public.good_for_samples is
  'Good-for (pbp41). The weekly sample of shown chips and the curator verdicts. Service key only.';
