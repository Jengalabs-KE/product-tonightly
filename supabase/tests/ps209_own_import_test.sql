-- ps209 own-data import route (plan/20 section 7.3): the database's rules for own sources.
-- Test numbers are plan/20's. Everything here is made up.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Setup ------------------------------------------------------------------------------------------
create or replace function pg_temp.src(k text) returns uuid language sql stable as $$
  select id from public.sources where key = k
$$;
-- A founder decision in this transaction (the S4 trigger reads both settings).
create or replace function pg_temp.decide(why text) returns void language sql as $$
  select set_config('tonightly.actor', pg_temp.uid('fran')::text, true),
         set_config('tonightly.decision_reason', why, true);
$$;
create or replace function pg_temp.undecide() returns void language sql as $$
  select set_config('tonightly.actor', '', true), set_config('tonightly.decision_reason', '', true);
$$;

update public.places set country = 'KE', city_id = (select id from public.cities where slug = 'nairobi')
 where id in (pg_temp.id('P1'), pg_temp.id('P2'));
-- P3: a place only the own source knows. P4: a place in another country.
insert into public.places (id, name, category, location, listing_status, source_ids, country, city_id) values
  ('00000000-0000-4000-8000-0000002090e3', 'Test Own Only Lounge', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.82, -1.28), 4326)::extensions.geography, 'live', '{}', 'KE',
   (select id from public.cities where slug = 'nairobi')),
  ('00000000-0000-4000-8000-0000002090e4', 'Test Abroad Cafe', 'food',
   extensions.st_setsrid(extensions.st_makepoint(-0.12, 51.5), 4326)::extensions.geography, 'live', '{}', 'GB', null);

insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, paused, market_switches)
values ('own.web.t209', 'own', 'Test own web pages', 'https://web.example#own.web.t209', 'own_collected', 4, true, '{}');
insert into public.own_sources (source_id, platform, kinds, credit_label)
values (pg_temp.src('own.web.t209'), 'web', array['places', 'reviews', 'events', 'trends'], 'Test web pages');

-- 19. New source starts paused -------------------------------------------------------------------
select throws_ok(
  $$ insert into public.sources (key, type, name, url_or_handle, licence_class, paused)
     values ('own.web.t209b', 'own', 'x', 'https://web.example#b', 'own_collected', false) $$,
  '55000', null, 'own_source_inserted_paused: an own source cannot start switched on');
select throws_ok(
  $$ insert into public.sources (key, type, name, url_or_handle, licence_class, paused, market_switches)
     values ('own.web.t209c', 'own', 'x', 'https://web.example#c', 'own_collected', true, '{"KE": true}') $$,
  '55000', null, 'and cannot start with a market on');
select throws_ok(
  $$ insert into public.sources (key, type, name, url_or_handle, licence_class, paused)
     values ('own.web.t209d', 'own', 'x', 'https://web.example#d', 'vendor', true) $$,
  null, null, 'an own source is always own_collected');
select is(private.licence_rank('own_collected'), 7::smallint, 'own data ranks 7, after vendor (6)');

-- 20. Switch-on records who, when, why ------------------------------------------------------------
select throws_ok($$ update public.sources set paused = false where key = 'own.web.t209' $$, '55000', null,
  'own_on_needs_actor_and_reason: no person, no reason: refused');
select set_config('tonightly.actor', pg_temp.uid('fran')::text, true);
select set_config('tonightly.decision_reason', 'short', true);
select throws_ok($$ update public.sources set paused = false where key = 'own.web.t209' $$, '55000', null,
  'a reason under 10 characters: refused');
select pg_temp.decide('test: founder switches the made-up source on');
select lives_ok($$ update public.sources set paused = false, market_switches = '{"KE": true}' where key = 'own.web.t209' $$,
  'with a person and a reason it switches on');
select is((select count(*)::int from public.source_decisions where source_id = pg_temp.src('own.web.t209') and action = 'on'), 1,
  'one on decision is kept');
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, paused, market_switches)
values ('own.web.t209r', 'own', 'Test own source with no row', 'https://web.example#r', 'own_collected', 4, true, '{}');
select throws_ok($$ update public.sources set paused = false where key = 'own.web.t209r' $$, '55000',
  'own source own.web.t209r has no own_sources row', 'with no own_sources row it stays off, and says why');
select is((select decided_by from public.source_decisions where source_id = pg_temp.src('own.web.t209') and action = 'on'),
  pg_temp.uid('fran'), 'naming who decided');
select is((select count(*)::int from public.source_decisions where source_id = pg_temp.src('own.web.t209') and action = 'market'), 1,
  'and the market change is kept as its own decision');
select throws_ok($$ delete from public.source_decisions $$, '55000', null, 'decisions are append-only');
select pg_temp.undecide();

-- 20 (founder half). Only an active founder switches on or changes markets, whatever UUID a connection sets.
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, paused, market_switches)
values ('own.web.t209f', 'own', 'Test own web pages (founder rule)', 'https://web.example#f', 'own_collected', 4, true, '{}');
insert into public.own_sources (source_id, platform, kinds, credit_label)
values (pg_temp.src('own.web.t209f'), 'web', array['places'], 'Test web pages');
insert into public.staff_roles (user_id, role) values (pg_temp.uid('bob'), 'ops');
create or replace function pg_temp.decide_as(who uuid, why text) returns void language sql as $$
  select set_config('tonightly.actor', who::text, true), set_config('tonightly.decision_reason', why, true);
$$;
select pg_temp.decide_as('00000000-0000-4000-8000-0000000fffff', 'test: a made-up UUID tries to switch on');
select throws_ok($$ update public.sources set paused = false where key = 'own.web.t209f' $$, '55000', null,
  'own_on_refuses_non_founder_actor: a UUID that is nobody is refused');
