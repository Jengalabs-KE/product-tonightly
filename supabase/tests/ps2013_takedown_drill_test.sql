-- ps2013, plan/19 row 2.13 (T5): the takedown drill. A notice is filed in admin's tables, staff act on it
-- the way the console does, and every copy listed in plan/20 section 6.5 is checked. Then the same
-- items are loaded again and stay out. Last, one whole source is purged. Made-up places, text and
-- sources only; no real people (the people are the fixture's "Test ..." accounts).
--
--   T   place, Overture + vendor: a venue asks for it to be removed       (request R1, place)
--   K   place, Overture + vendor + partner: keeps everything not asked for; holds the excerpts and Takes
--   W   place, Overture only: its outside social counts are taken down     (request R5, social)
--   V   event at K, vendor + partner sightings: removed                    (request R4, event)
--   E2  event at K, vendor + partner sightings: keeps everything not asked for
--   X1  excerpt on K (vendor, with the same text from the partner too)     (request R2, review excerpt)
--   TK  a Take on K                                                         (request R3, Take)
--   vendor_td  the whole source is purged                                   (request R6, source)
--
-- Checks that fail only because ps209's schema change S11 is not merged (a purge does not clear buzz
-- labels and trending rows yet) are marked todo, naming ps209.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.t(name text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-000000d2013' || case name
    when 'T' then '1' when 'K' then '2' when 'W' then '3' when 'V' then '4' when 'E2' then '5'
    when 'X1' then '6' when 'X2' then '7' when 'X1b' then '8' when 'XW' then '9' when 'TK' then 'a'
    when 'TK2' then 'b' when 'XP' then 'c' when 'XT' then 'd' when 'A' then 'e' when 'XA' then 'f' when 'XB' then '0' end)::uuid
$$;
create or replace function pg_temp.r(name text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-000000d2014' || substr(name, 2, 1))::uuid
$$;

-- 0. Set-up ----------------------------------------------------------------------------------------
insert into public.sources (key, type, name, url_or_handle, licence_class) values
  ('vendor_td', 'vendor', 'Drill vendor', 'vendor-td', 'vendor'),
  ('social_td', 'social_account', 'Drill social counts', 'social-td', 'public_page'),
  ('site_td', 'site', 'Drill things-to-do site', 'https://td-site.example', 'public_page');
create or replace function pg_temp.src(k text) returns uuid language sql stable as $$
  select id from public.sources where key = k
$$;
create temp table ctx as
  select c.id as city_id, (select id from public.areas where city_id = c.id order by slug limit 1) as area_id
  from public.cities c where c.slug = 'nairobi';

-- Places: our own field values go in below, so the automatic capture is off while the rows go in.
select set_config('tonightly.recompute', 'on', true);
insert into public.places (id, name, category, location, listing_status, source_ids) values
  (pg_temp.t('T'), 'Drill Takedown Bar', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.791, -1.291), 4326)::extensions.geography,
   'live', '{"overture":"td-ov-t","vendor_td":"td-v-t"}'),
  (pg_temp.t('K'), 'Drill Keep Grill', 'food', extensions.st_setsrid(extensions.st_makepoint(36.792, -1.292), 4326)::extensions.geography,
   'live', '{"overture":"td-ov-k","vendor_td":"td-v-k"}'),
  (pg_temp.t('W'), 'Drill Quiet Cafe', 'food', extensions.st_setsrid(extensions.st_makepoint(36.793, -1.293), 4326)::extensions.geography,
   'live', '{"overture":"td-ov-w"}');
select set_config('tonightly.recompute', 'off', true);
insert into public.place_sources (place_id, source, source_id, licence, raw_facts) values
  (pg_temp.t('T'), 'overture', 'td-ov-t', 'CDLA-Permissive-2.0', '{"name":"Drill Takedown Bar"}'),
  (pg_temp.t('T'), 'vendor_td', 'td-v-t', 'vendor', '{"phone":"+000 drill vendor t"}'),
  (pg_temp.t('K'), 'overture', 'td-ov-k', 'CDLA-Permissive-2.0', '{"name":"Drill Keep Grill"}'),
  (pg_temp.t('K'), 'vendor_td', 'td-v-k', 'vendor', '{"phone":"+000 drill vendor k"}'),
  (pg_temp.t('W'), 'overture', 'td-ov-w', 'CDLA-Permissive-2.0', '{"name":"Drill Quiet Cafe"}');
insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence) values
  (pg_temp.t('T'), 'name', '"Drill Takedown Bar"', pg_temp.src('overture'), 'open', 0.8),
  (pg_temp.t('T'), 'phone', '"+000 drill vendor t"', pg_temp.src('vendor_td'), 'vendor', 0.9),
  (pg_temp.t('T'), 'website', '"https://drill-t.example"', pg_temp.src('vendor_td'), 'vendor', 0.9),
  (pg_temp.t('K'), 'name', '"Drill Keep Grill"', pg_temp.src('overture'), 'open', 0.8),
  (pg_temp.t('K'), 'phone', '"+000 drill open k"', pg_temp.src('overture'), 'open', 0.6),
  (pg_temp.t('K'), 'website', '"https://drill-k.example"', pg_temp.src('vendor_td'), 'vendor', 0.9),
  (pg_temp.t('W'), 'name', '"Drill Quiet Cafe"', pg_temp.src('overture'), 'open', 0.8);
select private.recompute_place_fields(pg_temp.t('T'));
select private.recompute_place_fields(pg_temp.t('K'));
select private.recompute_place_fields(pg_temp.t('W'));
-- The vendor's loader names itself (a place with several sources refuses an unnamed writer).
select set_config('tonightly.source', 'vendor_td', true);
update public.places set description = 'Drill vendor blurb for T' where id = pg_temp.t('T');  -- an old version
select set_config('tonightly.source', '', true);
insert into public.place_ratings_external (place_id, source_id, rating, rating_count, as_of) values
  (pg_temp.t('T'), pg_temp.src('vendor_td'), 4.2, 80, current_date),
  (pg_temp.t('K'), pg_temp.src('vendor_td'), 4.0, 60, current_date);
insert into public.place_review_excerpts (id, place_id, source_id, body, rating, market) values
  (pg_temp.t('XT'), pg_temp.t('T'), pg_temp.src('vendor_td'), 'Drill review on the bar', 4, 'KE'),
  (pg_temp.t('X1'), pg_temp.t('K'), pg_temp.src('vendor_td'), 'Drill review the reviewer wants gone', 2, 'KE'),
  (pg_temp.t('X1b'), pg_temp.t('K'), pg_temp.src('partner'), 'Drill review  the reviewer WANTS gone', 2, 'KE'),
  (pg_temp.t('X2'), pg_temp.t('K'), pg_temp.src('vendor_td'), 'Drill review that stays', 5, 'KE'),
  (pg_temp.t('XP'), pg_temp.t('K'), pg_temp.src('partner'), 'Drill partner review that stays', 4, 'KE'),
  (pg_temp.t('XW'), pg_temp.t('W'), pg_temp.src('vendor_td'), 'Drill review the reviewer wants gone', 3, 'KE'),
  (pg_temp.t('XA'), pg_temp.t('K'), pg_temp.src('vendor_td'), 'Drill second review, first of two in one notice', 3, 'KE'),
  (pg_temp.t('XB'), pg_temp.t('K'), pg_temp.src('vendor_td'), 'Drill second review, second of two in one notice', 3, 'KE');
insert into public.place_photos (place_id, outside_url, origin, source_id) values
  (pg_temp.t('T'), 'https://photos.example/drill-t', 'link_only', pg_temp.src('vendor_td'));
