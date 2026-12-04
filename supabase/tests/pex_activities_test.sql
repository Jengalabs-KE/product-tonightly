-- pex20: things to do. Made-up things to do, made-up sources and places; no real people.
--   L  live, two sources (A open data, B public page): loses A's facts on a purge, keeps B's
--   O  live, source A only: hidden by a purge of A
--   C1 live, source C only        H  hidden       R  removed       N  live but no source link
--   PA live, one source that is paused
--   V1, V2 at a venue that is removed      W1 at a venue removed through B21's own removal
--   D1 two sources, one on a domain taken down   D2 only that domain   D3 a look-alike domain
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.a(name text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-0000000ac' || lpad(case name
    when 'L' then '01' when 'O' then '02' when 'C1' then '03' when 'H' then '04' when 'R' then '05' when 'N' then '06'
    when 'PA' then '07' when 'V1' then '08' when 'V2' then '09' when 'W1' then '10' when 'D1' then '11' when 'D2' then '12'
    when 'D3' then '13' when 'S' then '14' end, 3, '0'))::uuid
$$;

insert into public.sources (key, type, name, url_or_handle, licence_class, reliability) values
  ('act_a', 'site', 'Test activity site A', 'https://alpha.example', 'open', 0.7),
  ('act_b', 'site', 'Test activity site B', 'https://beta.example', 'public_page', 0.5),
  ('act_c', 'site', 'Test activity site C', 'https://gamma.example', 'open', 0.6),
  ('act_p', 'site', 'Test activity site P', 'https://paused.example', 'open', 0.6),
  ('act_g2', 'site', 'Test activity site G2', 'https://www.gamma2.example', 'open', 0.6),
  ('act_d', 'site', 'Test activity site D', 'https://delta.example', 'public_page', 0.6),
  ('act_ng', 'site', 'Test activity site NG', 'https://notgamma2.example', 'open', 0.6);
create temp table s as select key, id from public.sources where key like 'act\_%';

create temp table ctx as
  select c.id as city_id, (select id from public.areas where city_id = c.id order by slug limit 1) as area_id
  from public.cities c where c.slug = 'nairobi';
create or replace function pg_temp.mk(p_id uuid, p_title text, p_kind text, p_status text, p_place uuid default null)
returns void language sql as $$
  insert into public.activities (id, city_id, area_id, title, kind, place_id, point, listing_status)
  select p_id, ctx.city_id, ctx.area_id, p_title, p_kind, p_place,
         extensions.st_setsrid(extensions.st_makepoint(36.83, -1.24), 4326)::extensions.geography, p_status from ctx
$$;
create or replace function pg_temp.src(k text) returns uuid language sql as $$ select id from pg_temp.s where key = k $$;
create or replace function pg_temp.link(p_activity uuid, p_source text, p_url text) returns void language sql as $$
  insert into public.activity_sources (activity_id, source_id, url) values (p_activity, pg_temp.src(p_source), p_url)
$$;

-- 0. Set-up ---------------------------------------------------------------------------------------
select pg_temp.mk(pg_temp.a('L'), 'Test forest walk', 'outdoors', 'live');
select pg_temp.mk(pg_temp.a('O'), 'Test museum visit', 'sights_and_culture', 'live');
select pg_temp.mk(pg_temp.a('C1'), 'Test go-karting', 'active_and_sport', 'live');
select pg_temp.mk(pg_temp.a('H'), 'Test hidden pottery class', 'classes_and_making', 'hidden');
select pg_temp.mk(pg_temp.a('R'), 'Test removed escape room', 'games_and_fun', 'removed');
select pg_temp.mk(pg_temp.a('N'), 'Test live card with no source', 'wellness', 'live');
select pg_temp.mk(pg_temp.a('PA'), 'Test rooftop sunset', 'views_and_sundowners', 'live');

select pg_temp.link(pg_temp.a('L'), 'act_a', 'https://alpha.example/forest');
select pg_temp.link(pg_temp.a('L'), 'act_b', 'https://beta.example/karura');
select pg_temp.link(pg_temp.a('O'), 'act_a', 'https://alpha.example/museum');
select pg_temp.link(pg_temp.a('C1'), 'act_c', 'https://gamma.example/karts');
select pg_temp.link(pg_temp.a('H'), 'act_c', 'https://gamma.example/pottery');
select pg_temp.link(pg_temp.a('PA'), 'act_p', 'https://paused.example/roof');

