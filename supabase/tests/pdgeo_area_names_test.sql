-- pdgeo: GeoNames area names. The source ships paused; the switch refuses writes and hides reads;
-- a takedown hides a name at once and a reload cannot bring it back; gone names are hidden, not
-- deleted; no app user writes. Made-up names only; everything is rolled back.
begin;
select * from no_plan();
\ir _fixtures.psql

create temp table pdgeo_areas_before as
  select md5(string_agg(a::text, ',' order by a.id)) as h from public.areas a;

-- A row as the loader writes it (the loader uses the same upsert).
create or replace function pg_temp.load_name(gid text, nm text, hash text) returns void language sql as $$
  insert into public.area_names (source_id, external_id, name, name_key, name_kind, feature_code, location, area_id,
                                 url, licence, credit, extract_version, fetched_at, facts_hash)
  values ((select id from public.sources where key = 'geonames'), gid, nm, private.area_name_key(nm), 'name', 'PPLX',
          extensions.st_setsrid(extensions.st_makepoint(36.785, -1.29), 4326)::extensions.geography,
          (select a.id from public.areas a join public.cities c on c.id = a.city_id
            where c.slug = 'nairobi' and a.slug = 'kilimani'),
          'https://www.geonames.org/' || gid, 'CC BY 4.0', 'Area names: GeoNames (www.geonames.org), CC BY 4.0',
          'test', now(), hash)
  on conflict (source_id, external_id, name_key) do update set
    facts_hash = excluded.facts_hash, fetched_at = excluded.fetched_at, gone_at = null, updated_at = now()
$$;

-- The source row ------------------------------------------------------------------------------------
select is((select type || '/' || licence_class from public.sources where key = 'geonames'), 'dataset/open',
          'geonames is an open dataset source');
select is((select paused from public.sources where key = 'geonames'), true,
          'it ships paused (robots.txt disallows the download host)');

-- The switch refuses writes ---------------------------------------------------------------------------
select throws_ok($$select pg_temp.load_name('900001', 'Test Estate', 'h1')$$, '55000', null,
                 'a paused source cannot add a name');

update public.sources set paused = false where key = 'geonames';
select lives_ok($$select pg_temp.load_name('900001', 'Test Estate', 'h1')$$, 'a running source can add a name');
select pg_temp.load_name('900001', 'Test Est', 'h1');
select pg_temp.load_name('900002', 'Test Gardens', 'h1');

select is(pg_temp.rows('anon', $$select 1 from public.area_names where external_id like '9000%'$$), 3::bigint,
          'anyone reads current names of a running source');
select is((select count(*) from public.area_names where external_id like '9000%' and area_id is not null), 3::bigint,
          'each name points at its launch area');

-- Takedown ----------------------------------------------------------------------------------------------
select is(pg_temp.try('carol', $$select private.area_name_takedown('900002', null, 'test')$$), '42501',
          'a signed-in user who is not staff cannot take a name down');
select is(pg_temp.try('mo', $$select private.area_name_takedown('900002', null, 'test')$$), '42501',
          'staff cannot call it through the app roles either: the takedown runs with the service key');
select is(pg_temp.try('anon', $$select private.area_name_takedown('900002', null, 'test')$$), '42501',
          'a signed-out visitor cannot take a name down');
select is(pg_temp.try('service', $$select private.area_name_takedown(null, null, 'test')$$), '22023',
          'a takedown needs an ID or a name');
select is(pg_temp.try('service', $$select private.area_name_takedown('900002', null, '  ')$$), '22023',
          'a takedown needs a reason');
select is(pg_temp.try('service', $$select private.area_name_takedown(null, '  TEST   est ', 'test request')$$), 'ok',
          'the service key takes down one name');
select is(pg_temp.rows('anon', $$select 1 from public.area_names where external_id like '9000%'$$), 2::bigint,
          'the name is hidden at once');
select is(pg_temp.try('service', $$select private.area_name_takedown('900002', null, 'test request')$$), 'ok',
          'the service key takes down one GeoNames ID');
select is(pg_temp.rows('anon', $$select 1 from public.area_names where external_id like '9000%'$$), 1::bigint,
          'every name on that ID is hidden');

-- The next load writes the same names again: they stay hidden.
select pg_temp.load_name('900001', 'Test Est', 'h2');
select pg_temp.load_name('900002', 'Test Gardens', 'h2');
select is(pg_temp.rows('anon', $$select 1 from public.area_names where external_id like '9000%'$$), 1::bigint,
          'a reload does not bring a taken-down name back');
select is(pg_temp.rows('carol', $$select 1 from public.area_names where external_id like '9000%'$$), 1::bigint,
          'nor for a signed-in user');
select is(pg_temp.rows('mo', $$select 1 from public.area_name_takedowns$$), 2::bigint, 'staff read the takedowns');
select is(pg_temp.rows('carol', $$select 1 from public.area_name_takedowns$$), 0::bigint, 'others do not');

-- Gone, not deleted ------------------------------------------------------------------------------------
update public.area_names set gone_at = now() where external_id = '900001' and name_key = 'test estate';
select is(pg_temp.rows('anon', $$select 1 from public.area_names where external_id like '9000%'$$), 0::bigint,
          'a gone name is hidden');