insert into public.deals (place_id, title, terms, source_id, listing_status) values
  (pg_temp.t('T'), 'Drill deal at T', 'Drill terms', pg_temp.src('vendor_td'), 'live'),
  (pg_temp.t('K'), 'Drill deal at K', 'Drill terms', pg_temp.src('vendor_td'), 'live');
update public.deals set terms = 'Drill terms, changed' where title = 'Drill deal at T';   -- an old version
insert into public.candidates (kind, fields, source_id) values ('place', '{}', pg_temp.src('vendor_td'));
-- Candidates matched to a listing (from the partner, so the whole-source purge below is not what clears
-- them), with made-up fields and evidence, and open queue items. T and V go; K stays.
insert into public.candidates (kind, fields, evidence, source_id, match_id, match_score, decision) values
  ('place', '{"name":"Drill Takedown Bar","phone":"+000 drill candidate t","address":"1 Drill Road, Drill Town"}',
   '{"quote":"TD-CAND-T-EVIDENCE","url":"https://partner-td.example/t","snippet":"made-up page text for T"}',
   pg_temp.src('partner'), pg_temp.t('T'), 0.9, 'queued'),
  ('place', '{"name":"Drill Keep Grill","phone":"+000 drill candidate k"}',
   '{"quote":"TD-CAND-K-EVIDENCE","url":"https://partner-td.example/k"}',
   pg_temp.src('partner'), pg_temp.t('K'), 0.9, 'queued'),
  ('event', '{"title":"Drill Takedown Night","blurb":"TD-CAND-V-FIELDS"}',
   '{"quote":"TD-CAND-V-EVIDENCE","url":"https://partner-td.example/v"}',
   pg_temp.src('partner'), pg_temp.t('V'), 0.9, 'queued');
-- The queue items are marked by their due date.
insert into public.verification_queue (candidate_id, reason_codes, due_by)
select c.id, array['closure']::text[],
       case c.match_id when pg_temp.t('T') then timestamptz '2031-01-01 00:00+00'
                       when pg_temp.t('K') then timestamptz '2031-01-02 00:00+00'
                       else timestamptz '2031-01-03 00:00+00' end
  from public.candidates c where c.match_id in (pg_temp.t('T'), pg_temp.t('K'), pg_temp.t('V'));
-- A change of state at T (its evidence is made up) and the discovery item that became it.
insert into public.venue_changes (place_id, type, source_id, evidence)
values (pg_temp.t('T'), 'closure_temporary', pg_temp.src('vendor_td'), '{"quote":"TD-VC-EVIDENCE"}');
insert into public.page_cache (url_hash, source_id) values ('td-page', pg_temp.src('vendor_td'));
update public.places set embedding = '[1,0,0]' where id in (pg_temp.t('T'), pg_temp.t('K'));

-- Events at K.
insert into public.events (id, title, starts_at, place_id, listing_status) values
  (pg_temp.t('V'), 'Drill Takedown Night', now() + interval '4 days', pg_temp.t('K'), 'live'),
  (pg_temp.t('E2'), 'Drill Keep Night', now() + interval '5 days', pg_temp.t('K'), 'live');
insert into public.event_sources (event_id, source_id, url) values
  (pg_temp.t('V'), pg_temp.src('vendor_td'), 'https://vendor-td.example/v'),
  (pg_temp.t('V'), pg_temp.src('partner'), 'https://partner-td.example/v'),
  (pg_temp.t('E2'), pg_temp.src('vendor_td'), 'https://vendor-td.example/e2'),
  (pg_temp.t('E2'), pg_temp.src('partner'), 'https://partner-td.example/e2');
update public.events set description = 'Drill blurb for V' where id = pg_temp.t('V');   -- an old version

-- B02's discovery store: one item per listing, linked to it.
insert into public.discovery_sources (id, adapter, source_type, licence, source_ref) values
  ('vendor:td', 'vendor', 'vendor', 'vendor-test', pg_temp.src('vendor_td')),
  ('partner:td', 'ical', 'partner', 'partner', pg_temp.src('partner'));
insert into public.discovery_items (id, kind, title, category, status, confidence, decision, visibility, payload,
                                    first_seen, last_checked, listing_table, listing_id) values
  ('evt_td_v', 'event', 'Drill Takedown Night', 'nightlife', 'scheduled', 0.9, 'publish', 'live', '{"blurb":"TD-V-TEXT"}',
   now(), now(), 'events', pg_temp.t('V')),
  ('evt_td_e2', 'event', 'Drill Keep Night', 'nightlife', 'scheduled', 0.9, 'publish', 'live', '{"blurb":"TD-E2-TEXT"}',
   now(), now(), 'events', pg_temp.t('E2')),
  ('plc_td_t', 'place', 'Drill Takedown Bar', 'drinks', 'open', 0.9, 'publish', 'live', '{"blurb":"TD-T-TEXT"}',
   now(), now(), 'places', pg_temp.t('T'));
insert into public.discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts) values
  ('evt_td_v', 'vendor:td', 'v1', 'https://vendor-td.example/v', 'vendor-test', now(), '{"title":"Drill Takedown Night"}'),
  ('evt_td_v', 'partner:td', 'p1', 'https://partner-td.example/v', 'partner', now(), '{"title":"Drill Takedown Night"}'),
  ('evt_td_e2', 'vendor:td', 'v2', 'https://vendor-td.example/e2', 'vendor-test', now(), '{"title":"Drill Keep Night"}'),
  ('evt_td_e2', 'partner:td', 'p2', 'https://partner-td.example/e2', 'partner', now(), '{"title":"Drill Keep Night"}'),
  ('plc_td_t', 'vendor:td', 'v3', 'https://vendor-td.example/t', 'vendor-test', now(), '{"name":"Drill Takedown Bar"}');
insert into public.discovery_history (item_id, action, detail) values
  ('evt_td_v', 'discovered', '{"quote":"TD-V-QUOTE"}'), ('evt_td_e2', 'discovered', '{"quote":"TD-E2-QUOTE"}'),
  ('plc_td_t', 'discovered', '{"quote":"TD-T-QUOTE"}');
-- The venue_change item for T (it names the change, which names the place).
insert into public.discovery_items (id, kind, title, category, status, confidence, decision, visibility, payload,
                                    first_seen, last_checked, listing_table, listing_id)
select 'chg_td_t', 'venue_change', 'Drill Takedown Bar closes for a while', 'drinks', 'open', 0.9, 'publish', 'live',
       '{"evidence":"TD-CHG-TEXT"}', now(), now(), 'venue_changes', v.id
  from public.venue_changes v where v.place_id = pg_temp.t('T');
insert into public.discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts)
values ('chg_td_t', 'vendor:td', 'v4', 'https://vendor-td.example/t-change', 'vendor-test', now(), '{"note":"TD-CHG-FACT"}');
insert into public.discovery_history (item_id, action, detail) values ('chg_td_t', 'discovered', '{"quote":"TD-CHG-QUOTE"}');

-- Things to do at T.
insert into public.activities (id, city_id, area_id, title, kind, place_id, point, listing_status)
select pg_temp.t('A'), ctx.city_id, ctx.area_id, 'Drill tasting at the bar', 'classes_and_making', pg_temp.t('T'),
       extensions.st_setsrid(extensions.st_makepoint(36.791, -1.291), 4326)::extensions.geography, 'live' from ctx;
insert into public.activity_sources (activity_id, source_id, url) values (pg_temp.t('A'), pg_temp.src('site_td'), 'https://td-site.example/tasting');

