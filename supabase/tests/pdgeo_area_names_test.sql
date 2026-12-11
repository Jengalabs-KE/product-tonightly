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
  values ((select id from public.sources where key = 'geonames'), gid, nm, lower(nm), 'name', 'PPLX',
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

-- Unusual characters ------------------------------------------------------------------------------------
-- One case: take one spelling down, load another, and ask whether anyone can still read it.
create or replace function pg_temp.hidden_after(gid text, taken text, loaded text) returns boolean
language plpgsql as $$
declare
  hidden boolean;
begin
  perform pg_temp.load_name(gid, loaded, 'h1');
  perform private.area_name_takedown(null, taken, 'test', 'variant');
  hidden := pg_temp.rows('anon', format('select 1 from public.area_names where external_id = %L', gid)) = 0;
  delete from public.area_name_takedowns where requested_by = 'variant';
  delete from public.area_names where external_id = gid;
  return hidden;
end $$;

-- The same name written another way: hidden.
select ok(pg_temp.hidden_after(gid, taken, loaded), 'hidden: ' || what)
from (values
  ('920001', 'Kilima Ridge', 'KILIMA RIDGE', 'upper case'),
  ('920002', 'Strasse Test', E'Stra\u00DFe Test', 'sharp s'),
  ('920003', E'\u039F\u0394\u039F\u03A3', E'\u03BF\u03B4\u03BF\u03C2', 'Greek final sigma'),
  ('920004', E'G\u0129th\u0169rai', E'Gi\u0303thu\u0303rai', 'tildes as combining marks'),
  ('920005', E'Gi\u0303thu\u0303rai', E'G\u0128TH\u0168RAI', 'taken down decomposed, loaded composed in capitals'),
  ('920006', 'Alpha Mtaa', E'Al\u200Bpha Mtaa', 'zero-width space'),
  ('920007', 'Alpha Mtaa', E'Al\u200Cph\u200Da Mtaa', 'zero-width non-joiner and joiner'),
  ('920008', 'Alpha Mtaa', E'\uFEFFAl\u00ADpha M\u2060taa', 'byte order mark, soft hyphen, word joiner'),
  ('920009', 'Alpha Mtaa', E'Alpha\u034F Mtaa\uFE0F\U000E0041', 'grapheme joiner, variation selector, tag character'),
  ('920010', 'Alpha Mtaa', E'\u202EAlpha Mtaa\u200F', 'direction marks'),
  ('920011', E'Al\u200Bpha Mtaa', 'Alpha Mtaa', 'taken down with the zero-width space, loaded clean'),
  ('920012', 'Alpha Mtaa', E'\uFF21\uFF4C\uFF50\uFF48\uFF41 \uFF2D\uFF54\uFF41\uFF41', 'full-width letters'),
  ('920013', 'Alpha Mtaa', E'Alpha\u00A0Mtaa', 'no-break space'),
  ('920014', 'Alpha Mtaa', E'Alpha\u2009\u202F\u3000Mtaa', 'thin and ideographic spaces'),
  ('920015', 'Alpha Mtaa', E'\tAlpha\r\nMtaa\u00A0', 'tabs, line breaks and spaces at the ends'),
  ('920016', 'Alpha Mtaa', E'Alpha\u2800Mtaa', 'blank braille cell as a space'),
  ('920017', 'Ng''ando', E'Ng\u2019ando', 'curly apostrophe'),
  ('920018', 'Ng''ando', E'Ng\u02BCando', 'letter apostrophe'),
  ('920019', 'Ng''ando', E'Ng\u00B4ando', 'acute accent used as an apostrophe'),
  ('920020', E'Ng\u2018ando', 'Ng`ando', 'left quote and grave accent'),
  ('920021', 'Alpha-Beta', E'Alpha\u2013Beta', 'en dash'),
  ('920022', 'Alpha-Beta', E'Alpha\u2011Beta', 'non-breaking hyphen'),
  ('920023', E'Alpha\u2212Beta', E'Alpha\uFF0DBeta', 'minus sign and full-width hyphen'),
  ('920024', 'Alpha Mtaa', E'\u0410lpha Mt\u0430a', 'Cyrillic look-alikes inside a Latin word'),
  ('920025', 'Ruaraka Court', E'Ruaraka C\u03BFurt', 'Greek omicron inside a Latin word'),
  ('920026', E'B\u00E9ta East', E'\u0412\u0435\u0301ta East', 'look-alikes under an accent')
) as c(gid, taken, loaded, what);

-- Truly different names: still readable.
select ok(not pg_temp.hidden_after(gid, taken, loaded), 'kept: ' || what)
from (values
  ('930001', E'G\u0129th\u0169rai', 'Githurai', 'Kikuyu tildes are letters'),
  ('930002', 'Kiambiu', E'K\u0129ambi\u0169', 'plain spelling does not take the tilde spelling'),
  ('930003', 'Ng''ando', 'Ngando', 'Swahili ng'' is not ng'),
  ('930004', 'Alpha Beta', 'Alphabeta', 'a space counts'),
  ('930005', 'Alpha-Beta', 'Alpha Beta', 'a hyphen is not a space'),
  ('930006', 'cop', E'\u0441\u043E\u0440', 'a Cyrillic word is not the Latin word it looks like'),
  ('930007', E'\u041C\u043E\u0441\u043A\u0432\u0430', E'\u041C\u043E\u0441\u043A\u0432\u044B', 'two Cyrillic names'),
  ('930008', E'\u043C\u043E\u0438', E'\u043C\u043E\u0439', 'Cyrillic short i'),
  ('930009', E'\u06A9\u062A\u0627\u0628', E'\u0643\u062A\u0627\u0628', 'Persian and Arabic kaf'),
  ('930010', E'\u30AB\u30AD', E'\u30AC\u30AD', 'Japanese voicing mark'),
  ('930011', E'\u0915\u093F\u0932\u093E', E'\u0915\u0940\u0932\u093E', 'Hindi vowel signs'),
  ('930012', E'\u12A0\u12F2\u1235', E'\u12A0\u12F2\u1236', 'two Ethiopic names'),
  ('930013', E'K\u0131r\u0131m', 'Kirim', 'Turkish dotless i')
) as c(gid, taken, loaded, what);

-- The same rule however the takedown is written down, and it never widens a takedown.
select pg_temp.load_name('940001', 'Alpha Mtaa', 'h1');
insert into public.area_name_takedowns (name_key, reason, requested_by) values (E'  ALPHA\u00A0Mt\u200Baa ', 'test', 'variant');
select is(pg_temp.rows('anon', $$select 1 from public.area_names where external_id = '940001'$$), 0::bigint,
          'a takedown row written directly is matched by the same rule');
delete from public.area_name_takedowns where requested_by = 'variant';
delete from public.area_names where external_id = '940001';
select is(pg_temp.try('service', $$select private.area_name_takedown('940002', E'\u200B\u2060', 'test')$$), '22023',
          'a name of invisible characters only is refused, not widened to the whole ID');
select throws_ok($$insert into public.area_name_takedowns (geonameid, name_key, reason) values ('940002', E'\u200B', 'x')$$,
                 '22023', null, 'also when written directly');
select is((select count(*) from public.area_name_takedowns where geonameid = '940002' and name_key is null), 0::bigint,
          'no whole-ID takedown was recorded');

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
