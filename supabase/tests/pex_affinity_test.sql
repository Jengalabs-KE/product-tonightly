-- pex32: affinity, seen history, hides and venue follows. Rights, the delete on a "no" or a
-- withdrawal, rows that follow a removed item, account deletion, the data export and the sensitive list.
-- Made-up people and places only; everything is rolled back.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Two answers inside one transaction need their own times; in life the database clock sets them.
alter table public.consents disable trigger consents_times;
create or replace function pg_temp.answer(who text, yes boolean, minutes_ago int) returns void language sql as $$
  insert into public.consents (user_id, type, granted, wording_version, surface, at, created_at)
  values (pg_temp.uid(who), 'personalisation', yes, 'v-test', 'test',
          now() - make_interval(mins => minutes_ago), now() - make_interval(mins => minutes_ago))
$$;

insert into public.events (id, title, category, subcategories, starts_at, city_id, venue_text, listing_status, organiser_name) values
  ('00000000-0000-4000-8000-000000032e01', 'Test Jazz Night', 'nightlife', array['live-music'], now() + interval '2 days',
   (select id from public.cities where slug = 'nairobi'), 'Test Hall', 'live', 'Test Stage Co');

-- One of each learned thing for a person.
create or replace function pg_temp.things(who text) returns void language plpgsql as $$
declare
  p uuid := pg_temp.uid(who);
begin
  insert into ranking.affinity (user_id, target_kind, target_key, score) values (p, 'tag', 'live music', 1);
  insert into ranking.affinity (user_id, target_kind, target_key, place_id, score)
    values (p, 'place', pg_temp.id('P1')::text, pg_temp.id('P1'), 0.5);
  insert into ranking.affinity (user_id, target_kind, target_key, score) values (p, 'organiser', 'test stage co', 0.5);
  insert into ranking.item_seen (user_id, place_id) values (p, pg_temp.id('P1'));
  insert into ranking.item_seen (user_id, event_id) values (p, '00000000-0000-4000-8000-000000032e01');
end $$;
create or replace function pg_temp.choices(who text) returns void language sql as $$
  insert into public.item_hides (user_id, place_id) values (pg_temp.uid(who), pg_temp.id('P1'));
  insert into public.item_hides (user_id, event_id) values (pg_temp.uid(who), '00000000-0000-4000-8000-000000032e01');
  insert into public.place_follows (user_id, place_id) values (pg_temp.uid(who), pg_temp.id('P1'));
$$;
create or replace function pg_temp.learned(who text) returns text language sql as $$
  select (select count(*) from ranking.affinity where user_id = pg_temp.uid(who)) || '/'
      || (select count(*) from ranking.item_seen where user_id = pg_temp.uid(who))
$$;
create or replace function pg_temp.chosen(who text) returns text language sql as $$
  select (select count(*) from public.item_hides where user_id = pg_temp.uid(who)) || '/'
      || (select count(*) from public.place_follows where user_id = pg_temp.uid(who))
$$;

-- The settings ------------------------------------------------------------------------------------
select is(private.config_value('ranking.affinity') -> 'enabled', 'false'::jsonb, 'the switch ships OFF');
select is((select count(*)::int from public.app_config where key = 'ranking.affinity'), 1,
          'one setting, global: no city turns the switch on');
select ok(private.config_value('ranking.sensitive') -> 'terms' ?& array['faith', 'health', 'sex', 'ethnic', 'politics'],
          'the sensitive list names its five groups');
select ok(ranking.is_sensitive(array[w]), format('"%s" is sensitive', w))
  from unnest(array['halal', 'Halal', 'church_cathedral', 'churches', 'Test Mosque Hall', 'hindu_temple', 'synagogue', 'gospel',
                    'medical_center', 'addiction rehab', 'sobriety', 'gluten-free', 'gay_bar', 'LGBTQ+', 'adult_entertainment_venue',
                    'community association', 'political_organization', 'election']) w;
select ok(not ranking.is_sensitive(array[w]), format('"%s" is not sensitive', w))
  from unnest(array['live-music', 'rooftop', 'nyama-choma', 'ethiopian', 'unisex salon', 'jazz', 'karaoke', 'Test Grill']) w;

