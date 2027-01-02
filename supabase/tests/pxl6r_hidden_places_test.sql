-- pxl6r: a web address is shown only when somebody vouches for it; a place the reader's rule hid is in no list, its page
-- stays, and each step can be taken back. Made-up places only; everything rolls back.
begin;
select * from no_plan();
\ir _fixtures.psql

insert into public.cities (slug, name, country, time_zone, currency, centre)
values ('pxl6r-town', 'Test Town', 'KE', 'Africa/Nairobi', 'KES', extensions.st_setsrid(extensions.st_makepoint(35.3, 0.5), 4326)::extensions.geography);
create or replace function pg_temp.p(n int) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-0000b16e' || lpad(n::text, 4, '0'))::uuid $$;
insert into public.places (id, name, category, subcategory, location, source_ids, listing_status, website, hours, city_id)
select pg_temp.p(n), name, 'events', 'event_venue',
       extensions.st_setsrid(extensions.st_makepoint(35.3 + n * 0.0005, 0.5), 4326)::extensions.geography,
       jsonb_build_object('overture', 'pxl6r-' || n), 'live', 'https://site' || n || '.example/',
       '{"0":["00:00-24:00"],"1":["00:00-24:00"],"2":["00:00-24:00"],"3":["00:00-24:00"],"4":["00:00-24:00"],"5":["00:00-24:00"],"6":["00:00-24:00"]}',
       (select id from public.cities where slug = 'pxl6r-town')
  from (values (1, 'Zanthorp Court'), (2, 'Zanthorp Hall'), (3, 'Zanthorp School'), (4, 'Zanthorp Flats'), (5, 'Zanthorp Gate')) v(n, name);
select ranking.refresh_dirty(100000);
create or replace function pg_temp.src(k text) returns uuid language sql as $$ select id from public.sources where key = k $$;
create or replace function pg_temp.shown(n int) returns text language sql as $$ select private.place_website_shown(pg_temp.p(n)) $$;
create or replace function pg_temp.check_url(n int, own boolean default true, url text default null) returns jsonb language sql as $$
  select private.admin_place_website_check(pg_temp.uid('sam'), pg_temp.p(n), coalesce(url, 'https://site' || n || '.example/'), own, 'I opened it') $$;

-- 1. Web addresses ------------------------------------------------------------------------------------
select is(pg_temp.shown(1), null, 'an address only a source gave is not shown');
select is((select website from public.places where id = pg_temp.p(1)), 'https://site1.example/', '...and stays where the loaders read it');
select is(pg_temp.check_url(1) ->> 'shown', 'true', 'staff open it and mark it');
select is(pg_temp.shown(1), 'https://site1.example/', 'then it is shown');
select is((select checked_by_kind || ' ' || how || ' ' || (checked_by = pg_temp.uid('sam'))::text from public.place_website_checks where place_id = pg_temp.p(1)),
  'person I opened it true', 'the mark says who, how and when');
select is((select count(*)::int from public.audit_log where action = 'admin.place.websiteCheck' and target_id = pg_temp.p(1)::text), 1, 'the step is in the log');
select throws_ok($$ select pg_temp.check_url(2, true, 'https://another.example/') $$, '55000', null, 'an address that changed since cannot be marked');
select throws_ok($$ select pg_temp.check_url(2, false) $$, '55000', null, 'a mark that is not there cannot be taken off');
select throws_ok($$ select private.admin_place_website_check(pg_temp.uid('carol'), pg_temp.p(2), 'https://site2.example/', true, 'I opened it') $$,
  '42501', null, 'only staff mark an address');
select throws_ok($$ select private.admin_place_website_check(pg_temp.uid('sam'), pg_temp.p(2), 'https://site2.example/', true, ' ') $$,
  '22023', null, 'a reason is needed');

-- A loader writes the same row again, or another source's losing value: the winner is put back, the mark stays.
set constraints all immediate; set constraints all deferred;
select is(pg_temp.shown(1), 'https://site1.example/', 'a reload with the same address keeps the mark');
-- A new address takes it away, also when the old one comes back.
update public.places set website = 'https://taken-over.example/' where id = pg_temp.p(1);
select is(pg_temp.shown(1), null, 'a new address from a source is not shown');
set constraints all immediate; set constraints all deferred;
select is((select count(*)::int from public.place_website_checks where place_id = pg_temp.p(1)), 0, '...and the mark is gone when the load is done');
select pg_temp.check_url(4);
select pg_temp.check_url(4, false);
select is(pg_temp.shown(4), null, 'staff can take a mark off');

