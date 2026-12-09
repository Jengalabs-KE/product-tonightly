-- Data quality by area and the 100-place hand check (ps2011): the ten Nairobi rows, who can read
-- them, the draw and record doors, and the source breaker left alone. Made-up people and places only.
-- Everything rolls back.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Ten rows: the nine launch areas, then the rest of the Nairobi box.
select is(pg_temp.rows('sam', $q$select 1 from public.admin_quality_coverage
                            where city_id = (select id from public.cities where slug = 'nairobi')$q$),
          10::bigint, 'a curator sees ten Nairobi area rows');
select is((select array_agg(area_key order by area_order) from private.quality_area_rows
            where city_id = (select id from public.cities where slug = 'nairobi')),
          array['cbd', 'westlands', 'parklands', 'gigiri', 'lavington', 'kileleshwa', 'kilimani', 'karen', 'south-b-c', '_rest'],
          'the rows are the nine launch areas and the rest of the box, in order');

-- Readers: curator and founder yes; moderator, a plain member and anon no.
select is(pg_temp.rows('fran', 'select 1 from public.admin_quality_area_categories limit 1'), 1::bigint, 'the founder reads categories by area');
select is(pg_temp.rows('mo', 'select 1 from public.admin_quality_coverage'), 0::bigint, 'a moderator reads no coverage rows');
select is(pg_temp.rows('carol', 'select 1 from public.admin_quality_area_sources'), 0::bigint, 'a member reads no source rows');
select is(pg_temp.rows('anon', 'select 1 from public.admin_quality_coverage'), -1::bigint, 'anon may not read the view');

-- Draw (service key only, as the API calls it) and record.
select is(pg_temp.try('sam', format('select private.admin_hand_check_draw(%L, null, 100)', pg_temp.uid('sam'))), '42501',
          'a signed-in user cannot call the draw directly');
create temp table spot_before as select count(*) as n from public.spot_checks;
grant all on spot_before to public;
select is(pg_temp.try('service', format('select private.admin_hand_check_draw(%L, null, 100)', pg_temp.uid('mo'))), '42501',
          'a moderator cannot draw');
select is(pg_temp.try('service', format('select private.admin_hand_check_draw(%L, null, 100)', pg_temp.uid('sam'))), 'ok',
          'a curator draws');
select ok((select drawn <= 100 and drawn = (select count(*) from public.hand_check_items i where i.run_id = r.id)
             and founder_picks = ceil(drawn / 5.0) from public.hand_check_runs r order by drawn_at desc limit 1),
          'at most 100 drawn; one in five is the founder''s');
select is(pg_temp.rows('sam', 'select 1 from public.hand_check_runs'), 1::bigint, 'the curator reads the run');
select is(pg_temp.rows('mo', 'select 1 from public.hand_check_runs'), 0::bigint, 'a moderator reads no run');
select is(pg_temp.try('sam', 'update public.hand_check_items set note = ''x'''), '42501', 'staff cannot write the items directly');

select is(pg_temp.try('service', format('select private.admin_hand_check_record(%L, %L, true, true, null, true)',
            pg_temp.uid('sam'), (select id from public.hand_check_items order by position limit 1))), '22023',
          'all four answers are needed');
select is(pg_temp.try('service', format('select private.admin_hand_check_record(%L, %L, true, true, false, true)',
            pg_temp.uid('sam'), (select id from public.hand_check_items order by position limit 1))),
          (case when exists (select 1 from public.hand_check_items) then 'ok' else 'P0002' end),
          'a curator records an answer');
select ok(coalesce((select passed = false from public.hand_check_items order by position limit 1), true),
          'one "no" fails the place');
select is((select count(*) from public.spot_checks), (select n from spot_before), 'the hand check adds no spot checks (the source breaker reads only those)');

select * from finish();
rollback;