select ok(ranking.is_sensitive(array[w]), format('"%s" is sensitive', w))
  from unnest(array['Test Jesus Fest', 'praise', 'Test Kingdom Hall', 'Test Chemist', 'VCT', 'intersex', 'trans', 'Test Luo Union',
                    'Test ODM Youth League', 'maandamano']) w;
select ok(not ranking.is_sensitive(array[w]), format('"%s" is not caught by a fragment', w))
  from unnest(array['transport', 'Massive', 'Christopher', 'Louo', 'Praiseworthy', 'Udaku']) w;
-- Everyday forms, and stems in both directions (the list's word may be longer or shorter).
select ok(ranking.is_sensitive(array[w]), format('"%s" is sensitive', w))
  from unnest(array['ministry', 'ministries', 'worshippers', 'worshipping', 'worshiper', 'protesters', 'churchgoing churches',
                    'Idd ul Fitr', 'maulid', 'maulidi', 'prophet', 'prophetic', 'abaluyia', 'luyia', 'luyha', 'abaluhya', 'maragoli',
                    'kikamba', 'ekegusii', 'wakikuyu', 'waluo', 'waluhya', 'wameru', 'wamaasai', 'gen z', 'kuchu-friendly',
                    'sickle-cell', 'elections', 'pharmacies', 'political parties']) w;
-- Short stems are not cut from a listed word.
select ok(not ranking.is_sensitive(array[w]), format('"%s" is not caught by a short stem', w))
  from unnest(array['swing', 'que', 'mas', 'tran', 'canc', 'holiday', 'ministerial']) w;

select ok(ranking.learnable_tag(w), format('"%s" may be a learned tag', w))
  from unnest(array['live-music', 'live music', 'rooftop', 'nightlife']) w;
select ok(not ranking.learnable_tag(w), format('"%s" is never a learned tag', w))
  from unnest(array['praise', 'maandamano', 'jazz', 'lounge', 'halal', 'vegan', 'other', '']) w;

-- Nothing is written without a yes ------------------------------------------------------------------
select pg_temp.things('bob');
select is(pg_temp.learned('bob'), '0/0', 'no answer is a no: nothing is written to affinity or seen history');
select pg_temp.answer('bob', false, 30);
select pg_temp.things('bob');
select is(pg_temp.learned('bob'), '0/0', 'after a no nothing is written');
select pg_temp.answer('bob', true, 20);
select pg_temp.answer('carol', true, 20);
select pg_temp.things('bob');
select pg_temp.things('carol');
select is(pg_temp.learned('bob'), '3/2', 'after a yes the rows are written');
select pg_temp.choices('bob');
select pg_temp.choices('carol');

-- Rights -------------------------------------------------------------------------------------------
select is(pg_temp.rows('bob', 'select 1 from public.item_hides'), 2::bigint, 'a person reads their own hides only');
select is(pg_temp.rows('bob', 'select 1 from public.place_follows'), 1::bigint, '...and their own follows only');
select is(pg_temp.rows('dave', 'select 1 from public.item_hides'), 0::bigint, 'another person sees none of them');
select is(pg_temp.rows('dave', 'select 1 from public.place_follows'), 0::bigint, '...nor the follows');
select is(pg_temp.rows('anon', 'select 1 from public.item_hides'), -1::bigint, 'signed out: hides are refused');
select is(pg_temp.rows('anon', 'select 1 from public.place_follows'), -1::bigint, 'signed out: follows are refused');
select is(pg_temp.try('bob', format('insert into public.item_hides (user_id, place_id) values (%L, %L)', pg_temp.uid('bob'), pg_temp.id('P2'))),
          '42501', 'the app roles cannot add a hide: the API writes');
select is(pg_temp.try('bob', 'delete from public.item_hides'), '42501', '...or remove one');
select is(pg_temp.try('bob', format('insert into public.place_follows (user_id, place_id) values (%L, %L)', pg_temp.uid('bob'), pg_temp.id('P2'))),
          '42501', '...or follow a place directly');
select is(pg_temp.try('service', format('insert into public.item_hides (user_id, place_id) values (%L, %L); delete from public.item_hides where place_id = %L',
                                        pg_temp.uid('dave'), pg_temp.id('P1'), pg_temp.id('P2'))), 'ok', 'the service key writes them');
delete from public.item_hides where user_id = pg_temp.uid('dave');
select ok((select bool_and(relrowsecurity) from pg_class where oid in
  ('public.item_hides'::regclass, 'public.place_follows'::regclass, 'ranking.affinity'::regclass, 'ranking.item_seen'::regclass)),
  'row-level security is on for all four tables');
select is(pg_temp.try(who, format('select 1 from ranking.%I', t)), '42501', format('%s cannot read ranking.%s', who, t))
  from unnest(array['anon', 'bob', 'service']) who, unnest(array['affinity', 'item_seen']) t;
select is(pg_temp.try('bob', format('select ranking.affinity_inputs(%L)', pg_temp.uid('bob'))), '42501', 'a person cannot call the learner''s read');
select is(pg_temp.try('bob', format('select ranking.replace_affinity(%L, ''[]'')', pg_temp.uid('bob'))), '42501', '...or its write');
select is(pg_temp.try('bob', format('select ranking.affinity_of(%L)', pg_temp.uid('bob'))), '42501', '...or the read for ordering');
select is(pg_temp.try('service', format('select ranking.affinity_of(%L)', pg_temp.uid('bob'))), 'ok', 'the service key can read for ordering');
select is(ranking.affinity_of(pg_temp.uid('bob')) -> 'affinity', '[]'::jsonb, 'with the switch off no score comes out');

-- The typed words are never read -------------------------------------------------------------------
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'ranking' and p.proname in ('affinity_inputs', 'affinity_of', 'affinity_item','replace_affinity', 'is_sensitive',
                                                          'place_words', 'event_words', 'organiser_sensitive', 'never_tag', 'learnable_tag')
              and pg_get_functiondef(p.oid) ~* 'ask_texts'), 0, 'no affinity function reads the typed words');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'ranking' and p.proname = 'affinity_inputs' and pg_get_functiondef(p.oid) ~ 'agent_runs'), 1,
          'a parsed request is read from agent_runs');