-- Takes on K: TK is taken down, TK2 stays. TK has an old version and a photo.
insert into public.takes (id, place_id, author_id, overall, body, status) values
  (pg_temp.t('TK'), pg_temp.t('K'), pg_temp.uid('alice'), 2.0, 'Drill first draft of the Take', 'live'),
  (pg_temp.t('TK2'), pg_temp.t('K'), pg_temp.uid('bob'), 4.0, 'Drill Take that stays', 'live');
update public.takes set body = 'Drill Take text named in the notice', tags = '{}' where id = pg_temp.t('TK');
insert into public.take_media (take_id, storage_path) values (pg_temp.t('TK'), 'takes/drill/tk-1.jpg');

-- Social counts (outside buzz), the label and the trending lists.
create or replace function pg_temp.obs(p_kind text, p_item uuid, p_source text, p_voice text) returns void language sql as $$
  insert into ranking.buzz_observations (kind, item_id, source_id, family, channel, day, voice_key, voices, mentions, observed_at)
  values (p_kind, p_item, pg_temp.src(p_source), 'instagram', 'mention', current_date, p_voice, 1, 1, now() - interval '1 hour')
$$;
select pg_temp.obs('place', pg_temp.t('T'), 'social_td', 'aaaaaaaaaaaaaaa1');
select pg_temp.obs('place', pg_temp.t('W'), 'social_td', 'aaaaaaaaaaaaaaa2');
select pg_temp.obs('place', pg_temp.t('K'), 'social_td', 'aaaaaaaaaaaaaaa3');
select pg_temp.obs('place', pg_temp.t('K'), 'vendor_td', 'aaaaaaaaaaaaaaa4');
select pg_temp.obs('event', pg_temp.t('V'), 'social_td', 'aaaaaaaaaaaaaaa5');
insert into ranking.buzz (kind, id, city_id, label, mentions, families, by_family, score, week_points, baseline, rising,
                          plansy_people, day_points, suspect_share, computed_at)
select k, i, ctx.city_id, 'talked_about', 30, array['instagram']::text[], '{"instagram":{"mentions":30}}'::jsonb, 12, 30, 5, true, 0, 4, 0, now()
  from ctx, (values ('place', pg_temp.t('T')), ('place', pg_temp.t('W')), ('place', pg_temp.t('K')), ('event', pg_temp.t('V'))) x(k, i);
insert into ranking.trending_lists (kind, id, city_id, rank, score, reasons, total, last24h, is_new, hour)
select k, i, ctx.city_id, r, 10 - r, '[{"signal":"mention","count":5}]'::jsonb, 5, 2, false, date_trunc('hour', now())
  from ctx, (values ('place', pg_temp.t('T'), 1), ('place', pg_temp.t('W'), 2), ('place', pg_temp.t('K'), 3), ('event', pg_temp.t('V'), 4)) x(k, i, r);
insert into ranking.trending_entries (kind, item_id, city_id, rank, score, why, reason_text, reasons, hour)
select k, i, ctx.city_id, r, 10 - r, 'entered', 'Drill reason', '[]'::jsonb, date_trunc('hour', now())
  from ctx, (values ('place', pg_temp.t('T'), 1), ('place', pg_temp.t('W'), 2), ('place', pg_temp.t('K'), 3), ('event', pg_temp.t('V'), 4)) x(k, i, r);

-- Tilly's cache of answers.
insert into public.answer_cache (key, result_ids, expires_at) values
  ('td-answer-t', array[pg_temp.t('T'), pg_temp.t('K')], now() + interval '1 day'),
  ('td-answer-v', array[pg_temp.t('V')], now() + interval '1 day'),
  ('td-answer-k', array[pg_temp.t('K')], now() + interval '1 day');

-- Search documents for everything above (B25 would build them as rows change; built here at once).
select ranking.refresh_places(array[pg_temp.t('T'), pg_temp.t('K'), pg_temp.t('W')]);
select ranking.refresh_events(array[pg_temp.t('V'), pg_temp.t('E2')]);

-- Before ---------------------------------------------------------------------------------------------
select is((select count(*)::int from ranking.place_docs where place_id in (pg_temp.t('T'), pg_temp.t('K'), pg_temp.t('W'))), 3,
          'before: T, K and W have search documents');
select is((select count(*)::int from ranking.event_docs where event_id in (pg_temp.t('V'), pg_temp.t('E2'))), 2,
          'before: V and E2 have search documents');
select ok((select count(*) from public.places_history where row_id = pg_temp.t('T')) > 0, 'before: T has an old version');
select ok((select count(*) from public.takes_history where row_id = pg_temp.t('TK')) > 0, 'before: the Take has an old version');
select is((select count(*)::int from ranking.buzz_observations where item_id in (pg_temp.t('T'), pg_temp.t('W'), pg_temp.t('K'), pg_temp.t('V'))), 5,
          'before: five social counts');

-- 1. The notices, filed in admin's tables ------------------------------------------------------------
create temp table clock as select clock_timestamp() as t0;
insert into public.takedown_requests (id, channel, scope, targets, received_at, legal_notice) values
  (pg_temp.r('R1'), 'venue_page', 'venue', '[]', clock_timestamp(), false),
  (pg_temp.r('R2'), 'email', 'item', '["https://plansy.example/p/drill-keep-grill#review"]', clock_timestamp(), false),
  (pg_temp.r('R3'), 'listing_button', 'item', '["https://plansy.example/t/drill-take"]', clock_timestamp(), false),
  (pg_temp.r('R4'), 'email', 'item', '[]', clock_timestamp(), false),
  (pg_temp.r('R5'), 'email', 'item', '["https://plansy.example/p/drill-quiet-cafe#buzz"]', clock_timestamp(), false),
  (pg_temp.r('R6'), 'legal', 'source', '["vendor-td"]', clock_timestamp(), true),
  (pg_temp.r('R7'), 'email', 'item', '["https://plansy.example/p/drill-keep-grill#two-reviews"]', clock_timestamp(), false);
select is((select count(*)::int from public.takedown_requests
            where id in (pg_temp.r('R1'), pg_temp.r('R2'), pg_temp.r('R3'), pg_temp.r('R4'), pg_temp.r('R5'), pg_temp.r('R6'), pg_temp.r('R7'))
              and due_at = received_at + interval '24 hours' and state = 'received'), 7,
          'seven notices are filed, each due 24 hours after it came in');
-- The curator names the items each notice covers (a text target "item:<kind>:<id>").
select private.admin_takedown_targets(pg_temp.uid('sam'), pg_temp.r('R2'),
         jsonb_build_array('https://plansy.example/p/drill-keep-grill#review', 'item:excerpt:' || pg_temp.t('X1')));
select private.admin_takedown_targets(pg_temp.uid('sam'), pg_temp.r('R3'),
         jsonb_build_array('https://plansy.example/t/drill-take', 'item:take:' || pg_temp.t('TK')));
select private.admin_takedown_targets(pg_temp.uid('sam'), pg_temp.r('R5'),
         jsonb_build_array('https://plansy.example/p/drill-quiet-cafe#buzz', 'item:buzz_place:' || pg_temp.t('W')));
-- R7 names two excerpts.
select private.admin_takedown_targets(pg_temp.uid('sam'), pg_temp.r('R7'),
         jsonb_build_array('https://plansy.example/p/drill-keep-grill#two-reviews',
                           'item:excerpt:' || pg_temp.t('XA'), 'item:excerpt:' || pg_temp.t('XB')));

-- 2. Place T: a venue's notice, acted on through the console (targets, hide, remove) ------------------
select private.admin_takedown_targets(pg_temp.uid('sam'), pg_temp.r('R1'),
         jsonb_build_array(jsonb_build_object('table', 'places', 'id', pg_temp.t('T'))));