-- The venue's own word and staff's own typing are shown as before.
insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence)
values (pg_temp.p(2), 'website', '"https://hall.example/"', pg_temp.src('venue'), 'venue', 1),
       (pg_temp.p(3), 'website', '"https://school.example/"', pg_temp.src('staff'), 'ours', 1);
select private.recompute_place_fields(pg_temp.p(n), '{}', false) from generate_series(2, 3) n;
select is(pg_temp.shown(2), 'https://hall.example/', 'an address the venue typed is shown');
select is(pg_temp.shown(3), 'https://school.example/', 'an address staff typed is shown');

-- No list carries an address.
select is((select count(*)::int from ranking.search(null, '{"city":"pxl6r-town","q":"zanthorp","limit":50}') s where s::text like '%.example%'), 0,
  'no search answer carries a web address');
select is((select count(*)::int from ranking.search(null, '{"city":"pxl6r-town","q":"site5.example","kinds":["place"],"limit":50}')), 0,
  'a place is not found by the words of its address');
select ok(public.places_pins(35.2, 0.4, 35.4, 0.6)::text not like '%.example%', 'nor do the map''s pins');

-- 2. Hidden by the rule -------------------------------------------------------------------------------
create or replace function pg_temp.hide(n int, run text default 'run-a', again boolean default false) returns text language sql as $$
  select private.place_rule_hide(pg_temp.p(n), 'home_name', 'court', run, again) $$;
create or replace function pg_temp.found(filters jsonb default '{}') returns setof uuid language sql as $$
  select s.id from ranking.search(null, jsonb_build_object('city', 'pxl6r-town', 'q', 'zanthorp', 'kinds', '["place"]'::jsonb, 'limit', 50, 'filters', filters)) s $$;
create or replace function pg_temp.pins(cats text[] default null) returns setof uuid language sql as $$
  select (e ->> 'id')::uuid from jsonb_array_elements(public.places_pins(35.2, 0.4, 35.4, 0.6, cats)) e $$;
create or replace function pg_temp.pool() returns setof uuid language sql as $$
  select (x.d).place_id from ranking.place_pool(ranking.context(null, '{"city":"pxl6r-town"}'), null) x $$;
create temp table was as select * from public.places where id in (pg_temp.p(1), pg_temp.p(4));

select ok(pg_temp.p(1) in (select * from pg_temp.found()) and pg_temp.p(1) in (select * from pg_temp.pins()) and pg_temp.p(1) in (select * from pg_temp.pool()),
  'before: in the search, on the map and in the pool the feeds and the swipe draw from');
select is(pg_temp.hide(1), 'hidden', 'the rule hides it');
select is(pg_temp.hide(1), 'already', 'a second time changes nothing');
select ranking.refresh_dirty(100000);
select ok(pg_temp.p(1) not in (select * from pg_temp.found()), 'not in the search');
select ok(pg_temp.p(1) not in (select * from pg_temp.found('{"categories":["other"]}')), '...nor when Everyday is asked for');
select ok(pg_temp.p(1) not in (select * from pg_temp.pins()) and pg_temp.p(1) not in (select * from pg_temp.pins(array['other'])), 'not on the map');
select is((select coalesce(sum(count), 0)::int from public.place_category_counts(35.2, 0.4, 35.4, 0.6)), 4, 'not in the counts beside the map');
select ok(pg_temp.p(1) not in (select * from pg_temp.pool()), 'not in the pool the feeds and the swipe draw from');
select is((select count(*)::int from unnest(array['for_you', 'friends', 'nearby', 'trending', 'collections', 'right_now', 'events_tonight', 'new_this_week', 'opening_soon', 'this_weekend', 'business_this_month', 'deals']) f,
             lateral ranking.feed(pg_temp.uid('alice'), f, '{"city":"pxl6r-town","limit":50}') x where x.id = pg_temp.p(1)), 0, 'in no feed');
select is((select count(*)::int from ranking.trending_live('place', (select id from public.cities where slug = 'pxl6r-town'), now()) t where t::text like '%' || pg_temp.p(1) || '%'), 0,
  'not in the trending list');
