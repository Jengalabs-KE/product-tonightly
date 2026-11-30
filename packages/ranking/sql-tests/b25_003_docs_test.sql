-- B25 documents: opening hours, diet answers, refreshes, the queue, purges and embeddings.
begin;
select * from no_plan();
\ir _b08_fixtures.psql

-- Opening hours ----------------------------------------------------------------------------------
-- 2027-02-05 is a Friday. Nairobi is UTC+3.
select is(ranking.open_for(ranking.week_ranges('{"fri":[["18:00","23:00"]]}'), null, '2027-02-05 19:00+03', 90, 'Africa/Nairobi'), true, 'open 18-23, at 19:00 for 90 min');
select is(ranking.open_for(ranking.week_ranges('{"fri":[["18:00","23:00"]]}'), null, '2027-02-05 22:00+03', 90, 'Africa/Nairobi'), false, 'closes before the 90 minutes end');
select is(ranking.open_for(ranking.week_ranges('{"fri":[["20:00","02:00"]]}'), null, '2027-02-06 01:00+03', 30, 'Africa/Nairobi'), true, 'past midnight counts for the night before');
select is(ranking.open_for(ranking.week_ranges('{"sun":[["22:00","03:00"]]}'), null, '2027-02-08 01:00+03', 60, 'Africa/Nairobi'), true, 'Sunday night into Monday wraps the week');
select is(ranking.open_for(ranking.week_ranges('{"4": ["09:00-17:00"]}'), null, '2027-02-05 10:00+03', 60, 'Africa/Nairobi'), true, 'schema v0 shape (4 = Friday)');
select is(ranking.open_for(ranking.week_ranges('{"special":[]}'), null, '2027-02-05 10:00+03', 60, 'Africa/Nairobi'), null, 'no weekday at all: unknown, not closed');
select is(ranking.open_for(ranking.week_ranges('{"fri":[]}'), null, '2027-02-05 10:00+03', 60, 'Africa/Nairobi'), false, 'a weekday with no ranges: closed');
select is(ranking.open_for(ranking.week_ranges('{"fri":[["10:00","23:00"]]}'), '[{"date":"2027-02-05","ranges":[],"note":"Closed for a private event"}]',
          '2027-02-05 19:00+03', 60, 'Africa/Nairobi'), false, 'a special day overrides the week');
select is(ranking.week_ranges(null), null, 'no hours: unknown');
select is(ranking.week_ranges('"garbage"'), null, 'bad hours: unknown');

-- Diet answers --------------------------------------------------------------------------------------
select is((ranking.diet_closure(array['vegan'], '{}')).diet_yes, array['pescatarian', 'vegan', 'vegetarian'], 'vegan options mean vegetarian and pescatarian options');
select is((ranking.diet_closure(array['halal'], '{}')).diet_yes, array['halal', 'no_pork'], 'halal means pork-free');
select is((ranking.diet_closure('{}', array['vegetarian'])).diet_no, array['hindu_vegetarian', 'jain', 'vegan', 'vegetarian'], 'no vegetarian rules out vegan, Jain and Hindu vegetarian');
select is((ranking.diet_closure(array['vegan'], array['vegan'])).diet_yes, array['pescatarian', 'vegetarian'], 'no beats yes for the same diet');
select is(ranking.diet_key('vegan-options'), 'vegan', 'tag words map to diets');
select is(ranking.diet_key('gluten-free-options'), null, 'gluten-free is not a diet (allergen data comes from menus)');

-- Refreshes --------------------------------------------------------------------------------------------
select ok(exists (select 1 from ranking.place_docs where place_id = pg_temp.id('P1')), 'a new place has a document at once');
insert into public.menus (id, place_id, source, confirmed_by_venue_at) values ('00000000-0000-4000-8000-00000000b251', pg_temp.id('P1'), 'venue_upload', now());
insert into public.menu_items (menu_id, name, section, allergens, allergens_confirmed)
select '00000000-0000-4000-8000-00000000b251', 'Dish ' || g, 'Mains', '{peanut}', true from generate_series(1, 5) g;
select is((select allergen_unsafe @> array['peanut'] from ranking.place_docs where place_id = pg_temp.id('P1')), true, 'a confirmed menu where every dish has peanut makes it unsafe at once');
select is((select diet_no @> array['vegetarian'] from ranking.place_docs where place_id = pg_temp.id('P1')), true, 'five dishes and none vegetarian: no vegetarian options');
insert into public.menu_items (menu_id, name, section, diet_labels, allergens_confirmed)
values ('00000000-0000-4000-8000-00000000b251', 'Bean stew', 'Mains', '{vegan}', true);
select is((select array[allergen_safe @> array['peanut'], diet_yes @> array['vegan', 'vegetarian']] from ranking.place_docs where place_id = pg_temp.id('P1')),
          array[true, true], 'one safe vegan dish changes both answers');