select private.admin_takedown_act(pg_temp.uid('sam'), pg_temp.r('R1'), 'hide');
select is((select listing_status from public.places where id = pg_temp.t('T')), 'hidden', 'R1 hide: T is hidden at once');
select private.admin_takedown_act(pg_temp.uid('sam'), pg_temp.r('R1'), 'remove', 'venue asked to be removed');

-- Every 6.5 copy for T.
select is((select listing_status from public.places where id = pg_temp.t('T')), 'removed', 'T: removed');
select is(pg_temp.rows('anon', format('select 1 from public.places where id = %L and listing_status = ''live''', pg_temp.t('T'))), 0::bigint,
          'T: no live page for the public');
select is((select count(*)::int from public.place_field_values v join public.sources s on s.id = v.source_id
            where v.place_id = pg_temp.t('T') and s.key <> 'staff'), 0, 'T: no outside field value');
select is((select phone from public.places where id = pg_temp.t('T')), null, 'T: the vendor phone is off the row');
select is((select website from public.places where id = pg_temp.t('T')), null, 'T: the vendor website is off the row');
select is((select description from public.places where id = pg_temp.t('T')), null, 'T: the blurb is off the row');
select is((select count(*)::int from public.places_history where row_id = pg_temp.t('T')), 0, 'T: no old version');
select is((select count(*)::int from public.place_sources where place_id = pg_temp.t('T')), 0, 'T: no raw facts');
select is((select count(*)::int from public.place_ratings_external where place_id = pg_temp.t('T')), 0, 'T: no outside rating');
select is((select count(*)::int from public.place_review_excerpts where place_id = pg_temp.t('T')), 0, 'T: no review excerpt');
select is((select count(*)::int from public.place_photos where place_id = pg_temp.t('T')), 0, 'T: no photo link');
select is((select count(*)::int from public.deals where place_id = pg_temp.t('T')), 0, 'T: no outside deal (gap G4)');
select is((select count(*)::int from public.deals_history h where h.row_data ->> 'place_id' = pg_temp.t('T')::text), 0,
          'T: no old version of its deal (gap G4)');
select is((select embedding from public.places where id = pg_temp.t('T')) is null, true, 'T: embedding cleared');
select is((select count(*)::int from ranking.place_docs where place_id = pg_temp.t('T')), 0, 'T: no search document (gap G1)');
select is((select count(*)::int from public.answer_cache where key = 'td-answer-t'), 0, 'T: cached answers that showed it are gone');
select is((select count(*)::int from ranking.buzz_observations where kind = 'place' and item_id = pg_temp.t('T')), 0,
          'T: no social counts (gap G2)');
select is((select count(*)::int from ranking.buzz where kind = 'place' and id = pg_temp.t('T')), 0, 'T: no buzz label (gap G2)');
select is((select count(*)::int from ranking.trending_lists where kind = 'place' and id = pg_temp.t('T')), 0, 'T: off the trending list (gap G2)');
select is((select count(*)::int from ranking.trending_entries where kind = 'place' and item_id = pg_temp.t('T') and status in ('waiting', 'published')), 0,
          'T: no open trending entry (gap G2)');
select is((select visibility || ':' || payload::text from public.discovery_items where id = 'plc_td_t'), 'taken_down:{}',
          'T: its discovery record is taken down and emptied (gap G3)');
select is((select count(*)::int from public.discovery_item_sources where item_id = 'plc_td_t'), 0, 'T: no discovery sighting (gap G3)');
select is((select count(*)::int from public.discovery_history where item_id = 'plc_td_t'), 0, 'T: no discovery history (gap G3)');
select is((select count(*)::int from public.discovery_takedowns where target_kind = 'item' and target = 'plc_td_t'), 1,
          'T: the discovery store keeps a proof row (gap G3)');
-- Candidates, the queue and the venue_change item (gap G9).
select is((select count(*)::int from public.candidates where match_id = pg_temp.t('T')), 0, 'T: no matched candidate (gap G9)');
select is((select count(*)::int from public.candidates
            where fields::text like '%drill candidate t%' or evidence::text like '%TD-CAND-T-EVIDENCE%'), 0,
          'T: no candidate keeps its fields or evidence (gap G9)');
select is((select count(*)::int from public.verification_queue where due_by = timestamptz '2031-01-01 00:00+00' and state in ('open', 'assigned')), 0,
          'T: no open queue item (gap G9)');
select is((select state || ':' || decision from public.verification_queue where due_by = timestamptz '2031-01-01 00:00+00'), 'decided:reject',
          'T: its queue item is closed as rejected (gap G9)');
select is((select visibility || ':' || payload::text from public.discovery_items where id = 'chg_td_t'), 'taken_down:{}',
          'T: its venue_change discovery item is taken down and emptied (gap G9)');
select is((select count(*)::int from public.discovery_item_sources where item_id = 'chg_td_t'), 0, 'T: no venue_change sighting (gap G9)');
select is((select count(*)::int from public.discovery_history where item_id = 'chg_td_t'), 0, 'T: no venue_change history (gap G9)');
select is((select count(*)::int from public.discovery_takedowns where target_kind = 'item' and target = 'chg_td_t'), 1,
          'T: a proof row for the venue_change item (gap G9)');
-- venue_changes is append-only by rule: its evidence stays until Nilay decides on a door (open question).
select is((select count(*)::int from public.venue_changes where place_id = pg_temp.t('T')), 1,
          'T: the venue_changes row is not touched (open question for Nilay, see the runbook)');
-- What was not asked for stays.
select is((select count(*)::int from public.candidates where match_id = pg_temp.t('K')), 1, 'K keeps its candidate');
select is((select count(*)::int from public.verification_queue where due_by = timestamptz '2031-01-02 00:00+00' and state = 'open'), 1,
          'K keeps its open queue item');
select is((select listing_status from public.activities where id = pg_temp.t('A')), 'removed', 'T: its thing to do is removed');
select is((select count(*)::int from public.activity_sources where activity_id = pg_temp.t('A')), 0, 'T: the thing to do keeps no link');
select is((select count(*)::int from public.warehouse_tombstones where kind = 'place' and target_id = pg_temp.t('T')), 1,
          'T: the warehouse is told');
select is((select state from public.takedown_requests where id = pg_temp.r('R1')), 'removed', 'R1 is closed as removed');
-- What was not asked for stays.
select is((select listing_status from public.places where id = pg_temp.t('K')), 'live', 'K, which shares both sources, stays live');
select is((select count(*)::int from public.place_ratings_external where place_id = pg_temp.t('K')), 1, 'K keeps its rating');
select is((select count(*)::int from public.answer_cache where key = 'td-answer-k'), 1, 'K''s cached answer stays');
select is((select count(*)::int from ranking.buzz where kind = 'place' and id = pg_temp.t('K')), 1, 'K keeps its buzz label');

-- 3. Review excerpt X1 on K: a reviewer's notice ------------------------------------------------------
select private.admin_takedown_item(pg_temp.uid('sam'), pg_temp.r('R2'), 'excerpt', pg_temp.t('X1'), 'reviewer asked (gap G7)');
select is((select count(*)::int from public.place_review_excerpts
            where place_id = pg_temp.t('K') and private.b27_excerpt_hash(body) = private.b27_excerpt_hash('Drill review the reviewer wants gone')), 0,
          'X1: the text is gone from K, from the vendor and from the partner''s copy');
select is((select count(*)::int from public.vendor_excerpt_blocks where place_id = pg_temp.t('K')), 1, 'X1: blocked by hash for K');
select is((select count(*)::int from public.place_review_excerpts where id in (pg_temp.t('X2'), pg_temp.t('XP'))), 2,
          'K''s other excerpts stay');