-- An ordinary everyday place is still found under Everyday.
select private.place_kind_record(pg_temp.p(5), 'everyday', 'mapped', 0.95, 'test');
select ranking.refresh_dirty(100000);
select ok(pg_temp.p(5) in (select * from pg_temp.found('{"categories":["other"]}')) and pg_temp.p(5) in (select * from pg_temp.pins(array['other'])),
  'an everyday place the rule did not hide is under Everyday as before');
select is(pg_temp.hide(5), 'not_shown', '...and the rule leaves a place alone that is not shown anyway');

select is((select listing_status || ' ' || name || ' ' || (subcategory) from public.places where id = pg_temp.p(1)), 'live Zanthorp Court event_venue',
  'the place, its name and its source''s kind stay; it still opens');
select ok(exists (select 1 from public.place_field_values where place_id = pg_temp.p(1) and field = 'category' and value = '"events"' and source_id = pg_temp.src('overture')),
  'the source''s own word stays');
select ok('it is hidden as no place to go out to; show it again on its page first' = any (private.editorial_problems(pg_temp.p(1), null)),
  'the editors cannot pick it');
select ok('it is hidden as no place to go out to; show it again on its page first' = any (private.admin_collection_problems('{}'::jsonb, pg_temp.p(1), null)),
  'nor can it go into a collection');

-- The sorting job leaves it alone, also when a source changes its word.
update public.places set subcategory = 'theatre_venue' where id = pg_temp.p(1);
select ok(not exists (select 1 from private.place_kind_pending(null, null, null, null, 100000) x where x.place_id = pg_temp.p(1)), 'it does not wait for the sorting job');
select is(private.place_kind_record(pg_temp.p(1), 'event_venue', 'mapped', 0.9, 'test'), 'kept', '...which cannot show it');

-- 3. Taking it back -----------------------------------------------------------------------------------
select is(pg_temp.hide(4), 'hidden', 'a second place in the same run');
select is(private.place_rule_undo('run-a'), 2, 'the run is undone: both');
select is(private.place_rule_undo('run-a'), 0, '...once');
select is((select category from public.places where id = pg_temp.p(4)), 'events', 'the place has its kind again');
select is((select count(*)::int from public.place_kinds where place_id = pg_temp.p(4)) + (select count(*)::int from public.place_field_values
             where place_id = pg_temp.p(4) and source_id = pg_temp.src('staff')), 0, 'nothing of ours is left on it');
select is(pg_temp.hide(4, 'run-b'), 'undone', 'what was undone stays shown');
select is(pg_temp.hide(4, 'run-b', true), 'hidden', '...until it is asked for again');
select is(private.place_rule_show(pg_temp.p(4), 'rule', 'run-c'), 'shown', 'a second source brings it back');
select is(private.place_rule_undo('run-b'), 1, 'undoing the older run');
select ok(not private.place_rule_hidden(pg_temp.p(4)), '...does not hide or change it again');
select is(private.place_rule_undo('run-c'), 1, 'undoing the run that brought it back');
select ok(not private.place_rule_hidden(pg_temp.p(4)), '...leaves it shown too: the run that had hidden it is undone as well');
select is(pg_temp.hide(4, 'run-b2', true), 'hidden', 'hidden once more, for what follows');

-- A person wins.
delete from public.place_field_values where place_id = pg_temp.p(2) and source_id = pg_temp.src('venue'); -- what the venue typed above
select is(pg_temp.hide(2, 'run-d'), 'hidden', 'hidden first');
select lives_ok($$ select private.admin_place_kind_set(pg_temp.uid('sam'), pg_temp.p(2), 'event_venue', 'it is a hall') $$, 'staff say what it is');
select ok(not private.place_rule_hidden(pg_temp.p(2)) and (select category from public.places where id = pg_temp.p(2)) = 'events', 'it is shown');
select is((select shown_why from public.place_rule_hides where place_id = pg_temp.p(2)), 'person', '...because a person said so');
select is(pg_temp.hide(2, 'run-e', true), 'person', 'the rule leaves it from then on');
select is(private.place_rule_undo('run-d'), 1, 'an undo after that');
select is((select kind || ' ' || method from public.place_kinds where place_id = pg_temp.p(2)), 'event_venue person', '...does not touch what the person said');
update public.places set claimed_by = pg_temp.uid('vince') where id = pg_temp.p(3);
select is(pg_temp.hide(3, 'run-e'), 'person', 'a place its venue claimed is left alone');

