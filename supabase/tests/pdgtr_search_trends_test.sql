-- pdgtr: hourly search-trend counts. Rights, provenance checks, one row per source/area/term/hour,
-- and the purge: rows go when the source is purged (private.purge_source) or opted out.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.sources (key, type, name, url_or_handle, licence_class)
values ('gtrends:pdgtr-test', 'feed', 'Discovery: gtrends test', 'discovery:gtrends:pdgtr-test', 'public_page');
insert into public.discovery_sources (id, adapter, source_type, licence, source_ref)
values ('gtrends:pdgtr-test', 'search_trends', 'web_search', 'public-trend-counts',
        (select id from public.sources where key = 'gtrends:pdgtr-test'));

create or replace function pg_temp.add_row(term text, hr timestamptz) returns text language plpgsql as $$
begin
  insert into public.discovery_search_trends (source_key, source_id, term, term_key, area, hour, approx_traffic,
    feed_url, licence_class, fetched_at)
  values ('gtrends:pdgtr-test', (select id from public.sources where key = 'gtrends:pdgtr-test'), term,
          lower(term), 'KE', hr, 200, 'https://trends.google.com/trending/rss?geo=KE', 'public-trend-counts', now())
  on conflict (source_key, area, term_key, hour) do nothing;
  return 'ok';
end $$;

-- 1. Rights -----------------------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.discovery_search_trends'::regclass),
          'row-level security is on');
select is(pg_temp.add_row('mawingu rooftop', '2026-12-08 14:00+00'), 'ok', 'the writer path adds a row');
select is(pg_temp.rows('anon', 'select 1 from public.discovery_search_trends'), -1::bigint, 'signed-out visitors cannot read it');
select is(pg_temp.rows('carol', 'select 1 from public.discovery_search_trends'), 0::bigint, 'a signed-in stranger sees nothing');
select is(pg_temp.rows('sam', 'select 1 from public.discovery_search_trends'), 1::bigint, 'the curator reads it');
select is(pg_temp.try('fran', 'delete from public.discovery_search_trends'), '42501', 'staff do not write it');
select is(pg_temp.try('carol', 'insert into public.discovery_search_trends default values'), '42501', 'a stranger cannot insert');
select ok(has_table_privilege('tonightly_discovery', 'public.discovery_search_trends', 'INSERT')
          and has_table_privilege('tonightly_discovery', 'public.discovery_search_trends', 'DELETE')
          and not has_table_privilege('tonightly_discovery', 'public.discovery_search_trends', 'UPDATE'),
          'the writer adds and removes rows and never changes one');
select ok(not has_function_privilege('authenticated', 'private.discovery_forget_search_trends()', 'EXECUTE'),
          'the purge trigger function is not callable by the app roles');

-- 2. One row per hour, provenance enforced ------------------------------------------------------------
select is(pg_temp.add_row('mawingu rooftop', '2026-12-08 14:00+00'), 'ok', 'a second read of the hour is accepted');
select is((select count(*)::int from public.discovery_search_trends where term_key = 'mawingu rooftop'), 1,
          'reading the same hour again adds nothing');
select throws_ok($$ insert into public.discovery_search_trends (source_key, source_id, term, term_key, area, hour, approx_traffic,
                      feed_url, licence_class, fetched_at)
                    values ('gtrends:pdgtr-test', (select id from public.sources where key = 'gtrends:pdgtr-test'), 'x', 'x', 'KE',
                            '2026-12-08 14:30+00', 1, 'https://trends.google.com/trending/rss?geo=KE', 'x', now()) $$,
                 '23514', null, 'the hour must be a whole hour');
select throws_ok($$ insert into public.discovery_search_trends (source_key, source_id, term, term_key, area, hour, approx_traffic,
                      feed_url, licence_class, fetched_at)
                    values ('gtrends:pdgtr-test', (select id from public.sources where key = 'gtrends:pdgtr-test'), 'x', 'x', 'KE',
                            '2026-12-08 14:00+00', 1, 'https://trends.google.com/trends/api/widgetdata', 'x', now()) $$,
                 '23514', null, 'only the public feed address is accepted as provenance');
select throws_ok($$ insert into public.discovery_search_trends (source_key, term, term_key, area, hour, approx_traffic,
                      feed_url, licence_class, fetched_at)
                    values ('gtrends:pdgtr-test', 'x', 'x', 'KE', '2026-12-08 14:00+00', 1,
                            'https://trends.google.com/trending/rss?geo=KE', 'x', now()) $$,
                 '23502', null, 'every row names its source');
select lives_ok($$ insert into public.discovery_optouts (kind, value) values ('terms', 'savannah sounds festival') $$,
                'a taken-down term can be kept on the opt-out list');

-- 3. Purge ------------------------------------------------------------------------------------------
select is(pg_temp.add_row('westlands bars', '2026-12-08 15:00+00'), 'ok', 'a second hour adds a row');
select ok(private.purge_source((select id from public.sources where key = 'gtrends:pdgtr-test')) is not null,
          'purge_source runs for the trend source');
select is((select count(*)::int from public.discovery_search_trends where source_key = 'gtrends:pdgtr-test'), 0,
          'the purge removes every row of the source');
select is((select opted_out from public.discovery_sources where id = 'gtrends:pdgtr-test'), true,
          'and the discovery source stays opted out, so the job asks nothing again');

select * from finish();
rollback;