select is((select count(*)::int from public.place_review_excerpts where id = pg_temp.t('XW')), 1,
          'the same words on another place were not asked for, and stay');
select is((select state from public.takedown_requests where id = pg_temp.r('R2')), 'removed', 'R2 is closed as removed (gap G7)');

-- 3b. One notice, two excerpts (R7): it stays open until both are gone ------------------------------------
select is(pg_temp.try('service', format('select private.admin_takedown_item(%L, %L, ''excerpt'', %L, ''drill check'')',
                                         pg_temp.uid('sam'), pg_temp.r('R7'), pg_temp.t('X2'))), '22023',
          'R7: an excerpt the request does not name is refused');
select is(pg_temp.try('service', format('select private.admin_takedown_item(%L, %L, ''take'', %L, ''drill check'')',
                                         pg_temp.uid('sam'), pg_temp.r('R7'), pg_temp.t('TK2'))), '22023',
          'R7: a Take the request does not name is refused');
select is((select count(*)::int from public.place_review_excerpts where id = pg_temp.t('X2')), 1, 'R7: the refused excerpt is still there');
select is(pg_temp.try('service', format('select private.admin_takedown_item(%L, %L, ''excerpt'', %L, ''drill check'')',
                                         pg_temp.uid('sam'), pg_temp.r('R2'), pg_temp.t('XA'))), '55000',
          'R2 is closed: acting on it again is refused');
select is(pg_temp.try('service', format('select private.admin_takedown_item(%L, %L, ''excerpt'', %L, ''drill check'')',
                                         pg_temp.uid('sam'), pg_temp.r('R5'), pg_temp.t('XA'))), '22023',
          'an excerpt named by R7 cannot be taken down under R5');
select private.admin_takedown_item(pg_temp.uid('sam'), pg_temp.r('R7'), 'excerpt', pg_temp.t('XA'), 'reviewer asked, first of two');
select is((select count(*)::int from public.place_review_excerpts where id = pg_temp.t('XA')), 0, 'R7: the first excerpt is gone');
select is((select count(*)::int from public.place_review_excerpts where id = pg_temp.t('XB')), 1, 'R7: the second is not touched yet');
select is((select state from public.takedown_requests where id = pg_temp.r('R7')), 'received',
          'R7 stays open (and keeps its 24-hour alert) while the second excerpt is up');
select ok((select targets @> to_jsonb('done:excerpt:' || pg_temp.t('XA')) and targets @> to_jsonb('item:excerpt:' || pg_temp.t('XB'))
             from public.takedown_requests where id = pg_temp.r('R7')),
          'R7: the first excerpt is recorded as done, the second is still named');
select ok(exists (select 1 from public.takedown_requests where id = pg_temp.r('R7') and state in ('received', 'hidden', 'escalated') and due_at is not null),
          'R7 still counts as an open request for the overdue alert');
select private.admin_takedown_item(pg_temp.uid('sam'), pg_temp.r('R7'), 'excerpt', pg_temp.t('XB'), 'reviewer asked, second of two');
select is((select count(*)::int from public.place_review_excerpts where id = pg_temp.t('XB')), 0, 'R7: the second excerpt is gone');
select is((select state from public.takedown_requests where id = pg_temp.r('R7')), 'removed', 'R7 closes when the last named item is removed');
select ok((select targets @> to_jsonb('done:excerpt:' || pg_temp.t('XB')) and not targets @> to_jsonb('item:excerpt:' || pg_temp.t('XB'))
             from public.takedown_requests where id = pg_temp.r('R7')),
          'R7: both items are recorded as done');
select is((select count(*)::int from public.place_review_excerpts where id in (pg_temp.t('X2'), pg_temp.t('XP'))), 2,
          'R7: excerpts that were not named stay');

-- 3c. One notice names a listing and an excerpt on another place (round 2, finding 1) --------------------
-- R8: place P and "item:excerpt:EA" (an excerpt on W). Staff press remove first, the normal step. The
-- listing goes, but the request stays open (hidden) while EA is up; acting on EA then closes it.
-- R9: place Q and two excerpts (EB, EC). p_close true on EB closes the request although EC is left.
insert into public.takedown_requests (id, channel, scope, targets, received_at, legal_notice) values
  (pg_temp.r('R8'), 'email', 'item', '[]', clock_timestamp(), false),
  (pg_temp.r('R9'), 'email', 'item', '[]', clock_timestamp(), false);
select set_config('tonightly.recompute', 'on', true);
insert into public.places (id, name, category, location, listing_status, source_ids) values
  ('00000000-0000-4000-8000-00000e2013a1', 'Drill Mixed Notice Bar', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.794, -1.294), 4326)::extensions.geography, 'live', '{}'),
  ('00000000-0000-4000-8000-00000e2013a2', 'Drill Mixed Notice Cafe', 'food',
   extensions.st_setsrid(extensions.st_makepoint(36.795, -1.295), 4326)::extensions.geography, 'live', '{}');
select set_config('tonightly.recompute', 'off', true);
insert into public.place_review_excerpts (id, place_id, source_id, body, rating, market) values
  ('00000000-0000-4000-8000-00000e2013b1', pg_temp.t('W'), pg_temp.src('vendor_td'), 'Drill mixed notice review EA', 3, 'KE'),
  ('00000000-0000-4000-8000-00000e2013b2', pg_temp.t('W'), pg_temp.src('vendor_td'), 'Drill mixed notice review EB', 3, 'KE'),
  ('00000000-0000-4000-8000-00000e2013b3', pg_temp.t('W'), pg_temp.src('vendor_td'), 'Drill mixed notice review EC', 3, 'KE');
select private.admin_takedown_targets(pg_temp.uid('sam'), pg_temp.r('R8'),
         jsonb_build_array(jsonb_build_object('table', 'places', 'id', '00000000-0000-4000-8000-00000e2013a1'),
                           'item:excerpt:00000000-0000-4000-8000-00000e2013b1'));
select private.admin_takedown_targets(pg_temp.uid('sam'), pg_temp.r('R9'),
         jsonb_build_array(jsonb_build_object('table', 'places', 'id', '00000000-0000-4000-8000-00000e2013a2'),
                           'item:excerpt:00000000-0000-4000-8000-00000e2013b2', 'item:excerpt:00000000-0000-4000-8000-00000e2013b3'));
select private.admin_takedown_act(pg_temp.uid('sam'), pg_temp.r('R8'), 'remove', 'organiser asked, listing first');
select is((select listing_status from public.places where id = '00000000-0000-4000-8000-00000e2013a1'), 'removed',
          'R8: the listing is removed by the remove');
select is((select state from public.takedown_requests where id = pg_temp.r('R8')), 'hidden',
          'R8: remove leaves the request open (hidden) while the named excerpt is up');
select ok((select hidden_at is not null and due_at is not null from public.takedown_requests where id = pg_temp.r('R8')),
          'R8: hidden_at is set and the 24-hour due time stays');
select ok(exists (select 1 from public.takedown_requests where id = pg_temp.r('R8') and state in ('received', 'hidden', 'escalated') and due_at is not null),
          'R8 still counts as an open request for the overdue alert');
select is((select count(*)::int from public.place_review_excerpts where id = '00000000-0000-4000-8000-00000e2013b1'), 1,
          'R8: the excerpt on the other place is still up');
