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
select is(pg_temp.try('mo', $$select private.area_name_takedown(null, null, 'test')$$), '22023',
          'a takedown needs an ID or a name');
select is(pg_temp.try('mo', $$select private.area_name_takedown('900002', null, '  ')$$), '22023',
          'a takedown needs a reason');
select is(pg_temp.try('mo', $$select private.area_name_takedown(null, '  TEST   est ', 'test request')$$), 'ok',
          'staff take down one name');
select is(pg_temp.rows('anon', $$select 1 from public.area_names where external_id like '9000%'$$), 2::bigint,
          'the name is hidden at once');
select is(pg_temp.try('mo', $$select private.area_name_takedown('900002', null, 'test request')$$), 'ok',
          'staff take down one GeoNames ID');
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

-- Launch areas are never changed by this source ---------------------------------------------------------------
select is((select md5(string_agg(a::text, ',' order by a.id)) from public.areas a),
          (select h from pg_temp.pdgeo_areas_before), 'no launch area was changed');

select * from finish();
rollback;
