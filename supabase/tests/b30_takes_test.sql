-- B30: Takes, trust and moderation. What the database keeps true whichever path writes (the API
-- or the admin console): rights on the new tables, the place stats, notices with one appeal, comment
-- vote counts and B30's retention.
begin;
select * from no_plan();
\ir _fixtures.psql

-- 1. Rights ---------------------------------------------------------------------------------------------
select is(pg_temp.rows('anon', format('select 1 from public.%I', t)), -1::bigint, format('signed-out visitors cannot read %s', t))
from unnest(array['take_signals', 'take_location_checks', 'take_comment_votes', 'tag_uses', 'moderation_notices']) t;
select is(pg_temp.try('carol', format('insert into public.%I default values', t)), '42501', format('users cannot write %s', t))
from unnest(array['take_signals', 'take_location_checks', 'take_comment_votes', 'tag_uses', 'moderation_notices']) t;
select ok(not has_function_privilege('authenticated', p, 'EXECUTE'), format('the app roles cannot call %s', p))
from unnest(array['private.b30_refresh_place_stats(uuid)', 'private.b30_nightly()', 'private.b30_author_of(text, uuid)',
                  'private.b30_notice_text(text, text, text, boolean)']) p;
select ok(has_function_privilege('service_role', 'private.b30_nightly()', 'EXECUTE'), 'the service key runs the nightly job');

insert into public.take_location_checks (user_id, place_id, passed) values (pg_temp.uid('bob'), pg_temp.id('P1'), true);
insert into public.take_signals (take_id, device_hash) values (pg_temp.id('take_live'), 'h1');
select is(pg_temp.rows('bob', 'select 1 from public.take_location_checks'), 1::bigint, 'people see their own location-check results');
select is(pg_temp.rows('carol', 'select 1 from public.take_location_checks'), 0::bigint, '...and nobody else''s');
select is(pg_temp.rows('carol', 'select 1 from public.take_signals'), 0::bigint, 'users never see device or network signals');
select is(pg_temp.rows('mo', 'select 1 from public.take_signals'), 1::bigint, 'moderators do');
select is((select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'take_location_checks'
            and column_name in ('lat', 'lng', 'location', 'accuracy_m')), 0, 'a location check stores no position');

-- 2. Place stats from Takes ---------------------------------------------------------------------------
select is((select take_count from public.place_stats where place_id = pg_temp.id('P1')), 1, 'one live Take counted (the hidden one is not)');
select is((select tonightly_rating from public.place_stats where place_id = pg_temp.id('P1')), null::numeric,
          'under 5 Takes there is no number: "New on Tonightly"');
insert into public.takes (place_id, author_id, overall, weight, verification_level, tags)
select pg_temp.id('P1'), pg_temp.uid(n), s, w, l, array['rooftop']
from (values ('bob', 1.0, 3.0, 'v2'), ('carol', 3.0, 1.0, 'v0'), ('dave', 2.0, 1.0, 'v0'), ('sam', 5.0, 2.0, 'v1')) v(n, s, w, l);
-- (4.5x1 + 1x3 + 3x1 + 2x1 + 5x2) / 8 = 2.81, published at one decimal
select is((select tonightly_rating from public.place_stats where place_id = pg_temp.id('P1')), 2.8::numeric, 'at 5 Takes: the weighted mean, one decimal');
select is((select take_counts from public.place_stats where place_id = pg_temp.id('P1')),
          '{"v0": 3, "v1": 1, "v2": 1, "v3": 0, "total": 5}'::jsonb, 'counts by verification level');
select is((select rating_spread from public.place_stats where place_id = pg_temp.id('P1')),
          '{"1": 1, "2": 1, "3": 1, "4": 1, "5": 1}'::jsonb, 'the spread behind the number');
select is((select count(*)::int from public.place_tags pt join public.tags t on t.id = pt.tag_id
            where pt.place_id = pg_temp.id('P1') and t.slug = 'rooftop' and pt.origin = 'takes'), 1, 'tags from Takes reach the place page');