-- A merge does not take the kept place off the lists with the hidden one's 'other'.
select lives_ok($$ select private.admin_record_merge(pg_temp.uid('sam'), 'place', pg_temp.p(1), pg_temp.p(4), 'the same place twice') $$, 'a hidden place is merged into a shown one');
select is((select category from public.places where id = pg_temp.p(1)), 'events', 'the kept place keeps its kind');

-- 4. What counts as a person's word, and what does not ------------------------------------------------
-- Each act is done to a place of its own. Then the rule is asked to hide it (a), and a run that had shown it again is
-- undone (b): an act that counts stops both.
update public.sources set paused = false, opted_out = false where key = 'osm';
insert into public.areas (city_id, slug, name) select id, 'pxl6r-area', 'Test Area' from public.cities where slug = 'pxl6r-town';
create or replace function pg_temp.find(p_kind text, p_fields jsonb, p_decision text, p_edits jsonb default null) returns uuid language plpgsql as $$
declare c uuid; q uuid; answer jsonb;
begin
  insert into public.candidates (kind, fields, source_id, fetched_at, confidence)
  values (p_kind, p_fields, pg_temp.src('osm'), now() - interval '1 hour', 0.7) returning id into c;
  insert into public.verification_queue (candidate_id, reason_codes, due_by) values (c, '{mid_confidence}', now() + interval '1 day') returning id into q;
  perform private.admin_queue_decide(pg_temp.uid('sam'), q, p_decision, p_edits);
  select (detail #>> '{published,id}')::uuid into c from public.audit_log
   where action = 'admin.queue.decide' and target_id = q::text;
  return c;
end $$;
create or replace function pg_temp.place(n text) returns uuid language sql as $$
  insert into public.places (name, category, subcategory, location, source_ids, listing_status, city_id, area_id)
  values ('Quorvex ' || n || ' Court', 'events', 'event_venue', extensions.st_setsrid(extensions.st_makepoint(35.5, 0.7), 4326)::extensions.geography,
          jsonb_build_object('overture', 'pxl6r-act-' || n || gen_random_uuid()), 'live', (select id from public.cities where slug = 'pxl6r-town'),
          (select id from public.areas where slug = 'pxl6r-area')) returning id $$;
create or replace function pg_temp.gig(p uuid) returns uuid language sql as $$
  insert into public.events (title, category, starts_at, place_id, venue_text, listing_status) values ('Test Gig', 'events', now() + interval '2 days', p, 'Test Hall', 'live') returning id $$;
-- Does the act; answers the place it was about.
create or replace function pg_temp.act(what text) returns uuid language plpgsql as $$
declare
  p uuid := pg_temp.place(what);
  sam uuid := pg_temp.uid('sam');
  town uuid := (select id from public.cities where slug = 'pxl6r-town');
  spot jsonb := '{"category": "events", "subcategory": "event_venue", "lat": 0.7, "lng": 35.5}';
  gig jsonb := jsonb_build_object('title', 'Test Gig', 'category', 'events', 'starts_at', now() + interval '3 days', 'venue_text', 'Test Hall');
  other uuid;
begin
  case what
    when 'kind' then perform private.admin_place_kind_set(sam, p, 'event_venue', 'it is a hall');
    when 'category' then perform private.admin_place_edit(sam, p, '{"category": "nightlife"}', 'they dance there');
    when 'subcategory' then perform private.admin_place_edit(sam, p, '{"subcategory": "theatre_venue"}', 'it is a theatre');
    when 'field' then perform private.admin_place_edit(sam, p, '{"phone": "+254000100001"}', 'I called it');
    when 'pin' then perform private.admin_place_edit(sam, p, '{"lat": 0.71, "lng": 35.51}', 'the door is there');
    when 'claim' then insert into public.venue_claims (place_id, user_id, method, status, verified_at, terms_version)
      values (p, pg_temp.uid('vince'), 'code', 'verified', now(), 'V-TERMS-1');
    when 'claimed_by' then update public.places set claimed_by = pg_temp.uid('vince') where id = p;
    when 'venue_edit' then insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence)
      values (p, 'parking_note', '"behind the hall"', pg_temp.src('venue'), 'venue', 1);
    when 'approved' then p := pg_temp.find('place', spot || '{"name": "Quorvex Found Court"}', 'publish');
    when 'approved_edit' then p := pg_temp.find('place', spot || '{"name": "Quorvex Edited Court"}', 'edit_publish', '{"address": "Test Road"}');
    when 'approved_then_merged' then
      other := pg_temp.find('place', spot || '{"name": "Quorvex Twice Court"}', 'publish');
      perform private.admin_record_merge(sam, 'place', p, other, 'the same place twice');
    when 'put_back' then
      perform private.admin_listing_status(sam, 'places', p, 'hidden', 'looking into it');
      perform private.admin_listing_status(sam, 'places', p, 'live', 'it is fine');
    when 'restored' then insert into public.reports (reporter_id, target_table, target_id, reason, status, decision, decided_by, decided_at)
      values (pg_temp.uid('bob'), 'places', p, 'test', 'actioned', 'restore', sam, now());
    when 'collection' then insert into public.curated_collections (city_id, title, items, published, published_at, slug)
      values (town, 'Test', jsonb_build_array(jsonb_build_object('place_id', p)), true, now(), 'pxl6r-pub' || gen_random_uuid());
    when 'collection_draft' then insert into public.curated_collections (city_id, title, items, published, slug)
      values (town, 'Test', jsonb_build_array(jsonb_build_object('place_id', p)), false, 'pxl6r-draft' || gen_random_uuid());
    when 'editors_pick', 'editors_draft' then insert into public.editorial_picks (area_id, month, place_id, reason, position, published, published_at)
      values ((select id from public.areas where slug = 'pxl6r-area'), '2026-12-01', p, 'A good hall for a show.',
              case what when 'editors_pick' then 1 else 2 end, what = 'editors_pick', case what when 'editors_pick' then now() end);
    when 'trending_staff', 'trending_auto' then insert into ranking.trending_entries (kind, item_id, city_id, rank, score, why, reason_text, reasons, hour, status, decided_how, published_at)
      values ('place', p, town, 1, 1, 'rising', 'Test', '[]', now(), 'published', case what when 'trending_staff' then 'staff' else 'auto' end, now());
    when 'hand_check', 'hand_check_wrong' then
      insert into public.hand_check_runs (city_id, target, drawn_by) values (town, 1, sam) returning id into other;
      insert into public.hand_check_items (run_id, place_id, area_key, area_name, area_order, position, is_open, right_spot, right_category, hours_right, checked_by, checked_at)
      values (other, p, 'a', 'A', 1, 1, true, true, what = 'hand_check', true, sam, now());
    when 'event_moved_there' then perform private.admin_event_edit(sam, pg_temp.gig(null), jsonb_build_object('place_id', p), 'it is there');
    when 'event_sent_there' then perform pg_temp.find('event', gig, 'edit_publish', jsonb_build_object('place_id', p));
    -- These do not count.
    when 'nothing' then null;
    when 'web_address' then
      update public.places set website = 'https://act.example/' where id = p;
      perform private.admin_place_website_check(sam, p, 'https://act.example/', true, 'I opened it');
    when 'event_matched' then perform pg_temp.find('event', gig || jsonb_build_object('place_id', p), 'publish');
    when 'event_other_edit' then perform private.admin_event_edit(sam, pg_temp.gig(p), '{"title": "Test Gig 2"}', 'a typo');
    when 'claim_waits' then insert into public.venue_claims (place_id, user_id, method, status, terms_version)
      values (p, pg_temp.uid('vince'), 'code', 'pending', 'V-TERMS-1');
    when 'report_dismissed' then insert into public.reports (reporter_id, target_table, target_id, reason, status, decision, decided_by, decided_at)
      values (pg_temp.uid('bob'), 'places', p, 'test', 'dismissed', 'dismiss', sam, now());
    when 'save' then insert into public.saves (user_id, place_id) values (pg_temp.uid('bob'), p);
  end case;
  return p;