-- The switch ----------------------------------------------------------------------------------------
select is(ranking.affinity_inputs(pg_temp.uid('bob')), '{"state":"switch_off"}'::jsonb, 'with the switch off nothing is read, even with a yes');
select is(ranking.replace_affinity(pg_temp.uid('bob'), '[{"kind":"tag","key":"live music","score":1}]'), null, '...and nothing is written');
select is(pg_temp.learned('bob'), '3/2', 'what was there is untouched');

-- Data export ---------------------------------------------------------------------------------------
create temp table export as select private.export_user_data(pg_temp.uid('bob')) -> 'tables' as t;
select is((select jsonb_array_length(t -> 'ranking.affinity') from export), 3, 'the export has their affinity');
select is((select jsonb_array_length(t -> 'ranking.item_seen') from export), 2, 'the export has their seen history');
select is((select jsonb_array_length(t -> 'item_hides.user_id') from export), 2, 'the export has their hides');
select is((select jsonb_array_length(t -> 'place_follows.user_id') from export), 1, 'the export has their follows');
select ok((select not (t::text like '%' || pg_temp.uid('carol') || '%') from export), 'and nothing of anyone else''s');

-- A no and a withdrawal -------------------------------------------------------------------------------
select pg_temp.answer('bob', false, 10);
select is(pg_temp.learned('bob'), '0/0', 'a withdrawal deletes their affinity and seen rows at once');
select is(pg_temp.chosen('bob'), '2/1', '...their hides and follows stay: they are their own choice');
select is(pg_temp.learned('carol'), '3/2', '...and nobody else''s rows are touched');
select pg_temp.things('bob');
select is(pg_temp.learned('bob'), '0/0', '...and nothing can be written again');
select pg_temp.answer('bob', true, 5);
select pg_temp.things('bob');
-- A "no" is acted on even when it arrives dated before the latest yes.
select pg_temp.answer('bob', false, 60);
select is(pg_temp.learned('bob'), '0/0', 'any no deletes what was learned');
-- pxcons2: it is also the latest answer, as the database took it last. Its time does not matter.
select pg_temp.things('bob');
select is(pg_temp.learned('bob'), '0/0', '...and nothing is learned until a new yes');
select pg_temp.answer('bob', true, 4);