select is((select count(*) from public.area_names where external_id like '9000%'), 3::bigint,
          'and still stored');
select pg_temp.load_name('900001', 'Test Estate', 'h1');
select is(pg_temp.rows('anon', $$select 1 from public.area_names where external_id like '9000%'$$), 1::bigint,
          'a name back in the dump is current again');

-- Pausing hides every name and refuses changes ---------------------------------------------------------------
update public.sources set paused = true where key = 'geonames';
select is(pg_temp.rows('anon', $$select 1 from public.area_names$$), 0::bigint, 'a paused source shows nothing');
select throws_ok($$update public.area_names set gone_at = now() where external_id = '900001'$$, '55000', null,
                 'a paused source cannot change a name');
update public.sources set paused = false, opted_out = true where key = 'geonames';
select is(pg_temp.rows('anon', $$select 1 from public.area_names$$), 0::bigint, 'an opted-out source shows nothing');
select throws_ok($$select pg_temp.load_name('900003', 'Test Village', 'h1')$$, '55000', null,
                 'an opted-out source cannot add a name');

-- No app user writes ---------------------------------------------------------------------------------------
select is(pg_temp.try('carol', $$insert into public.area_name_takedowns (geonameid, reason) values ('1', 'x')$$),
          '42501', 'a signed-in user cannot write takedowns directly');
select is(pg_temp.try('mo', $$delete from public.area_name_takedowns$$), '42501',
          'staff cannot delete a takedown through the API roles');
select is(pg_temp.try('anon', $$update public.area_names set name = 'x'$$), '42501', 'anon cannot change names');
select is(pg_temp.try('carol', $$insert into public.area_names (source_id, external_id, name, name_key, name_kind,
            feature_code, location, url, licence, credit, extract_version, fetched_at, facts_hash)
          values (gen_random_uuid(), '1', 'x', 'x', 'name', 'PPL', 'SRID=4326;POINT(36.8 -1.28)', 'u', 'l', 'c', 'v',
                  now(), 'h')$$), '42501', 'a signed-in user cannot add names');

-- A purge of the source removes its names and their old versions ---------------------------------------------
update public.sources set paused = false, opted_out = false where key = 'geonames';
select pg_temp.load_name('900004', 'Test Ridge', 'h1');
select pg_temp.load_name('900004', 'Test Ridge', 'h2');  -- an update: a history row
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule, paused)
values ('pdgeo-test-other', 'dataset', 'Test other dataset', 'https://example.org', 'open', 1, 0.5, 'weekly', false);
insert into public.area_names (source_id, external_id, name, name_key, name_kind, feature_code, location, url, licence,
                               credit, extract_version, fetched_at, facts_hash)
values ((select id from public.sources where key = 'pdgeo-test-other'), '800001', 'Test Other Name', 'test other name',
        'name', 'PPLX', extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography,
        'https://example.org/800001', 'test', 'test', 'test', now(), 'h1');
update public.area_names set facts_hash = 'h2' where external_id = '800001';  -- its own history row
create temp table pdgeo_before as select
  (select count(*) from public.area_names a join public.sources s on s.id = a.source_id where s.key = 'geonames') as names,
  (select count(*) from public.area_names_history h
    where (h.row_data ->> 'source_id')::uuid = (select id from public.sources where key = 'geonames')) as history,
  (select count(*) from public.area_name_takedowns) as takedowns;
select ok((select names > 0 and history > 0 from pdgeo_before), 'before the purge the source has names and old versions');

select lives_ok($$select private.purge_source((select id from public.sources where key = 'geonames'))$$,
                'the geonames source can be purged');
select is((select count(*) from public.area_names a join public.sources s on s.id = a.source_id where s.key = 'geonames'),
          0::bigint, 'a purge leaves no name of the source');
select is((select count(*) from public.area_names_history h
            where (h.row_data ->> 'source_id')::uuid = (select id from public.sources where key = 'geonames')),
          0::bigint, 'nor any old version of one');
select is((select (report ->> 'area_names')::int from public.purge_runs
            where source_id = (select id from public.sources where key = 'geonames') order by started_at desc limit 1),
          (select names::int from pdgeo_before), 'the purge report counts the names removed');
select ok((select (report ->> 'area_names_history')::int >= (select history from pdgeo_before) from public.purge_runs
            where source_id = (select id from public.sources where key = 'geonames') order by started_at desc limit 1),
          'and the old versions removed');
select is((select count(*) from public.area_name_takedowns), (select takedowns from pdgeo_before),
          'the takedown list stays, so a later load keeps those names hidden');
select is((select count(*) from public.area_names where external_id = '800001'), 1::bigint,
          'another source''s names stay');
select is((select count(*) from public.area_names_history where row_data ->> 'external_id' = '800001'), 1::bigint,
          'and so do their old versions');

-- Launch areas are never changed by this source ---------------------------------------------------------------
select is((select md5(string_agg(a::text, ',' order by a.id)) from public.areas a),
          (select h from pg_temp.pdgeo_areas_before), 'no launch area was changed');

select * from finish();
rollback;