end $$;
create temp table acts as select * from (values
  ('kind', true), ('category', true), ('subcategory', true), ('field', true), ('pin', true), ('claim', true), ('claimed_by', true), ('venue_edit', true),
  ('approved', true), ('approved_edit', true), ('approved_then_merged', true), ('put_back', true), ('restored', true), ('collection', true),
  ('collection_draft', true), ('editors_pick', true), ('editors_draft', true), ('trending_staff', true), ('hand_check', true),
  ('event_moved_there', true), ('event_sent_there', true),
  ('nothing', false), ('web_address', false), ('event_matched', false), ('event_other_edit', false), ('claim_waits', false),
  ('report_dismissed', false), ('save', false), ('trending_auto', false), ('hand_check_wrong', false)) v(what, counts);
create temp table done as select what, counts, pg_temp.act(what) as place from acts;
select is(private.place_rule_hide(place, 'home_name', 'court', 'acts-a'), case when counts then 'person' else 'hidden' end,
          format('%s: %s', what, case when counts then 'a person''s word, the rule leaves it' else 'no word on the place' end)) from done;
-- (b) as if run acts-b had shown it again, hidden by acts-a before.
insert into public.place_rule_hides (place_id, rule, word, state, shown_why, run_id)
select place, 'home_name', 'court', 'shown', 'rule', 'acts-a' from done
on conflict (place_id) do nothing;
select private.place_rule_show(place, 'rule', 'acts-b') from done where not counts;
insert into public.place_rule_changes (run_id, place_id, change, rule, word, hid_by)
select 'acts-b', place, 'shown', 'home_name', 'court', 'acts-a' from done where counts;
select is(private.place_rule_undo('acts-b'), (select count(*)::int from done), 'a run that had shown them all is undone');
select is(private.place_rule_hidden(place), not counts, format('undo after %s: %s', what, case when counts then 'it stays shown' else 'hidden as before the run' end)) from done;

