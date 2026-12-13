-- Good-for schema (pbp41): the ten tags, evidence, levels, reports, samples, settings, row-level rules,
-- purge, takedown and account hooks, and the admin functions. Made-up people, places and sources only.
-- Everything rolls back.
begin;
select * from no_plan();
\ir _fixtures.psql

-- Helpers ---------------------------------------------------------------------------------------------
create or replace function pg_temp.g(n text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-9000-' || lpad(n, 12, '0'))::uuid $$;
create or replace function pg_temp.fp(n text) returns text language sql stable as $$ select ranking.goodfor_voice('crew', n) $$;
-- A level row (as the level refresh would write it).
create or replace function pg_temp.lv(p_item uuid, p_tag text, p_level text, p_state text, p_voices int default 5, p_kind text default 'place')
returns uuid language sql as $$
  insert into public.good_for_levels (kind, item_id, tag_key, level, confidence, voices, families, share_against, state)
  values (p_kind, p_item, p_tag, p_level, 0.8, p_voices, 2, 0.05, p_state) returning id $$;
-- One evidence row as JSON, for the write function.
create or replace function pg_temp.ev(p_tag text, p_family int, p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('kind', 'place', 'item_id', pg_temp.id('P1'), 'tag', p_tag, 'family', p_family,
                            'observed_at', now() - interval '1 day') || p_extra $$;
create or replace function pg_temp.write(p_rows jsonb) returns text language sql as $$
  select pg_temp.try('service', format('select ranking.goodfor_evidence_write(%L::jsonb)', p_rows::text)) $$;
create or replace function pg_temp.n_ev(p_where text default 'true') returns bigint language plpgsql as $$
declare n bigint;
begin execute 'select count(*) from public.good_for_evidence where ' || p_where into n; return n; end $$;
create or replace function pg_temp.vis(who text, p_tag text, p_item uuid) returns bigint language sql as $$
  select pg_temp.rows(who, format('select 1 from public.good_for_levels where tag_key = %L and item_id = %L', p_tag, p_item)) $$;
create or replace function pg_temp.audits() returns bigint language sql as $$
  select count(*) from public.audit_log where action like 'admin.goodfor.%' $$;

-- Extra people, places, sources, an event, and Takes --------------------------------------------------
insert into auth.users (id, email) values (pg_temp.g('901'), 'olga@example.test');
insert into public.users (id, handle, first_name, city_id)
values (pg_temp.g('901'), 'test_olga', 'Test Olga', (select id from public.cities where slug = 'nairobi'));
insert into public.staff_roles (user_id, role) values (pg_temp.g('901'), 'ops');

insert into public.places (id, name, category, location, listing_status, source_ids) values
  (pg_temp.g('3'), 'Test Garden Bar', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.82, -1.28), 4326)::extensions.geography, 'live', '{}'),
  (pg_temp.g('4'), 'Test Terrace', 'food',
   extensions.st_setsrid(extensions.st_makepoint(36.83, -1.29), 4326)::extensions.geography, 'live', '{}');
insert into public.events (id, title, starts_at, place_id, listing_status) values
  (pg_temp.g('e1'), 'Test Jazz Night', now() + interval '5 days', pg_temp.id('P1'), 'live'),
  (pg_temp.g('e2'), 'Test Garden Market', now() + interval '6 days', pg_temp.g('3'), 'live');
insert into public.sources (id, key, type, name, url_or_handle, licence_class) values
  (pg_temp.g('51'), 'pbp41_osm', 'dataset', 'OpenStreetMap (test)', 'pbp41-osm', 'open'),
  (pg_temp.g('52'), 'pbp41_guide', 'site', 'City guide (test)', 'pbp41-guide', 'public_page'),
  (pg_temp.g('53'), 'pbp41_paused', 'site', 'Paused guide (test)', 'pbp41-paused', 'public_page'),
  (pg_temp.g('54'), 'pbp41_optout', 'site', 'Opted-out guide (test)', 'pbp41-optout', 'public_page'),
  (pg_temp.g('55'), 'pbp41_venue', 'venue', 'A venue (test)', 'pbp41-venue', 'venue'),
  (pg_temp.g('56'), 'pbp41_second', 'site', 'Second guide (test)', 'pbp41-second', 'public_page');