update public.users set trust_score = 0.1 where id = pg_temp.uid('bob');
update public.takes set edited_at = now() where author_id = pg_temp.uid('bob');
select is((select tonightly_rating from public.place_stats where place_id = pg_temp.id('P1')), 3.9::numeric,
          'an author under the trust line no longer counts (still listed)');
update public.users set trust_score = 0.25 where id = pg_temp.uid('bob');
update public.takes set edited_at = now() where author_id = pg_temp.uid('bob');
-- (4.5 + 1x3x0.5 + 3 + 2 + 10) / (1 + 1.5 + 1 + 1 + 2) = 21 / 6.5 = 3.23
select is((select tonightly_rating from public.place_stats where place_id = pg_temp.id('P1')), 3.2::numeric,
          'a low-trust author counts for less');
update public.takes set status = 'hidden_pending' where author_id = pg_temp.uid('dave');
select is((select tonightly_rating from public.place_stats where place_id = pg_temp.id('P1')), null::numeric,
          'back under 5 live Takes: no number again');

-- 3. Notices from any decision (the admin console writes moderation_actions directly) ---------------------
insert into public.reports (reporter_id, target_table, target_id, reason, category)
values (pg_temp.uid('carol'), 'takes', pg_temp.id('take_live'), 'fake', 'fraud');
insert into public.moderation_actions (target_table, target_id, action, reason, staff_id)
values ('takes', pg_temp.id('take_live'), 'remove', 'test', pg_temp.uid('mo'));
update public.takes set status = 'removed' where id = pg_temp.id('take_live');
select is((select count(*)::int from public.moderation_notices where user_id = pg_temp.uid('alice') and action = 'remove' and category = 'fraud'),
          1, 'removing a Take tells its author, with the report''s category');
select matches((select message from public.moderation_notices where user_id = pg_temp.uid('alice')), 'fake or paid for.*appeal once',
               'in plain words, with the offer of one appeal');
select is((select count(*)::int from public.notifications where user_id = pg_temp.uid('alice') and type = 'moderation_notice'), 1,
          'and queues an in-app notification');
select ok((select bool_and(notice_sent) from public.moderation_actions where target_id = pg_temp.id('take_live')), 'the action is marked as told');
select is(pg_temp.rows('alice', 'select 1 from public.moderation_notices'), 1::bigint, 'the author reads their notice');
select is(pg_temp.rows('carol', 'select 1 from public.moderation_notices'), 0::bigint, 'nobody else does');
select is((select count(*)::int from information_schema.columns where table_schema = 'public' and table_name = 'moderation_notices'
            and column_name like '%decided_by%'), 0, 'a notice never names the staff member who judged');
select is((select count(*)::int from private.user_columns() where table_name = 'moderation_actions' and column_name = 'target_author'), 0,
          'decisions are not part of the person''s data export (staff IDs and internal reasons stay with staff)');
select ok(not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'takes'
                       and column_name in ('trust', 'trust_score')), 'a public Take holds no trust score');
update public.moderation_notices set appeal_state = 'requested', appealed_at = now() where user_id = pg_temp.uid('alice');
insert into public.moderation_actions (target_table, target_id, action, reason, staff_id)
values ('takes', pg_temp.id('take_live'), 'appeal_upheld', 'test', pg_temp.uid('fran'));
select is((select appeal_state from public.moderation_notices where user_id = pg_temp.uid('alice')), 'upheld', 'an appeal decision reaches the notice');
insert into public.moderation_actions (target_table, target_id, action, reason, staff_id)
values ('takes', pg_temp.id('take_live'), 'warn', 'test', pg_temp.uid('mo'));
insert into public.moderation_actions (target_table, target_id, action, reason, staff_id)
values ('takes', pg_temp.id('take_live'), 'restore', 'test', pg_temp.uid('mo'));
select is((select appeal_state from public.moderation_notices where action = 'warn' and user_id = pg_temp.uid('alice')), 'closed',
          'a restore ends the moderators'' decisions even when the item stays hidden');
-- As the console does it: the item goes back, then the action is recorded.
update public.takes set status = 'live' where id = pg_temp.id('take_live');
insert into public.moderation_actions (target_table, target_id, action, reason, staff_id)
values ('takes', pg_temp.id('take_live'), 'restore', 'test', pg_temp.uid('mo'));
select is((select appeal_state from public.moderation_notices where action = 'warn' and user_id = pg_temp.uid('alice')), 'closed',
          'putting an item back closes what is left open');