-- An act on a place that is hidden now, by somebody who sees that it is, does not show it: only saying what it is does.
create temp table late as select pg_temp.place('Late') as p;
select private.place_rule_hide(p, 'home_name', 'court', 'late') from late;
select private.admin_place_edit(pg_temp.uid('sam'), p, '{"phone": "+254000100002"}', 'I called it') from late;
select ok(private.place_rule_hidden(p) and not private.place_rule_person(p), 'a phone number corrected on a hidden place leaves it hidden') from late;
-- Staff say that it is an everyday place: it is one like the others then, on the Everyday list and off the rule's.
select is(private.admin_place_kind_set(pg_temp.uid('sam'), p, 'everyday', 'a block of flats') is null, false, 'staff call a hidden place an everyday one') from late;
select ranking.refresh_dirty(100000);
select is((select state || ' ' || shown_why from public.place_rule_hides where place_id = p), 'shown person', 'the rule''s row is closed') from late;
select is((select count(*)::int from ranking.search(null, jsonb_build_object('city', 'pxl6r-town', 'q', 'quorvex late', 'kinds', '["place"]'::jsonb, 'limit', 50, 'filters', '{"categories":["other"]}'::jsonb)) s
            where s.id = p), 1, '...and it is on the Everyday list') from late;
select is(private.place_rule_hide(p, 'home_name', 'court', 'late-2', true), 'person', '...where the rule leaves it') from late;

-- The same word goes along when the record is merged into another one, and goes again when they are split.
create temp table joined as
  select what, place, pg_temp.place('Joined ' || what) as kept from (
    select what, pg_temp.act(what) as place from unnest(array['kind', 'claim', 'claimed_by', 'collection', 'collection_draft',
      'trending_staff', 'hand_check', 'event_moved_there', 'event_sent_there', 'nothing', 'claim_waits', 'trending_auto', 'hand_check_wrong']) what) a;
-- One pick a month for a position: these stand in another month.
insert into joined select 'editors_pick', pg_temp.place('Pick'), pg_temp.place('Joined Pick');
insert into public.editorial_picks (area_id, month, place_id, reason, position, published, published_at)
select (select id from public.areas where slug = 'pxl6r-area'), '2026-11-01', place, 'A good hall for a show.', 1, true, now() from joined where what = 'editors_pick';
-- Checked by hand as right, and later, on the other record, as wrong: the last one counts.
insert into joined select 'checked_twice', pg_temp.act('hand_check'), pg_temp.act('hand_check_wrong');
update public.hand_check_items i set checked_at = now() - interval '1 day' from joined j where j.what = 'checked_twice' and i.place_id = j.place;
create temp table joins as select what, private.admin_record_merge(pg_temp.uid('sam'), 'place', kept, place, 'the same place twice') ->> 'merge_id' as id from joined;
select is(private.place_rule_person(kept), what not in ('nothing', 'claim_waits', 'trending_auto', 'hand_check_wrong', 'checked_twice'),
          format('%s, said of a record that was merged into this one', what)) from joined;
select private.admin_merge_undo(pg_temp.uid('sam'), id::uuid, 'two places after all') from joins;
select is((select count(*)::int from joined where private.place_rule_person(kept)), 0, 'after the split it is no word on the other one');