select pg_temp.decide_as(pg_temp.uid('sam'), 'test: a curator tries to switch on');
select throws_ok($$ update public.sources set paused = false where key = 'own.web.t209f' $$, '55000', null,
  'a curator is refused');
select pg_temp.decide_as(pg_temp.uid('bob'), 'test: an ops member tries to switch on');
select throws_ok($$ update public.sources set paused = false where key = 'own.web.t209f' $$, '55000', null,
  'an ops member is refused');
select throws_ok($$ update public.sources set market_switches = '{"KE": true}' where key = 'own.web.t209f' $$, '55000', null,
  'an ops member cannot change markets either');
select pg_temp.decide_as(pg_temp.uid('sam'), 'test: a curator tries a market change');
select throws_ok($$ update public.sources set market_switches = '{"GB": true}' where key = 'own.web.t209' $$, '55000', null,
  'a curator cannot change the markets of a source that is on');
select is((select count(*)::int from public.source_decisions where source_id = pg_temp.src('own.web.t209f')), 0,
  'and none of these left a decision row');
select throws_ok(
  format($$ insert into public.source_decisions (source_id, action, decided_by, reason)
           values (%L, 'on', %L, 'test: decided_by must be a user') $$,
         pg_temp.src('own.web.t209f'), '00000000-0000-4000-8000-0000000fffff'),
  '23503', null, 'decided_by must name a real user (staff reference)');
select pg_temp.decide_as(pg_temp.uid('fran'), 'test: the founder switches the founder-rule source on');
select lives_ok($$ update public.sources set paused = false where key = 'own.web.t209f' $$, 'the founder can');
select pg_temp.undecide();

-- 50. A social platform delivers trend counts only (S2).
select lives_ok(
  $$ insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, paused, market_switches)
     values ('own.instagram.t209s', 'own', 'Test own instagram', 'https://www.instagram.com#own.instagram.t209s',
             'own_collected', 4, true, '{}') $$, 'a social own source can be added paused');
select throws_ok(
  format($$ insert into public.own_sources (source_id, platform, kinds, credit_label)
           values (%L, 'instagram', array['places', 'reviews'], 'Test instagram') $$, pg_temp.src('own.instagram.t209s')),
  '23514', null, 'social_source_trends_only: instagram with places and reviews is refused');
select throws_ok(
  format($$ insert into public.own_sources (source_id, platform, kinds, credit_label)
           values (%L, 'tiktok', array['events'], 'Test tiktok') $$, pg_temp.src('own.instagram.t209s')),
  '23514', null, 'and so is tiktok with events');
select lives_ok(
  format($$ insert into public.own_sources (source_id, platform, kinds, credit_label)
           values (%L, 'facebook', array['trends'], 'Test facebook') $$, pg_temp.src('own.instagram.t209s')),
  'a social source with trends only is accepted');
select throws_ok(
  format($$ update public.own_sources set kinds = array['trends', 'places'] where source_id = %L $$,
         pg_temp.src('own.instagram.t209s')),
  '23514', null, 'and cannot be widened later');

-- 27 (database half). The console's source door passes its reason; a curator cannot change markets.
select throws_ok(
  format($$ select private.admin_source_update(%L, %L, '{"market_switches": {"KE": false}}', 'curator tries markets') $$,
         pg_temp.uid('sam'), pg_temp.src('own.web.t209')),
  null, null, 'curator_cannot_change_own_market (database half; the admin test is the other)');

-- Rows from the source ---------------------------------------------------------------------------
insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, confidence) values
  (pg_temp.id('P1'), 'website', '"https://own-guess.example"', pg_temp.src('own.web.t209'), 'own_collected',
   '2026-12-07 16:20:00+00', 0.6),
  ('00000000-0000-4000-8000-0000002090e3', 'name', '"Test Own Only Lounge"', pg_temp.src('own.web.t209'), 'own_collected',
   '2026-12-07 16:21:00+00', 0.6),
  ('00000000-0000-4000-8000-0000002090e3', 'website', '"https://own-only.example"', pg_temp.src('own.web.t209'), 'own_collected',
   '2026-12-07 16:21:00+00', 0.6);
insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, confidence) values
  (pg_temp.id('P1'), 'name', '"Test Grill"', pg_temp.src('overture'), 'open', now(), 0.8),
  (pg_temp.id('P1'), 'website', '"https://venue-says.example"', pg_temp.src('venue'), 'venue', now() - interval '300 days', 0.1),
  (pg_temp.id('P1'), 'website', '"https://open-says.example"', pg_temp.src('overture'), 'open', now() - interval '300 days', 0.1);
select private.recompute_place_fields(pg_temp.id('P1'));
select private.recompute_place_fields('00000000-0000-4000-8000-0000002090e3');

-- 12. Source tag and provenance on every value ---------------------------------------------------
select is((select fetched_at from public.place_field_values
            where place_id = '00000000-0000-4000-8000-0000002090e3' and field = 'name' and source_id = pg_temp.src('own.web.t209')),
  '2026-12-07 16:21:00+00'::timestamptz, 'own_values_carry_source_licence_fetched_at: fetched_at is the record''s time');
select is((select count(*)::int from public.place_field_values v where v.source_id = pg_temp.src('own.web.t209')
            and (v.licence_class <> 'own_collected' or v.fetched_at is null)), 0,
  'every own value carries its source, the own_collected licence and a time');

-- 13. Never beats venue, ours or open data -------------------------------------------------------
select is((select website from public.places where id = pg_temp.id('P1')), 'https://venue-says.example',
  'own_collected_ranks_last: an older, less sure venue value still wins');