update public.sources set paused = true where id = pg_temp.g('53');
update public.sources set opted_out = true where id = pg_temp.g('54');
-- Takes: bob and dave each have a live Take at P1 (alice's is in the fixtures).
insert into public.takes (id, place_id, author_id, overall, body, status, tags) values
  (pg_temp.g('7001'), pg_temp.id('P1'), pg_temp.uid('bob'), 4.0, 'Test take bob', 'live', array['good-for-dates', 'big-groups']),
  (pg_temp.g('7002'), pg_temp.id('P1'), pg_temp.uid('dave'), 4.0, 'Test take dave', 'live', array['good-for-dates']),
  (pg_temp.g('7003'), pg_temp.id('P1'), pg_temp.uid('dave'), 4.0, 'Test take dave 2', 'live', array['outdoor']);

-- 1. The ten tags -------------------------------------------------------------------------------------
select set_eq($$ select key from public.good_for_tags $$,
  array['date_night', 'big_groups', 'birthdays', 'work_drinks', 'families', 'cheap_eats', 'live_music', 'late_night', 'quiet_talk', 'outdoor'],
  'the ten good-for keys exist');
select is((select count(*)::int from public.tags where slug in ('birthdays', 'work-drinks', 'cheap-eats', 'quiet-talk')), 4,
  'the four new tags exist, once each');
select is((select array_agg(tag_group || ':' || status order by slug) from public.tags where slug in ('birthdays', 'work-drinks', 'cheap-eats', 'quiet-talk')),
  array['company:shared', 'price:shared', 'vibe:shared', 'company:shared'], 'the new tags are shared, in groups company, price, vibe and company');
select set_eq($$ select t.slug from public.good_for_tags g join public.tags t on t.id = g.tag_id $$,
  array['good-for-dates', 'big-groups', 'birthdays', 'work-drinks', 'kid-friendly', 'cheap-eats', 'live-music', 'late-night', 'quiet-talk', 'outdoor'],
  'each key points at its tag: six reuse an existing slug, four are new');
select is((select count(*)::int from public.good_for_tags g join public.tags t on t.id = g.tag_id
            where ranking.is_sensitive(regexp_split_to_array(lower(g.key || ' ' || g.label || ' ' || t.slug), '[^a-z0-9]+'))), 0,
  'none of the ten tags is on the sensitive list');
select is((select count(*)::int from public.tags t join public.good_for_tags g on g.tag_id = t.id
            where ranking.is_sensitive(array[t.slug, t.label])), 0, 'neither slug nor label of any tag is sensitive');
select is((select array_agg(label order by sort_order) from public.good_for_tags),
  array['Date night', 'Big groups', 'Birthdays', 'Work drinks', 'Families', 'Cheap eats', 'Live music', 'Late night', 'Quiet talk', 'Outdoor'],
  'labels and order are in data');
select is(pg_temp.try('service', $$insert into public.good_for_tags (key, tag_id, label, sort_order)
  values ('halal_food', (select id from public.tags where slug = 'halal'), 'Halal food', 11)$$), '23514',
  'the database refuses a good-for tag that is on the sensitive list (halal)');
select is(pg_temp.try('service', $$insert into public.good_for_tags (key, tag_id, label, sort_order)
  values ('vegan_food', (select id from public.tags where slug = 'vegan'), 'Vegan food', 12)$$), '23514',
  'the same for a never-tag (vegan)');
select is(pg_temp.rows('anon', 'select 1 from public.good_for_tags'), 10::bigint, 'signed out reads the ten tags');
select is(pg_temp.rows('carol', 'select 1 from public.good_for_tags'), 10::bigint, 'signed in reads the ten tags');
update public.good_for_tags set enabled = false where key = 'quiet_talk';
select is(pg_temp.rows('anon', 'select 1 from public.good_for_tags'), 9::bigint, 'a tag that is switched off is not read by the public');
select is(pg_temp.rows('sam', 'select 1 from public.good_for_tags'), 10::bigint, 'staff still read it');
update public.good_for_tags set enabled = true where key = 'quiet_talk';
select is(pg_temp.try('carol', $$update public.good_for_tags set enabled = false$$), '42501', 'a signed-in user cannot switch a tag');
select is(pg_temp.try('anon', $$insert into public.good_for_tags (key, tag_id, label, sort_order) values ('x', gen_random_uuid(), 'x', 99)$$), '42501',
  'signed out cannot add a tag');

-- 2. Settings -----------------------------------------------------------------------------------------
select is((private.config_value('goodfor') ->> 'big_group_size')::int, 8, 'goodfor: a big group is 8 or more');
select is(private.config_value('goodfor') -> 'cheap_line', '{"currency": "KES", "per_head_minor": 100000, "city": "nairobi"}'::jsonb,
  'goodfor: the cheap line is KES 1,000 a head in Nairobi');
select is(private.config_value('goodfor') -> 'occasions', '{"date_night": "date", "birthdays": "birthday", "work_drinks": "team_outing"}'::jsonb,
  'goodfor: the occasions that count');
select is((private.config_value('goodfor') -> 'date_night_people_in')::int, 2, 'goodfor: a date counts with 2 people in');
select set_eq($$ select jsonb_object_keys(private.config_value('goodfor') -> 'take_tags') $$,
  $$ select key from public.good_for_tags $$, 'goodfor: Take tags are set for exactly the ten keys');
select is((select count(*)::int from jsonb_each(private.config_value('goodfor') -> 'take_tags') k, jsonb_object_keys(k.value) s(slug)
            where not exists (select 1 from public.tags t where t.slug = s.slug)), 0, 'goodfor: every Take tag slug exists');
select is(private.config_value('goodfor') -> 'take_tags' -> 'work_drinks', '{"work-drinks": 1, "after-work": 0.5}'::jsonb, 'goodfor: after-work counts at half weight');
select is(private.config_value('goodfor') -> 'take_tags' -> 'outdoor', '{"outdoor": 1, "rooftop": 0.5}'::jsonb, 'goodfor: rooftop counts at half weight');
select is(private.config_value('goodfor') -> 'event_rules' ->> 'venue_level_weight', '0.5', 'goodfor: an event takes its venue''s level at half weight');
select is((private.config_value('goodfor') -> 'event_rules' ->> 'families_min_age_block')::int, 18, 'goodfor: an age limit of 18 never makes Families');
select is(private.config_value('goodfor') -> 'late_night_hours', '{"open_at": "00:30", "days": ["fri", "sat"], "max_age_days": 30}'::jsonb,
  'goodfor: late night is open at 00:30 on Friday or Saturday, checked within 30 days');
select is(private.config_value('goodfor') -> 'live_music_events', '{"min": 3, "weeks": 8}'::jsonb, 'goodfor: 3 live-music events in 8 weeks');

select is((select count(*)::int from jsonb_object_keys(private.config_value('goodfor.families') -> 'families')), 9, 'goodfor.families: nine families');
select is(private.config_value('goodfor.families') -> 'families' -> '1' -> 'weight', '1.0'::jsonb, 'family 1 weighs 1.0');
select is(private.config_value('goodfor.families') -> 'families' -> '1' -> 'weight_verified', '1.2'::jsonb, '...1.2 for a verified Take');
select is(private.config_value('goodfor.families') -> 'families' -> '1' -> 'half_life_days', '365'::jsonb, '...half-life 365 days');
select is(private.config_value('goodfor.families') -> 'families' -> '1' -> 'cap', 'null'::jsonb, '...and no cap');
select is(private.config_value('goodfor.families') -> 'families' -> '2' -> 'weight_rules', '0.7'::jsonb, 'family 2 weighs 0.7 for the rules reader');
select is(private.config_value('goodfor.families') -> 'families' -> '2' -> 'weight_model', '0.6'::jsonb, '...0.6 for the model');
select is(private.config_value('goodfor.families') -> 'families' -> '2' -> 'cap', '6'::jsonb, '...cap 6');
select is(private.config_value('goodfor.families') -> 'families' -> '2' -> 'floor', '3'::jsonb, '...floor 3');
select is(private.config_value('goodfor.families') -> 'families' -> '2' -> 'model_on', 'false'::jsonb, '...the night model is off');
select is(private.config_value('goodfor.families') -> 'families' -> '2' -> 'rules_on', 'true'::jsonb, '...the rules reader is on');
select is(private.config_value('goodfor.families') -> 'families' -> '3' -> 'weight', '0.8'::jsonb, 'family 3 weighs 0.8');
select is(private.config_value('goodfor.families') -> 'families' -> '3' -> 'cap', '6'::jsonb, '...cap 6');
select is(private.config_value('goodfor.families') -> 'families' -> '3' -> 'half_life_days', '180'::jsonb, '...half-life 180');
select is(private.config_value('goodfor.families') -> 'families' -> '3' -> 'floor', '3'::jsonb, '...floor 3 crews');
select is(private.config_value('goodfor.families') -> 'families' -> '4' -> 'max_age_days', '30'::jsonb, 'family 4: hours older than 30 days stop being a Fact');
select is(private.config_value('goodfor.families') -> 'families' -> '5' -> 'weight', '0'::jsonb, 'family 5 (the venue says) weighs 0');
select is(private.config_value('goodfor.families') -> 'families' -> '5' -> 'counts', 'false'::jsonb, '...and counts toward nothing');
select is(private.config_value('goodfor.families') -> 'families' -> '6' -> 'half_life_days', '180'::jsonb, 'family 6: a check lasts 180 days');
select is(private.config_value('goodfor.families') -> 'families' -> '7' -> 'weight', '0.5'::jsonb, 'family 7 weighs 0.5');
select is(private.config_value('goodfor.families') -> 'families' -> '7' -> 'cap', '1.5'::jsonb, '...cap 1.5');
select is(private.config_value('goodfor.families') -> 'families' -> '7' -> 'half_life_days', '90'::jsonb, '...half-life 90');
select is(private.config_value('goodfor.families') -> 'families' -> '7' -> 'on', 'false'::jsonb, '...and is off');
select is(private.config_value('goodfor.families') -> 'families' -> '8' -> 'weight', '0.8'::jsonb, 'family 8 weighs 0.8');
select is(private.config_value('goodfor.families') -> 'families' -> '8' -> 'cap', '2.4'::jsonb, '...cap 2.4');
select is(private.config_value('goodfor.families') -> 'families' -> '8' -> 'on', 'true'::jsonb, '...and is on');
select is(private.config_value('goodfor.families') -> 'families' -> '9' -> 'weight', '0.5'::jsonb, 'family 9 weighs 0.5');
select is(private.config_value('goodfor.families') -> 'families' -> '9' -> 'cap', '3'::jsonb, '...cap 3');
select is(private.config_value('goodfor.families') -> 'families' -> '9' -> 'on', 'false'::jsonb, '...and is off');
select is(private.config_value('goodfor.families') -> 'trust', '{"min": 0.3, "half_below": 0.5}'::jsonb, 'a voice under 0.3 does not count; under 0.5 it counts at half');
select is(private.config_value('goodfor.families') -> 'levels' -> 'strong', '{"confidence": 0.75, "voices": 5, "families": 2, "max_against_share": 0.25}'::jsonb, 'level bar: Strong');
select is(private.config_value('goodfor.families') -> 'levels' -> 'likely', '{"confidence": 0.6, "voices": 3}'::jsonb, 'level bar: Likely');
select is(private.config_value('goodfor.families') -> 'levels' -> 'take_picks_alone_strong', '{"voices": 8, "confidence": 0.75}'::jsonb, 'level bar: Take picks alone');
select is((private.config_value('goodfor.families') -> 'levels' ->> 'confidence_constant')::int, 3, 'confidence = for / (for + against + 3)');
select is(private.config_value('goodfor.families') -> 'reports', '{"hide_after": 3, "min_trust": 0.5, "within_days": 30, "keep_days": 180}'::jsonb, 'Not right: 3 trusted reports in 30 days, kept 180');
select is((private.config_value('goodfor.families') -> 'curator' ->> 'reject_hold_days')::int, 90, 'a curator reject holds 90 days');
select is((private.config_value('goodfor.families') -> 'sample' ->> 'min_share_right')::numeric, 0.85, 'a family under 85% right is switched off');
select is((select count(*)::int from public.app_config where key in ('goodfor', 'goodfor.families') and scope = 'global' and not is_public), 2,
  'both settings are staff-only');
select is(pg_temp.rows('anon', $$select 1 from public.app_config where key like 'goodfor%'$$), 0::bigint, 'the public does not read the settings');

-- 3. Levels: the public reads shown Fact, Checked, Strong and Likely only ---------------------------------
select pg_temp.lv(pg_temp.id('P1'), 'date_night', 'strong', 'shown');
select pg_temp.lv(pg_temp.id('P1'), 'big_groups', 'likely', 'shown');
select pg_temp.lv(pg_temp.id('P1'), 'birthdays', 'fact', 'shown');
select pg_temp.lv(pg_temp.id('P1'), 'work_drinks', 'checked', 'shown');
select pg_temp.lv(pg_temp.id('P1'), 'families', 'strong', 'waiting');
select pg_temp.lv(pg_temp.id('P1'), 'cheap_eats', 'strong', 'rejected');
select pg_temp.lv(pg_temp.id('P1'), 'live_music', 'strong', 'hidden_reports');
select pg_temp.lv(pg_temp.id('P1'), 'late_night', 'hidden', 'shown', 0);
select pg_temp.lv(pg_temp.id('P1'), 'outdoor', 'strong', 'shown');
select pg_temp.lv(pg_temp.id('P2'), 'date_night', 'strong', 'shown');                     -- P2 is hidden
select pg_temp.lv(pg_temp.g('e1'), 'live_music', 'fact', 'shown', 1, 'event');
update public.good_for_tags set enabled = false where key = 'outdoor';                      -- a tag switched off
select is(pg_temp.rows('anon', 'select 1 from public.good_for_levels'), 5::bigint,
  'signed out reads shown Fact, Checked, Strong and Likely rows of live items: four for P1 and the event');
select is(pg_temp.rows('carol', 'select 1 from public.good_for_levels'), 5::bigint, 'signed in reads the same five');
select is(pg_temp.vis('anon', 'date_night', pg_temp.id('P1')), 1::bigint, 'a shown Strong is readable');
select is(pg_temp.vis('anon', 'big_groups', pg_temp.id('P1')), 1::bigint, 'a shown Likely is readable');
select is(pg_temp.vis('anon', 'birthdays', pg_temp.id('P1')), 1::bigint, 'a shown Fact is readable');
select is(pg_temp.vis('anon', 'work_drinks', pg_temp.id('P1')), 1::bigint, 'a shown Checked is readable');
select is(pg_temp.vis('anon', 'families', pg_temp.id('P1')), 0::bigint, 'a waiting level is not readable (signed out)');
select is(pg_temp.vis('carol', 'families', pg_temp.id('P1')), 0::bigint, '...nor signed in');
select is(pg_temp.vis('anon', 'cheap_eats', pg_temp.id('P1')), 0::bigint, 'a rejected level is not readable');
select is(pg_temp.vis('carol', 'cheap_eats', pg_temp.id('P1')), 0::bigint, '...nor signed in');
select is(pg_temp.vis('anon', 'live_music', pg_temp.id('P1')), 0::bigint, 'a level hidden on reports is not readable');
select is(pg_temp.vis('carol', 'live_music', pg_temp.id('P1')), 0::bigint, '...nor signed in');
select is(pg_temp.vis('anon', 'late_night', pg_temp.id('P1')), 0::bigint, 'a Hidden level is not readable even when its state says shown');
select is(pg_temp.vis('carol', 'late_night', pg_temp.id('P1')), 0::bigint, '...nor signed in');
select is(pg_temp.vis('anon', 'outdoor', pg_temp.id('P1')), 0::bigint, 'a level of a tag that is switched off is not readable');
select is(pg_temp.vis('anon', 'date_night', pg_temp.id('P2')), 0::bigint, 'a level of an item that is not live is not readable');
select is(pg_temp.vis('anon', 'live_music', pg_temp.g('e1')), 1::bigint, 'an event''s shown level is readable');
update public.good_for_tags set enabled = true where key = 'outdoor';
select is(pg_temp.vis('anon', 'outdoor', pg_temp.id('P1')), 1::bigint, 'switched on again, the level is readable');
select is(pg_temp.try('anon', $$insert into public.good_for_levels (kind, item_id, tag_key, level, state) values ('place', gen_random_uuid(), 'outdoor', 'strong', 'shown')$$),
  '42501', 'signed out cannot write a level');
select is(pg_temp.try('carol', $$insert into public.good_for_levels (kind, item_id, tag_key, level, state) values ('place', gen_random_uuid(), 'outdoor', 'strong', 'shown')$$),
  '42501', 'signed in cannot write a level');
select is(pg_temp.try('carol', $$update public.good_for_levels set state = 'shown'$$), '42501', 'signed in cannot change a level');
select is(pg_temp.try('carol', $$delete from public.good_for_levels$$), '42501', 'signed in cannot delete a level');
select is(pg_temp.try('sam', $$update public.good_for_levels set state = 'shown'$$), '42501', 'even staff change levels only through the admin functions');
select is(pg_temp.try('service', $$update public.good_for_levels set confidence = 0.81 where tag_key = 'date_night' and item_id = '00000000-0000-4000-8000-0000000000e1'$$),
  'ok', 'the service key writes levels');
select is(pg_temp.try('service', $$insert into public.good_for_levels (kind, item_id, tag_key, level, state) values ('place', gen_random_uuid(), 'outdoor', 'amazing', 'shown')$$),
  '23514', 'a level that is not one of the five is refused');
select is(pg_temp.try('service', $$insert into public.good_for_levels (kind, item_id, tag_key, level, state) values ('place', gen_random_uuid(), 'outdoor', 'strong', 'maybe')$$),
  '23514', 'a state that is not one of the four is refused');
select is(pg_temp.try('service', $$insert into public.good_for_levels (kind, item_id, tag_key, level, state) values ('activity', gen_random_uuid(), 'outdoor', 'strong', 'shown')$$),
  '23514', 'an activity is not a kind yet (pbp119 adds it)');

-- 4. Rights on evidence, samples, reports and the functions ----------------------------------------------------
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'),
  'fact', 'Open till 03:00 on Fridays', 'link', 'https://www.openstreetmap.org/node/1')))), 'ok', 'setup: the evidence batch is written');
select is(pg_temp.n_ev(), 1::bigint, 'one evidence row exists for the rights checks');
select is(pg_temp.rows('anon', 'select 1 from public.good_for_evidence'), -1::bigint, 'signed out cannot read evidence');
select is(pg_temp.rows('carol', 'select 1 from public.good_for_evidence'), -1::bigint, 'signed in cannot read evidence');
select is(pg_temp.rows('sam', 'select 1 from public.good_for_evidence'), -1::bigint, 'staff cannot read evidence directly either');
select is(pg_temp.rows('service', 'select 1 from public.good_for_evidence'), 1::bigint, 'the service key can');
select is(pg_temp.rows('anon', 'select 1 from public.good_for_samples'), -1::bigint, 'signed out cannot read samples');
select is(pg_temp.rows('carol', 'select 1 from public.good_for_samples'), -1::bigint, 'signed in cannot read samples');
select is(pg_temp.rows('sam', 'select 1 from public.good_for_samples'), -1::bigint, 'staff read samples only through the admin function');
select is(pg_temp.try('anon', $$insert into public.good_for_evidence (kind, item_id, tag_key, family, observed_at) values ('place', gen_random_uuid(), 'outdoor', 8, now())$$),
  '42501', 'signed out cannot write evidence');
select is(pg_temp.try('carol', $$insert into public.good_for_evidence (kind, item_id, tag_key, family, observed_at) values ('place', gen_random_uuid(), 'outdoor', 8, now())$$),
  '42501', 'signed in cannot write evidence');
select is(pg_temp.try('carol', $$update public.good_for_evidence set weight = 5$$), '42501', 'signed in cannot change evidence');
select is(pg_temp.try('carol', $$delete from public.good_for_evidence$$), '42501', 'signed in cannot delete evidence');
select is(pg_temp.try('carol', $$insert into public.good_for_samples (week, kind, item_id, tag_key, family) values (date_trunc('week', now())::date, 'place', gen_random_uuid(), 'outdoor', 1)$$),
  '42501', 'signed in cannot write samples');
select is(pg_temp.try('anon', $$delete from public.good_for_samples$$), '42501', 'signed out cannot delete samples');
select is(pg_temp.try('carol', $$insert into public.good_for_reports (reporter_id, kind, item_id, tag_key) values (auth.uid(), 'place', gen_random_uuid(), 'outdoor')$$),
  '42501', 'a signed-in user cannot write a report directly (the API does)');
select is(pg_temp.try('carol', $$delete from public.good_for_reports$$), '42501', '...nor delete one directly');
select is((select count(*)::int from unnest(array['anon', 'authenticated']) r,
             unnest(array['ranking.goodfor_evidence_write(jsonb)', 'ranking.goodfor_evidence_public(text, uuid, text)', 'ranking.goodfor_voice(text, text)',
                          'ranking.goodfor_report_add(uuid, text, uuid, text)', 'ranking.goodfor_report_withdraw(uuid, uuid)',
                          'ranking.goodfor_reports_sweep()', 'ranking.goodfor_hide_levels(text, uuid, text[])',
                          'private.admin_goodfor_decide(uuid, uuid, text, text)', 'private.admin_goodfor_list(uuid, text, integer)',
                          'private.admin_goodfor_sample(uuid, uuid, text, date)', 'private.retention_sweep()']) f
            where has_function_privilege(r, f, 'EXECUTE')), 0, 'anon and authenticated cannot execute the write, read, report or admin functions');
