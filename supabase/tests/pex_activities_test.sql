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

-- Round 2 set-up: more made-up things to do, sources and requests ----------------------------------
create or replace function pg_temp.n(i int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-0000000bb' || lpad(i::text, 3, '0'))::uuid
$$;
create or replace function pg_temp.sid(k text) returns uuid language sql as $$ select id from public.sources where key = k $$;
create or replace function pg_temp.slink(p_activity uuid, p_source text, p_url text) returns void language sql as $$
  insert into public.activity_sources (activity_id, source_id, url) values (p_activity, pg_temp.sid(p_source), p_url)
$$;
insert into public.sources (key, type, name, url_or_handle, licence_class, reliability) values
  ('f1_v', 'site', 'Test vendor V', 'https://vendor1.example', 'vendor', 0.5),
  ('f1_o', 'site', 'Test source O', 'https://other1.example', 'open', 0.7),
  ('f1_k', 'site', 'Test vendor K', 'https://vendor2.example', 'vendor', 0.5),
  ('f1_a', 'site', 'Test vendor A', 'https://vendor3.example', 'vendor', 0.5),
  ('f1_p', 'site', 'Test vendor P', 'https://vendor4.example', 'vendor', 0.5),
  ('f2_a', 'site', 'Test dom1 site', 'https://dom1.example', 'open', 0.6),
  ('f2_b', 'site', 'Test other2 site', 'https://other2.example', 'open', 0.6);

-- 13. A purge or a pause hides a card whose required fact came only from the stopped source -------
-- T: title and point from vendor V, one link from O. K: kind only from K. A: area only from A.
-- P: title from P (paused later). Q: title from V (wins) and from O (falls back).
select pg_temp.mk(pg_temp.n(1), 'Test T row title', 'outdoors', 'live');
select pg_temp.mk(pg_temp.n(2), 'Test K row title', 'outdoors', 'live');
select pg_temp.mk(pg_temp.n(3), 'Test A row title', 'outdoors', 'live');
select pg_temp.mk(pg_temp.n(4), 'Test P row title', 'outdoors', 'live');
select pg_temp.mk(pg_temp.n(5), 'Test Q row title', 'outdoors', 'live');
select pg_temp.slink(pg_temp.n(i), 'f1_o', 'https://other1.example/t' || i) from generate_series(1, 5) i;
insert into public.activity_field_values (activity_id, field, value, source_id, licence_class) values
  (pg_temp.n(1), 'title', '"Test Vendor Secret Title"', pg_temp.sid('f1_v'), 'vendor'),
  (pg_temp.n(1), 'point', '{"type":"Point","coordinates":[36.91,-1.31]}', pg_temp.sid('f1_v'), 'vendor'),
  (pg_temp.n(2), 'kind', '"wildlife"', pg_temp.sid('f1_k'), 'vendor'),
  (pg_temp.n(3), 'area_id', to_jsonb((select id from public.areas where id <> (select area_id from pg_temp.ctx)
                                       and city_id = (select city_id from pg_temp.ctx) order by slug limit 1)),
   pg_temp.sid('f1_a'), 'vendor'),
  (pg_temp.n(4), 'title', '"Test Paused Vendor Title"', pg_temp.sid('f1_p'), 'vendor'),
  (pg_temp.n(5), 'title', '"Test Q Vendor Title"', pg_temp.sid('f1_v'), 'venue'),
  (pg_temp.n(5), 'title', '"Test Q Other Title"', pg_temp.sid('f1_o'), 'open');
select is((select title from public.activities where id = pg_temp.n(1)), 'Test Vendor Secret Title', 'T: the vendor''s title is served');
select is(pg_temp.rows('anon', format($$select 1 from public.activities where id = %L$$, pg_temp.n(1))), 1::bigint, 'T is read');
select ok(exists (select 1 from ranking.activity_docs where activity_id = pg_temp.n(1) and doc @@ plainto_tsquery('simple', 'secret')),
          'and its document holds the words');
select is((select title from public.activities where id = pg_temp.n(5)), 'Test Q Vendor Title', 'Q: the vendor''s title wins');

select lives_ok(format($$select private.purge_source(%L)$$, pg_temp.sid('f1_v')), 'purge vendor V');
select is((select listing_status || ':' || review_reason from public.activities where id = pg_temp.n(1)), 'hidden:source_purged',
          'T gave title and point and has another link: hidden and sent to a person');
select is(pg_temp.rows('anon', format($$select 1 from public.activities where id = %L$$, pg_temp.n(1))), 0::bigint, 'anon reads nothing of T');
select ok(not exists (select 1 from ranking.activity_docs where doc @@ plainto_tsquery('simple', 'secret') or embed_text ilike '%secret%'),
          'no search document holds the purged words');
select is((select listing_status from public.activities where id = pg_temp.n(5)), 'live', 'Q has another title source and stays live');
select is((select title from public.activities where id = pg_temp.n(5)), 'Test Q Other Title', 'with that source''s title');

select lives_ok(format($$select private.purge_source(%L)$$, pg_temp.sid('f1_k')), 'purge the source that gave only the kind');
select is((select listing_status || ':' || review_reason from public.activities where id = pg_temp.n(2)), 'hidden:source_purged',
          'K is hidden, not left on the purged kind');
select is(pg_temp.rows('anon', format($$select 1 from public.activities where id = %L$$, pg_temp.n(2))), 0::bigint, 'anon reads nothing of K');
select ok(not exists (select 1 from ranking.activity_docs where activity_id = pg_temp.n(2)), 'K has no document');

select lives_ok(format($$select private.purge_source(%L)$$, pg_temp.sid('f1_a')), 'purge the source that gave only the area');
select is((select listing_status || ':' || review_reason from public.activities where id = pg_temp.n(3)), 'hidden:source_purged',
          'A is hidden, not left on the purged area');
select is(pg_temp.rows('anon', format($$select 1 from public.activities where id = %L$$, pg_temp.n(3))), 0::bigint, 'anon reads nothing of A');

select is(pg_temp.rows('anon', format($$select 1 from public.activities where id = %L$$, pg_temp.n(4))), 1::bigint, 'P is read');
update public.sources set paused = true where key = 'f1_p';
select is(pg_temp.rows('anon', format($$select 1 from public.activities where id = %L$$, pg_temp.n(4))), 0::bigint,
          'pausing the source that gave the title stops the card being served');
select is((select listing_status || ':' || review_reason from public.activities where id = pg_temp.n(4)), 'hidden:source_paused',
          'P is hidden and says why');
select ok(not exists (select 1 from ranking.activity_docs where activity_id = pg_temp.n(4)), 'and has no document');
update public.sources set paused = false where key = 'f1_p';
select is((select listing_status || ':' || title from public.activities where id = pg_temp.n(4)), 'live:Test Paused Vendor Title',
          'unpausing brings the card back with its title');
select is(pg_temp.rows('anon', format($$select 1 from public.activities where id = %L$$, pg_temp.n(4))), 1::bigint, 'and it is read again');

-- 14. A removed domain cannot come back -------------------------------------------------------------
select pg_temp.mk(pg_temp.n(10), 'Test dom1 and other2 walk', 'outdoors', 'live');
select pg_temp.mk(pg_temp.n(11), 'Test dom1 only walk', 'outdoors', 'live');
select pg_temp.slink(pg_temp.n(10), 'f2_a', 'https://dom1.example/x');
select pg_temp.slink(pg_temp.n(10), 'f2_b', 'https://other2.example/x');
select pg_temp.slink(pg_temp.n(11), 'f2_a', 'https://www.dom1.example/y');
select is(pg_temp.try('service', $$select private.activity_takedown('all_from_domain', 'dom1.example')$$), 'ok', 'remove the domain dom1.example');
select is((select count(*)::int from public.source_optouts where pattern = 'dom1.example' and scope = 'domain'), 1,
          'the domain is written to the opt-out list');
select is((select paused from public.sources where key = 'f2_a'), true, 'the source on that domain is paused');
select is((select paused from public.sources where key = 'f2_b'), false, 'an unrelated source is not');
select is(pg_temp.try('service', format($$insert into public.activity_sources (activity_id, source_id, url)
  values (%L, %L, 'https://DOM1.example/a')$$, pg_temp.n(11), pg_temp.sid('f2_a'))), '55000', 'the same source cannot add a link on it, in any letter case');
select is(pg_temp.try('service', format($$insert into public.activity_sources (activity_id, source_id, url)
  values (%L, %L, 'https://www.dom1.example/b')$$, pg_temp.n(10), pg_temp.sid('f2_b'))), '55000', 'another source cannot add a www link');
select is(pg_temp.try('service', format($$insert into public.activity_sources (activity_id, source_id, url)
  values (%L, %L, 'https://Sub.DOM1.Example:8443/c')$$, pg_temp.n(10), pg_temp.sid('f2_b'))), '55000', 'nor a subdomain link, with a port');
select is(pg_temp.try('service', format($$update public.activity_sources set url = 'https://dom1.example/moved'
  where activity_id = %L and source_id = %L$$, pg_temp.n(10), pg_temp.sid('f2_b'))), '55000', 'a link cannot be moved onto the domain either');
select is(pg_temp.try('service', format($$update public.activity_sources set url = 'https://other2.example/moved'
  where activity_id = %L and source_id = %L$$, pg_temp.n(10), pg_temp.sid('f2_b'))), 'ok', 'but can be moved to another domain');
select is(pg_temp.try('service', format($$insert into public.activity_sources (activity_id, source_id, url)
  values (%L, %L, 'https://other2.example/ok')$$, pg_temp.n(10), pg_temp.sid('f2_b'))), 'ok', 'an unrelated domain is still accepted');
select is(pg_temp.try('service', format($$insert into public.activity_sources (activity_id, source_id, url)
  values (%L, %L, 'https://notdom1.example/ok')$$, pg_temp.n(10), pg_temp.sid('f2_b'))), 'ok', 'and so is a look-alike');
select is(pg_temp.try('service', format($$insert into public.activity_sources (activity_id, source_id, url)
  values (%L, %L, 'https://dom1.example.org/ok')$$, pg_temp.n(10), pg_temp.sid('f2_b'))), 'ok', 'and a longer domain');
select is(pg_temp.try('service', format($$update public.activities set listing_status = 'live' where id = %L$$, pg_temp.n(11))), 'ok',
          'a loader sets the hidden card live');
select is(pg_temp.rows('anon', format($$select 1 from public.activities where id = %L$$, pg_temp.n(11))), 0::bigint,
          'but it has no readable source and anon reads nothing');

select pg_temp.mk(pg_temp.n(12), 'Test dom2 walk', 'outdoors', 'live');
select pg_temp.slink(pg_temp.n(12), 'f2_b', 'https://dom2.example/walk');
insert into public.source_optouts (pattern, scope) values ('dom2.example', 'domain');
select is((select count(*)::int from private.optout_violations() where kind = 'activity' and item_id = pg_temp.n(12)), 1,
          'the opt-out check counts a live thing to do with a link on an opted-out domain');
select is(pg_temp.try('service', $$select private.activity_takedown('all_from_domain', 'dom2.example')$$), 'ok', 'remove that domain');
select is((select count(*)::int from private.optout_violations() where kind = 'activity'), 0, 'the check finds none after the removal');

-- 15. The console's takedown tools take a thing to do ----------------------------------------------
create or replace function pg_temp.req(i int, p_scope text, p_legal boolean default false) returns uuid language sql as $$
  insert into public.takedown_requests (id, channel, scope, targets, legal_notice)
  values (('00000000-0000-4000-8000-0000000cc' || lpad(i::text, 3, '0'))::uuid, 'email', p_scope, '[]', p_legal)
  returning id
$$;
create or replace function pg_temp.act(p_who text, p_req int, p_action text, p_extra text default '') returns text language sql as $$
  select pg_temp.try('service', format($q$select private.admin_takedown_act(%L, %L, %L %s)$q$, pg_temp.uid(p_who),
         ('00000000-0000-4000-8000-0000000cc' || lpad(p_req::text, 3, '0'))::uuid, p_action, p_extra))
$$;
create or replace function pg_temp.tg(p_who text, p_req int, p_targets text) returns text language sql as $$
  select pg_temp.try('service', format($q$select private.admin_takedown_targets(%L, %L, %L::jsonb)$q$, pg_temp.uid(p_who),
         ('00000000-0000-4000-8000-0000000cc' || lpad(p_req::text, 3, '0'))::uuid, p_targets))
$$;
select pg_temp.mk(pg_temp.n(20), 'Test console hide then remove', 'outdoors', 'live');
select pg_temp.mk(pg_temp.n(21), 'Test console domain', 'outdoors', 'live');
select pg_temp.mk(pg_temp.n(22), 'Test console opt-out', 'outdoors', 'live');
select pg_temp.mk(pg_temp.n(23), 'Test console reject', 'outdoors', 'live');
select pg_temp.mk(pg_temp.n(24), 'Test console domain target', 'outdoors', 'live');
select pg_temp.slink(pg_temp.n(i), 'f2_b', 'https://other2.example/c' || i) from generate_series(20, 24) i where i <> 21;
select pg_temp.slink(pg_temp.n(21), 'f2_b', 'https://dom3.example/z');
select pg_temp.slink(pg_temp.n(22), 'f2_b', 'https://www.dom4.example/z');
select pg_temp.req(1, 'item');
select pg_temp.req(2, 'item');
select pg_temp.req(3, 'all_from_domain');
select pg_temp.req(4, 'item');
select pg_temp.req(5, 'item');
select pg_temp.req(6, 'venue');

select is(pg_temp.tg('sam', 1, format('[{"table":"activities","id":"%s"}]', pg_temp.n(20))), 'ok', 'staff can name a thing to do as a target');
select is(pg_temp.tg('sam', 2, format('[{"table":"users","id":"%s"}]', pg_temp.n(20))), '22023', 'another table is still refused');
select is(pg_temp.act('mo', 1, 'hide'), '42501', 'a moderator is refused');
select is(pg_temp.act('sam', 1, 'hide'), 'ok', 'a curator hides the thing to do');
select is((select listing_status || ':' || review_reason from public.activities where id = pg_temp.n(20)), 'hidden:takedown', 'it is hidden');
select is(pg_temp.rows('anon', format($$select 1 from public.activities where id = %L$$, pg_temp.n(20))), 0::bigint, 'and not read');
select is(pg_temp.act('sam', 1, 'remove', $$, 'made-up reason'$$), 'ok', 'then removes it');
select is((select listing_status from public.activities where id = pg_temp.n(20)), 'removed', 'it is removed');
select is((select count(*)::int from public.activity_sources where activity_id = pg_temp.n(20)), 0, 'with its links gone');

select is(pg_temp.tg('sam', 3, format('["dom3.example", {"table":"activities","id":"%s"}]', pg_temp.n(24))), 'ok', 'a domain request: a domain and a thing to do');
select is(pg_temp.act('sam', 3, 'remove'), '42501', 'a curator cannot close a domain request');
select is(pg_temp.act('fran', 3, 'remove', $$, 'made-up reason'$$), 'ok', 'the founder removes it');
select is((select count(*)::int from public.activity_sources where url ilike '%dom3.example%'), 0, 'every activity link on the domain is gone');
select is((select listing_status from public.activities where id = pg_temp.n(21)), 'hidden', 'a card that had only that link is hidden');
select is((select listing_status from public.activities where id = pg_temp.n(24)), 'removed', 'and the named card is removed');
select is((select count(*)::int from public.source_optouts where pattern = 'dom3.example'), 1, 'the domain is on the opt-out list');

select is(pg_temp.tg('sam', 4, format('[{"table":"activities","id":"%s"}]', pg_temp.n(22))), 'ok', 'an item request for another card');
select is(pg_temp.act('sam', 4, 'remove', $$, 'made-up reason', 'dom4.example', 'domain'$$), 'ok', 'removed with a domain opt-out');
-- Round 2 finding 4: a curator's opt-out no longer deletes the domain's links (it blocks new ones); only the founder's remove does.
select is((select paused from public.sources where key = 'f2_b'), false, 'a curator''s opt-out pauses no source (links on the domain are only blocked: section 17)');
select is((select count(*)::int from public.source_optouts where pattern = 'dom4.example'), 1, 'and is on the list');

select is(pg_temp.tg('sam', 5, format('[{"table":"activities","id":"%s"}]', pg_temp.n(23))), 'ok', 'a request that will be rejected');
select is(pg_temp.act('sam', 5, 'hide'), 'ok', 'it hides the card first');
select is(pg_temp.act('sam', 5, 'reject', $$, 'Test: the business is real and open'$$), 'ok', 'then is rejected');
select is((select listing_status from public.activities where id = pg_temp.n(23)), 'live', 'the card is shown again');

insert into public.places (id, name, category, location, listing_status, source_ids) values
  ('00000000-0000-4000-8000-0000000ca003', 'Test Console Venue', 'family',
   extensions.st_setsrid(extensions.st_makepoint(36.86, -1.27), 4326)::extensions.geography, 'live', '{}');
select is(pg_temp.tg('sam', 6, '[{"table":"places","id":"00000000-0000-4000-8000-0000000ca003"}]'), 'ok', 'a venue target is still taken');
select is(pg_temp.act('sam', 6, 'hide'), 'ok', 'a venue is still hidden');
select is((select listing_status from public.places where id = '00000000-0000-4000-8000-0000000ca003'), 'hidden', 'the place is hidden');
select is(pg_temp.act('sam', 6, 'remove', $$, 'made-up reason'$$), 'ok', 'and removed');
select is((select listing_status from public.places where id = '00000000-0000-4000-8000-0000000ca003'), 'removed', 'the place is removed');

-- 16. A hidden card is not shown again on facts a purge, pause or opt-out took (round 2 findings 1, 2) --
insert into public.sources (key, type, name, url_or_handle, licence_class, reliability) values
  ('g1_v', 'site', 'Test vendor G1V', 'https://vendorg1.example', 'vendor', 0.5),
  ('g1_p', 'site', 'Test vendor G1P', 'https://vendorg1p.example', 'vendor', 0.5),
  ('g1_ok', 'site', 'Test vendor G1OK', 'https://vendorg1ok.example', 'vendor', 0.5),
  ('g2_v', 'site', 'Test vendor G2V', 'https://vendorg2.example', 'vendor', 0.5),
  ('g2_pt', 'site', 'Test vendor G2PT', 'https://vendorg2pt.example', 'vendor', 0.5),
  ('g2_w', 'site', 'Test vendor G2W', 'https://vendorg2w.example', 'vendor', 0.5),
  ('g2_v4', 'site', 'Test vendor G2V4', 'https://vendorg2v4.example', 'vendor', 0.5),
  ('g2_w4', 'site', 'Test vendor G2W4', 'https://vendorg2w4.example', 'vendor', 0.5);
create or replace function pg_temp.tgt(p_who text, p_req int, p_card int) returns text language sql as $$
  select pg_temp.tg(p_who, p_req, format('[{"table":"activities","id":"%s"}]', pg_temp.n(p_card)))
$$;
create or replace function pg_temp.st(p_card int) returns text language sql as $$
  select listing_status || ':' || coalesce(review_reason, '') from public.activities where id = pg_temp.n(p_card)
$$;
create or replace function pg_temp.anon(p_card int) returns bigint language sql as $$
  select pg_temp.rows('anon', format($q$select 1 from public.activities where id = %L$q$, pg_temp.n(p_card)))
$$;
select pg_temp.req(i, 'item') from generate_series(7, 20) i;

-- 16a. Finding 1: hide by takedown, purge the title source, reject.
select pg_temp.mk(pg_temp.n(30), 'Test hidden then purged', 'outdoors', 'live');
select pg_temp.slink(pg_temp.n(30), 'f1_o', 'https://other1.example/g30');
insert into public.activity_field_values (activity_id, field, value, source_id, licence_class) values
  (pg_temp.n(30), 'title', '"Atk secret vendor title two"', pg_temp.sid('g1_v'), 'vendor');
select is(pg_temp.tgt('sam', 7, 30), 'ok', '16a: a request names the card');
select is(pg_temp.act('sam', 7, 'hide'), 'ok', '16a: a curator hides it');
select is(pg_temp.st(30), 'hidden:takedown', '16a: hidden for the takedown');
select lives_ok(format($$select private.purge_source(%L)$$, pg_temp.sid('g1_v')), '16a: purge the title source');
select is((select (report -> 'activities' ->> 'activities_hidden')::int from public.purge_runs where source_id = pg_temp.sid('g1_v')), 1,
          '16a: the purge report counts the card');
select is(pg_temp.st(30), 'hidden:source_purged', '16a: the purge beats the takedown reason');
select is(pg_temp.act('sam', 7, 'reject', $$, 'Test: the business is real'$$), 'ok', '16a: the request is rejected');
select is(pg_temp.st(30), 'hidden:source_purged', '16a: the card stays hidden');
select is(pg_temp.anon(30), 0::bigint, '16a: anon reads nothing');
select ok(not exists (select 1 from ranking.activity_docs where doc @@ plainto_tsquery('simple', 'secret') or embed_text ilike '%secret%'),
          '16a: no search document holds the purged words');

-- 16b. Finding 1: the title source is paused, then the request is corrected.
select pg_temp.mk(pg_temp.n(31), 'Test hidden then paused', 'outdoors', 'live');
select pg_temp.slink(pg_temp.n(31), 'f1_o', 'https://other1.example/g31');
insert into public.activity_field_values (activity_id, field, value, source_id, licence_class) values
  (pg_temp.n(31), 'title', '"Atk paused vendor title two"', pg_temp.sid('g1_p'), 'vendor');
select is(pg_temp.tgt('sam', 8, 31), 'ok', '16b: a request names the card');
select is(pg_temp.act('sam', 8, 'hide'), 'ok', '16b: hidden');
update public.sources set paused = true where key = 'g1_p';
select is(pg_temp.act('sam', 8, 'correct'), 'ok', '16b: the request is corrected');
select is(pg_temp.st(31), 'hidden:source_paused', '16b: the card stays hidden and says why');
select is(pg_temp.anon(31), 0::bigint, '16b: the paused source''s title is not served');
select ok(not exists (select 1 from ranking.activity_docs where doc @@ plainto_tsquery('simple', 'atk paused vendor title two')), '16b: nor is it in a document');
update public.sources set paused = false where key = 'g1_p';
select is(pg_temp.st(31), 'live:', '16b: unpausing brings it back (no request is open)');

-- 16c. An ordinary takedown with every fact readable is shown again on reject.
select pg_temp.mk(pg_temp.n(32), 'Test ordinary takedown', 'outdoors', 'live');
select pg_temp.slink(pg_temp.n(32), 'f1_o', 'https://other1.example/g32');
insert into public.activity_field_values (activity_id, field, value, source_id, licence_class) values
  (pg_temp.n(32), 'title', '"Test ordinary takedown title"', pg_temp.sid('g1_ok'), 'vendor');
select is(pg_temp.tgt('sam', 9, 32), 'ok', '16c: a request names the card');
select is(pg_temp.act('sam', 9, 'hide'), 'ok', '16c: hidden');
select is(pg_temp.act('sam', 9, 'reject', $$, 'Test: the business is real'$$), 'ok', '16c: rejected');
select is(pg_temp.st(32), 'live:', '16c: the card is shown again');
select is(pg_temp.anon(32), 1::bigint, '16c: and read');

-- 16d. Finding 2a: pause, then takedown hide, then unpause.
select pg_temp.mk(pg_temp.n(33), 'Test paused then takedown', 'outdoors', 'live');
select pg_temp.slink(pg_temp.n(33), 'f1_o', 'https://other1.example/g33');
insert into public.activity_field_values (activity_id, field, value, source_id, licence_class) values
  (pg_temp.n(33), 'title', '"Atk paused then takedown title"', pg_temp.sid('g2_v'), 'vendor');
update public.sources set paused = true where key = 'g2_v';
select is(pg_temp.st(33), 'hidden:source_paused', '16d: the pause hid the card');
select is(pg_temp.tgt('sam', 10, 33), 'ok', '16d: a request names it');
select is(pg_temp.act('sam', 10, 'hide'), 'ok', '16d: a curator hides the request''s cards');
select is(pg_temp.st(33), 'hidden:takedown', '16d: the takedown is recorded on the card');
update public.sources set paused = false where key = 'g2_v';
select is(pg_temp.st(33), 'hidden:takedown', '16d: unpausing leaves it hidden while the request is open');
select is(pg_temp.anon(33), 0::bigint, '16d: and anon reads nothing');
select is(pg_temp.act('sam', 10, 'reject', $$, 'Test: the business is real'$$), 'ok', '16d: the request is rejected');
select is(pg_temp.st(33), 'live:', '16d: then it is shown again');

-- 16e. Finding 2b: V's pause hid the card, then W (which gave the title) is opted out, then V is unpaused.
select pg_temp.mk(pg_temp.n(34), 'Test two sources opted out', 'outdoors', 'live');
select pg_temp.slink(pg_temp.n(34), 'f1_o', 'https://other1.example/g34');
insert into public.activity_field_values (activity_id, field, value, source_id, licence_class) values
  (pg_temp.n(34), 'point', '{"type":"Point","coordinates":[36.91,-1.31]}', pg_temp.sid('g2_pt'), 'vendor');
update public.sources set paused = true where key = 'g2_pt';
select is(pg_temp.st(34), 'hidden:source_paused', '16e: V''s pause hid the card');
insert into public.activity_field_values (activity_id, field, value, source_id, licence_class) values
  (pg_temp.n(34), 'title', '"Atk opted out source title"', pg_temp.sid('g2_w'), 'vendor');
update public.sources set opted_out = true where key = 'g2_w';
select is(pg_temp.st(34), 'hidden:source_purged', '16e: the opt-out overwrites the pause');
update public.sources set paused = false where key = 'g2_pt';
select is(pg_temp.st(34), 'hidden:source_purged', '16e: V''s unpause does not show it');
select is(pg_temp.anon(34), 0::bigint, '16e: anon reads nothing of the opted-out source');

-- 16f. Finding 2c: the same with W paused, not opted out.
select pg_temp.mk(pg_temp.n(35), 'Test two sources paused', 'outdoors', 'live');
select pg_temp.slink(pg_temp.n(35), 'f1_o', 'https://other1.example/g35');
insert into public.activity_field_values (activity_id, field, value, source_id, licence_class) values
  (pg_temp.n(35), 'point', '{"type":"Point","coordinates":[36.91,-1.31]}', pg_temp.sid('g2_v4'), 'vendor'),
  (pg_temp.n(35), 'title', '"Atk second paused title"', pg_temp.sid('g2_w4'), 'vendor');
update public.sources set paused = true where key = 'g2_v4';
update public.sources set paused = true where key = 'g2_w4';
select is(pg_temp.st(35), 'hidden:source_paused', '16f: both pauses hid the card');
update public.sources set paused = false where key = 'g2_v4';
select is(pg_temp.st(35), 'hidden:source_paused', '16f: V''s unpause leaves it hidden while W is paused');
select is(pg_temp.anon(35), 0::bigint, '16f: anon reads nothing of the paused source');
update public.sources set paused = false where key = 'g2_w4';
select is(pg_temp.st(35), 'live:', '16f: with every fact readable it goes live again');
select is(pg_temp.anon(35), 1::bigint, '16f: and is read');

-- 17. A curator's domain opt-out deletes nothing (round 2 finding 4) -----------------------------------
insert into public.sources (key, type, name, url_or_handle, licence_class, reliability) values
  ('g4_dom', 'site', 'Test atkdom9 site', 'https://atkdom9.example', 'open', 0.6),
  ('g4_fdom', 'site', 'Test atkdom7 site', 'https://atkdom7.example', 'open', 0.6);
select pg_temp.mk(pg_temp.n(40), 'Test curator opt-out', 'outdoors', 'live');
select pg_temp.mk(pg_temp.n(41), 'Test curator correct', 'outdoors', 'live');
select pg_temp.mk(pg_temp.n(42), 'Test curator remove', 'outdoors', 'live');
select pg_temp.mk(pg_temp.n(43), 'Test founder remove', 'outdoors', 'live');
select pg_temp.slink(pg_temp.n(40), 'g4_dom', 'https://atkdom9.example/a');
select pg_temp.slink(pg_temp.n(41), 'g4_dom', 'https://atkdom9.example/b');
select pg_temp.slink(pg_temp.n(42), 'g4_dom', 'https://atkdom9.example/c');
select pg_temp.slink(pg_temp.n(43), 'g4_fdom', 'https://atkdom7.example/d');
select is(pg_temp.tgt('sam', 11, 40), 'ok', '17: a request for the first card');
select is(pg_temp.act('sam', 11, 'hide', $$, null, 'atkdom9.example', 'domain'$$), 'ok', '17: a curator hides it with a domain opt-out');
select is((select count(*)::int from public.activity_sources where url ilike '%atkdom9.example%'), 3, '17: no link is deleted');
select is((select paused from public.sources where key = 'g4_dom'), false, '17: no source is paused');
select is((select count(*)::int from public.source_optouts where pattern = 'atkdom9.example' and scope = 'domain'), 1, '17: the domain is on the opt-out list');
select is(pg_temp.try('service', format($$insert into public.activity_sources (activity_id, source_id, url)
  values (%L, %L, 'https://atkdom9.example/new')$$, pg_temp.n(40), pg_temp.sid('g4_dom'))), '55000', '17: a new link on the domain is still refused');
select is(pg_temp.st(40), 'hidden:takedown', '17: the card is hidden for the takedown');
select is(pg_temp.tgt('sam', 12, 41), 'ok', '17: a request for the second card');
select is(pg_temp.act('sam', 12, 'correct', $$, null, 'atkdom9.example', 'domain'$$), 'ok', '17: a curator corrects with the same opt-out');
select is((select count(*)::int from public.activity_sources where url ilike '%atkdom9.example%'), 3, '17: still no link deleted');
select is((select paused from public.sources where key = 'g4_dom'), false, '17: still no source paused');
select is(pg_temp.tgt('sam', 13, 42), 'ok', '17: a request for the third card');
select is(pg_temp.act('sam', 13, 'remove', $$, 'made-up reason', 'atkdom9.example', 'domain'$$), 'ok', '17: a curator removes the card with the opt-out');
select is((select listing_status from public.activities where id = pg_temp.n(42)), 'removed', '17: the card is removed');
select is((select count(*)::int from public.activity_sources where url ilike '%atkdom9.example%' and activity_id <> pg_temp.n(42)), 2,
          '17: but other cards keep their links on the domain (only the founder removes a domain)');
select is(pg_temp.tgt('fran', 14, 43), 'ok', '17: a request for the fourth card');
select is(pg_temp.act('fran', 14, 'remove', $$, 'made-up reason', 'atkdom7.example', 'domain'$$), 'ok', '17: the founder removes with a domain opt-out');
select is((select count(*)::int from public.activity_sources where url ilike '%atkdom7.example%'), 0, '17: the founder''s removal deletes the domain''s links');
select is((select paused from public.sources where key = 'g4_fdom'), true, '17: and pauses its source');

-- 17b. A public suffix is the founder's alone.
select is(pg_temp.tgt('sam', 15, 40), 'ok', '17b: a request');
select is(pg_temp.act('sam', 15, 'hide', $$, null, 'co.ke', 'domain'$$), '42501', '17b: a curator cannot opt out co.ke');
select is((select count(*)::int from public.source_optouts where pattern = 'co.ke'), 0, '17b: nothing is written');
select is(pg_temp.act('sam', 15, 'hide', $$, null, 'https://www.CO.KE/', 'domain'$$), '42501', '17b: nor with a link or capitals');
select is(pg_temp.act('fran', 15, 'hide', $$, null, 'co.ke', 'domain'$$), 'ok', '17b: the founder may');

select * from finish();
rollback;