select private.admin_takedown_item(pg_temp.uid('sam'), pg_temp.r('R8'), 'excerpt', '00000000-0000-4000-8000-00000e2013b1', 'organiser asked, then the excerpt');
select is((select count(*)::int from public.place_review_excerpts where id = '00000000-0000-4000-8000-00000e2013b1'), 0,
          'R8: acting on the item is allowed and removes the excerpt');
select is((select state from public.takedown_requests where id = pg_temp.r('R8')), 'removed', 'R8 closes when the last item is done');
-- p_close true still closes with an item left (staff decide nothing else is needed).
select private.admin_takedown_act(pg_temp.uid('sam'), pg_temp.r('R9'), 'remove');
select is((select state from public.takedown_requests where id = pg_temp.r('R9')), 'hidden', 'R9: remove leaves the request open');
select private.admin_takedown_item(pg_temp.uid('sam'), pg_temp.r('R9'), 'excerpt', '00000000-0000-4000-8000-00000e2013b2', 'staff closes it', true);
select is((select state from public.takedown_requests where id = pg_temp.r('R9')), 'removed', 'R9: p_close true closes with an item left (by design)');
select is((select count(*)::int from public.place_review_excerpts where id = '00000000-0000-4000-8000-00000e2013b3'), 1,
          'R9: the other excerpt was not touched');

-- 4. Take TK on K: a notice about one Take (personal data in its text) ---------------------------------
select private.admin_takedown_item(pg_temp.uid('mo'), pg_temp.r('R3'), 'take', pg_temp.t('TK'), 'personal data in the text');
select is((select status || ':' || coalesce(body, '<none>') from public.takes where id = pg_temp.t('TK')), 'removed:<none>',
          'TK: removed and its text erased (gap G5)');
select is((select count(*)::int from public.takes_history where row_id = pg_temp.t('TK')), 0, 'TK: no old version holds the text (gap G5)');
select is((select count(*)::int from public.take_media where take_id = pg_temp.t('TK')), 0, 'TK: its photo is gone (gap G5)');
select is(pg_temp.rows('anon', format('select 1 from public.takes where id = %L', pg_temp.t('TK'))), 0::bigint, 'TK: not readable by the public');
select is((select take_count from ranking.place_docs where place_id = pg_temp.t('K')), 1, 'K''s search document counts only the Take that stays');
select is((select status from public.takes where id = pg_temp.t('TK2')), 'live', 'TK2, not asked for, stays live');
select is((select state from public.takedown_requests where id = pg_temp.r('R3')), 'removed', 'R3 is closed as removed');
select is(pg_temp.try('service', format('select private.admin_takedown_item(%L, %L, ''excerpt'', %L, ''drill check'')',
                                         pg_temp.uid('mo'), pg_temp.r('R5'), pg_temp.t('X2'))), '42501',
          'a moderator acts on Takes only');

-- 5. Event V at K: an organiser's notice ---------------------------------------------------------------
select private.admin_takedown_targets(pg_temp.uid('sam'), pg_temp.r('R4'),
         jsonb_build_array(jsonb_build_object('table', 'events', 'id', pg_temp.t('V'))));
select private.admin_takedown_act(pg_temp.uid('sam'), pg_temp.r('R4'), 'remove', 'event cancelled by the organiser');
select is((select listing_status from public.events where id = pg_temp.t('V')), 'removed', 'V: removed');
select is((select description from public.events where id = pg_temp.t('V')), null, 'V: its blurb is gone');
select is((select count(*)::int from public.event_sources where event_id = pg_temp.t('V')), 0, 'V: no sighting from any source');
select is((select count(*)::int from public.events_history where row_id = pg_temp.t('V')), 0, 'V: no old version');
select is((select count(*)::int from ranking.event_docs where event_id = pg_temp.t('V')), 0, 'V: no search document (gap G1)');
select is((select count(*)::int from public.candidates where match_id = pg_temp.t('V') or evidence::text like '%TD-CAND-V-EVIDENCE%'), 0,
          'V: no matched candidate (gap G9)');
select is((select count(*)::int from public.verification_queue where due_by = timestamptz '2031-01-03 00:00+00' and state in ('open', 'assigned')), 0,
          'V: no open queue item (gap G9)');
select is((select count(*)::int from public.answer_cache where key = 'td-answer-v'), 0, 'V: cached answers are gone');
select is((select visibility || ':' || payload::text from public.discovery_items where id = 'evt_td_v'), 'taken_down:{}',
          'V: the discovery store copy is taken down and emptied (gap G3)');
select is((select count(*)::int from public.discovery_item_sources where item_id = 'evt_td_v'), 0, 'V: no discovery sighting (gap G3)');
select is((select count(*)::int from public.discovery_history where detail::text like '%TD-V-QUOTE%'), 0, 'V: no discovery history (gap G3)');
select is((select count(*)::int from ranking.buzz_observations where kind = 'event' and item_id = pg_temp.t('V')), 0, 'V: no social counts (gap G2)');
select is((select count(*)::int from ranking.buzz where kind = 'event' and id = pg_temp.t('V')), 0, 'V: no buzz label (gap G2)');
select is((select count(*)::int from ranking.trending_lists where kind = 'event' and id = pg_temp.t('V')), 0, 'V: off the trending list (gap G2)');
select is((select count(*)::int from public.warehouse_tombstones where kind = 'event' and target_id = pg_temp.t('V')), 1, 'V: the warehouse is told');
select is((select listing_status from public.events where id = pg_temp.t('E2')), 'live', 'E2, not asked for, stays live');
select is((select count(*)::int from public.event_sources where event_id = pg_temp.t('E2')), 2, 'E2 keeps both sightings');
select is((select visibility from public.discovery_items where id = 'evt_td_e2'), 'live', 'E2''s discovery record is untouched');
select is((select count(*)::int from ranking.event_docs where event_id = pg_temp.t('E2')), 1, 'E2 keeps its search document');

-- 6. Social counts for W: the venue asks for its outside counts to go ----------------------------------
select private.admin_takedown_item(pg_temp.uid('sam'), pg_temp.r('R5'), 'buzz_place', pg_temp.t('W'), 'venue asked (gap G6)');
select is((select count(*)::int from ranking.buzz_observations where kind = 'place' and item_id = pg_temp.t('W')), 0, 'W: no social counts (gap G6)');
select is((select count(*)::int from ranking.buzz where kind = 'place' and id = pg_temp.t('W')), 0, 'W: no buzz label (gap G6)');
select is((select count(*)::int from ranking.trending_lists where kind = 'place' and id = pg_temp.t('W')), 0, 'W: off the trending list (gap G6)');
select is((select count(*)::int from ranking.trending_entries where kind = 'place' and item_id = pg_temp.t('W') and status in ('waiting', 'published')), 0,
          'W: no open trending entry (gap G6)');
select is((select listing_status from public.places where id = pg_temp.t('W')), 'live', 'W itself stays live: only the counts were asked for');
select is((select count(*)::int from ranking.buzz_observations where kind = 'place' and item_id = pg_temp.t('K')), 2, 'K''s counts stay');
select is((select state from public.takedown_requests where id = pg_temp.r('R5')), 'removed', 'R5 is closed as removed');