select is((select count(*)::int from unnest(array['ranking.goodfor_evidence_write(jsonb)', 'ranking.goodfor_evidence_public(text, uuid, text)',
                          'ranking.goodfor_report_add(uuid, text, uuid, text)', 'private.admin_goodfor_decide(uuid, uuid, text, text)',
                          'private.admin_goodfor_list(uuid, text, integer)', 'private.admin_goodfor_sample(uuid, uuid, text, date)']) f
            where not has_function_privilege('service_role', f, 'EXECUTE')), 0, 'the service key can');
select is(pg_temp.try('carol', $$select ranking.goodfor_evidence_write('[]'::jsonb)$$), '42501', 'a signed-in user calling the write function is refused');
select is(pg_temp.try('anon', $$select ranking.goodfor_evidence_write('[]'::jsonb)$$), '42501', 'a signed-out visitor too');
select is(pg_temp.try('carol', format($$select private.admin_goodfor_list(%L)$$, pg_temp.uid('sam'))), '42501', 'a signed-in user calling an admin function is refused');
select is(pg_temp.try('anon', $$select ranking.goodfor_evidence_public('place', gen_random_uuid(), 'outdoor')$$), '42501', 'the evidence read is the API''s, not the browser''s');

-- 5. The one door for evidence ---------------------------------------------------------------------------------
delete from public.good_for_evidence;
select is(pg_temp.try('service', $$select ranking.goodfor_evidence_write('{}'::jsonb)$$), '22023', 'a batch must be an array');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'),
  'fact', 'Open till 03:00 on Fridays', 'link', 'https://www.openstreetmap.org/node/1')))), 'ok', 'a fact from an open source is written');
select is(pg_temp.n_ev(), 1::bigint, '...as one row');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'),
  'fact', 'Open till 02:00 on Fridays', 'link', 'https://www.openstreetmap.org/node/1')))), 'ok', 'the same fact sent again');
select is(pg_temp.n_ev(), 1::bigint, '...replaces the row');
select is((select fact from public.good_for_evidence), 'Open till 02:00 on Fridays', '...with the newer line');
select is((ranking.goodfor_evidence_write(jsonb_build_array(
  pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'), 'fact', 'Open till 03:00 on Saturdays')),
  pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'), 'fact', 'Open till 03:00 on Saturdays'))))) ->> 'written', '1',
  'the same fact twice in one batch writes one row');
delete from public.good_for_evidence;

-- Rows with text: every key that is not tag, direction, link, date or our fact line is refused.
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 8, jsonb_build_object('source_id', pg_temp.g('52'),
  'voice_fp', pg_temp.fp('g1'), 'link', 'https://guide.example/best', key, 'Great place for big groups!')))), '22023', 'a row carrying a "' || key || '" is refused')
  from unnest(array['caption', 'text', 'body', 'review', 'excerpt', 'comment', 'post', 'title', 'description', 'note', 'words', 'quote']) key;
select is(pg_temp.n_ev(), 0::bigint, 'none of those rows was written');
select is(pg_temp.write(jsonb_build_array(
  pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'), 'fact', 'Open till 03:00 on Fridays')),
  pg_temp.ev('big_groups', 8, jsonb_build_object('source_id', pg_temp.g('52'), 'voice_fp', pg_temp.fp('g1'), 'link', 'https://guide.example/best', 'caption', 'x')))),
  '22023', 'one bad row refuses the whole batch');
select is(pg_temp.n_ev(), 0::bigint, '...and the good row beside it is not written either');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'),
  'fact', 'Open till 03:00 on Fridays. Amazing food, we loved the cocktails and the staff were lovely to us all night long')))), '23514',
  'a fact line cannot be a long sentence');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'), 'fact', 'Best bar in town!!!')))), '23514',
  'a fact line cannot carry sentence marks');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'), 'fact', 'See https://x.example/post')))), '23514',
  'a fact line cannot carry a link');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'), 'fact', '#datenight @someone')))), '23514',
  'a fact line cannot carry a hashtag or a handle');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'))))), '23514',
  'a fact needs its line');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 8, jsonb_build_object('source_id', pg_temp.g('52'), 'voice_fp', pg_temp.fp('g1'),
  'link', 'https://guide.example/best', 'fact', 'Good for groups')))), '23514', 'a press row carries no fact line: link and date only');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 8, jsonb_build_object('source_id', pg_temp.g('52'), 'voice_fp', 'Test Guide Weekly',
  'link', 'https://guide.example/best')))), '23514', 'a voice is a keyed fingerprint, never a name');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 8, jsonb_build_object('source_id', pg_temp.g('52'), 'voice_fp', pg_temp.fp('g1'))))), '23514',
  'a press row needs its link');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 1, jsonb_build_object('voice_fp', pg_temp.fp('g1'))))), '23514', 'a Take pick needs its Take');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 1, jsonb_build_object('voice_fp', pg_temp.fp('g1'), 'take_id', pg_temp.g('7001'),
  'source_id', pg_temp.g('52'))))), '23514', 'our own rows carry no source');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 5, jsonb_build_object('source_id', pg_temp.g('55'), 'fact', 'Open till 01:00 on Fridays', 'weight', 3)))),
  '23514', 'the venue''s own words weigh nothing: a weight is refused');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 5, jsonb_build_object('source_id', pg_temp.g('55'), 'fact', 'Open till 01:00 on Fridays')))), 'ok',
  'the venue''s own words are written, with weight 0');
select is((select weight from public.good_for_evidence where family = 5), 0::real, '...weight 0');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'), 'fact', 'Open till 03:00 on Fridays',
  'observed_at', now() + interval '3 days')))), '22023', 'a time in the future is refused');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'), 'fact', 'Open till 03:00 on Fridays', 'family', 12)))),
  '22023', 'a family outside 1 to 9 is refused');
select is((ranking.goodfor_evidence_write(jsonb_build_array(
  jsonb_build_object('kind', 'place', 'item_id', gen_random_uuid(), 'tag', 'late_night', 'family', 4, 'source_id', pg_temp.g('51'),
                     'fact', 'Open till 03:00 on Fridays', 'observed_at', now() - interval '1 day'),
  jsonb_build_object('kind', 'place', 'item_id', pg_temp.id('P1'), 'tag', 'not_a_tag', 'family', 4, 'source_id', pg_temp.g('51'),
                     'fact', 'Open till 03:00 on Fridays', 'observed_at', now() - interval '1 day')))) ->> 'skipped', '2',
  'a row for an item or tag that does not exist is skipped and counted');
select is(pg_temp.write(jsonb_build_array(jsonb_build_object('kind', 'activity', 'item_id', pg_temp.id('P1'), 'tag', 'outdoor', 'family', 4,
  'source_id', pg_temp.g('51'), 'fact', 'Open till 03:00 on Fridays', 'observed_at', now() - interval '1 day'))), 'ok',
  'an activity is skipped, not stored (pbp119 adds that kind)');
select is(pg_temp.n_ev('kind = ''activity'''), 0::bigint, '...nothing written for it');

-- Google, other refused hosts, and sources that are off.
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 4, jsonb_build_object('source_id', (select id from public.sources where key = 'google'),
  'fact', 'Open till 03:00 on Fridays')))), '23514', 'a row from a Google source is refused');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'), 'fact', 'Open till 03:00 on Fridays', 'link', l)))),
  '23514', 'a Google link (' || l || ') is refused')
  from unnest(array['https://www.google.com/maps/place/x', 'https://maps.app.goo.gl/abc', 'https://www.google.co.ke/maps', 'https://g.page/test',
                    'https://www.youtube.com/watch?v=x']) l;
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 8, jsonb_build_object('source_id', pg_temp.g('52'), 'voice_fp', pg_temp.fp('g1'), 'link', l)))),
  '23514', 'a link on a refused host (' || l || ') is refused outside family 7')
  from unnest(array['https://www.instagram.com/p/x', 'https://www.tiktok.com/@x/video/1', 'https://x.com/x/status/1', 'https://fb.me/x']) l;
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 8, jsonb_build_object('source_id', pg_temp.g('53'), 'voice_fp', pg_temp.fp('g1'),
  'link', 'https://guide.example/best')))), '55000', 'a row from a paused source is refused (55000)');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 8, jsonb_build_object('source_id', pg_temp.g('54'), 'voice_fp', pg_temp.fp('g1'),
  'link', 'https://guide.example/best')))), '55000', 'a row from an opted-out source is refused (55000)');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 7, jsonb_build_object('source_id', pg_temp.g('52'), 'voice_fp', pg_temp.fp('g1'),
  'link', 'https://www.instagram.com/p/x')))), '55000', 'a row of a family that is switched off (7) is refused');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 9, jsonb_build_object('source_id', pg_temp.g('52'), 'voice_fp', pg_temp.fp('g1'))))), '55000',
  '...and family 9');
select is(pg_temp.try('service', $$insert into public.good_for_evidence (kind, item_id, tag_key, family, source_id, fact, observed_at)
  values ('place', '00000000-0000-4000-8000-0000000000e1', 'late_night', 4, (select id from public.sources where key = 'google'), 'Open till 03:00 on Fridays', now())$$),
  '23514', 'even a direct insert from a Google source is refused');
select is(pg_temp.try('service', format($$insert into public.good_for_evidence (kind, item_id, tag_key, family, source_id, fact, observed_at)
  values ('place', %L, 'late_night', 4, %L, 'Open till 03:00 on Fridays', now())$$, pg_temp.id('P1'), pg_temp.g('53'))), '55000',
  'a direct insert from a paused source is refused too');
select is(pg_temp.n_ev('source_id is not null and family <> 5'), 0::bigint, 'nothing from any refused row was kept');

-- A good batch of several families.
select is((ranking.goodfor_evidence_write(jsonb_build_array(
  pg_temp.ev('big_groups', 1, jsonb_build_object('voice_fp', pg_temp.fp('p1'), 'take_id', pg_temp.g('7001'))),
  pg_temp.ev('big_groups', 1, jsonb_build_object('voice_fp', pg_temp.fp('p2'), 'take_id', pg_temp.g('7002'))),
  pg_temp.ev('big_groups', 1, jsonb_build_object('voice_fp', pg_temp.fp('p3'), 'take_id', pg_temp.id('take_live'))),
  pg_temp.ev('big_groups', 1, jsonb_build_object('voice_fp', pg_temp.fp('p4'), 'take_id', pg_temp.g('7003'), 'direction', 'against')),
  pg_temp.ev('big_groups', 3, jsonb_build_object('voice_fp', pg_temp.fp('c1'))),
  pg_temp.ev('big_groups', 3, jsonb_build_object('voice_fp', pg_temp.fp('c2'))),
  pg_temp.ev('big_groups', 3, jsonb_build_object('voice_fp', pg_temp.fp('c3'))),
  pg_temp.ev('birthdays', 3, jsonb_build_object('voice_fp', pg_temp.fp('c1'))),
  pg_temp.ev('birthdays', 3, jsonb_build_object('voice_fp', pg_temp.fp('c2'))),
  pg_temp.ev('big_groups', 8, jsonb_build_object('source_id', pg_temp.g('52'), 'voice_fp', pg_temp.fp('o1'), 'link', 'https://guide.example/best-groups')),
  pg_temp.ev('big_groups', 4, jsonb_build_object('source_id', pg_temp.g('51'), 'fact', 'Takes groups of up to 20', 'link', 'https://www.openstreetmap.org/node/2')),
  pg_temp.ev('big_groups', 5, jsonb_build_object('source_id', pg_temp.g('55'), 'fact', 'Groups up to 30')),
  pg_temp.ev('big_groups', 8, jsonb_build_object('source_id', pg_temp.g('56'), 'voice_fp', pg_temp.fp('o2'), 'link', 'https://second.example/lists'))
  ))) ->> 'written', '13', 'a batch of Take picks, a Take against, crews, press, a fact and the venue''s words is written');

-- 6. The public evidence read: counts, links and dates; never a voice ----------------------------------------------
update public.good_for_levels set level = 'strong' where item_id = pg_temp.id('P1') and tag_key = 'big_groups';
select is(pg_temp.try('service', format($$select ranking.goodfor_evidence_public('place', %L, 'big_groups')$$, pg_temp.id('P1'))), 'ok', 'the service key can read the sheet');
create temp table sheet as select ranking.goodfor_evidence_public('place', pg_temp.id('P1'), 'big_groups') as doc;
select is((select doc ->> 'level' from sheet), 'strong', 'the sheet names the level');
select set_eq($$ select jsonb_object_keys(doc) from sheet $$,
  array['kind', 'item_id', 'tag', 'level', 'confidence', 'voices', 'families', 'share_against', 'worked_out_at', 'lines', 'against', 'venue_says'],
  'the sheet has only these keys');
select set_eq($$ select distinct jsonb_object_keys(l) from sheet, jsonb_array_elements(doc -> 'lines') l $$,
  array['family', 'count', 'last_seen', 'links', 'facts'], 'a family line has a count, links, facts and a date only');
select set_eq($$ select distinct jsonb_object_keys(k) from sheet, jsonb_array_elements(doc -> 'lines') l, jsonb_array_elements(l -> 'links') k $$,
  array['url', 'source', 'on'], 'a link has an address, a source name and a date only');