-- 5. A place that cannot be hidden, and the state before a run ----------------------------------------
create temp table odd as select pg_temp.place('Odd') as p;
insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence, is_current)
select p, 'category', '"events"', pg_temp.src('staff'), 'ours', 0.9, false from odd;
select private.recompute_place_fields(p, '{}', false) from odd;
select lives_ok($$ select private.place_rule_hide(p, 'home_name', 'court', 'odd') from odd $$, 'a value of ours that nobody owns stops no run');
select is((select change || ' ' || why from public.place_rule_changes where run_id = 'odd'), 'needs_person left_over', 'the place is on the run''s list for a person');
select is((select category from public.places, odd where id = p), 'events', '...and stays as it is');
select is(private.place_rule_undo('odd'), 0, '...so there is nothing to undo');

create temp table turns as select pg_temp.place('Turns') as p;
select private.place_rule_hide(p, 'home_name', 'court', 'turn-1') from turns;
select private.place_rule_show(p, 'rule', 'turn-2') from turns;
select private.place_rule_hide(p, 'home_name', 'court', 'turn-3') from turns;
select private.place_rule_undo('turn-3');
select ok(not private.place_rule_hidden(p), 'undoing the third run gives back what the second left: shown') from turns;
select private.place_rule_undo('turn-2');
select ok(private.place_rule_hidden(p), 'undoing the second gives back what the first left: hidden') from turns;
select private.place_rule_undo('turn-1');
select ok(not private.place_rule_hidden(p), 'undoing the first gives back the start: shown') from turns;
select is((select count(*)::int from public.place_kinds k, turns where k.place_id = p), 0, '...with nothing of ours on it');

-- Three runs (hidden, shown, hidden) undone in any order: when all are undone the place is as it was before all, shown.
create or replace function pg_temp.undone_in(o int[]) returns text language plpgsql as $$
declare p uuid := pg_temp.place('Order'); r text := 'order-' || array_to_string(o, '') || '-'; i int;
begin
  perform private.place_rule_hide(p, 'home_name', 'court', r || 1);
  perform private.place_rule_show(p, 'rule', r || 2);
  perform private.place_rule_hide(p, 'home_name', 'court', r || 3);
  foreach i in array o loop perform private.place_rule_undo(r || i); end loop;
  return (select category || ' ' || private.place_rule_hidden(id) from public.places where id = p);
end $$;
select is(pg_temp.undone_in(o), 'events false', 'three runs undone in the order ' || array_to_string(o, ', '))
  from (values (array[1,2,3]), (array[1,3,2]), (array[2,1,3]), (array[2,3,1]), (array[3,1,2]), (array[3,2,1])) v(o);

-- 6. An event's ticket link on its place's web site ---------------------------------------------------
create temp table hall as select pg_temp.place('Hall') as p;
update public.places set website = 'https://www.hall.example/home' from hall where id = p;
create or replace function pg_temp.may(url text, site text default 'https://www.hall.example/home') returns boolean language plpgsql as $$
declare g uuid;
begin
  update public.places set website = site from hall where id = p;
  insert into public.events (title, category, starts_at, place_id, listing_status, ticket_url)
  select 'Test Gig', 'events', now() + interval '2 days', p, 'live', url from hall returning id into g;
  return private.event_ticket_shown(g) is not null;
end $$;
select ok(not pg_temp.may(u), 'not shown while nobody checked the place''s address: ' || u)
  from unnest(array['https://www.hall.example/home', 'https://hall.example/tickets/1', 'https://HALL.example', 'http://tickets.hall.example/x', 'https://hall.example:8443/x']) u;
select ok(pg_temp.may(u), 'the link of a seller of its own is shown: ' || u)
  from unnest(array['https://seller.example/hall', 'https://nothall.example/', 'https://seller.example/?to=https://hall.example/']) u;
select ok(pg_temp.may('https://www.mookh.com/event/1', 'https://www.mookh.com/hall'), 'on a site many share, another page there is the seller''s');
select ok(not pg_temp.may('https://mookh.com/hall/event/1', 'https://www.mookh.com/hall'), '...and what is under the place''s own page is the place''s');
select ok(pg_temp.may('https://hall.example/tickets', null), 'a place with no address holds nothing back');
-- One address in every way the sources write it, on both sides.
create temp table forms as select * from unnest(array['https://hall.example', 'http://www.hall.example', 'hall.example', 'www.hall.example/', 'HALL.Example/',
  '  https://Hall.example/  ', 'hall.example:8443', 'https://hall.example:443/', 'm.hall.example', '//hall.example', E'hall.example\n']) f;