-- 7. Load everything again: nothing taken down comes back ---------------------------------------------
-- T, through every door a loader uses.
insert into public.place_sources (place_id, source, source_id, licence, raw_facts)
values (pg_temp.t('T'), 'overture', 'td-ov-t', 'CDLA-Permissive-2.0', '{"name":"Drill Takedown Bar"}');
insert into public.place_field_values (place_id, field, value, source_id, licence_class)
values (pg_temp.t('T'), 'website', '"https://drill-t.example"', pg_temp.src('overture'), 'open');
insert into public.place_ratings_external (place_id, source_id, rating, rating_count, as_of)
values (pg_temp.t('T'), pg_temp.src('partner'), 4.1, 10, current_date);
insert into public.deals (place_id, title, terms, source_id, listing_status)
values (pg_temp.t('T'), 'Drill deal at T again', 'Drill terms', pg_temp.src('partner'), 'live');
select set_config('tonightly.source', 'overture', true);   -- a bulk reload names itself
update public.places set listing_status = 'live', website = 'https://drill-t.example' where id = pg_temp.t('T');
select set_config('tonightly.source', '', true);
select is((select count(*)::int from public.place_sources where place_id = pg_temp.t('T')), 0, 'reload T: raw facts are dropped');
select is((select count(*)::int from public.place_field_values v join public.sources s on s.id = v.source_id
            where v.place_id = pg_temp.t('T') and s.key <> 'staff'), 0, 'reload T: field values are dropped');
select is((select count(*)::int from public.place_ratings_external where place_id = pg_temp.t('T')), 0, 'reload T: ratings are dropped');
select is((select count(*)::int from public.deals where place_id = pg_temp.t('T')), 0, 'reload T: deals are dropped (gap G4)');
select is((select listing_status || ':' || coalesce(website, '<none>') from public.places where id = pg_temp.t('T')), 'removed:<none>',
          'reload T: a loader cannot set it live or refill it');
select is((ranking.record_buzz(jsonb_build_array(jsonb_build_object('kind', 'place', 'item_id', pg_temp.t('T'),
            'source_id', pg_temp.src('social_td'), 'family', 'instagram', 'channel', 'mention', 'voice_key', 'bbbbbbbbbbbbbbb1',
            'observed_at', now()))) ->> 'written')::int, 0, 'reload T: social counts are skipped (gap G2)');
select ranking.refresh_places(array[pg_temp.t('T')]);
select is((select count(*)::int from ranking.place_docs where place_id = pg_temp.t('T')), 0, 'reload T: no search document is rebuilt (gap G1)');
insert into public.discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts)
values ('plc_td_t', 'partner:td', 'p9', 'https://partner-td.example/t', 'partner', now(), '{"name":"Drill Takedown Bar"}');
update public.discovery_items set visibility = 'live', payload = '{"blurb":"TD-T-TEXT"}' where id = 'plc_td_t';
select is((select count(*)::int from public.discovery_item_sources where item_id = 'plc_td_t'), 0, 'reload T: no new discovery sighting (gap G3)');
select is((select visibility || ':' || payload::text from public.discovery_items where id = 'plc_td_t'), 'taken_down:{}',
          'reload T: the discovery record stays empty (gap G3)');
-- Candidates and the venue_change item, loaded again (gap G9).
insert into public.candidates (kind, fields, evidence, source_id, match_id, match_score, decision)
values ('place', '{"name":"Drill Takedown Bar","phone":"+000 drill candidate t"}', '{"quote":"TD-CAND-T-EVIDENCE"}',
        pg_temp.src('partner'), pg_temp.t('T'), 0.9, 'queued');
insert into public.candidates (id, kind, fields, evidence, source_id, decision)
values ('00000000-0000-4000-8000-0000000d2fff', 'place', '{"name":"Drill Takedown Bar"}', '{"quote":"TD-CAND-T-EVIDENCE"}',
        pg_temp.src('partner'), 'queued');
update public.candidates set match_id = pg_temp.t('T') where id = '00000000-0000-4000-8000-0000000d2fff';
select is((select count(*)::int from public.candidates where match_id = pg_temp.t('T')), 0,
          'reload T: a candidate matched to it is dropped, new or newly matched (gap G9)');
insert into public.discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts)
values ('chg_td_t', 'partner:td', 'p9', 'https://partner-td.example/t-change', 'partner', now(), '{"note":"TD-CHG-FACT"}');
update public.discovery_items set visibility = 'live', payload = '{"evidence":"TD-CHG-TEXT"}' where id = 'chg_td_t';
select is((select count(*)::int from public.discovery_item_sources where item_id = 'chg_td_t'), 0,
          'reload T: no new venue_change sighting (gap G9)');
select is((select visibility || ':' || payload::text from public.discovery_items where id = 'chg_td_t'), 'taken_down:{}',
          'reload T: the venue_change item stays empty (gap G9)');

-- X1: the vendor and the partner send the same review again.
insert into public.place_review_excerpts (place_id, source_id, body, rating, market) values
  (pg_temp.t('K'), pg_temp.src('vendor_td'), 'Drill review the reviewer wants gone', 2, 'KE'),
  (pg_temp.t('K'), pg_temp.src('partner'), 'drill review the reviewer wants gone', 2, 'KE');
select is((select count(*)::int from public.place_review_excerpts
            where place_id = pg_temp.t('K') and private.b27_excerpt_hash(body) = private.b27_excerpt_hash('Drill review the reviewer wants gone')), 0,
          'reload X1: the same text from any source is dropped');

-- TK: shown again, or the same text posted again on K.
select throws_ok(format($$update public.takes set status = 'live' where id = %L$$, pg_temp.t('TK')), '55000', null,
                 'reload TK: it cannot be set live again (gap G5)');
select throws_ok(format($$insert into public.takes (place_id, author_id, overall, body, status)
                          values (%L, %L, 2.0, 'Drill  take text named in the NOTICE', 'live')$$, pg_temp.t('K'), pg_temp.uid('alice')),
                 '55000', null, 'reload TK: the same text cannot be posted on K again (gap G5)');
select lives_ok(format($$insert into public.takes (place_id, author_id, overall, body, status)
                         values (%L, %L, 2.0, 'Drill Take text named in the notice', 'live')$$, pg_temp.t('W'), pg_temp.uid('carol')),
                'the block is for K only: the same words on another place are not blocked');
select lives_ok(format($$update public.takes set overall = 4.5 where id = %L$$, pg_temp.t('TK2')),
                'other Takes on K still change as usual');

-- V: sightings and a loader setting it live, and the discovery store.
insert into public.event_sources (event_id, source_id, url) values (pg_temp.t('V'), pg_temp.src('partner'), 'https://partner-td.example/v');
update public.events set listing_status = 'live', description = 'Drill blurb for V' where id = pg_temp.t('V');
insert into public.discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts)
values ('evt_td_v', 'partner:td', 'p1', 'https://partner-td.example/v', 'partner', now(), '{"title":"Drill Takedown Night"}');
update public.discovery_items set visibility = 'live', payload = '{"blurb":"TD-V-TEXT"}' where id = 'evt_td_v';
select ranking.refresh_events(array[pg_temp.t('V')]);
select is((select count(*)::int from public.event_sources where event_id = pg_temp.t('V')), 0, 'reload V: sightings are dropped');
select is((select listing_status || ':' || coalesce(description, '<none>') from public.events where id = pg_temp.t('V')), 'removed:<none>',
          'reload V: a loader cannot set it live or refill it');
select is((select count(*)::int from public.discovery_item_sources where item_id = 'evt_td_v'), 0, 'reload V: no new discovery sighting (gap G3)');
select is((select visibility || ':' || payload::text from public.discovery_items where id = 'evt_td_v'), 'taken_down:{}',
          'reload V: the discovery record stays empty (gap G3)');
select is((select count(*)::int from ranking.event_docs where event_id = pg_temp.t('V')), 0, 'reload V: no search document (gap G1)');
select is((ranking.record_buzz(jsonb_build_array(jsonb_build_object('kind', 'event', 'item_id', pg_temp.t('V'),
            'source_id', pg_temp.src('social_td'), 'family', 'instagram', 'channel', 'mention', 'voice_key', 'bbbbbbbbbbbbbbb2',
            'observed_at', now()))) ->> 'written')::int, 0, 'reload V: social counts are skipped (gap G2)');