select is((select (l ->> 'count')::int from sheet, jsonb_array_elements(doc -> 'lines') l where l ->> 'family' = '1'), 3, 'family 1: 3 Take picks');
select is((select (l ->> 'count')::int from sheet, jsonb_array_elements(doc -> 'lines') l where l ->> 'family' = '3'), 3, 'family 3: 3 crews');
select is((select (l ->> 'count')::int from sheet, jsonb_array_elements(doc -> 'lines') l where l ->> 'family' = '8'), 2, 'family 8: 2 guides');
select is((select jsonb_array_length(l -> 'links') from sheet, jsonb_array_elements(doc -> 'lines') l where l ->> 'family' = '8'), 2, '...with their 2 links');
select is((select l -> 'facts' -> 0 ->> 'fact' from sheet, jsonb_array_elements(doc -> 'lines') l where l ->> 'family' = '4'), 'Takes groups of up to 20', 'family 4: the fact line is ours');
select is((select doc -> 'links' from sheet where false), null, 'no stray key');
select is((select (doc ->> 'against')::int from sheet), 1, 'one Take disagrees');
select is((select doc -> 'venue_says' -> 0 ->> 'fact' from sheet), 'Groups up to 30', 'the venue''s own words come back apart');
select is((select count(*)::int from sheet, jsonb_array_elements(doc -> 'lines') l where l ->> 'family' = '5'), 0, '...never as a line that counts');
select is((select count(*)::int from sheet where doc::text ~* '(voice_fp|take_id|crew|booking|user_id|person|fingerprint|source_id|author|reporter)'), 0,
  'no word of a person, crew, voice, Take or booking is in the sheet');
select is((select count(*)::int from sheet s, public.good_for_evidence e where e.voice_fp is not null and strpos(s.doc::text, e.voice_fp) > 0), 0,
  'no fingerprint is in the sheet');
select is((select count(*)::int from sheet s, public.takes t where strpos(s.doc::text, t.id::text) > 0), 0, 'no Take id is in the sheet');
select is((select count(*)::int from sheet s, public.users u where strpos(s.doc::text, u.id::text) > 0), 0, 'no person id is in the sheet');
-- Floors: 2 crews do not reach the floor of 3.
select pg_temp.lv(pg_temp.id('P1'), 'birthdays', 'strong', 'shown') where false;
select is((select count(*)::int from jsonb_array_elements(ranking.goodfor_evidence_public('place', pg_temp.id('P1'), 'birthdays') -> 'lines') l where l ->> 'family' = '3'), 0,
  'two crews are under the floor of 3: no family 3 line');
-- A source that is paused is not counted.
update public.sources set paused = true where id = pg_temp.g('56');
select is((select (l ->> 'count')::int from jsonb_array_elements(ranking.goodfor_evidence_public('place', pg_temp.id('P1'), 'big_groups') -> 'lines') l where l ->> 'family' = '8'), 1,
  'a paused source''s row is not counted on the sheet');
update public.sources set paused = false where id = pg_temp.g('56');
-- Expired rows.
update public.good_for_evidence set observed_at = now() - interval '3 days', expires_at = now() - interval '1 day' where family = 8 and link like '%second%';
select is((select (l ->> 'count')::int from jsonb_array_elements(ranking.goodfor_evidence_public('place', pg_temp.id('P1'), 'big_groups') -> 'lines') l where l ->> 'family' = '8'), 1,
  'an expired row is not counted');
-- Hidden tags: nothing.
select is(ranking.goodfor_evidence_public('place', pg_temp.id('P1'), 'late_night'), null, 'a Hidden level returns nothing');
select pg_temp.lv(pg_temp.g('3'), 'big_groups', 'strong', 'waiting');
select is(ranking.goodfor_evidence_public('place', pg_temp.g('3'), 'big_groups'), null, 'a waiting level returns nothing');
select pg_temp.lv(pg_temp.g('4'), 'big_groups', 'strong', 'rejected');
select is(ranking.goodfor_evidence_public('place', pg_temp.g('4'), 'big_groups'), null, 'a rejected level returns nothing');
select is(ranking.goodfor_evidence_public('place', pg_temp.id('P1'), 'live_music'), null, 'a level hidden on reports returns nothing');
select is(ranking.goodfor_evidence_public('place', pg_temp.id('P2'), 'date_night'), null, 'an item that is not live returns nothing');
select is(ranking.goodfor_evidence_public('place', pg_temp.id('P1'), 'no_such_tag'), null, 'an unknown tag returns nothing');
select is(ranking.goodfor_evidence_public('place', gen_random_uuid(), 'big_groups'), null, 'an unknown item returns nothing');
update public.good_for_tags set enabled = false where key = 'big_groups';
select is(ranking.goodfor_evidence_public('place', pg_temp.id('P1'), 'big_groups'), null, 'a tag switched off returns nothing');
update public.good_for_tags set enabled = true where key = 'big_groups';

-- 7. A purge of a source ---------------------------------------------------------------------------------------
select pg_temp.lv(pg_temp.id('P1'), 'quiet_talk', 'fact', 'shown');
select is(pg_temp.write(jsonb_build_array(
  pg_temp.ev('quiet_talk', 4, jsonb_build_object('source_id', pg_temp.g('51'), 'fact', 'Quiet corner in the garden', 'link', 'https://www.openstreetmap.org/node/3')))), 'ok', 'setup: the evidence batch is written');