insert into public.activity_field_values (activity_id, field, value, source_id, licence_class, confidence) values
  (pg_temp.a('L'), 'setting', '"outdoor"', pg_temp.src('act_a'), 'open', 0.9),
  (pg_temp.a('L'), 'price_min_minor', '0', pg_temp.src('act_a'), 'open', 0.9),
  (pg_temp.a('L'), 'price_max_minor', '50000', pg_temp.src('act_a'), 'open', 0.9),
  (pg_temp.a('L'), 'price_max_minor', '80000', pg_temp.src('act_b'), 'public_page', 0.6),
  (pg_temp.a('L'), 'good_with_kids', 'true', pg_temp.src('act_b'), 'public_page', 0.6),
  (pg_temp.a('L'), 'duration_min_minutes', '60', pg_temp.src('act_b'), 'public_page', 0.6),
  (pg_temp.a('L'), 'duration_max_minutes', '120', pg_temp.src('act_b'), 'public_page', 0.6),
  (pg_temp.a('L'), 'day_parts', '["morning","afternoon"]', pg_temp.src('act_b'), 'public_page', 0.6),
  (pg_temp.a('O'), 'setting', '"indoor"', pg_temp.src('act_a'), 'open', 0.9),
  (pg_temp.a('C1'), 'setting', '"both"', pg_temp.src('act_c'), 'open', 0.9);
update public.sources set paused = true where key = 'act_p';

-- 1. The shape ------------------------------------------------------------------------------------
select has_table('public', 'activities', 'activities exists');
select has_table('public', 'activity_field_values', 'activity_field_values exists');
select has_table('public', 'activity_sources', 'activity_sources exists');
select has_table('ranking', 'activity_docs', 'ranking.activity_docs exists');
select is((select count(*)::int from public.categories c
            where c.slug in (select jsonb_array_elements_text(private.config_value('activities.kinds')))), 10,
          'the ten kinds are rows in categories and are listed in settings');
select is((select count(*)::int from public.activities), 7, 'set-up made seven things to do');

select throws_ok(format($$update public.activities set day_parts = '{noon}' where id = %L$$, pg_temp.a('L')), '23514', null,
                 'a day part must be morning, afternoon, sundowner, evening or late');
select throws_ok(format($$update public.activities set kind = 'food' where id = %L$$, pg_temp.a('L')), '23514', null,
                 'a category that is not a thing-to-do kind is refused');
select throws_ok(format($$update public.activities set price_min_minor = -1 where id = %L$$, pg_temp.a('L')), '23514', null,
                 'a price cannot be negative');
select throws_ok(format($$update public.activities set booking_method = 'fax' where id = %L$$, pg_temp.a('L')), '23514', null,
                 'booking is walk_in, link, call or partner');
select throws_ok(format($$update public.activities set setting = 'underwater' where id = %L$$, pg_temp.a('L')), '23514', null,
                 'setting is indoor, outdoor or both');
select throws_ok(format($$update public.activities set listing_status = 'candidate' where id = %L$$, pg_temp.a('L')), '23514', null,
                 'state is live, hidden or removed');
select throws_ok($$insert into public.activities (city_id, title, kind, point)
                   select city_id, 'Test no area', 'outdoors', extensions.st_setsrid(extensions.st_makepoint(0, 0), 4326)::extensions.geography
                   from pg_temp.ctx$$, '23502', null, 'area is always set: a point in no area is refused');

-- 2. Reads: only live rows that have a readable source --------------------------------------------
select is(pg_temp.rows('anon', 'select 1 from public.activities'), 3::bigint,
          'signed out: only the three live things to do with a source');
select is(pg_temp.rows('carol', 'select 1 from public.activities'), 3::bigint, 'signed in: the same three');
select is(pg_temp.rows('vince', 'select 1 from public.activities'), 3::bigint, 'venue staff: the same three');
select is(pg_temp.rows('anon', $$select 1 from public.activities where listing_status <> 'live'$$), 0::bigint,
          'a hidden or removed thing to do is never read');
select is(pg_temp.rows('carol', format('select 1 from public.activities where id in (%L, %L, %L, %L)',
            pg_temp.a('H'), pg_temp.a('R'), pg_temp.a('N'), pg_temp.a('PA'))), 0::bigint,
          'hidden, removed, no-source and paused-source cards are not shown');
