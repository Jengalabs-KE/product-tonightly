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
                                    'text_switch', 'drill')),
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
  state       text not null default 'open' check (state in ('open', 'accepted', 'rejected')),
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

do $$
declare t text;
begin
  foreach t in array array['vendor_import_runs', 'vendor_rating_holds'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()',
                   t || '_touch', t);
  end loop;
end $$;

-- 4. Purge hook ----------------------------------------------------------------------------------
-- purge_source() writes its purge_runs row after pausing the source and before deleting anything.
-- Holds carry the vendor's numbers, so they go with the purge; the vendor's candidates are deleted
-- by the purge, so their open queue rows are closed first (they would otherwise sit in the queue
-- with nothing behind them).
create or replace function private.b27_on_purge_started() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.vendor_rating_holds where source_id = new.source_id;
  update public.verification_queue q
     set state = 'decided', decision = 'reject', decided_at = now(),
         edit_diff = coalesce(q.edit_diff, '{}'::jsonb) || jsonb_build_object('closed_by', 'source purge')
   where q.state <> 'decided'
     and q.candidate_id in (select c.id from public.candidates c where c.source_id = new.source_id);
  return null;
end $$;
create trigger b27_purge_started after insert on public.purge_runs
  for each row execute function private.b27_on_purge_started();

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
create policy vendor_import_runs_staff_read on public.vendor_import_runs for select to authenticated
  using (private.is_staff(array['ops', 'curator', 'founder']));
create policy vendor_rating_holds_staff_read on public.vendor_rating_holds for select to authenticated
  using (private.is_staff(array['ops', 'curator', 'founder']));

-- Writes: the importer (service) only. Reads: staff, through the policies above.
revoke all on public.vendor_import_runs, public.vendor_rating_holds from anon, authenticated;
grant select on public.vendor_import_runs, public.vendor_rating_holds to authenticated;
grant all on public.vendor_import_runs, public.vendor_rating_holds to service_role;

revoke execute on function private.b27_on_purge_started(), private.place_vendor_ratings(uuid, char),
  private.vendor_source_on() from public, anon, authenticated, service_role;
grant execute on function private.place_vendor_ratings(uuid, char), private.vendor_source_on() to service_role;