delete from public.place_field_values where place_id = pg_temp.id('P1') and source_id = pg_temp.src('venue');
select private.recompute_place_fields(pg_temp.id('P1'));
select is((select website from public.places where id = pg_temp.id('P1')), 'https://open-says.example',
  'and so does open data');
select is((select website from public.places where id = '00000000-0000-4000-8000-0000002090e3'), 'https://own-only.example',
  'where no other running source gives the field, the own value shows');

-- 6. Trend rows store '*' and no link --------------------------------------------------------------
select throws_ok(
  $$ insert into ranking.buzz_observations (kind, item_id, source_id, family, channel, day, voice_key, voices, mentions, observed_at)
     values ('place', '00000000-0000-4000-8000-0000002090e3', pg_temp.src('own.web.t209'), 'instagram', 'mention',
             '2026-12-06', 'abcdef0123456789', 1, 1, now()) $$,
  '23514', null, 'own_buzz_rows_have_no_person: a voice fingerprint from an own source is refused');
select throws_ok(
  $$ insert into ranking.buzz_observations (kind, item_id, source_id, family, channel, day, voice_key, voices, mentions, url, observed_at)
     values ('place', '00000000-0000-4000-8000-0000002090e3', pg_temp.src('own.web.t209'), 'instagram', 'mention',
             '2026-12-06', '*', 5, 6, 'https://post.example/1', now()) $$,
  '23514', null, 'and so is a link');
select lives_ok(
  $$ insert into ranking.buzz_observations (kind, item_id, source_id, family, channel, day, voice_key, voices, mentions, observed_at)
     values ('place', '00000000-0000-4000-8000-0000002090e3', pg_temp.src('own.web.t209'), 'instagram', 'mention',
             current_date - 1, '*', 5, 6, now()) $$,
  'counts with ''*'' and no link are kept');
-- 53. Self and paid posts are never mentions of an own source (S11).
select throws_ok(
  $$ insert into ranking.buzz_observations (kind, item_id, source_id, family, channel, day, voice_key, voices, mentions, is_self, observed_at)
     values ('place', '00000000-0000-4000-8000-0000002090e3', pg_temp.src('own.web.t209'), 'instagram', 'own_post',
             current_date - 3, '*', 0, 2, true, now()) $$,
  '23514', null, 'own_trend_row_earns_talked_about: an own row with is_self true is refused');
select throws_ok(
  $$ insert into ranking.buzz_observations (kind, item_id, source_id, family, channel, day, voice_key, voices, mentions, is_paid, observed_at)
     values ('place', '00000000-0000-4000-8000-0000002090e3', pg_temp.src('own.web.t209'), 'instagram', 'mention',
             current_date - 3, '*', 3, 3, true, now()) $$,
  '23514', null, 'and so is one with is_paid true');
select lives_ok(
  $$ insert into ranking.buzz_observations (kind, item_id, source_id, family, channel, day, voice_key, voices, mentions, observed_at)
     values ('place', '00000000-0000-4000-8000-0000002090e3', pg_temp.src('own.web.t209'), 'instagram', 'mention',
             current_date - 4, '*', 12, 12, now()) $$,
  'the net row (17 mentions, 2 self, 3 paid = 12) is kept');

-- 24, 25, 26. Market switches -----------------------------------------------------------------------
select is(private.own_market_on(pg_temp.src('own.web.t209'), null, 'GB'), false, 'own_market_missing_is_off: no GB key means off');
select is(private.own_market_on(pg_temp.src('overture'), null, 'GB'), true, 'a source that is not own is never filtered');
select pg_temp.decide('test: Kenya off, Britain on for the made-up source');
update public.sources set market_switches = '{"KE": false, "GB": true}' where key = 'own.web.t209';
select is(private.own_market_on(pg_temp.src('own.web.t209'), (select id from public.cities where slug = 'nairobi'), 'KE'), false,
  'own_market_off_hides_ke_not_gb: off in Kenya');
select is(private.own_market_on(pg_temp.src('own.web.t209'), null, 'GB'), true, 'on in Britain');
select is((select website from public.places where id = '00000000-0000-4000-8000-0000002090e3'), null,
  'the Kenyan place loses the own value at once');
select pg_temp.decide('test: Nairobi on while Kenya stays off');
update public.sources set market_switches = '{"KE": false, "city:nairobi": true}' where key = 'own.web.t209';
select is(private.own_market_on(pg_temp.src('own.web.t209'), (select id from public.cities where slug = 'nairobi'), 'KE'), true,
  'own_market_city_beats_country: the city key wins');
select pg_temp.decide('test: Kenya on, Nairobi off for the made-up source');
update public.sources set market_switches = '{"KE": true, "city:nairobi": false}' where key = 'own.web.t209';
select is(private.own_market_on(pg_temp.src('own.web.t209'), (select id from public.cities where slug = 'nairobi'), 'KE'), false,
  'both ways');
select pg_temp.decide('test: Kenya back on for the made-up source');
update public.sources set market_switches = '{"KE": true}' where key = 'own.web.t209';
select is((select website from public.places where id = '00000000-0000-4000-8000-0000002090e3'), 'https://own-only.example',
  'on again: the value is back');
select pg_temp.undecide();

-- 28, 29, 30. Review text -----------------------------------------------------------------------------
insert into public.place_review_excerpts (place_id, source_id, body, rating, review_date, market)
values (pg_temp.id('P1'), pg_temp.src('own.web.t209'), 'Test own excerpt about the grill and the view.', 4, '2026-11-30', 'KE');
update public.app_config set value = 'true' where key = 'vendor_review_text' and scope in ('global', 'country:KE');
select is((select value from public.app_config where scope = 'global' and key = 'own_review_text'), 'false'::jsonb,
  'own_review_text_default_off: the switch starts off');