select is(pg_temp.rows('sam', 'select 1 from public.activities'), 7::bigint, 'staff read them all');
update public.sources set paused = false where key = 'act_p';
select is(pg_temp.rows('anon', format('select 1 from public.activities where id = %L', pg_temp.a('PA'))), 1::bigint,
          'unpausing the source brings its card back');
update public.sources set paused = true where key = 'act_p';
select is(pg_temp.rows('anon', format('select 1 from public.activities where id = %L', pg_temp.a('PA'))), 0::bigint,
          'and pausing takes it away at once');
select is(pg_temp.rows('anon', 'select 1 from public.activity_field_values'), -1::bigint, 'signed out cannot read values');
select is(pg_temp.rows('anon', 'select 1 from public.activity_sources'), -1::bigint, 'signed out cannot read links');
select is(pg_temp.rows('carol', 'select 1 from public.activity_field_values'), 0::bigint, 'a stranger sees no values');
select is(pg_temp.rows('carol', 'select 1 from public.activity_sources'), 0::bigint, 'a stranger sees no links');
select cmp_ok(pg_temp.rows('sam', 'select 1 from public.activity_field_values'), '>', 0::bigint, 'staff read values');
select cmp_ok(pg_temp.rows('sam', 'select 1 from public.activity_sources'), '>', 0::bigint, 'staff read links');

-- 3. Only the service writes ----------------------------------------------------------------------
select is(pg_temp.try('anon', $$insert into public.activities default values$$), '42501', 'signed out cannot insert a thing to do');
select is(pg_temp.try('carol', $$insert into public.activities default values$$), '42501', 'a signed-in user cannot insert one');
select is(pg_temp.try('vince', format($$update public.activities set title = 'Test taken over' where id = %L$$, pg_temp.a('L'))), '42501',
          'venue staff cannot change one');
select is(pg_temp.try('carol', format($$delete from public.activities where id = %L$$, pg_temp.a('L'))), '42501', 'nor delete one');
select is(pg_temp.try('carol', $$insert into public.activity_field_values default values$$), '42501', 'nor write values');
select is(pg_temp.try('carol', $$insert into public.activity_sources default values$$), '42501', 'nor links');
select is(pg_temp.try('sam', $$insert into public.activities default values$$), '42501', 'even staff write only through the service');
select is(pg_temp.try('service', format($$insert into public.activities (id, city_id, area_id, title, kind, point)
  select %L, c.id, (select id from public.areas where city_id = c.id order by slug limit 1), 'Test service card', 'outdoors',
         extensions.st_setsrid(extensions.st_makepoint(36.8, -1.2), 4326)::extensions.geography
  from public.cities c where c.slug = 'nairobi'$$, pg_temp.a('S'))), 'ok', 'the service key can insert a thing to do');
select is(pg_temp.try('service', format($$insert into public.activity_sources (activity_id, source_id, url)
  values (%L, %L, 'https://alpha.example/service')$$, pg_temp.a('S'), pg_temp.src('act_a'))), 'ok', 'and a link');
select is(pg_temp.try('service', format($$insert into public.activity_field_values (activity_id, field, value, source_id, licence_class)
  values (%L, 'weather_matters', 'true', %L, 'open')$$, pg_temp.a('S'), pg_temp.src('act_a'))), 'ok', 'and a value');
select is((select weather_matters from public.activities where id = pg_temp.a('S')), true, 'the value is applied at once');
select is(pg_temp.try('service', format($$insert into public.activity_field_values (activity_id, field, value, source_id, licence_class)
  values (%L, 'owner_phone', '"x"', %L, 'open')$$, pg_temp.a('S'), pg_temp.src('act_a'))), '23514',
  'a value for a field the shape does not have is refused');
delete from public.activities where id = pg_temp.a('S');

-- 4. Values and winners ----------------------------------------------------------------------------
select is((select price_max_minor from public.activities where id = pg_temp.a('L')), 50000::bigint,
          'the open-data price wins over the public-page price');
select is((select currency from public.activities where id = pg_temp.a('L')), 'KES', 'a price takes the city currency');
select is((select setting from public.activities where id = pg_temp.a('L')), 'outdoor', 'the setting comes from source A');
select is((select good_with_kids from public.activities where id = pg_temp.a('L')), true, 'good with kids comes from source B');
select is((select day_parts from public.activities where id = pg_temp.a('L')), array['morning', 'afternoon'], 'day parts come from source B');
select is((select count(*)::int from public.activity_field_values where activity_id = pg_temp.a('L') and field = 'price_max_minor' and is_current),
          1, 'one current value per field');

