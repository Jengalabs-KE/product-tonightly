-- pt31: dishes on a Take and "Popular here". The column's check; the function is the service key's
-- only; a takedown empties the dishes. All names here are made up.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Shape -----------------------------------------------------------------------------------------
select lives_ok(format($$update public.takes set dishes = '{"Mbuzi choma","Kachumbari"}' where id = %L$$, pg_temp.id('take_live')),
  'up to 3 dishes are kept');
select throws_ok(format($$update public.takes set dishes = '{a,b,c,d}' where id = %L$$, pg_temp.id('take_live')),
  '23514', null, 'no more than 3');
select throws_ok(format($$update public.takes set dishes = '{"  "}' where id = %L$$, pg_temp.id('take_live')),
  '23514', null, 'no blank name');
select throws_ok(format($$update public.takes set dishes = array[repeat('x', 61)] where id = %L$$, pg_temp.id('take_live')),
  '23514', null, 'no name over 60 characters');

-- Rights ----------------------------------------------------------------------------------------
select is(pg_temp.try('anon', format('select * from private.place_popular_dishes(%L)', pg_temp.id('P1'))), '42501',
  'a signed-out visitor cannot call it');
select is(pg_temp.try('carol', format('select * from private.place_popular_dishes(%L)', pg_temp.id('P1'))), '42501',
  'a signed-in person cannot call it');
select is(pg_temp.try('service', format('select * from private.place_popular_dishes(%L)', pg_temp.id('P1'))), 'ok',
  'the service key can');
select ok((select prosecdef from pg_proc where oid = 'private.place_popular_dishes(uuid, int)'::regprocedure),
  'it runs as its owner');
select ok((select 'search_path=""' = any (proconfig) from pg_proc where oid = 'private.place_popular_dishes(uuid, int)'::regprocedure),
  'with an empty search path');

select lives_ok(format($$update public.takes set dishes = '{}' where id = %L$$, pg_temp.id('take_live')),
  'no dishes is fine');
select lives_ok(format($$update public.takes set dishes = array['Pilau', repeat('x', 60)] where id = %L$$, pg_temp.id('take_live')),
  'a 60-character name is fine');
select throws_ok(format($$update public.takes set dishes = '{"Pilau"," "}' where id = %L$$, pg_temp.id('take_live')),
  '23514', null, 'a blank second name is refused');

-- One person's dish never shows -----------------------------------------------------------------
select is((select count(*) from private.place_popular_dishes(pg_temp.id('P1'))), 0::bigint,
  'a dish one person named is not shown');

-- A takedown empties the dishes ------------------------------------------------------------------
select lives_ok(format('select private.take_takedown(%L)', pg_temp.id('take_live')), 'the takedown runs');
select is((select dishes from public.takes where id = pg_temp.id('take_live')), '{}'::text[], 'the dishes are gone');

select * from finish();
rollback;