update public.takes set status = 'removed' where id = pg_temp.id('take_live');
select is((select count(*)::int from public.moderation_actions where target_id = pg_temp.id('take_live') and target_author = pg_temp.uid('alice')),
          (select count(*)::int from public.moderation_actions where target_id = pg_temp.id('take_live')),
          'every decision keeps whose post it was about');
select is((select count(*)::int from public.takes where id = pg_temp.id('take_live') and status = 'removed')
           + (select count(*)::int from public.place_stats where place_id = pg_temp.id('P1') and takes_removed_90d = 1), 2,
          'a Take removed for fraud is counted for "We removed X reviews for breaking our rules"');

-- 4. Reports ------------------------------------------------------------------------------------------
select is(pg_temp.try('service', format($$insert into public.reports (reporter_id, target_table, target_id, reason)
                                          values (%L, 'venue_replies', %L, 'personal_data')$$, pg_temp.uid('bob'), gen_random_uuid())), 'ok',
          'venue replies can be reported');
select is(pg_temp.try('service', format($$insert into public.reports (reporter_id, target_table, target_id, reason)
                                          values (%L, 'takes', %L, 'spam'), (%L, 'takes', %L, 'hate')$$,
                                        pg_temp.uid('dave'), pg_temp.id('take_pending'), pg_temp.uid('dave'), pg_temp.id('take_pending'))), '23505',
          'one open report per person and item');

-- 5. Comment votes keep the counts ------------------------------------------------------------------------
insert into public.take_comments (id, take_id, author_id, body) values ('00000000-0000-4000-8000-0000000c0e01', pg_temp.id('take_pending'), pg_temp.uid('bob'), 'Test comment');
insert into public.take_comment_votes (comment_id, user_id, value) values
  ('00000000-0000-4000-8000-0000000c0e01', pg_temp.uid('carol'), 1), ('00000000-0000-4000-8000-0000000c0e01', pg_temp.uid('dave'), -1),
  ('00000000-0000-4000-8000-0000000c0e01', pg_temp.uid('sam'), 1);
update public.take_comment_votes set value = -1 where user_id = pg_temp.uid('sam');
delete from public.take_comment_votes where user_id = pg_temp.uid('dave');
select is((select array[up_count, down_count] from public.take_comments where id = '00000000-0000-4000-8000-0000000c0e01'), array[1, 1],
          'up and down counts follow the votes');

-- 6. Retention ------------------------------------------------------------------------------------------
update public.take_location_checks set checked_at = now() - interval '8 days';
insert into public.take_location_checks (user_id, place_id, passed, checked_at) values (pg_temp.uid('bob'), pg_temp.id('P1'), true, now() - interval '6 days');
update public.take_signals set created_at = now() - interval '91 days';
select ok((private.b30_nightly() ->> 'take_location_checks')::int >= 1, 'the nightly job runs');
select is((select count(*)::int from public.take_location_checks), 1, 'location checks go after 7 days, not before');
select is((select count(*)::int from public.take_signals), 0, 'signals go after 90 days');

-- 7. Account deletion takes B30's rows with it --------------------------------------------------------------
insert into public.tag_uses (tag_id, user_id) select id, pg_temp.uid('carol') from public.tags limit 1;
insert into public.moderation_actions (target_table, target_id, action, reason, staff_id)
values ('users', pg_temp.uid('carol'), 'warn', 'test', pg_temp.uid('mo'));
select ok(private.delete_account(pg_temp.uid('carol'), false) is not null, 'the account is deleted');
select is((select count(*)::int from public.tag_uses where user_id = pg_temp.uid('carol'))
           + (select count(*)::int from public.take_comment_votes where user_id = pg_temp.uid('carol')), 0,
          'a deleted account leaves no tag uses or comment votes behind');
select is((select count(*)::int from public.moderation_actions where target_author = pg_temp.uid('carol')), 0,
          '...and the decisions about it no longer name it');

select * from finish();
rollback;