select is(private.source_review_text_on(pg_temp.src('own.web.t209'), pg_temp.id('P1'), 'KE'), false,
  'so own text is off even where vendor text is on');
select is(pg_temp.rows('anon', 'select 1 from public.place_review_excerpts'), 0::bigint, 'and no one reads it');
update public.app_config set value = 'true' where scope = 'global' and key = 'own_review_text';
select is(private.source_review_text_on(pg_temp.src('own.web.t209'), pg_temp.id('P1'), 'KE'), true, 'switched on: served');
select is(pg_temp.rows('anon', 'select 1 from public.place_review_excerpts'), 1::bigint, 'a signed-out visitor reads it');
update public.app_config set value = 'false' where key = 'vendor_review_text' and scope in ('global', 'country:KE');
select is(private.source_review_text_on(pg_temp.src('own.web.t209'), pg_temp.id('P1'), 'KE'), false,
  'own_review_text_follows_vendor_plan: never on where vendor text is off');
update public.app_config set value = 'true' where key = 'vendor_review_text' and scope in ('global', 'country:KE');
-- A switch set by hand after a step's date beats the plan (b27_plan_text_off), and the line above has
-- just set Kenya's by hand: take that row away, so only the global one is left, before the dated step.
delete from public.app_config where scope = 'country:KE' and key = 'vendor_review_text';
update public.app_config set value = '{"KE": [{"from": "2026-01-01", "on": false}]}'
 where scope = 'global' and key = 'vendor_review_text.plan';
select is(private.source_review_text_on(pg_temp.src('own.web.t209'), pg_temp.id('P1'), 'KE'), false,
  'including a dated off step in the vendor plan');
update public.app_config set value = '{"KE": []}' where scope = 'global' and key = 'vendor_review_text.plan';
insert into public.app_config (scope, key, value, is_public) values ('country:KE', 'vendor_review_text', 'true', true);
update public.app_config set value = 'false' where scope = 'global' and key = 'own_review_text';
select is(pg_temp.rows('anon', 'select 1 from public.place_review_excerpts'), 0::bigint,
  'own_review_text_off_hides_then_deletes: off hides at once');
select ok(private.delete_switched_off_excerpts() >= 1, 'and the nightly job deletes it');
select is((select count(*)::int from public.place_review_excerpts where source_id = pg_temp.src('own.web.t209')), 0, 'gone');

-- 35. One excerpt taken down and blocked ------------------------------------------------------------
update public.app_config set value = 'true' where scope = 'global' and key = 'own_review_text';
insert into public.place_review_excerpts (place_id, source_id, body, rating, review_date, market)
values (pg_temp.id('P1'), pg_temp.src('own.web.t209'), 'Test own excerpt that the venue asked us to remove.', 2, '2026-11-28', 'KE');
select lives_ok(
  $$ select private.vendor_excerpt_takedown((select id from public.place_review_excerpts
                                             where body like 'Test own excerpt that the venue%')) $$,
  'own_excerpt_takedown_blocks_hash: B27''s excerpt takedown covers own sources');
insert into public.place_review_excerpts (place_id, source_id, body, rating, review_date, market)
values (pg_temp.id('P1'), pg_temp.src('own.web.t209'), '  test own excerpt that the venue asked us to remove. ', 2, '2026-11-28', 'KE');
select is((select count(*)::int from public.place_review_excerpts where body ilike '%venue asked us to remove%'), 0,
  'the same text from a later file is dropped');

-- 31, 32. Hiding rule ----------------------------------------------------------------------------------
select is(private.b27_needs_hiding('00000000-0000-4000-8000-0000002090e3'), false, 'source on: nothing to hide');
-- 22, 23. The kill switch -----------------------------------------------------------------------------
insert into public.place_ratings_external (place_id, source_id, rating, rating_count, as_of)
values (pg_temp.id('P1'), pg_temp.src('own.web.t209'), 4.1, 88, '2026-12-07');
insert into ranking.buzz (kind, id, city_id, label, mentions, families, by_family, score, week_points, baseline, rising, plansy_people,
                          day_points, suspect_share, computed_at)
values ('place', '00000000-0000-4000-8000-0000002090e3', (select id from public.cities where slug = 'nairobi'), 'talked_about',
        6, array['instagram'], '{}'::jsonb, 1, 1, 0, true, 0, 1, 0, now());
insert into ranking.trending_lists (kind, id, city_id, rank, score, reasons, total, last24h, is_new, hour)
values ('place', '00000000-0000-4000-8000-0000002090e3', (select id from public.cities where slug = 'nairobi'), 1, 1, '[]'::jsonb,
        6, 6, true, date_trunc('hour', now()));
select is(pg_temp.rows('anon', format('select 1 from public.place_ratings_external where source_id = %L', pg_temp.src('own.web.t209'))),
  1::bigint, 'on: the own rating is readable');
update public.sources set paused = true where key = 'own.web.t209';
select is((select listing_status from public.places where id = '00000000-0000-4000-8000-0000002090e3'), 'hidden',
  'own_pause_hides_now: the own-only place is hidden at once');
select is((select listing_status from public.places where id = pg_temp.id('P1')), 'live', 'a shared place stays');
select is(private.b27_needs_hiding('00000000-0000-4000-8000-0000002090e3'), true, 'own_needs_hiding_sole_vs_shared: sole source');
select is(private.b27_needs_hiding(pg_temp.id('P1')), false, 'shared place');
select is(pg_temp.rows('anon', format('select 1 from public.place_ratings_external where source_id = %L', pg_temp.src('own.web.t209'))),
  0::bigint, 'the rating is no longer read');