update public.menu_items set may_contain = '{peanut}' where name = 'Bean stew';
select is((select allergen_unsafe @> array['peanut'] from ranking.place_docs where place_id = pg_temp.id('P1')), true, '"may contain" is not safe');

-- A bulk write goes to the queue, and the worker's refresh empties it.
update public.app_config set value = '{"inline_max_rows":0}' where key = 'ranking.refresh' and scope = 'global';
update public.places set description = 'Charcoal and smoke' where id = pg_temp.id('P1');
select ok(exists (select 1 from ranking.dirty where id = pg_temp.id('P1')), 'over the inline limit: queued');
select ok(ranking.refresh_dirty() >= 1, 'refresh_dirty writes it');
select ok(not exists (select 1 from ranking.dirty where id = pg_temp.id('P1')), 'and the queue is empty');
select ok((select doc @@ to_tsquery('ranking.en', 'charcoal') from ranking.place_docs where place_id = pg_temp.id('P1')), 'with the new text');

-- A purge that finishes refreshes everything still queued, in its own transaction.
update public.places set description = 'Smoked goat' where id = pg_temp.id('P1');
select ok(exists (select 1 from ranking.dirty where id = pg_temp.id('P1')), 'queued again');
insert into public.purge_runs (id, source_id) values ('00000000-0000-4000-8000-00000000b252', (select id from public.sources where key = 'osm'));
update public.purge_runs set finished_at = now() where id = '00000000-0000-4000-8000-00000000b252';
select ok(not exists (select 1 from ranking.dirty), 'a finished purge leaves nothing queued');
update public.app_config set value = '{"inline_max_rows":1000}' where key = 'ranking.refresh' and scope = 'global';

-- Embeddings ---------------------------------------------------------------------------------------------
select is(ranking.store_embeddings('place', 'hash-v1',
  jsonb_build_array(jsonb_build_object('id', pg_temp.id('P1'), 'text_hash', (select text_hash from ranking.place_docs where place_id = pg_temp.id('P1')),
                    'embedding', (select jsonb_agg(0.03125) from generate_series(1, 1024))))), 1, 'a vector for the current text is stored');
update public.places set name = 'Test Grill and Bar' where id = pg_temp.id('P1');
select is((select embedding from ranking.place_docs where place_id = pg_temp.id('P1')), null, 'new text drops the vector at once');
select throws_ok($$ select ranking.store_embeddings('place', 'hash-v1', '[{"id":"00000000-0000-4000-8000-0000000000e1","text_hash":"x","embedding":[1,2]}]') $$,
  '22023', null, 'a vector of the wrong size is refused');

-- A hidden place keeps its document but never comes back from search.
select is((select count(*)::int from ranking.search(null, '{"q":"test hidden bar"}') where id = pg_temp.id('P2')), 0, 'hidden places are not found');
select is((select count(*)::int from ranking.search(null, '{"q":"test grill"}') where id = pg_temp.id('P1')), 1, 'live ones are');

-- Onboarding taste --------------------------------------------------------------------------------------
select ok(ranking.set_onboarding_taste(pg_temp.uid('carol'), '{"food":0.8,"nightlife":2}', array['rooftop', 'nyama-choma']), 'onboarding taste is stored');
select is((select category_weights from public.taste_profiles where user_id = pg_temp.uid('carol')), '{"food":0.8,"nightlife":1}'::jsonb, 'weights are clamped');
select throws_ok($$ select ranking.set_onboarding_taste(pg_temp.uid('carol'), '{"casinos":1}', '{}') $$, '22023', null, 'unknown categories are refused');
select is(ranking.profile_feats('{"food":0.8}', array['nyama-choma']), '{"cat:food": 0.8, "t:nyama choma": 0.8}'::jsonb, 'tags and subcategories share one name');

select * from finish();
rollback;