-- 5. Search documents ------------------------------------------------------------------------------
select is((select array_agg(activity_id order by activity_id) from ranking.activity_docs),
          array[pg_temp.a('L'), pg_temp.a('O'), pg_temp.a('C1')]::uuid[] ,
          'only live things to do with a readable source have a document');
select ok((select doc @@ plainto_tsquery('simple', 'forest') from ranking.activity_docs where activity_id = pg_temp.a('L')),
          'the document is searchable by title');
select ok((select features @> array['kind:outdoors', 'setting:outdoor', 'kids:yes', 'dp:morning'] from ranking.activity_docs where activity_id = pg_temp.a('L')),
          'the document carries kind, setting, kids and day part');

-- 6. A purge of source A ---------------------------------------------------------------------------
select lives_ok(format($$select private.purge_source(%L)$$, pg_temp.src('act_a')), 'purge source A');
select is((select count(*)::int from public.activity_field_values where source_id = pg_temp.src('act_a')), 0, 'no value from A is left');
select is((select count(*)::int from public.activity_sources where source_id = pg_temp.src('act_a')), 0, 'no link to A is left');
select is((select price_max_minor from public.activities where id = pg_temp.a('L')), 80000::bigint, 'L falls back to B''s price');
select is((select price_min_minor from public.activities where id = pg_temp.a('L')), null, 'a value only A gave is cleared');
select is((select setting from public.activities where id = pg_temp.a('L')), null, 'the setting that came from A is cleared');
select is((select good_with_kids from public.activities where id = pg_temp.a('L')), true, 'B''s facts stay');
select is((select listing_status from public.activities where id = pg_temp.a('L')), 'live', 'L still has a source and stays live');
select is(pg_temp.rows('anon', format('select 1 from public.activities where id = %L', pg_temp.a('L'))), 1::bigint, 'and is still read');
select is((select listing_status || ':' || review_reason from public.activities where id = pg_temp.a('O')), 'hidden:source_purged',
          'O had only A: hidden at once and sent to a person');
select is(pg_temp.rows('anon', format('select 1 from public.activities where id = %L', pg_temp.a('O'))), 0::bigint, 'O is no longer read');
select ok(not exists (select 1 from ranking.activity_docs where activity_id = pg_temp.a('O')), 'O''s document is deleted');
select ok((select not (features @> array['setting:outdoor']) and features @> array['kids:yes'] and not (features @> array['free'])
             from ranking.activity_docs where activity_id = pg_temp.a('L')),
          'L''s document is rebuilt without A''s facts');
select is((select (report -> 'activities' ->> 'activities_hidden')::int from public.purge_runs where source_id = pg_temp.src('act_a')), 1,
          'the purge report says how many things to do it hid');
select is((select (report -> 'activities' ->> 'activity_sources')::int from public.purge_runs where source_id = pg_temp.src('act_a')), 2,
          'and how many links it deleted');

-- 7. A removed source cannot write back ------------------------------------------------------------
select is(pg_temp.try('service', format($$insert into public.activity_sources (activity_id, source_id, url)
  values (%L, %L, 'https://alpha.example/again')$$, pg_temp.a('O'), pg_temp.src('act_a'))), '55000',
  'the purged source cannot write a link');
select is(pg_temp.try('service', format($$insert into public.activity_field_values (activity_id, field, value, source_id, licence_class)
  values (%L, 'setting', '"indoor"', %L, 'open')$$, pg_temp.a('O'), pg_temp.src('act_a'))), '55000',
  'nor a value');
select is(pg_temp.rows('anon', format('select 1 from public.activities where id = %L', pg_temp.a('O'))), 0::bigint, 'O stays hidden');

-- 8. Takedown by item ------------------------------------------------------------------------------
select is(pg_temp.try('carol', format($$select private.activity_takedown('item', %L)$$, pg_temp.a('L'))), '42501',
          'a signed-in user cannot run a takedown');
select is(pg_temp.try('anon', format($$select private.activity_takedown('item', %L)$$, pg_temp.a('L'))), '42501',
          'nor a signed-out visitor');