select is((select website from public.places where id = '00000000-0000-4000-8000-0000002090e3'), null, 'nor the values');
select is((select count(*)::int from ranking.buzz where id = '00000000-0000-4000-8000-0000002090e3'), 0,
  'own_pause_clears_buzz_and_trending: the buzz label goes at once');
select is((select count(*)::int from ranking.trending_lists where id = '00000000-0000-4000-8000-0000002090e3'), 0,
  'and its trending row');
update public.places set listing_status = 'live' where id = '00000000-0000-4000-8000-0000002090e3';
select is((select listing_status from public.places where id = '00000000-0000-4000-8000-0000002090e3'), 'hidden',
  'own_guard_blocks_live: no door puts a hidden own-only place live');

-- 21. Paused source refuses writes ----------------------------------------------------------------------
select throws_ok(
  $$ insert into public.place_field_values (place_id, field, value, source_id, licence_class)
     values (pg_temp.id('P1'), 'instagram', '"made_up"', pg_temp.src('own.web.t209'), 'own_collected') $$,
  '55000', null, 'own_paused_refuses_rows');

-- 33. B27's switch and ours do not touch each other -------------------------------------------------
update public.app_config set value = 'true' where scope = 'global' and key = 'vendor_sources';
select is((select paused from public.sources where key = 'own.web.t209'), true,
  'vendor_switch_leaves_own_alone: vendor data on does not switch the own source on');
select pg_temp.decide('test: own source back on for the switch test');
update public.sources set paused = false where key = 'own.web.t209';
update public.app_config set value = 'false' where scope = 'global' and key = 'vendor_sources';
select is((select paused from public.sources where key = 'own.web.t209'), false, 'vendor data off does not pause it');
select is((select count(*)::int from public.vendor_flag_paused where source_id = pg_temp.src('own.web.t209')), 0,
  'and the vendor switch never lists it');
select pg_temp.undecide();

-- 36. One place's data from one source taken down and blocked ----------------------------------------
insert into public.place_external_ids (place_id, system, external_id) values (pg_temp.id('P1'), 'own.web.t209', 'plc-t209-1');
select lives_ok(format($$ select private.own_item_takedown(%L, 'place', %L) $$, pg_temp.src('own.web.t209'), pg_temp.id('P1')),
  'own_item_takedown_place_blocked: the takedown runs');
select is((select count(*)::int from public.place_field_values where place_id = pg_temp.id('P1') and source_id = pg_temp.src('own.web.t209')),
  0, 'the place''s own values are gone');
select is((select count(*)::int from public.place_ratings_external where place_id = pg_temp.id('P1') and source_id = pg_temp.src('own.web.t209')),
  0, 'and its own rating');
select is((select listing_status from public.places where id = pg_temp.id('P1')), 'live', 'the shared place stays');
insert into public.place_field_values (place_id, field, value, source_id, licence_class)
values (pg_temp.id('P1'), 'website', '"https://own-guess.example"', pg_temp.src('own.web.t209'), 'own_collected');
insert into public.place_external_ids (place_id, system, external_id) values (pg_temp.id('P2'), 'own.web.t209', 'plc-t209-1');
select is((select count(*)::int from public.place_field_values where place_id = pg_temp.id('P1') and source_id = pg_temp.src('own.web.t209')),
  0, 'a later file cannot bring it back');
select is((select count(*)::int from public.place_external_ids where system = 'own.web.t209' and external_id = 'plc-t209-1'), 0,
  'nor its platform ID on another place');
insert into public.place_field_values (place_id, field, value, source_id, licence_class)
values (pg_temp.id('P1'), 'website', '"https://open-again.example"', pg_temp.src('osm'), 'open');
select is((select count(*)::int from public.place_field_values where place_id = pg_temp.id('P1') and source_id = pg_temp.src('osm')), 1,
  'other sources still write');

-- 37. One event from one source taken down and blocked -----------------------------------------------
insert into public.events (id, title, starts_at, place_id, listing_status)
values ('00000000-0000-4000-8000-0000002090f1', 'Test Own Jazz Night', now() + interval '5 days', pg_temp.id('P1'), 'live');
insert into public.event_sources (event_id, source_id, url, evidence)
values ('00000000-0000-4000-8000-0000002090f1', pg_temp.src('own.web.t209'), 'https://events.example/e/t209',
        '{"external_id": "evt-t209-1"}');
select lives_ok(
  format($$ select private.own_item_takedown(%L, 'event', '00000000-0000-4000-8000-0000002090f1') $$, pg_temp.src('own.web.t209')),
  'own_item_takedown_event_blocked: the takedown runs');
select is((select count(*)::int from public.event_sources where event_id = '00000000-0000-4000-8000-0000002090f1'), 0,
  'the event''s own sighting is gone');
select is((select listing_status from public.events where id = '00000000-0000-4000-8000-0000002090f1'), 'hidden',
  'an event no source still sees is hidden');
insert into public.event_sources (event_id, source_id, url, evidence)
values ('00000000-0000-4000-8000-0000002090f1', pg_temp.src('own.web.t209'), 'https://events.example/e/t209b',
        '{"external_id": "evt-t209-1"}');
select is((select count(*)::int from public.event_sources where event_id = '00000000-0000-4000-8000-0000002090f1'), 0,
  'and it cannot come back from this source');

-- 56. After a takedown no own text is left: events, waiting events, shared events, places ------------------
select is((select title from public.events where id = '00000000-0000-4000-8000-0000002090f1'), 'Listing removed',
  'own_event_scrub_after_purge_and_takedown: an own-only event shows a fixed text');
select is((select count(*)::int from public.events_history where row_id = '00000000-0000-4000-8000-0000002090f1'), 0,
  'and its old versions are gone');