-- W: the counts come in again.
select is((ranking.record_buzz(jsonb_build_array(jsonb_build_object('kind', 'place', 'item_id', pg_temp.t('W'),
            'source_id', pg_temp.src('social_td'), 'family', 'instagram', 'channel', 'mention', 'voice_key', 'bbbbbbbbbbbbbbb3',
            'observed_at', now()))) ->> 'written')::int, 0, 'reload W: social counts are skipped (gap G6)');
select is((select count(*)::int from ranking.buzz_optouts where kind = 'place' and id = pg_temp.t('W')), 1,
          'W: no label from Plansy''s own signals either');

-- 8. One whole source: the vendor's legal notice, the founder's purge ----------------------------------
select is(pg_temp.try('service', format('select private.admin_source_purge(%L, %L, %L, ''drill check'')',
                                         pg_temp.uid('sam'), pg_temp.src('vendor_td'), pg_temp.r('R6'))), '42501',
          'only the founder purges a whole source');
select private.admin_source_purge(pg_temp.uid('fran'), pg_temp.src('vendor_td'), pg_temp.r('R6'), 'vendor legal notice: remove all its data');
select ok((select paused from public.sources where key = 'vendor_td'), 'purge: the source is paused');
select is((select count(*)::int from public.place_field_values where source_id = pg_temp.src('vendor_td')), 0, 'purge: no field value');
select is((select count(*)::int from public.place_ratings_external where source_id = pg_temp.src('vendor_td')), 0, 'purge: no rating');
select is((select count(*)::int from public.place_review_excerpts where source_id = pg_temp.src('vendor_td')), 0, 'purge: no excerpt (X2 and the copy on W go)');
select is((select count(*)::int from public.place_sources where source = 'vendor_td'), 0, 'purge: no raw facts');
select is((select count(*)::int from public.place_external_ids where system = 'vendor_td'), 0, 'purge: no outside ID');
-- A removed listing keeps its outside IDs on purpose (they make a later load find it and leave it
-- alone, B21); every other place loses the purged source's ID.
select is((select count(*)::int from public.places where source_ids ? 'vendor_td' and listing_status <> 'removed'), 0,
          'purge: no ID in places.source_ids (removed T keeps its IDs on purpose)');
select is((select count(*)::int from public.event_sources where source_id = pg_temp.src('vendor_td')), 0, 'purge: no event sighting');
select is((select count(*)::int from public.deals where source_id = pg_temp.src('vendor_td')), 0, 'purge: no deal');
select is((select count(*)::int from public.candidates where source_id = pg_temp.src('vendor_td')), 0, 'purge: no candidate');
select is((select count(*)::int from public.page_cache where source_id = pg_temp.src('vendor_td')), 0, 'purge: no cached page');
select is((select count(*)::int from public.discovery_item_sources where source_id = 'vendor:td'), 0, 'purge: no discovery sighting');
select is((select count(*)::int from public.discovery_history where detail::text like '%TD-E2-QUOTE%'), 0, 'purge: no discovery history quotes it');
select is((select count(*)::int from ranking.buzz_observations where source_id = pg_temp.src('vendor_td')), 0, 'purge: no social count');
select is((select count(*)::int from public.places_history where row_id = pg_temp.t('K')), 0, 'purge: no old version of K');
select is((select count(*)::int from public.answer_cache where key = 'td-answer-k'), 0, 'purge: cached answers that showed K are gone');
select ok((select count(*) from public.warehouse_tombstones where kind = 'source_rows' and source_id = pg_temp.src('vendor_td')) >= 2,
          'purge: the warehouse is told about every touched listing');
select is((select state from public.takedown_requests where id = pg_temp.r('R6')), 'removed', 'purge: R6 is closed as removed (gap G8)');
select is((select count(*)::int from public.purge_runs where source_id = pg_temp.src('vendor_td') and takedown_request_id = pg_temp.r('R6')
            and finished_at is not null), 1, 'purge: the proof names the request');
-- Other sources' values stay.
select is((select listing_status || ':' || name from public.places where id = pg_temp.t('K')), 'live:Drill Keep Grill', 'K stays live with its open-data name');
select is((select phone from public.places where id = pg_temp.t('K')), '+000 drill open k', 'K keeps its open-data phone');
select is((select website from public.places where id = pg_temp.t('K')), null, 'K''s vendor-only website is gone');
select is((select count(*)::int from public.place_review_excerpts where id = pg_temp.t('XP')), 1, 'the partner''s excerpt on K stays');
select is((select listing_status from public.events where id = pg_temp.t('E2')), 'live', 'E2 stays live on its partner sighting');
select is((select visibility from public.discovery_items where id = 'evt_td_e2'), 'pending', 'E2''s discovery record goes back for a re-merge');
select is((select count(*)::int from public.discovery_item_sources where item_id = 'evt_td_e2'), 1, 'the partner''s discovery sighting stays');
select is((select count(*)::int from ranking.buzz_observations where kind = 'place' and item_id = pg_temp.t('K')), 1, 'K''s other social count stays');
select is((select status from public.takes where id = pg_temp.t('TK2')), 'live', 'Takes are ours, not the vendor''s: TK2 stays');
-- Leftovers that ps209's schema change S11 clears (a purge also deletes buzz labels and trending rows).
select todo('ps209 S11: a purge does not yet clear buzz labels and trending rows of items it touched', 3);
select is((select count(*)::int from ranking.buzz where kind = 'place' and id = pg_temp.t('K')), 0, 'purge: K''s buzz label is recomputed away at once (S11)');
select is((select count(*)::int from ranking.trending_lists where kind = 'place' and id = pg_temp.t('K')), 0, 'purge: K is off the trending list at once (S11)');
select is((select count(*)::int from ranking.trending_entries where kind = 'place' and item_id = pg_temp.t('K') and status in ('waiting', 'published')), 0,
          'purge: K''s trending entry is ended at once (S11)');
-- The purged source stays out.
select is((ranking.record_buzz(jsonb_build_array(jsonb_build_object('kind', 'place', 'item_id', pg_temp.t('K'),
            'source_id', pg_temp.src('vendor_td'), 'family', 'instagram', 'channel', 'mention', 'voice_key', 'bbbbbbbbbbbbbbb4',
            'observed_at', now()))) ->> 'written')::int, 0, 'reload source: its social counts are skipped');
select set_config('tonightly.source', 'vendor_td', true);
select throws_ok(format($$update public.places set website = 'https://late.example' where id = %L$$, pg_temp.t('K')),
                 '55000', null, 'reload source: the purged source cannot write a value');
select set_config('tonightly.source', '', true);

-- 9. The clock -------------------------------------------------------------------------------------------
select is((select count(*)::int from public.takedown_requests
            where id in (pg_temp.r('R1'), pg_temp.r('R2'), pg_temp.r('R3'), pg_temp.r('R4'), pg_temp.r('R5'), pg_temp.r('R6'))
              and state = 'removed' and hidden_at <= due_at), 6, 'all six notices are closed as removed before they fall due');
select diag('drill seconds: ' || round(extract(epoch from clock_timestamp() - (select t0 from clock))::numeric, 3));
select cmp_ok(round(extract(epoch from clock_timestamp() - (select t0 from clock))::numeric, 3), '<', 3600::numeric,
              'request to last database check: under 1 hour (the warehouse run is checked by the drill script)');
select is(private.verify_chain('audit_log'), null, 'the audit chain still checks out');

select * from finish();
rollback;