select is(pg_temp.try('service', format($$select private.activity_takedown('item', %L)$$, pg_temp.a('L'))), 'ok', 'the service removes L');
select is((select listing_status from public.activities where id = pg_temp.a('L')), 'removed', 'L is removed');
select is(pg_temp.rows('anon', format('select 1 from public.activities where id = %L', pg_temp.a('L'))), 0::bigint, 'L is gone from reads');
select is((select count(*)::int from public.activity_sources where activity_id = pg_temp.a('L')), 0, 'its links are gone');
select is((select count(*)::int from public.activity_field_values where activity_id = pg_temp.a('L')), 0, 'its outside values are gone');
select is((select price_max_minor from public.activities where id = pg_temp.a('L')), null, 'the facts in its row are cleared');
select ok(not exists (select 1 from ranking.activity_docs where activity_id = pg_temp.a('L')), 'its document is gone');
select is(pg_temp.try('service', format($$update public.activities set listing_status = 'live', price_max_minor = 1 where id = %L$$, pg_temp.a('L'))),
          'ok', 'a job may try to bring it back');
select is((select listing_status from public.activities where id = pg_temp.a('L')) || ':' || coalesce((select price_max_minor::text from public.activities where id = pg_temp.a('L')), 'null'),
          'removed:null', 'but it stays removed and empty');
select is(pg_temp.try('service', format($$insert into public.activity_sources (activity_id, source_id, url)
  values (%L, %L, 'https://beta.example/new')$$, pg_temp.a('L'), pg_temp.src('act_b'))), 'ok', 'a loader may send a new link');
select is((select count(*)::int from public.activity_sources where activity_id = pg_temp.a('L')), 0, 'which is skipped for a removed thing to do');
select is(pg_temp.try('service', format($$select private.activity_takedown('item', %L)$$, '00000000-0000-4000-8000-0000000000ff')), 'P0002',
          'an unknown item is reported');

-- 9. Takedown by venue -----------------------------------------------------------------------------
insert into public.places (id, name, category, location, listing_status, source_ids) values
  ('00000000-0000-4000-8000-0000000ca001', 'Test Karting Venue', 'family',
   extensions.st_setsrid(extensions.st_makepoint(36.84, -1.25), 4326)::extensions.geography, 'live', '{}'),
  ('00000000-0000-4000-8000-0000000ca002', 'Test Climbing Venue', 'family',
   extensions.st_setsrid(extensions.st_makepoint(36.85, -1.26), 4326)::extensions.geography, 'live', '{}');
select pg_temp.mk(pg_temp.a('V1'), 'Test venue karts', 'active_and_sport', 'live', '00000000-0000-4000-8000-0000000ca001');
select pg_temp.mk(pg_temp.a('V2'), 'Test venue track day', 'active_and_sport', 'live', '00000000-0000-4000-8000-0000000ca001');
select pg_temp.mk(pg_temp.a('W1'), 'Test venue wall', 'active_and_sport', 'live', '00000000-0000-4000-8000-0000000ca002');
select pg_temp.link(pg_temp.a('V1'), 'act_c', 'https://gamma.example/v1');
select pg_temp.link(pg_temp.a('V2'), 'act_c', 'https://gamma.example/v2');
select pg_temp.link(pg_temp.a('W1'), 'act_c', 'https://gamma.example/w1');
select is(pg_temp.rows('anon', 'select 1 from public.activities'), 4::bigint, 'before the takedown: C1 and the three venue cards are read');
select is(pg_temp.try('service', $$select private.activity_takedown('venue', '00000000-0000-4000-8000-0000000ca001')$$), 'ok',
          'takedown by venue');
select is((select listing_status from public.places where id = '00000000-0000-4000-8000-0000000ca001'), 'removed', 'the place is removed');
select is((select array_agg(listing_status order by title) from public.activities where id in (pg_temp.a('V1'), pg_temp.a('V2'))),
          array['removed', 'removed'], 'and every thing to do linked to it');
select is(pg_temp.rows('anon', 'select 1 from public.activities'), 2::bigint, 'only C1 and the other venue''s card are read');
select ok(not exists (select 1 from ranking.activity_docs where activity_id in (pg_temp.a('V1'), pg_temp.a('V2'))), 'their documents are gone');
select lives_ok($$select private.admin_remove_listing('places', '00000000-0000-4000-8000-0000000ca002', 'test')$$,
                'B21''s own removal of the other place');
select is((select listing_status from public.activities where id = pg_temp.a('W1')), 'removed',
          'removes its things to do too, without a second call');
select is(pg_temp.rows('anon', 'select 1 from public.activities'), 1::bigint, 'only C1 is left to read');