insert into public.discovery_sources (id, adapter, source_type, licence, risk_tier, source_ref) values
  ('own:own.web.t209', 'own_import', 'own_collected', 'own_collected', 'high', pg_temp.src('own.web.t209')),
  ('other:t209', 'ical', 'ical', 'open', 'low', null)
on conflict (id) do nothing;
-- A: published, own only (events row + discovery item). B: waiting (no events row). C: also listed by another source.
insert into public.events (id, title, starts_at, venue_text, listing_status) values
  ('00000000-0000-4000-8000-0000002090f2', 'Test Own Night with Jane Doe', now() + interval '6 days', 'Test Own Hall', 'live'),
  ('00000000-0000-4000-8000-0000002090f3', 'Test Shared Night', now() + interval '7 days', 'Test Shared Hall', 'live');
insert into public.event_sources (event_id, source_id, url) values
  ('00000000-0000-4000-8000-0000002090f2', pg_temp.src('own.web.t209'), 'https://events.example/e/t209a'),
  ('00000000-0000-4000-8000-0000002090f3', pg_temp.src('own.web.t209'), 'https://events.example/e/t209c'),
  ('00000000-0000-4000-8000-0000002090f3', pg_temp.src('osm'), 'https://other.example/e/t209c');
insert into public.discovery_items (id, kind, title, category, start_at, venue_name, location, status, confidence, decision,
                                    visibility, payload, first_seen, last_checked, listing_table, listing_id) values
  ('evt_own_t209a', 'event', 'Test Own Night with Jane Doe', 'nightlife', now() + interval '6 days', 'Test Own Hall',
   extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography, 'scheduled', 0.7, 'publish', 'live',
   '{"title": "Test Own Night with Jane Doe"}', now(), now(), 'events', '00000000-0000-4000-8000-0000002090f2'),
  ('evt_own_t209w', 'event', 'Test Waiting Night with Jane Doe', 'nightlife', now() + interval '5 days', 'Test Waiting Hall',
   extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography, 'scheduled', 0.6, 'queue', 'pending',
   '{"title": "Test Waiting Night with Jane Doe"}', now(), now(), null, null),
  ('evt_own_t209s', 'event', 'Test Shared Night', 'nightlife', now() + interval '7 days', 'Test Shared Hall',
   extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography, 'scheduled', 0.8, 'publish', 'live',
   '{"title": "Test Shared Night", "sources": [{"source": "own:own.web.t209"}, {"source": "other:t209"}]}', now(), now(),
   'events', '00000000-0000-4000-8000-0000002090f3');
insert into public.discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts) values
  ('evt_own_t209a', 'own:own.web.t209', 'evt-t209-a', 'https://events.example/e/t209a', 'own_collected', now(), '{}'),
  ('evt_own_t209w', 'own:own.web.t209', 'evt-t209-w', 'https://events.example/e/t209w', 'own_collected', now(), '{}'),
  ('evt_own_t209s', 'own:own.web.t209', 'evt-t209-s', 'https://events.example/e/t209c', 'own_collected', now(), '{}'),
  ('evt_own_t209s', 'other:t209', 'o-t209-s', 'https://other.example/e/t209c', 'open', now(), '{}');
-- The waiting item has the candidate and console item B26's writer files for it, and a second
-- candidate of this source that belongs to no item being taken down.
insert into public.candidates (id, kind, fields, evidence, source_id, decision) values
  ('00000000-0000-4000-8000-0000002090d1', 'event', '{"title": "Test Waiting Night with Jane Doe", "venue": "Test Waiting Hall"}',
   '{"notes": ["Test Waiting Night with Jane Doe"]}', pg_temp.src('own.web.t209'), 'queued'),
  ('00000000-0000-4000-8000-0000002090d3', 'event', '{"title": "Test Other Night"}',
   '{"notes": ["Test Other Night"]}', pg_temp.src('own.web.t209'), 'queued');
insert into public.verification_queue (id, candidate_id, reason_codes, due_by) values
  ('00000000-0000-4000-8000-0000002090d2', '00000000-0000-4000-8000-0000002090d1', array['mid_confidence'], now() + interval '1 day'),
  ('00000000-0000-4000-8000-0000002090d4', '00000000-0000-4000-8000-0000002090d3', array['mid_confidence'], now() + interval '1 day');
insert into public.discovery_queue (item_id, reasons, confidence, due_by, candidate_id)
values ('evt_own_t209w', '["new source (own data, not yet onboarded)"]', 0.6, now() + interval '1 day',
        '00000000-0000-4000-8000-0000002090d1');
insert into public.discovery_history (item_id, action, detail) values
  ('evt_own_t209a', 'created', '{"title": "Test Own Night with Jane Doe"}'),
  ('evt_own_t209w', 'created', '{"title": "Test Waiting Night with Jane Doe"}'),
  ('evt_own_t209s', 'created', '{"title": "Test Shared Night"}');

-- The history guard stays narrow: an item that is not taken down keeps its history, whatever is set.
select throws_ok($$ delete from public.discovery_history where item_id = 'evt_own_t209s' $$, '42501', null,
  'discovery_history is still append-only');
select set_config('tonightly.own_takedown_items', 'evt_own_t209s', true);
select throws_ok($$ delete from public.discovery_history where item_id = 'evt_own_t209s' $$, '42501', null,
  'and the setting alone does not open it for a live item');
select set_config('tonightly.own_takedown_items', '', true);

-- A. published, own only
select lives_ok(format($$ select private.own_item_takedown(%L, 'event', '00000000-0000-4000-8000-0000002090f2') $$,
                       pg_temp.src('own.web.t209')), 'a published own-only event is taken down');