-- A removed item takes the rows that point at it ----------------------------------------------------------
select pg_temp.things('bob');
update public.events set listing_status = 'removed' where id = '00000000-0000-4000-8000-000000032e01';
select is((select count(*)::int from public.item_hides where event_id = '00000000-0000-4000-8000-000000032e01'), 0, 'a removed event takes its hides');
select is((select count(*)::int from ranking.item_seen where event_id = '00000000-0000-4000-8000-000000032e01'), 0, '...its seen rows');
select is((select count(*)::int from ranking.affinity where target_kind = 'organiser'), 0, '...and its organiser''s learned name');
update public.places set listing_status = 'removed' where id = pg_temp.id('P1');
select is((select count(*)::int from public.item_hides where place_id = pg_temp.id('P1')), 0, 'a removed place takes its hides');
select is((select count(*)::int from public.place_follows where place_id = pg_temp.id('P1')), 0, '...its follows');
select is((select count(*)::int from ranking.item_seen where place_id = pg_temp.id('P1')), 0, '...its seen rows');
select is((select count(*)::int from ranking.affinity where place_id = pg_temp.id('P1') or target_kind = 'place'), 0, '...and its affinity');
select is((select count(*)::int from ranking.affinity where target_kind = 'tag'), 2, 'what points at no item stays');

-- An organiser's name that is purged (set to null) goes too; a hard delete cascades.
insert into public.events (id, title, category, starts_at, city_id, venue_text, listing_status, organiser_name) values
  ('00000000-0000-4000-8000-000000032e02', 'Test Poetry Night', 'culture', now() + interval '2 days',
   (select id from public.cities where slug = 'nairobi'), 'Test Hall', 'live', 'Test Words Co');
insert into ranking.affinity (user_id, target_kind, target_key, score) values (pg_temp.uid('bob'), 'organiser', 'test words co', 0.5);
update public.events set organiser_name = null where id = '00000000-0000-4000-8000-000000032e02';
select is((select count(*)::int from ranking.affinity where target_key = 'test words co'), 0, 'a purged organiser name is not kept');
update public.events set organiser_name = 'Test Words Co' where id = '00000000-0000-4000-8000-000000032e02';
insert into ranking.affinity (user_id, target_kind, target_key, score) values (pg_temp.uid('bob'), 'organiser', 'test words co', 0.5);
insert into public.item_hides (user_id, event_id) values (pg_temp.uid('bob'), '00000000-0000-4000-8000-000000032e02');
select lives_ok($$ delete from public.events where id = '00000000-0000-4000-8000-000000032e02' $$, 'an event can still be deleted');
select is((select count(*)::int from public.item_hides where event_id = '00000000-0000-4000-8000-000000032e02')
          + (select count(*)::int from ranking.affinity where target_key = 'test words co'), 0, '...and takes its rows with it');

-- Account deletion -------------------------------------------------------------------------------------
insert into public.places (id, name, category, location, listing_status, source_ids) values
  ('00000000-0000-4000-8000-000000032a01', 'Test Roof', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, 'live', '{}');
insert into public.item_hides (user_id, place_id) values (pg_temp.uid('carol'), '00000000-0000-4000-8000-000000032a01');
insert into public.place_follows (user_id, place_id) values (pg_temp.uid('carol'), '00000000-0000-4000-8000-000000032a01');
insert into ranking.item_seen (user_id, place_id) values (pg_temp.uid('carol'), '00000000-0000-4000-8000-000000032a01');
select ok(pg_temp.learned('carol') <> '0/0' and pg_temp.chosen('carol') <> '0/0', 'carol has learned rows, seen rows, hides and follows');
select lives_ok(format('select private.delete_account(%L)', pg_temp.uid('carol')), 'the account is deleted');
select is(pg_temp.learned('carol'), '0/0', 'deleting the account deletes affinity and seen history');
select is(pg_temp.chosen('carol'), '0/0', '...and hides and place follows');

select * from finish();
rollback;