-- 10. Takedown by domain ---------------------------------------------------------------------------
select pg_temp.mk(pg_temp.a('D1'), 'Test two-source walk', 'outdoors', 'live');
select pg_temp.mk(pg_temp.a('D2'), 'Test one-source museum', 'sights_and_culture', 'live');
select pg_temp.mk(pg_temp.a('D3'), 'Test look-alike domain', 'outdoors', 'live');
select pg_temp.link(pg_temp.a('D1'), 'act_g2', 'https://www.gamma2.example/walk');
select pg_temp.link(pg_temp.a('D1'), 'act_d', 'https://delta.example/walk');
select pg_temp.link(pg_temp.a('D2'), 'act_g2', 'https://gamma2.example:8080/museum?x=1');
select pg_temp.link(pg_temp.a('D3'), 'act_ng', 'https://notgamma2.example/z');
insert into public.activity_field_values (activity_id, field, value, source_id, licence_class) values
  (pg_temp.a('D1'), 'setting', '"outdoor"', pg_temp.src('act_g2'), 'open'),
  (pg_temp.a('D1'), 'good_with_kids', 'true', pg_temp.src('act_d'), 'public_page');
select is(pg_temp.rows('anon', 'select 1 from public.activities'), 4::bigint,
          'before the takedown: C1, D1, D2 and D3 are read');
select is(pg_temp.try('service', $$select private.activity_takedown('all_from_domain', 'https://www.GAMMA2.example/')$$), 'ok',
          'takedown by domain, given as a link');
select is((select count(*)::int from public.activity_sources where activity_id in (pg_temp.a('D1'), pg_temp.a('D2')) and source_id = pg_temp.src('act_g2')),
          0, 'every link to the domain is deleted, with any port, path or www');
select is((select count(*)::int from public.activity_field_values where source_id = pg_temp.src('act_g2')), 0, 'and every value from its sources');
select is((select listing_status from public.activities where id = pg_temp.a('D1')), 'live', 'D1 has another source and stays live');
select is((select setting from public.activities where id = pg_temp.a('D1')), null, 'without the domain''s facts');
select is((select good_with_kids from public.activities where id = pg_temp.a('D1')), true, 'and with the other source''s');
select is((select listing_status || ':' || review_reason from public.activities where id = pg_temp.a('D2')), 'hidden:domain_removed',
          'D2 had only that domain: hidden and sent to a person');
select is(pg_temp.rows('anon', format('select 1 from public.activities where id = %L', pg_temp.a('D2'))), 0::bigint, 'D2 is no longer read');
select is(pg_temp.rows('anon', format('select 1 from public.activities where id = %L', pg_temp.a('D3'))), 1::bigint,
          'a look-alike domain is not touched');
select ok(not exists (select 1 from ranking.activity_docs where activity_id = pg_temp.a('D2')), 'D2''s document is deleted');
select ok(exists (select 1 from ranking.activity_docs where activity_id = pg_temp.a('D1')), 'D1''s document is kept, rebuilt');
select is(pg_temp.try('service', $$select private.activity_takedown('all_from_domain', 'not a domain')$$), '22023', 'a bad domain is refused');

-- 11. Takedown by source ---------------------------------------------------------------------------
select is(pg_temp.try('service', $$select private.activity_takedown('source', 'act_c')$$), 'ok', 'takedown by source');
select is(pg_temp.rows('anon', format('select 1 from public.activities where id = %L', pg_temp.a('C1'))), 0::bigint,
          'C1 had only that source: no longer read');
select is((select listing_status || ':' || review_reason from public.activities where id = pg_temp.a('C1')), 'hidden:source_purged',
          'hidden and sent to a person');
select is((select count(*)::int from public.activity_sources where source_id = pg_temp.src('act_c')), 0, 'no link to the source is left');
select is((select count(*)::int from public.activity_field_values where source_id = pg_temp.src('act_c')), 0, 'and no value');
select is(pg_temp.try('service', $$select private.activity_takedown('source', 'no_such_source')$$), 'P0002', 'an unknown source is reported');
select is(pg_temp.try('service', $$select private.activity_takedown('everything', 'x')$$), '22023', 'an unknown scope is refused');

-- 12. What is left ---------------------------------------------------------------------------------
select is(pg_temp.rows('anon', 'select 1 from public.activities'), 2::bigint, 'only D1 and D3 can still be read');
select is((select array_agg(activity_id order by activity_id) from ranking.activity_docs),
          array[pg_temp.a('D1'), pg_temp.a('D3')]::uuid[], 'and only they have documents');

select * from finish();
rollback;