select is((select title from public.events where id = '00000000-0000-4000-8000-0000002090f2'), 'Listing removed', 'events.title is fixed text');
select is((select venue_text from public.events where id = '00000000-0000-4000-8000-0000002090f2'), 'Listing removed', 'and events.venue_text');
select is((select listing_status from public.events where id = '00000000-0000-4000-8000-0000002090f2'), 'hidden', 'and it is hidden');
select is((select title || '|' || coalesce(venue_name, 'null') || '|' || (location is null)::text
             from public.discovery_items where id = 'evt_own_t209a'),
  'Listing removed|null|true', 'the discovery item has a fixed title and no venue or location');
select is((select count(*)::int from public.discovery_history where item_id = 'evt_own_t209a'), 0, 'its discovery history is gone');
select is((select count(*)::int from public.events_history where row_id = '00000000-0000-4000-8000-0000002090f2'), 0,
  'and the event''s old versions');

-- B. waiting in the discovery queue: no events row
select throws_ok(format($$ select private.own_event_item_takedown(%L, 'evt_own_nobody') $$, pg_temp.src('own.web.t209')),
  'P0002', null, 'an item this source never saw is refused');
select lives_ok(format($$ select private.own_event_item_takedown(%L, 'evt_own_t209w') $$, pg_temp.src('own.web.t209')),
  'a waiting own event can be taken down');
select is((select title from public.discovery_items where id = 'evt_own_t209w'), 'Listing removed', 'its title is fixed text');
select is((select visibility from public.discovery_items where id = 'evt_own_t209w'), 'taken_down', 'and it is taken down');
select isnt((select resolved_at from public.discovery_queue where item_id = 'evt_own_t209w'), null, 'its queue row is closed');
select is((select count(*)::int from public.discovery_history where item_id = 'evt_own_t209w'), 0, 'its history is gone');
select is((select fields::text || evidence::text from public.candidates where id = '00000000-0000-4000-8000-0000002090d1') like '%Waiting%',
  false, 'its candidate holds no own text');
select is((select decision from public.candidates where id = '00000000-0000-4000-8000-0000002090d1'), 'rejected',
  'and is rejected');
select is((select state || '/' || decision from public.verification_queue where id = '00000000-0000-4000-8000-0000002090d2'),
  'decided/reject', 'and its console item is closed, so it cannot be published');
select is((select c.decision || '|' || v.state || '|' || (c.fields ->> 'title')
             from public.candidates c join public.verification_queue v on v.candidate_id = c.id
            where c.id = '00000000-0000-4000-8000-0000002090d3'),
  'queued|open|Test Other Night', 'a candidate of another item is untouched');
select is((select count(*)::int from public.own_import_blocks where external_id = 'evt-t209-w'), 1, 'and the file''s key is blocked');

-- C. another source also lists it: its text stays
select lives_ok(format($$ select private.own_item_takedown(%L, 'event', '00000000-0000-4000-8000-0000002090f3') $$,
                       pg_temp.src('own.web.t209')), 'a shared event is taken down for this source');
select is((select title from public.events where id = '00000000-0000-4000-8000-0000002090f3'), 'Test Shared Night',
  'the event another source lists keeps its text');
select is((select title from public.discovery_items where id = 'evt_own_t209s'), 'Test Shared Night', 'and its discovery item');
select is((select count(*)::int from public.discovery_item_sources where item_id = 'evt_own_t209s' and source_id = 'own:own.web.t209'), 0,
  'but this source''s sighting is gone');
select is((select payload::text like '%own:own.web.t209%' from public.discovery_items where id = 'evt_own_t209s'), false,
  'and is out of the merged record');
select is((select count(*)::int from public.discovery_history where item_id = 'evt_own_t209s'), 1, 'its history stays');

-- D. a place: the delivered record held in candidates and the queue, and the place's old versions
insert into public.place_external_ids (place_id, system, external_id)
values ('00000000-0000-4000-8000-0000002090e3', 'own.web.t209', 'plc-t209-3');
insert into public.candidates (id, kind, fields, source_id, match_id, decision)
values ('00000000-0000-4000-8000-0000002090c1', 'place',
        '{"external_id": "plc-t209-3", "name": "Test Own Only Lounge", "address": "1 Test Road"}',
        pg_temp.src('own.web.t209'), '00000000-0000-4000-8000-0000002090e3', 'queued');
insert into public.verification_queue (id, candidate_id, reason_codes, due_by)
values ('00000000-0000-4000-8000-0000002090c2', '00000000-0000-4000-8000-0000002090c1', array['mid_confidence'],
        now() + interval '1 day');
select lives_ok(format($$ select private.own_item_takedown(%L, 'place', '00000000-0000-4000-8000-0000002090e3') $$,
                       pg_temp.src('own.web.t209')), 'an own place with a waiting candidate is taken down');
select is((select count(*)::int from public.candidates where source_id = pg_temp.src('own.web.t209')
             and fields ->> 'external_id' = 'plc-t209-3'), 0, 'the delivered record in candidates is gone');
select is((select state from public.verification_queue where id = '00000000-0000-4000-8000-0000002090c2'), 'decided',
  'and its queue row is closed');
select is((select count(*)::int from public.places_history where row_id = '00000000-0000-4000-8000-0000002090e3'), 0,
  'and the place''s old versions are gone');

-- 38. One trend item taken down; label gone now ------------------------------------------------------
insert into ranking.buzz (kind, id, city_id, label, mentions, families, by_family, score, week_points, baseline, rising, plansy_people,
                          day_points, suspect_share, computed_at)
values ('place', pg_temp.id('P2'), (select id from public.cities where slug = 'nairobi'), 'talked_about',
        6, array['instagram'], '{}'::jsonb, 1, 1, 0, true, 0, 1, 0, now());