select is((select string_agg(format('%s | %s', u.f, p.f), '; ') from forms u, forms p
            where not private.web_same_site(u.f, p.f) or not private.web_same_site(u.f || '/t/1', p.f) and u.f !~ '[/\s]$'), null, 'every form is the same site as every other one');
select is((select string_agg(f, '; ') from forms where pg_temp.may('https://hall.example/t/' || md5(f), f)), null, 'the place''s address in each form holds the link back');
select is((select string_agg(f, '; ') from forms, public.events e, hall where e.place_id = hall.p and e.ticket_url = 'https://hall.example/tickets/1' and private.event_link_may_show(e.id, f)),
  null, 'the link in each form is held back');
select is((select string_agg(f, '; ') from forms where not pg_temp.may('https://seller.example/e/' || md5(f), f)), null, '...and a seller''s own link stays with each');
select ok(not pg_temp.may('https://m.facebook.com/hall/events/1', 'facebook.com/Hall/'), 'the phone host of a site many share is that site');
select ok(pg_temp.may('https://m.facebook.com/seller', 'www.facebook.com/hall'), '...where another page is still another''s');
select ok(pg_temp.may(u, s), format('not one site: %s and %s', u, s)) from (values ('https://m.co/x', 'https://other.co'), ('https://hall.example/x1', 'example'),
  ('https://hall.example/x2', 'ask at the door'), ('https://hall.example/x3', ' ')) v(u, s);
update public.places set website = 'https://www.hall.example/home' from hall where id = p;

create temp table gig as select private.event_ticket_shown(id) is not null as shown, id from public.events, hall where place_id = p and ticket_url = 'https://hall.example/tickets/1';
select ok(not shown, 'before: not shown') from gig;
select private.admin_event_edit(pg_temp.uid('sam'), id, '{"ticket_url": "https://hall.example/staff"}', 'I opened it') from gig;
select is(private.event_ticket_shown(id), 'https://hall.example/staff', 'a link staff typed is shown') from gig;
update public.events set ticket_url = 'https://hall.example/again' from gig where events.id = gig.id;
select is(private.event_ticket_shown(id), null, '...only that one') from gig;
insert into public.event_sources (event_id, source_id, url, evidence) select id, pg_temp.src('partner'), 'https://feed.example/x', '{"ticket_url": "x"}' from gig;
select is(private.event_ticket_shown(id), 'https://hall.example/again', 'a link the partner who sells the tickets sent is shown') from gig;
delete from public.event_sources using gig where event_id = gig.id;
select is(private.event_ticket_shown(id), null, 'without it: not') from gig;
select private.admin_place_website_check(pg_temp.uid('sam'), p, 'https://www.hall.example/home', true, 'I opened it') from hall;
select is(private.event_ticket_shown(id), 'https://hall.example/again', 'once somebody checked the place''s address, its site''s links are shown') from gig;
select is(private.event_link_may_show(gen_random_uuid(), 'https://hall.example/x'), false, 'an event we do not have vouches for nothing');
select is(pg_temp.rows('anon', format('select 1 where private.event_ticket_shown(%L) is not null', (select id from gig))), 1::bigint, 'signed out people may ask it');

-- 7. Rights -------------------------------------------------------------------------------------------
select is(pg_temp.rows('anon', 'select 1 from public.place_website_checks'), -1::bigint, 'signed out: the marks are refused');
select is(pg_temp.rows('anon', 'select 1 from public.place_rule_hides'), -1::bigint, 'signed out: the hidden list is refused');
select is(pg_temp.rows('carol', 'select 1 from public.place_rule_hides union all select 1 from public.place_rule_changes'), 0::bigint, 'signed in: nothing of it');
select ok(pg_temp.rows('sam', 'select 1 from public.place_rule_hides') > 0, 'staff read it');
select ok(not has_function_privilege('authenticated', 'private.place_rule_hide(uuid, text, text, text, boolean)', 'execute')
      and not has_function_privilege('authenticated', 'private.place_rule_undo(text, integer)', 'execute')
      and not has_function_privilege('anon', 'private.admin_place_website_check(uuid, uuid, text, boolean, text)', 'execute'),
  'the steps are for the service key only');

select * from finish();
rollback;