select is(pg_temp.vis('anon', 'quiet_talk', pg_temp.id('P1')), 1::bigint, 'before the purge a Fact resting on the open source is shown');
select is(pg_temp.vis('anon', 'big_groups', pg_temp.id('P1')), 1::bigint, '...and a Strong resting partly on it');
select cmp_ok(pg_temp.n_ev('source_id = ''' || pg_temp.g('51') || ''''), '>=', 2::bigint, '...the source has evidence rows');
select private.purge_source(pg_temp.g('51'));
select is(pg_temp.n_ev('source_id = ''' || pg_temp.g('51') || ''''), 0::bigint, 'after the purge the source''s evidence is gone');
select is(pg_temp.n_ev('source_id = ''' || pg_temp.g('52') || ''''), 1::bigint, '...and another source''s evidence is untouched');
select is(pg_temp.vis('anon', 'quiet_talk', pg_temp.id('P1')), 0::bigint, 'the Fact that rested on it is no longer shown');
select is(pg_temp.vis('anon', 'big_groups', pg_temp.id('P1')), 0::bigint, '...nor the Strong that had evidence from it (until the refresh works it out again)');
select is((select level from public.good_for_levels where item_id = pg_temp.id('P1') and tag_key = 'quiet_talk'), 'hidden', '...they are Hidden');
select is((select count(*)::int from public.good_for_levels l where l.state = 'shown' and l.level <> 'hidden'
            and exists (select 1 from public.purge_runs r where r.source_id = pg_temp.g('51'))
            and (l.item_id, l.tag_key) in ((pg_temp.id('P1'), 'quiet_talk'), (pg_temp.id('P1'), 'big_groups'))), 0,
  'no shown level of an affected item rests on the purged source');
select is(pg_temp.vis('anon', 'date_night', pg_temp.id('P1')), 1::bigint, 'a level the source never touched stays shown');
select is(pg_temp.try('service', format($$select ranking.goodfor_evidence_write(%L::jsonb)$$, jsonb_build_array(
  pg_temp.ev('late_night', 4, jsonb_build_object('source_id', pg_temp.g('51'), 'fact', 'Open till 03:00 on Fridays'))))), '55000',
  'the purged source cannot write again');

-- 8. Removing an item or a venue ---------------------------------------------------------------------------------
select is(pg_temp.write(jsonb_build_array(
  jsonb_build_object('kind', 'place', 'item_id', pg_temp.g('3'), 'tag', 'outdoor', 'family', 8, 'source_id', pg_temp.g('52'), 'voice_fp', pg_temp.fp('o1'),
                     'link', 'https://guide.example/gardens', 'observed_at', now() - interval '1 day'),
  jsonb_build_object('kind', 'event', 'item_id', pg_temp.g('e2'), 'tag', 'outdoor', 'family', 4, 'source_id', pg_temp.g('52'),
                     'fact', 'Outdoor market', 'observed_at', now() - interval '1 day'))), 'ok', 'setup: the evidence batch is written');
select pg_temp.lv(pg_temp.g('3'), 'outdoor', 'strong', 'shown');
select pg_temp.lv(pg_temp.g('e2'), 'outdoor', 'fact', 'shown', 1, 'event');
insert into public.good_for_reports (reporter_id, kind, item_id, tag_key) values
  (pg_temp.uid('bob'), 'place', pg_temp.g('3'), 'outdoor'), (pg_temp.uid('dave'), 'event', pg_temp.g('e2'), 'outdoor');
insert into public.good_for_samples (week, kind, item_id, tag_key, family) values
  (date_trunc('week', current_date)::date, 'place', pg_temp.g('3'), 'outdoor', 8),
  (date_trunc('week', current_date)::date, 'event', pg_temp.g('e2'), 'outdoor', 4);
select is((select count(*)::int from public.good_for_evidence where item_id in (pg_temp.g('3'), pg_temp.g('e2'))), 2, 'before the removal both items have evidence');
select private.admin_remove_listing('places', pg_temp.g('3'), 'takedown test');
select is((select count(*)::int from public.good_for_evidence where item_id = pg_temp.g('3')), 0, 'removing a place deletes its evidence');
select is((select count(*)::int from public.good_for_reports where item_id = pg_temp.g('3')), 0, '...its reports');
select is((select count(*)::int from public.good_for_samples where item_id = pg_temp.g('3')), 0, '...its samples');
select is((select count(*)::int from public.good_for_levels where item_id = pg_temp.g('3')), 0, '...and its levels');
select is((select count(*)::int from public.good_for_evidence where item_id = pg_temp.g('e2')), 1, 'the event is untouched');
select private.admin_remove_listing('events', pg_temp.g('e2'), 'takedown test');
select is((select count(*)::int from public.good_for_evidence where item_id = pg_temp.g('e2')), 0, 'removing an event deletes its evidence');
select is((select count(*)::int from public.good_for_reports where item_id = pg_temp.g('e2')), 0, '...its reports');
select is((select count(*)::int from public.good_for_samples where item_id = pg_temp.g('e2')), 0, '...its samples');
select is((select count(*)::int from public.good_for_levels where item_id = pg_temp.g('e2')), 0, '...and its levels');
select is(pg_temp.write(jsonb_build_array(jsonb_build_object('kind', 'place', 'item_id', pg_temp.g('3'), 'tag', 'outdoor', 'family', 4, 'source_id', pg_temp.g('52'),
  'fact', 'Outdoor seating', 'observed_at', now() - interval '1 day'))), 'ok', 'a removed place takes no new evidence (skipped)');
select is(pg_temp.n_ev('item_id = ''' || pg_temp.g('3') || ''''), 0::bigint, '...none written');
-- A takedown request that removes the place goes the same way: the listing becomes removed.
select is(pg_temp.write(jsonb_build_array(jsonb_build_object('kind', 'place', 'item_id', pg_temp.g('4'), 'tag', 'outdoor', 'family', 4, 'source_id', pg_temp.g('52'),
  'fact', 'Outdoor seating', 'observed_at', now() - interval '1 day'))), 'ok', 'setup: the evidence batch is written');
insert into public.good_for_reports (reporter_id, kind, item_id, tag_key) values (pg_temp.uid('bob'), 'place', pg_temp.g('4'), 'outdoor');
select is((select count(*)::int from public.good_for_evidence where item_id = pg_temp.g('4')), 1, 'a second place has evidence');
delete from public.places where id = pg_temp.g('4');
select is((select count(*)::int from public.good_for_evidence where item_id = pg_temp.g('4')) + (select count(*)::int from public.good_for_reports where item_id = pg_temp.g('4'))
          + (select count(*)::int from public.good_for_levels where item_id = pg_temp.g('4')), 0, 'deleting a place outright takes all of it too');

-- 9. Takes ----------------------------------------------------------------------------------------------------
select is(pg_temp.write(jsonb_build_array(
  pg_temp.ev('date_night', 1, jsonb_build_object('voice_fp', pg_temp.fp('bob'), 'take_id', pg_temp.g('7001'))),
  pg_temp.ev('date_night', 1, jsonb_build_object('voice_fp', pg_temp.fp('dave'), 'take_id', pg_temp.g('7002'))),
  pg_temp.ev('outdoor', 1, jsonb_build_object('voice_fp', pg_temp.fp('dave'), 'take_id', pg_temp.g('7003'))),
  pg_temp.ev('big_groups', 2, jsonb_build_object('voice_fp', pg_temp.fp('bob'), 'take_id', pg_temp.g('7001'))))), 'ok', 'setup: the evidence batch is written');
select is(pg_temp.n_ev('take_id = ''' || pg_temp.g('7001') || ''''), 3::bigint, 'a Take has its picks and its text reading (date night and big groups picks, big groups text)');
update public.takes set tags = array['big-groups'] where id = pg_temp.g('7001');
select is(pg_temp.n_ev('take_id = ''' || pg_temp.g('7001') || ''' and family = 1 and tag_key = ''date_night'''), 0::bigint, 'a tag taken off a Take takes its pick evidence');
select is(pg_temp.n_ev('take_id = ''' || pg_temp.g('7001') || ''' and family = 1 and tag_key = ''big_groups'''), 1::bigint, '...a tag still on the Take keeps its pick');
select is(pg_temp.n_ev('take_id = ''' || pg_temp.g('7001') || ''' and family = 2'), 1::bigint, '...but not the reading of its text');
update public.takes set tags = array['outdoor', 'rooftop'] where id = pg_temp.g('7003');
select is(pg_temp.n_ev('take_id = ''' || pg_temp.g('7003') || ''''), 1::bigint, 'a tag that is still there keeps its evidence');
update public.takes set status = 'hidden_pending' where id = pg_temp.g('7002');
select is(pg_temp.n_ev('take_id = ''' || pg_temp.g('7002') || ''''), 0::bigint, 'a Take that is no longer live gives no evidence');
update public.takes set deleted_at = now() where id = pg_temp.g('7003');
select is(pg_temp.n_ev('take_id = ''' || pg_temp.g('7003') || ''''), 0::bigint, 'a Take that is deleted takes its evidence at once');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('date_night', 1, jsonb_build_object('voice_fp', pg_temp.fp('bob2'), 'take_id', pg_temp.g('7001'))))), 'ok', 'setup: the evidence batch is written');
select is(pg_temp.n_ev('take_id = ''' || pg_temp.g('7001') || ''''), 3::bigint, 'a Take with evidence');
select private.hard_delete_takes(array[pg_temp.g('7001')]);
select is(pg_temp.n_ev('take_id = ''' || pg_temp.g('7001') || ''''), 0::bigint, 'a Take deleted for good cascades to its evidence');
-- Takes visible to everyone only.
insert into public.takes (id, place_id, author_id, overall, body, status, tags) values
  (pg_temp.g('7004'), pg_temp.id('P1'), pg_temp.uid('dave'), 4.0, 'Test take dave 3', 'live', array['outdoor']);
insert into public.user_profiles (user_id, privacy) values (pg_temp.uid('dave'), '{"takes":"everyone","visits":"friends","plans":"friends","hide_from_search":false}');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('outdoor', 1, jsonb_build_object('voice_fp', pg_temp.fp('dave'), 'take_id', pg_temp.g('7004'))))), 'ok', 'setup: the evidence batch is written');
select is(pg_temp.n_ev('take_id = ''' || pg_temp.g('7004') || ''''), 1::bigint, 'a public Take gives evidence');
update public.user_profiles set privacy = privacy || '{"takes":"friends"}' where user_id = pg_temp.uid('dave');
select is(pg_temp.n_ev('take_id = ''' || pg_temp.g('7004') || ''''), 0::bigint, 'when its author shows Takes to friends only, the evidence goes');

-- 10. Reports ("Not right") ------------------------------------------------------------------------------------
select is(ranking.goodfor_report_add(pg_temp.uid('carol'), 'place', pg_temp.id('P1'), 'date_night') ->> 'added', 'true', 'a signed-in member reports a shown chip');
select is(ranking.goodfor_report_add(pg_temp.uid('carol'), 'place', pg_temp.id('P1'), 'date_night') ->> 'added', 'false', 'a second report of the same chip is taken but adds nothing');
select is((select count(*)::int from public.good_for_reports where reporter_id = pg_temp.uid('carol') and tag_key = 'date_night'), 1, '...one row');
select is(ranking.goodfor_report_add(pg_temp.uid('carol'), 'place', pg_temp.id('P1'), 'date_night') ->> 'id',
          (select id::text from public.good_for_reports where reporter_id = pg_temp.uid('carol')), '...and says which row');
select is(pg_temp.try('service', format($$select ranking.goodfor_report_add(%L, 'place', %L, 'date_night')$$, pg_temp.uid('carol'), pg_temp.id('P1'))), 'ok', 'the service key can add one');
select is(pg_temp.try('service', format($$select ranking.goodfor_report_add(%L, 'place', %L, 'late_night')$$, pg_temp.uid('carol'), pg_temp.id('P1'))), 'P0002',
  'a chip that is not shown cannot be reported');
select is(pg_temp.try('service', format($$select ranking.goodfor_report_add(%L, 'place', %L, 'date_night')$$, gen_random_uuid(), pg_temp.id('P1'))), '42501', 'only a real member can report');
select is(pg_temp.try('service', format($$select ranking.goodfor_report_add(null, 'place', %L, 'date_night')$$, pg_temp.id('P1'))), '42501', 'a report with no member is refused');
select ranking.goodfor_report_add(pg_temp.uid('bob'), 'place', pg_temp.id('P1'), 'date_night');
select ranking.goodfor_report_add(pg_temp.uid('bob'), 'place', pg_temp.id('P1'), 'birthdays');
select is(pg_temp.rows('bob', 'select 1 from public.good_for_reports'), 2::bigint, 'a reporter reads only their own reports (bob has 2)');
select is(pg_temp.rows('carol', 'select 1 from public.good_for_reports'), 1::bigint, '...carol has 1');
select is(pg_temp.rows('dave', 'select 1 from public.good_for_reports'), 0::bigint, '...dave has none');
select is(pg_temp.rows('bob', format('select 1 from public.good_for_reports where reporter_id <> %L', pg_temp.uid('bob'))), 0::bigint, '...and none of anyone else''s');
select is(pg_temp.rows('anon', 'select 1 from public.good_for_reports'), -1::bigint, 'signed out reads none');
select is(pg_temp.rows('sam', 'select 1 from public.good_for_reports'), 3::bigint, 'a curator reads all');
select is(pg_temp.rows('fran', 'select 1 from public.good_for_reports'), 3::bigint, 'the founder reads all');
select is(pg_temp.rows('mo', 'select 1 from public.good_for_reports'), 0::bigint, 'a moderator does not');
select is(ranking.goodfor_report_withdraw(pg_temp.uid('dave'), (select id from public.good_for_reports where reporter_id = pg_temp.uid('carol'))), false,
  'someone else cannot withdraw a report');
select is((select count(*)::int from public.good_for_reports where reporter_id = pg_temp.uid('carol')), 1, '...it stays');
select is(ranking.goodfor_report_withdraw(pg_temp.uid('carol'), (select id from public.good_for_reports where reporter_id = pg_temp.uid('carol'))), true, 'the reporter withdraws their own');
select is((select count(*)::int from public.good_for_reports where reporter_id = pg_temp.uid('carol')), 0, '...it is gone');
select is(ranking.goodfor_report_add(pg_temp.uid('carol'), 'place', pg_temp.id('P1'), 'date_night') ->> 'added', 'true', 'and can report again after withdrawing');

-- Retention: reports over 180 days leave.
insert into public.good_for_reports (reporter_id, kind, item_id, tag_key, created_at) values
  (pg_temp.uid('alice'), 'place', pg_temp.id('P1'), 'date_night', now() - interval '181 days'),
  (pg_temp.uid('alice'), 'place', pg_temp.id('P1'), 'birthdays', now() - interval '179 days'),
  (pg_temp.uid('dave'), 'place', pg_temp.id('P1'), 'date_night', now() - interval '400 days');
select is(ranking.goodfor_reports_sweep(), 2, 'the sweep removes reports older than 180 days');
select is((select count(*)::int from public.good_for_reports where created_at < now() - interval '180 days'), 0, '...none older is left');
select is((select count(*)::int from public.good_for_reports where reporter_id = pg_temp.uid('alice') and tag_key = 'birthdays'), 1, '...a 179-day-old one stays');
insert into public.good_for_reports (reporter_id, kind, item_id, tag_key, created_at) values
  (pg_temp.uid('dave'), 'place', pg_temp.id('P1'), 'work_drinks', now() - interval '200 days');
select is(private.retention_sweep() -> 'good_for_reports', '1'::jsonb, 'the nightly retention sweep runs the same step');
select is((select count(*)::int from public.good_for_reports where reporter_id = pg_temp.uid('dave') and tag_key = 'work_drinks'), 0, '...and removes it');
select is(pg_temp.try('carol', 'select ranking.goodfor_reports_sweep()'), '42501', 'only the service key runs the sweep');

-- 11. Accounts: export and deletion --------------------------------------------------------------------------
select pg_temp.write(jsonb_build_array(
  pg_temp.ev('date_night', 1, jsonb_build_object('voice_fp', ranking.goodfor_voice('person', pg_temp.uid('bob')::text), 'take_id', pg_temp.g('7005'))),
  pg_temp.ev('date_night', 1, jsonb_build_object('voice_fp', ranking.goodfor_voice('person', pg_temp.uid('dave')::text), 'take_id', pg_temp.g('7006'))),
  pg_temp.ev('birthdays', 3, jsonb_build_object('voice_fp', ranking.goodfor_voice('person', pg_temp.uid('bob')::text)))))
  where false;
insert into public.takes (id, place_id, author_id, overall, body, status, tags) values
  (pg_temp.g('7005'), pg_temp.id('P1'), pg_temp.uid('bob'), 4.0, 'Test bob again', 'live', array['good-for-dates']),
  (pg_temp.g('7006'), pg_temp.id('P1'), pg_temp.uid('dave'), 4.0, 'Test dave again', 'live', array['good-for-dates']);
select is(pg_temp.write(jsonb_build_array(
  pg_temp.ev('date_night', 1, jsonb_build_object('voice_fp', ranking.goodfor_voice('person', pg_temp.uid('bob')::text), 'take_id', pg_temp.g('7005'))),
  pg_temp.ev('date_night', 1, jsonb_build_object('voice_fp', ranking.goodfor_voice('person', pg_temp.uid('dave')::text), 'take_id', pg_temp.g('7006'))),
  pg_temp.ev('birthdays', 3, jsonb_build_object('voice_fp', ranking.goodfor_voice('person', pg_temp.uid('bob')::text))))), 'ok', 'evidence keyed to two people');
create temp table doc as select private.export_user_data(pg_temp.uid('bob')) as d;
select ok((select d -> 'tables' ? 'good_for_reports.reporter_id' from doc), 'the export holds bob''s reports');
select is((select jsonb_array_length(d -> 'tables' -> 'good_for_reports.reporter_id') from doc), 2, '...both of them');
select is((select count(*)::int from doc, jsonb_array_elements(d -> 'tables' -> 'good_for_reports.reporter_id') r where r ->> 'reporter_id' <> pg_temp.uid('bob')::text), 0,
  '...and nobody else''s');
select is((select (d::text ~* 'voice_fp') from doc), false, 'the export holds no fingerprint');
-- Bob deletes his account and his Takes.
select ok((private.delete_account(pg_temp.uid('bob'), false) ->> 'takes_deleted')::int >= 1, 'bob is deleted with his Takes');
select is((select count(*)::int from public.good_for_reports where reporter_id = pg_temp.uid('bob')), 0, 'his reports are gone');
select is(pg_temp.n_ev('take_id = ''' || pg_temp.g('7005') || ''''), 0::bigint, 'the evidence on his Takes is gone');
select is(pg_temp.n_ev('voice_fp = ranking.goodfor_voice(''person'', ''' || pg_temp.uid('bob') || ''')'), 0::bigint, 'and nothing else keyed to him is left');
select is(pg_temp.n_ev('voice_fp = ranking.goodfor_voice(''person'', ''' || pg_temp.uid('dave') || ''')'), 1::bigint, 'dave''s evidence is untouched');
-- Dave deletes his account and keeps his Takes as "Former user".
select ok((private.delete_account(pg_temp.uid('dave'), true) ->> 'takes_anonymised')::int >= 1, 'dave is deleted; his Takes stay as Former user');
select is((select count(*)::int from public.good_for_reports where reporter_id = pg_temp.uid('dave')), 0, 'his reports are gone');
select is(pg_temp.n_ev('take_id = ''' || pg_temp.g('7006') || ''''), 1::bigint, 'the evidence on a kept Take stays');
select is(pg_temp.n_ev('voice_fp = ranking.goodfor_voice(''person'', ''' || pg_temp.uid('dave') || ''')'), 0::bigint, '...but no row carries his fingerprint any more');
select is((select voice_fp from public.good_for_evidence where take_id = pg_temp.g('7006')), ranking.goodfor_voice('take', pg_temp.g('7006')::text),
  '...it is keyed to the Take now, with no link to him');
select is((select author_id from public.takes where id = pg_temp.g('7006')), null, 'the Take has no author');
select is((select former_user from public.takes where id = pg_temp.g('7006')), true, '...it shows as Former user');
select is((select count(*)::int from public.good_for_evidence e where e.take_id = pg_temp.g('7006') and e.voice_fp = ranking.goodfor_voice('person', pg_temp.uid('alice')::text)), 0,
  'and it is not keyed to anyone else');

-- 12. Fingerprints ---------------------------------------------------------------------------------------------------
select is(ranking.goodfor_voice('person', 'x'), ranking.goodfor_voice('person', 'x'), 'a voice fingerprint is the same every time');
select isnt(ranking.goodfor_voice('person', 'x'), ranking.goodfor_voice('crew', 'x'), '...and differs by scope');
select isnt(ranking.goodfor_voice('person', 'x'), ranking.goodfor_voice('person', 'y'), '...and by person');
select matches(ranking.goodfor_voice('person', 'x'), '^[0-9a-f]{64}$', '...a hex string');
select is(pg_temp.rows('service', 'select 1 from private.goodfor_secret'), -1::bigint, 'nobody reads the key, not even the service key');

-- 13. Admin functions -------------------------------------------------------------------------------------------
select pg_temp.lv(pg_temp.g('3'), 'cheap_eats', 'strong', 'waiting') as _a where false;
insert into public.places (id, name, category, location, listing_status, source_ids) values
  (pg_temp.g('5'), 'Test Cellar', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.84, -1.30), 4326)::extensions.geography, 'live', '{}');
create temp table lvl as select
  pg_temp.lv(pg_temp.g('5'), 'date_night', 'strong', 'waiting', 12) as w1,
  pg_temp.lv(pg_temp.g('5'), 'big_groups', 'likely', 'waiting', 4) as w2,
  pg_temp.lv(pg_temp.g('5'), 'birthdays', 'strong', 'waiting', 9) as w3,
  pg_temp.lv(pg_temp.g('5'), 'work_drinks', 'strong', 'hidden_reports', 9) as hr,
  pg_temp.lv(pg_temp.g('5'), 'families', 'hidden', 'waiting', 0) as hid,
  pg_temp.lv(pg_temp.g('5'), 'outdoor', 'strong', 'shown', 9) as sh;
-- Wrong roles.
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'confirm')$$, pg_temp.uid('mo'), (select w1 from lvl))), '42501',
  'a moderator cannot decide');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'confirm')$$, pg_temp.uid('carol'), (select w1 from lvl))), '42501',
  'a member who is not staff cannot decide');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(null, %L, 'confirm')$$, (select w1 from lvl))), '42501', 'no actor is refused');
select is(pg_temp.try('service', format($$select private.admin_goodfor_list(%L)$$, pg_temp.uid('mo'))), '42501', 'a moderator cannot list');
select is(pg_temp.try('service', format($$select private.admin_goodfor_sample(%L)$$, pg_temp.uid('carol'))), '42501', 'a member cannot read the sample');
select is(pg_temp.try('sam', format($$select private.admin_goodfor_list(%L)$$, pg_temp.uid('sam'))), '42501', 'even a curator signed in through the app cannot call it (service key only)');
select is(pg_temp.audits(), 0::bigint, 'no audit row for any refused call');
-- Confirm.
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'confirm')$$, pg_temp.uid('sam'), (select w1 from lvl))), 'ok', 'a curator confirms a waiting chip');
select is((select state from public.good_for_levels where id = (select w1 from lvl)), 'shown', '...it is shown');
select is(pg_temp.audits(), 1::bigint, '...one audit row');
select is((select detail ->> 'staff_role' from public.audit_log where action = 'admin.goodfor.confirm'), 'curator', '...naming the role');
select is((select actor from public.audit_log where action = 'admin.goodfor.confirm'), pg_temp.uid('sam'), '...and the person');
select is(pg_temp.vis('anon', 'date_night', pg_temp.g('5')), 1::bigint, '...and now the public reads it');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'confirm')$$, pg_temp.uid('sam'), (select w1 from lvl))), '55000', 'it cannot be confirmed twice');
select is(pg_temp.audits(), 1::bigint, '...and the refusal adds no audit row');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'confirm')$$, pg_temp.uid('sam'), (select hid from lvl))), '55000', 'a Hidden level cannot be confirmed');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, gen_random_uuid(), 'confirm')$$, pg_temp.uid('sam'))), 'P0002', 'an unknown chip is not found');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'approve')$$, pg_temp.uid('sam'), (select w2 from lvl))), '22023', 'an unknown decision is refused');
-- Reject.
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'reject')$$, pg_temp.uid('sam'), (select w3 from lvl))), '22023', 'a reject needs a reason');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'reject', 'x')$$, pg_temp.uid('sam'), (select w3 from lvl))), '22023', '...of some length');
select is(pg_temp.audits(), 1::bigint, '...and no audit row without one');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'reject', 'Closed since last month')$$, pg_temp.g('901'), (select w3 from lvl))), 'ok',
  'ops can reject with a reason');
select is((select state from public.good_for_levels where id = (select w3 from lvl)), 'rejected', '...it is rejected');
select ok((select held_until between now() + interval '89 days' and now() + interval '91 days' from public.good_for_levels where id = (select w3 from lvl)), '...held for 90 days');
select is((select held_voices from public.good_for_levels where id = (select w3 from lvl)), 9, '...remembering its 9 voices, so it can come back if they double');
select is((select decided_by from public.good_for_levels where id = (select w3 from lvl)), pg_temp.g('901'), '...and who decided');
select is(pg_temp.audits(), 2::bigint, '...one more audit row');
select is((select detail ->> 'reason' from public.audit_log where action = 'admin.goodfor.reject'), 'Closed since last month', '...with the reason');
select is(pg_temp.vis('anon', 'birthdays', pg_temp.g('5')), 0::bigint, '...and the public does not read it');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'reject', 'Still wrong')$$, pg_temp.uid('fran'), (select w3 from lvl))), '55000', 'a rejected chip cannot be rejected again');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'reject', 'Wrong now')$$, pg_temp.uid('fran'), (select sh from lvl))), 'ok',
  'the founder can take a shown chip down');
select is((select state from public.good_for_levels where id = (select sh from lvl)), 'rejected', '...it is rejected');
select is(pg_temp.vis('anon', 'outdoor', pg_temp.g('5')), 0::bigint, '...no longer readable');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'confirm', 'Reports checked, still right')$$, pg_temp.uid('sam'), (select hr from lvl))), 'ok',
  'a chip hidden on reports can be confirmed back');
select is((select state from public.good_for_levels where id = (select hr from lvl)), 'shown', '...it is shown again');
-- Hold.
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'hold')$$, pg_temp.uid('sam'), (select w2 from lvl))), '22023', 'a hold needs a reason');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'hold', 'Waiting for the venue to reply')$$, pg_temp.uid('sam'), (select w2 from lvl))), 'ok', 'a waiting chip can be held');
select is((select state from public.good_for_levels where id = (select w2 from lvl)), 'waiting', '...it stays waiting');
select ok((select held_until between now() + interval '6 days' and now() + interval '8 days' from public.good_for_levels where id = (select w2 from lvl)), '...for the hold time');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, %L, 'hold', 'Not a waiting one')$$, pg_temp.uid('sam'), (select w3 from lvl))), '55000', 'a rejected chip cannot be held');
select is(pg_temp.audits(), 5::bigint, 'five decisions, five audit rows');
-- List.
select is(pg_temp.try('service', format($$select private.admin_goodfor_list(%L, 'waiting')$$, pg_temp.uid('sam'))), 'ok', 'the curator''s list works');
select is((select jsonb_array_length(private.admin_goodfor_list(pg_temp.uid('sam'), 'waiting'))), 3, 'three chips wait (one more than the two chosen above is the Hidden one)');
select is((select (r ->> 'item_name') from jsonb_array_elements(private.admin_goodfor_list(pg_temp.uid('sam'), 'rejected')) r
            where r ->> 'item_id' = pg_temp.g('5')::text limit 1), 'Test Cellar', 'the list names the item');
select set_eq($$ select distinct jsonb_object_keys(r) from jsonb_array_elements(private.admin_goodfor_list(pg_temp.uid('sam'), 'rejected')) r $$,
  array['id', 'kind', 'item_id', 'item_name', 'tag', 'level', 'confidence', 'voices', 'families', 'share_against', 'state', 'held_until', 'worked_out_at', 'reports'],
  'the list shows no voice, link or person');
select is(pg_temp.try('service', format($$select private.admin_goodfor_list(%L, 'nonsense')$$, pg_temp.uid('sam'))), '22023', 'an unknown state is refused');
select is(pg_temp.audits(), 5::bigint, 'reading the list writes no audit row');
-- The weekly sample.
insert into public.good_for_samples (id, week, kind, item_id, tag_key, family) values
  (pg_temp.g('6001'), date_trunc('week', current_date)::date, 'place', pg_temp.g('5'), 'date_night', 1),
  (pg_temp.g('6002'), date_trunc('week', current_date)::date, 'place', pg_temp.g('5'), 'big_groups', 1),
  (pg_temp.g('6003'), date_trunc('week', current_date)::date, 'place', pg_temp.g('5'), 'birthdays', 3);
select is(pg_temp.try('service', format($$select private.admin_goodfor_sample(%L, %L, 'right')$$, pg_temp.uid('mo'), pg_temp.g('6001'))), '42501', 'a moderator cannot mark a sample');
select is(pg_temp.try('service', format($$select private.admin_goodfor_sample(%L, %L, 'right')$$, pg_temp.uid('sam'), pg_temp.g('6001'))), 'ok', 'a curator marks a sample right');
select is((select verdict from public.good_for_samples where id = pg_temp.g('6001')), 'right', '...the verdict is kept');
select is((select by_user from public.good_for_samples where id = pg_temp.g('6001')), pg_temp.uid('sam'), '...with who marked it');
select ok((select decided_at is not null from public.good_for_samples where id = pg_temp.g('6001')), '...and when');
select is(pg_temp.audits(), 6::bigint, '...one audit row');
select is(pg_temp.try('service', format($$select private.admin_goodfor_sample(%L, %L, 'wrong')$$, pg_temp.uid('sam'), pg_temp.g('6001'))), '55000', 'a verdict is given once');
select is(pg_temp.try('service', format($$select private.admin_goodfor_sample(%L, %L, 'maybe')$$, pg_temp.uid('sam'), pg_temp.g('6002'))), '22023', 'a verdict is right or wrong');
select is(pg_temp.try('service', format($$select private.admin_goodfor_sample(%L, gen_random_uuid(), 'right')$$, pg_temp.uid('sam'))), 'P0002', 'an unknown sample is not found');
select is(pg_temp.audits(), 6::bigint, 'refusals add no audit row');
select is(pg_temp.try('service', format($$select private.admin_goodfor_sample(%L, %L, 'wrong')$$, pg_temp.g('901'), pg_temp.g('6002'))), 'ok', 'ops marks one wrong');
select is(pg_temp.try('service', format($$select private.admin_goodfor_sample(%L, %L, 'right')$$, pg_temp.uid('fran'), pg_temp.g('6003'))), 'ok', 'the founder marks one right');
select is(private.admin_goodfor_sample(pg_temp.uid('sam')) -> 'precision',
  '[{"family": 1, "right": 1, "wrong": 1, "share_right": 0.500}, {"family": 3, "right": 1, "wrong": 0, "share_right": 1.000}]'::jsonb,
  'the sample list gives the share right per family');
select is(jsonb_array_length(private.admin_goodfor_sample(pg_temp.uid('sam')) -> 'samples'), 3, '...and the three samples');
select is(pg_temp.audits(), 8::bigint, 'eight staff actions, eight audit rows');
select is(pg_temp.try('service', $$insert into public.good_for_samples (week, kind, item_id, tag_key, family) values (current_date + 1, 'place', gen_random_uuid(), 'outdoor', 1)$$),
  case when extract(isodow from current_date + 1) = 1 then 'ok' else '23514' end, 'a sample''s week is a Monday');

-- 14. The warehouse ---------------------------------------------------------------------------------------------
select set_eq($$ select column_name::text from information_schema.columns where table_schema = 'wh_export' and table_name = 'good_for_levels' $$,
  array['id', 'kind', 'item_id', 'place_id', 'event_id', 'tag', 'level', 'confidence', 'voices', 'families', 'share_against', 'state', 'worked_out_at', 'created_at', '_changed_at'],
  'the warehouse view holds item, tag, level and counts');
select is((select count(*)::int from information_schema.columns where table_schema = 'wh_export' and table_name = 'good_for_levels'
            and column_name ~* '(voice|link|url|fact|fingerprint|fp|take|crew|user|person|source|reporter|decided)'
            and column_name <> 'voices'), 0, 'the warehouse view holds no voice, link, person or source');
select ok((select 'security_barrier=true' = any (c.reloptions) from pg_class c where c.oid = 'wh_export.good_for_levels'::regclass), 'the view is a security barrier');
select ok(has_table_privilege('tonightly_warehouse', 'wh_export.good_for_levels', 'SELECT'), 'the warehouse role reads it');
select ok(not has_table_privilege('anon', 'wh_export.good_for_levels', 'SELECT') and not has_table_privilege('authenticated', 'wh_export.good_for_levels', 'SELECT')
          and not has_table_privilege('service_role', 'wh_export.good_for_levels', 'SELECT'), 'nobody else does');
select ok(not has_table_privilege('tonightly_warehouse', 'public.good_for_evidence', 'SELECT') and not has_table_privilege('tonightly_warehouse', 'public.good_for_reports', 'SELECT')
          and not has_table_privilege('tonightly_warehouse', 'public.good_for_levels', 'SELECT'), 'the warehouse role reads no good-for table directly');
select cmp_ok((select count(*)::int from wh_export.good_for_levels), '>', 0, 'the view has rows');

-- 15. Review fixes (fix1): no person on the public read; domain and URL opt-outs reach the links ---------------
-- Two live places of their own (place 3 was removed above).
insert into public.places (id, name, category, location, listing_status, source_ids) values
  (pg_temp.g('31'), 'Test Fix Bar', 'drinks',
   extensions.st_setsrid(extensions.st_makepoint(36.84, -1.30), 4326)::extensions.geography, 'live', '{}'),
  (pg_temp.g('41'), 'Test Fix Terrace', 'food',
   extensions.st_setsrid(extensions.st_makepoint(36.85, -1.31), 4326)::extensions.geography, 'live', '{}');

-- A level a curator confirmed names no person to anon or authenticated: the columns are granted one by one.
select pg_temp.lv(pg_temp.g('31'), 'date_night', 'strong', 'shown');
update public.good_for_levels set decided_by = pg_temp.g('901'), decided_at = now(), held_voices = 4, held_until = now() + interval '7 days'
 where item_id = pg_temp.g('31') and tag_key = 'date_night';
select ok(not has_column_privilege('anon', 'public.good_for_levels', 'decided_by', 'SELECT')
      and not has_column_privilege('authenticated', 'public.good_for_levels', 'decided_by', 'SELECT'),
  'fix1: anon and authenticated have no privilege on decided_by');
select ok(not has_column_privilege('anon', 'public.good_for_levels', 'held_voices', 'SELECT')
      and not has_column_privilege('authenticated', 'public.good_for_levels', 'held_voices', 'SELECT'),
  'fix1: ...nor on held_voices');
select ok(not has_column_privilege('anon', 'public.good_for_levels', 'held_until', 'SELECT')
      and not has_column_privilege('authenticated', 'public.good_for_levels', 'held_until', 'SELECT'),
  'fix1: ...nor on held_until');
select ok(has_column_privilege('anon', 'public.good_for_levels', 'level', 'SELECT')
      and has_column_privilege('anon', 'public.good_for_levels', 'state', 'SELECT')
      and has_column_privilege('authenticated', 'public.good_for_levels', 'tag_key', 'SELECT')
      and has_column_privilege('authenticated', 'public.good_for_levels', 'confidence', 'SELECT'),
  'fix1: the public columns are still granted');
select is(pg_temp.rows('anon', format('select level, state, tag_key from public.good_for_levels where item_id = %L', pg_temp.g('31'))), 1::bigint,
  'fix1: signed out still reads the shown row (named columns)');
select is(pg_temp.rows('carol', format('select level, state, tag_key from public.good_for_levels where item_id = %L', pg_temp.g('31'))), 1::bigint,
  'fix1: signed in still reads the shown row (named columns)');
select is(pg_temp.rows('anon', 'select decided_by from public.good_for_levels'), -1::bigint, 'fix1: signed out cannot read decided_by');
select is(pg_temp.rows('carol', 'select decided_by from public.good_for_levels'), -1::bigint, 'fix1: signed in cannot read decided_by');
select is(pg_temp.rows('sam', 'select decided_by from public.good_for_levels'), -1::bigint, 'fix1: not even staff through the browser role');
select is(pg_temp.rows('anon', 'select held_voices from public.good_for_levels'), -1::bigint, 'fix1: signed out cannot read held_voices');
select is(pg_temp.rows('carol', 'select held_until from public.good_for_levels'), -1::bigint, 'fix1: signed in cannot read held_until');
select is(pg_temp.rows('anon', 'select * from public.good_for_levels'), -1::bigint, 'fix1: a select * is refused for signed out, so no column slips through');
select is(pg_temp.rows('anon', format('select 1 from public.good_for_levels where decided_by = %L', pg_temp.g('901'))), -1::bigint,
  'fix1: signed out cannot probe by decided_by either');
select is(pg_temp.try('service', format($$select decided_by from public.good_for_levels where item_id = %L$$, pg_temp.g('31'))), 'ok',
  'fix1: the service key still reads decided_by');
select is(pg_temp.try('service', format($$select private.admin_goodfor_list(%L)$$, pg_temp.uid('sam'))), 'ok', 'fix1: the admin list still runs');
select pg_temp.lv(pg_temp.g('41'), 'date_night', 'strong', 'waiting');
select pg_temp.lv(pg_temp.g('41'), 'outdoor', 'strong', 'waiting');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, (select id from public.good_for_levels where item_id = %L and tag_key = 'date_night'), 'confirm')$$,
  pg_temp.uid('sam'), pg_temp.g('41'))), 'ok', 'fix1: a curator confirm still runs with the column grants');
select is(pg_temp.try('service', format($$select private.admin_goodfor_decide(%L, (select id from public.good_for_levels where item_id = %L and tag_key = 'outdoor'), 'reject', 'Not what the evidence says here')$$,
  pg_temp.uid('sam'), pg_temp.g('41'))), 'ok', 'fix1: a curator reject (it writes held_voices and held_until) still runs');
select is(pg_temp.rows('anon', format($$select level from public.good_for_levels where item_id = %L and tag_key in ('date_night', 'outdoor')$$, pg_temp.g('41'))), 1::bigint,
  'fix1: the public policy shows the confirmed row and not the rejected one');
select isnt((select decided_by from public.good_for_levels where item_id = pg_temp.g('41') and tag_key = 'date_night'), null,
  'fix1: the decision still records the curator (for staff and the audit)');

-- Domain opt-out. Place 31: three links on guide.example (own tag cheap_eats), plus others on other tags.
select pg_temp.lv(pg_temp.g('31'), 'cheap_eats', 'strong', 'shown');
select pg_temp.lv(pg_temp.g('31'), 'quiet_talk', 'strong', 'shown');
select pg_temp.lv(pg_temp.g('31'), 'work_drinks', 'strong', 'shown');
insert into public.good_for_evidence (kind, item_id, tag_key, family, voice_fp, source_id, link, observed_at) values
  ('place', pg_temp.g('31'), 'cheap_eats', 8, pg_temp.fp('d1'), pg_temp.g('52'), 'https://guide.example/a', now() - interval '2 days'),
  ('place', pg_temp.g('31'), 'cheap_eats', 8, pg_temp.fp('d2'), pg_temp.g('52'), 'https://WWW.Guide.Example/B', now() - interval '2 days'),
  ('place', pg_temp.g('31'), 'cheap_eats', 8, pg_temp.fp('d3'), pg_temp.g('52'), 'https://news.guide.example/c', now() - interval '2 days'),
  ('place', pg_temp.g('31'), 'cheap_eats', 8, pg_temp.fp('d4'), pg_temp.g('56'), 'https://notguide.example/d', now() - interval '2 days'),
  ('place', pg_temp.g('31'), 'quiet_talk', 8, pg_temp.fp('d5'), pg_temp.g('56'), 'https://other.example/e', now() - interval '2 days'),
  ('place', pg_temp.g('31'), 'work_drinks', 8, pg_temp.fp('d6'), pg_temp.g('56'), 'https://notguide.example/f', now() - interval '2 days');
select is(pg_temp.n_ev($$item_id = pg_temp.g('31') and link ~* '^https://([a-z.]*\.)?guide\.example/'$$), 3::bigint, 'fix1: three links on guide.example and its subdomains before the opt-out');
select is(pg_temp.n_ev($$item_id = pg_temp.g('31') and link ~* 'notguide'$$), 2::bigint, 'fix1: and two on the look-alike notguide.example');
select is(pg_temp.vis('anon', 'cheap_eats', pg_temp.g('31')), 1::bigint, 'fix1: the cheap_eats chip is shown before the opt-out');
select isnt(private.admin_add_optout('  Guide.Example ', 'domain', null), null, 'fix1: the domain is opted out');
select is(pg_temp.n_ev($$link ~* '^https://([a-z.]*\.)?guide\.example/'$$), 0::bigint, 'fix1: every link on the domain and its subdomains is gone, in any case and with www.');
select is(pg_temp.n_ev($$item_id = pg_temp.g('31') and link ~* 'notguide'$$), 2::bigint, 'fix1: the look-alike domain is kept');
select is(pg_temp.n_ev($$link = 'https://other.example/e'$$), 1::bigint, 'fix1: an unrelated link is kept');
select is((select level from public.good_for_levels where item_id = pg_temp.g('31') and tag_key = 'cheap_eats'), 'hidden', 'fix1: the level the removed evidence touched is hidden');
select is(pg_temp.vis('anon', 'cheap_eats', pg_temp.g('31')), 0::bigint, 'fix1: the public no longer reads a chip for it');
select is(ranking.goodfor_evidence_public('place', pg_temp.g('31'), 'cheap_eats'), null, 'fix1: the public read returns nothing for the chip, so no link');
select is((select level from public.good_for_levels where item_id = pg_temp.g('31') and tag_key = 'quiet_talk'), 'strong', 'fix1: a level that rested on other links is not touched');
select is((select level from public.good_for_levels where item_id = pg_temp.g('31') and tag_key = 'work_drinks'), 'strong', 'fix1: the look-alike''s level is not touched');
select is(ranking.goodfor_evidence_public('place', pg_temp.g('31'), 'work_drinks')::text ~ 'notguide\.example', true, 'fix1: the look-alike link still shows');
select is(ranking.goodfor_evidence_public('place', pg_temp.g('31'), 'work_drinks')::text ~ '//guide\.example', false, 'fix1: ...and no link on guide.example does');

-- A later write on an opted-out domain is refused (55000), by insert and by update, through the door or direct.
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 8, jsonb_build_object('item_id', pg_temp.g('31'), 'source_id', pg_temp.g('52'),
  'voice_fp', pg_temp.fp('n1'), 'link', 'https://guide.example/new')))), '55000', 'fix1: the write door refuses a new link on the opted-out domain (55000)');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 8, jsonb_build_object('item_id', pg_temp.g('31'), 'source_id', pg_temp.g('52'),
  'voice_fp', pg_temp.fp('n2'), 'link', 'https://Sub.WWW.GUIDE.example/new')))), '55000', 'fix1: ...also a subdomain, in any letter case');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 8, jsonb_build_object('item_id', pg_temp.g('31'), 'source_id', pg_temp.g('52'),
  'voice_fp', pg_temp.fp('n3'), 'link', 'https://notguide.example/new')))), 'ok', 'fix1: a look-alike domain is accepted');
select is(pg_temp.try('service', format($$update public.good_for_evidence set link = 'https://guide.example/moved' where item_id = %L and tag_key = 'work_drinks'$$, pg_temp.g('31'))),
  '55000', 'fix1: an update to a link on the opted-out domain is refused (55000)');
select is(pg_temp.try('service', format($$insert into public.good_for_evidence (kind, item_id, tag_key, family, voice_fp, source_id, link, observed_at)
  values ('place', %L, 'big_groups', 8, %L, %L, 'https://guide.example/direct', now() - interval '1 day')$$, pg_temp.g('31'), pg_temp.fp('n4'), pg_temp.g('52'))),
  '55000', 'fix1: a direct insert is refused too (55000)');
select is(pg_temp.try('service', format($$update public.good_for_evidence set observed_at = now() - interval '3 days' where item_id = %L and tag_key = 'work_drinks'$$, pg_temp.g('31'))),
  'ok', 'fix1: an update that leaves the link alone still works');

-- URL opt-out: place 41 (cheap_eats): the page and the page with a query go, another page on the host stays.
select pg_temp.lv(pg_temp.g('41'), 'cheap_eats', 'strong', 'shown');
select pg_temp.lv(pg_temp.g('41'), 'quiet_talk', 'strong', 'shown');
insert into public.good_for_evidence (kind, item_id, tag_key, family, voice_fp, source_id, link, observed_at) values
  ('place', pg_temp.g('41'), 'cheap_eats', 8, pg_temp.fp('u1'), pg_temp.g('52'), 'https://press.example/best-of-nairobi', now() - interval '2 days'),
  ('place', pg_temp.g('41'), 'cheap_eats', 8, pg_temp.fp('u2'), pg_temp.g('52'), 'https://www.Press.example/Best-Of-Nairobi/?utm_source=x#top', now() - interval '2 days'),
  ('place', pg_temp.g('41'), 'quiet_talk', 8, pg_temp.fp('u3'), pg_temp.g('56'), 'https://press.example/other-page', now() - interval '2 days'),
  ('place', pg_temp.g('41'), 'quiet_talk', 8, pg_temp.fp('u4'), pg_temp.g('56'), 'https://press.example/best-of-nairobi-2', now() - interval '2 days');
select isnt(private.admin_add_optout('https://press.example/best-of-nairobi/', 'url', null), null, 'fix1: the URL is opted out');
select is(pg_temp.n_ev($$item_id = pg_temp.g('41') and link ~* 'press\.example/best-of-nairobi(/|\?|#|$)'$$), 0::bigint, 'fix1: the page, with or without www., query or a closing slash, is gone');
select is(pg_temp.n_ev($$item_id = pg_temp.g('41') and link ~* 'press\.example/(other-page|best-of-nairobi-2)$'$$), 2::bigint, 'fix1: other pages on the host are kept, a longer name too');
select is((select level from public.good_for_levels where item_id = pg_temp.g('41') and tag_key = 'cheap_eats'), 'hidden', 'fix1: the touched level is hidden');
select is((select level from public.good_for_levels where item_id = pg_temp.g('41') and tag_key = 'quiet_talk'), 'strong', 'fix1: the level on other pages stays');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 8, jsonb_build_object('item_id', pg_temp.g('41'), 'source_id', pg_temp.g('52'),
  'voice_fp', pg_temp.fp('n5'), 'link', 'https://PRESS.example/best-of-nairobi?utm_source=x')))), '55000', 'fix1: a new link to the opted-out URL is refused (55000)');
select is(pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 8, jsonb_build_object('item_id', pg_temp.g('41'), 'source_id', pg_temp.g('52'),
  'voice_fp', pg_temp.fp('n6'), 'link', 'https://press.example/third-page')))), 'ok', 'fix1: another page on that host is accepted');
select is(pg_temp.try('service', format($$update public.good_for_evidence set link = 'https://press.example/best-of-nairobi' where item_id = %L and tag_key = 'quiet_talk' and voice_fp = %L$$,
  pg_temp.g('41'), pg_temp.fp('u3'))), '55000', 'fix1: an update to the opted-out URL is refused (55000)');

-- 16. Review fixes (fix2): URL matching (scheme-less www., default port, query, tracking parameters, fragment) and host forms ----
insert into public.places (id, name, category, location, listing_status, source_ids) values
  (pg_temp.g('61'), 'Test Fix2 Grill', 'food', extensions.st_setsrid(extensions.st_makepoint(36.86, -1.32), 4326)::extensions.geography, 'live', '{}'),
  (pg_temp.g('62'), 'Test Fix2 Cafe', 'food', extensions.st_setsrid(extensions.st_makepoint(36.87, -1.33), 4326)::extensions.geography, 'live', '{}'),
  (pg_temp.g('63'), 'Test Fix2 Lounge', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.88, -1.34), 4326)::extensions.geography, 'live', '{}');
create or replace function pg_temp.addev(p_item text, p_tag text, p_voice text, p_link text) returns text language sql as $$
  select pg_temp.try('service', format($q$insert into public.good_for_evidence (kind, item_id, tag_key, family, voice_fp, source_id, link, observed_at)
    values ('place', %L, %L, 8, %L, %L, %L, now() - interval '2 days')$q$, pg_temp.g(p_item), p_tag, pg_temp.fp(p_voice), pg_temp.g('52'), p_link)) $$;
create or replace function pg_temp.wlink(p_item text, p_voice text, p_link text) returns text language sql as $$
  select pg_temp.write(jsonb_build_array(pg_temp.ev('big_groups', 8, jsonb_build_object('item_id', pg_temp.g(p_item), 'source_id', pg_temp.g('52'),
    'voice_fp', pg_temp.fp(p_voice), 'link', p_link)))) $$;
create or replace function pg_temp.glink(p_item text, p_tag text) returns bigint language sql as $$
  select count(*) from public.good_for_evidence where item_id = pg_temp.g(p_item) and tag_key = p_tag $$;

-- (1) A page typed with www. and no scheme, and a default port.
select pg_temp.lv(pg_temp.g('61'), 'cheap_eats', 'strong', 'shown');
select pg_temp.lv(pg_temp.g('61'), 'quiet_talk', 'strong', 'shown');
select is(pg_temp.addev('61', 'cheap_eats', 'w1', 'https://www.press2.example/best'), 'ok', 'setup: evidence w1 (cheap_eats, item 61) is written');
select is(pg_temp.addev('61', 'cheap_eats', 'w2', 'https://press2.example:443/best/'), 'ok', 'setup: evidence w2 (cheap_eats, item 61) is written');
select is(pg_temp.addev('61', 'cheap_eats', 'w3', 'http://press2.example:80/best?utm_source=x#top'), 'ok', 'setup: evidence w3 (cheap_eats, item 61) is written');
select is(pg_temp.addev('61', 'quiet_talk', 'w4', 'https://press2.example/best2'), 'ok', 'setup: evidence w4 (quiet_talk, item 61) is written');
select is(pg_temp.addev('61', 'quiet_talk', 'w5', 'https://press2.example:8443/best'), 'ok', 'setup: evidence w5 (quiet_talk, item 61) is written');
select isnt(private.admin_add_optout('www.press2.example/best', 'url', null), null, 'fix2: a URL typed with www. and no scheme is opted out');
select is(pg_temp.glink('61', 'cheap_eats'), 0::bigint, 'fix2: the https://www. link, the :443 link and the :80 link are all gone');
select is(pg_temp.glink('61', 'quiet_talk'), 2::bigint, 'fix2: another page and another port (8443) on the host stay');
select is((select level from public.good_for_levels where item_id = pg_temp.g('61') and tag_key = 'cheap_eats'), 'hidden', 'fix2: the touched level is hidden');
select is((select level from public.good_for_levels where item_id = pg_temp.g('61') and tag_key = 'quiet_talk'), 'strong', 'fix2: the other level stays');
select is(pg_temp.wlink('61', 'w6', 'https://www.press2.example/best'), '55000', 'fix2: a new https://www. link to that page is refused (55000)');
select is(pg_temp.wlink('61', 'w7', 'https://press2.example:443/best'), '55000', 'fix2: a new :443 link to that page is refused (55000)');
select is(pg_temp.wlink('61', 'w8', 'http://PRESS2.example:80/best/'), '55000', 'fix2: a new :80 link to that page is refused (55000)');
select is(pg_temp.wlink('61', 'w9', 'https://press2.example/best3'), 'ok', 'fix2: another page is accepted');
-- A pattern typed with a port matches the link without it.
select is(pg_temp.addev('61', 'work_drinks', 'w10', 'https://press3.example/page'), 'ok', 'setup: evidence w10 (work_drinks, item 61) is written');
select isnt(private.admin_add_optout('https://press3.example:443/page', 'url', null), null, 'fix2: a URL typed with :443 is opted out');
select is(pg_temp.glink('61', 'work_drinks'), 0::bigint, 'fix2: the link without the port is gone');

-- (2) The query is part of the page; tracking parameters and the fragment are not.
select pg_temp.lv(pg_temp.g('62'), 'cheap_eats', 'strong', 'shown');
select pg_temp.lv(pg_temp.g('62'), 'quiet_talk', 'strong', 'shown');
select pg_temp.lv(pg_temp.g('62'), 'outdoor', 'strong', 'shown');
select is(pg_temp.addev('62', 'cheap_eats', 'q1', 'https://blog.example/?p=1'), 'ok', 'setup: evidence q1 (cheap_eats, item 62) is written');
select is(pg_temp.addev('62', 'cheap_eats', 'q2', 'https://www.blog.example/?utm_source=a&p=1&gclid=z#frag'), 'ok', 'setup: evidence q2 (cheap_eats, item 62) is written');
select is(pg_temp.addev('62', 'quiet_talk', 'q3', 'https://blog.example/?p=2'), 'ok', 'setup: evidence q3 (quiet_talk, item 62) is written');
select is(pg_temp.addev('62', 'quiet_talk', 'q4', 'https://blog.example/article.php?id=5'), 'ok', 'setup: evidence q4 (quiet_talk, item 62) is written');
select is(pg_temp.addev('62', 'quiet_talk', 'q5', 'https://blog.example/article.php?id=6'), 'ok', 'setup: evidence q5 (quiet_talk, item 62) is written');
select is(pg_temp.addev('62', 'outdoor', 'q6', 'https://blog.example/list?a=1&b=2'), 'ok', 'setup: evidence q6 (outdoor, item 62) is written');
select is(pg_temp.addev('62', 'outdoor', 'q7', 'https://blog.example/list?b=2&a=1&fbclid=y'), 'ok', 'setup: evidence q7 (outdoor, item 62) is written');
select isnt(private.admin_add_optout('https://blog.example/?p=1', 'url', null), null, 'fix2: ?p=1 is opted out');
select is(pg_temp.glink('62', 'cheap_eats'), 0::bigint, 'fix2: ?p=1 goes, also with tracking parameters, www. and a fragment around it');
select is(pg_temp.glink('62', 'quiet_talk'), 3::bigint, 'fix2: ?p=2 and the article.php pages stay');
select is((select level from public.good_for_levels where item_id = pg_temp.g('62') and tag_key = 'quiet_talk'), 'strong', 'fix2: the chip on ?p=2 stays shown');
select is((select level from public.good_for_levels where item_id = pg_temp.g('62') and tag_key = 'cheap_eats'), 'hidden', 'fix2: the chip on ?p=1 is hidden');
select is(pg_temp.wlink('62', 'q8', 'https://blog.example/?p=3'), 'ok', 'fix2: a later ?p=3 is accepted');
select is(pg_temp.wlink('62', 'q9', 'https://blog.example/?p=1'), '55000', 'fix2: a later ?p=1 is refused (55000)');
select is(pg_temp.wlink('62', 'q10', 'https://blog.example/?fbclid=y&p=1&utm_campaign=c#z'), '55000', 'fix2: ?p=1 with tracking parameters and a fragment is refused (55000)');
select is(pg_temp.wlink('62', 'q11', 'https://blog.example/?p=1&other=2'), 'ok', 'fix2: ?p=1 with a real extra parameter is another page, accepted');
select isnt(private.admin_add_optout('https://blog.example/article.php?id=5', 'url', null), null, 'fix2: article.php?id=5 is opted out');
select is(pg_temp.glink('62', 'quiet_talk'), 2::bigint, 'fix2: id=5 goes, id=6 and ?p=2 stay');
select isnt(private.admin_add_optout('https://blog.example/list?a=1&b=2', 'url', null), null, 'fix2: a query with two parameters is opted out');
select is(pg_temp.glink('62', 'outdoor'), 0::bigint, 'fix2: the same parameters in another order, with a tracking parameter, go too');
-- A page with no query: tracking parameters and the fragment do not hide it.
select pg_temp.lv(pg_temp.g('63'), 'date_night', 'strong', 'shown');
select is(pg_temp.addev('63', 'date_night', 'r1', 'https://news2.example/story?utm_source=x'), 'ok', 'setup: evidence r1 (date_night, item 63) is written');
select is(pg_temp.addev('63', 'date_night', 'r2', 'https://news2.example/story?fbclid=y'), 'ok', 'setup: evidence r2 (date_night, item 63) is written');
select is(pg_temp.addev('63', 'date_night', 'r3', 'https://news2.example/story#z'), 'ok', 'setup: evidence r3 (date_night, item 63) is written');
select is(pg_temp.addev('63', 'date_night', 'r4', 'https://news2.example/story?utm_medium=m&gclid=g#z'), 'ok', 'setup: evidence r4 (date_night, item 63) is written');
select is(pg_temp.addev('63', 'date_night', 'r5', 'https://news2.example/story?id=7'), 'ok', 'setup: evidence r5 (date_night, item 63) is written');
select isnt(private.admin_add_optout('https://news2.example/story', 'url', null), null, 'fix2: a page with no query is opted out');
select is(pg_temp.glink('63', 'date_night'), 1::bigint, 'fix2: utm_*, fbclid, gclid and the fragment match; a real parameter (?id=7) is another page');
select is(pg_temp.wlink('63', 'r6', 'https://news2.example/story?utm_source=x&fbclid=y'), '55000', 'fix2: a new link with only tracking parameters is refused (55000)');

-- (3) Host forms a browser reads as another host are refused at the door.
select is(pg_temp.addev('63', 'outdoor', 'h1', 'https://guide.example./x'), '23514', 'fix2: a trailing-dot host is refused');
select is(pg_temp.addev('63', 'outdoor', 'h2', 'https://guide%2Eexample/x'), '23514', 'fix2: a percent-encoded host is refused');
select is(pg_temp.addev('63', 'outdoor', 'h3', E'https://guide.example\\x'), '23514', 'fix2: a backslash after the host is refused');
select is(pg_temp.wlink('63', 'h4', 'https://guide.example./x'), '23514', 'fix2: a trailing-dot host is refused by the write door');
select is(pg_temp.wlink('63', 'h5', 'https://guide%2Eexample/x'), '23514', 'fix2: a percent-encoded host is refused by the write door');
select is(pg_temp.wlink('63', 'h6', E'https://guide.example\\x'), '23514', 'fix2: a backslash host is refused by the write door');
select is(pg_temp.wlink('63', 'h7', 'https://guide.example/x'), '55000', 'fix2: the plain form is still caught by the domain opt-out (55000)');
select is(pg_temp.addev('63', 'outdoor', 'h8', 'https://lounge2.example:8080/x'), 'ok', 'fix2: a host with a port is accepted');
select is(pg_temp.addev('63', 'outdoor', 'h9', 'https://lounge2.example?a=b'), 'ok', 'fix2: a query straight after the host is accepted');
select is(pg_temp.addev('63', 'outdoor', 'h10', 'https://lounge2.example#f'), 'ok', 'fix2: a fragment straight after the host is accepted');
select is(pg_temp.addev('63', 'outdoor', 'h11', 'https://lounge2.example'), 'ok', 'fix2: a bare host is accepted');

select * from finish();
rollback;