insert into ranking.buzz_observations (kind, item_id, source_id, family, channel, day, voice_key, voices, mentions, observed_at)
values ('place', pg_temp.id('P2'), pg_temp.src('own.web.t209'), 'instagram', 'hashtag', current_date - 1, '*', 5, 6, now());
select lives_ok(format($$ select private.own_item_takedown(%L, 'trend', %L) $$, pg_temp.src('own.web.t209'), pg_temp.id('P2')),
  'own_item_takedown_trend: the takedown runs');
select is((select count(*)::int from ranking.buzz_observations where item_id = pg_temp.id('P2') and source_id = pg_temp.src('own.web.t209')),
  0, 'the counts are gone');
select is((select count(*)::int from ranking.buzz where id = pg_temp.id('P2')), 0, 'and the label, now');
insert into ranking.buzz_observations (kind, item_id, source_id, family, channel, day, voice_key, voices, mentions, observed_at)
values ('place', pg_temp.id('P2'), pg_temp.src('own.web.t209'), 'instagram', 'hashtag', current_date, '*', 5, 6, now());
select is((select count(*)::int from ranking.buzz_observations where item_id = pg_temp.id('P2') and source_id = pg_temp.src('own.web.t209')),
  0, 'later counts for it are dropped');
insert into public.place_field_values (place_id, field, value, source_id, licence_class)
values (pg_temp.id('P2'), 'website', '"https://p2-facts.example"', pg_temp.src('own.web.t209'), 'own_collected');
select is((select count(*)::int from public.place_field_values where place_id = pg_temp.id('P2') and source_id = pg_temp.src('own.web.t209')),
  1, 'but a trend takedown leaves the place''s facts alone');

-- 39. Venue removal reaches own data and blocks it ----------------------------------------------------
select lives_ok($$ select private.admin_remove_listing('places', pg_temp.id('P2'), 'test: venue asked') $$, 'the venue''s removal runs');
select is((select count(*)::int from public.place_field_values where place_id = pg_temp.id('P2') and source_id = pg_temp.src('own.web.t209')),
  0, 'own_place_removed_stays_removed: own values go');
insert into public.place_field_values (place_id, field, value, source_id, licence_class)
values (pg_temp.id('P2'), 'website', '"https://p2-again.example"', pg_temp.src('own.web.t209'), 'own_collected');
select is((select count(*)::int from public.place_field_values where place_id = pg_temp.id('P2') and source_id = pg_temp.src('own.web.t209')),
  0, 'and a later own row is dropped at the door');
select is((select listing_status from public.places where id = pg_temp.id('P2')), 'removed', 'the listing stays removed');

-- 41. Platform block stops any own source of that platform ---------------------------------------------
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, paused, market_switches)
values ('own.tiktok.t209', 'own', 'Test own TikTok counts', 'https://tiktok.example#own.tiktok.t209', 'own_collected', 4, true, '{}');
insert into public.own_sources (source_id, platform, kinds, credit_label)
values (pg_temp.src('own.tiktok.t209'), 'tiktok', array['trends'], 'Test TikTok');
insert into public.own_import_blocks (scope, platform, created_by) values ('platform', 'tiktok', pg_temp.uid('fran'));
select pg_temp.decide('test: try to switch on a blocked platform');
select throws_ok($$ update public.sources set paused = false where key = 'own.tiktok.t209' $$, '55000', null,
  'own_platform_block_refuses_new_key: a blocked platform''s source cannot switch on');
select pg_temp.undecide();
select throws_ok($$ delete from public.own_import_blocks $$, '55000', null, 'blocks are append-only');

-- 42. Purged source cannot be switched on without reopen ------------------------------------------------
select lives_ok($$ select private.purge_source(pg_temp.src('own.web.t209')) $$, 'the own source is purged');
select is((select count(*)::int from public.place_field_values where source_id = pg_temp.src('own.web.t209')), 0,
  'nothing of it is left in the values');
select pg_temp.decide('test: switch the purged source on again');
select throws_ok($$ update public.sources set paused = false, opted_out = false where key = 'own.web.t209' $$, '55000', null,
  'own_purged_stays_paused: no switch-on without a reopen decision');
insert into public.source_decisions (source_id, action, decided_by, reason)
values (pg_temp.src('own.web.t209'), 'reopen_purged', pg_temp.uid('fran'), 'test: the founder reopens after the purge');
select lives_ok($$ update public.sources set paused = false, opted_out = false where key = 'own.web.t209' $$,
  'with a reopen decision newer than the purge it switches on');
select pg_temp.undecide();

-- Rights -------------------------------------------------------------------------------------------------
select is(pg_temp.rows('anon', 'select 1 from public.own_sources'), -1::bigint, 'signed-out visitors cannot read own sources');
select is(pg_temp.rows('carol', 'select 1 from public.source_decisions'), 0::bigint, 'a signed-in stranger sees no decision');
select ok(pg_temp.rows('sam', 'select 1 from public.own_import_blocks') >= 1, 'staff read the blocks');
select ok(not has_function_privilege('authenticated', 'private.own_item_takedown(uuid, text, uuid, uuid)', 'EXECUTE')
          and has_function_privilege('service_role', 'private.own_item_takedown(uuid, text, uuid, uuid)', 'EXECUTE'),
          'only the service key runs an item takedown');
select ok(has_function_privilege('service_role', 'private.admin_own_takedown(uuid, uuid, text, uuid, uuid, text)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.admin_own_takedown(uuid, uuid, text, uuid, uuid, text)', 'EXECUTE'),
          'the console''s door goes through the API');

select * from finish();
rollback;
