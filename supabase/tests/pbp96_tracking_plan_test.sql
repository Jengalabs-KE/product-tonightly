-- pbp96: the Explore, trending, good-for, mute, watch and experiment events, and the new alert, feed and plan words,
-- are in the tracking plan, and `private.track_events` takes them. Same style as g3_pilot_events_test.sql.
-- Migration: 20261207130000_pbp32_trending_feed_tracking.sql. Names and fixed words only: no free text goes in any of them.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.ev(name text, props jsonb, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('id', gen_random_uuid(), 'name', name, 'platform', 'ios',
                            'occurred_at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
                            'properties', props) || extra
$$;
create or replace function pg_temp.track(who uuid, events jsonb, sender text default 'server') returns jsonb
language plpgsql as $$
declare r jsonb;
begin
  perform pg_temp.service();
  r := private.track_events(who, events, sender);
  execute 'reset role';
  return r;
end $$;

-- 1. The plan holds the events and the new words ----------------------------------------------------------
select is((select array_agg(k order by k) from jsonb_object_keys(private.tracking_plan()) k
           where k in ('explore_viewed', 'why_opened', 'not_for_me', 'trending_tapped', 'good_for_tapped', 'handoff_made',
                       'alert_muted', 'alert_unmuted', 'watch_made', 'watch_ended', 'experiment_shown')),
          array['alert_muted', 'alert_unmuted', 'experiment_shown', 'explore_viewed', 'good_for_tapped', 'handoff_made',
                'not_for_me', 'trending_tapped', 'watch_ended', 'watch_made', 'why_opened'],
          'the eleven new events are in the tracking plan');
select is((select array_agg(k order by k) from jsonb_each(private.tracking_plan()) t(k, v)
           where k in ('explore_viewed', 'why_opened', 'not_for_me', 'trending_tapped', 'good_for_tapped')
             and v ->> 'from' <> 'client'), null, 'the five Explore taps are client events');
select is((select array_agg(k order by k) from jsonb_each(private.tracking_plan()) t(k, v)
           where k in ('handoff_made', 'alert_muted', 'alert_unmuted', 'watch_made', 'watch_ended', 'experiment_shown')
             and v ->> 'from' <> 'server'), null, 'the six that only the server knows are server events');
select ok((private.tracking_plan() #> '{plan_created,props,from}') @> '["crew", "blank", "place", "event", "tilly", "thursday"]'::jsonb
          and (private.tracking_plan() #> '{plan_created,props,from}') @> '["explore", "ask", "alert", "seen", "watch"]'::jsonb,
          'plan_created keeps its six old words and adds five');
select ok((private.tracking_plan() #> '{alert_sent,props,type}') @> '["new_event_favourite", "win_back"]'::jsonb
          and (private.tracking_plan() #> '{alert_sent,props,type}') @> '["deal_alert", "watch_match", "taste_match", "saved_trending", "take_counted"]'::jsonb,
          'alert_sent keeps the old alert types and adds the new ones');
select ok((private.tracking_plan() #> '{alert_sent,props,channel}') @> '["push", "whatsapp", "in_app"]'::jsonb,
          'alert_sent has the push, whatsapp and in_app channels');
select ok((private.tracking_plan() #> '{card_tapped,props,feed}') @> '["search", "explore"]'::jsonb
          and (private.tracking_plan() #> '{feed_viewed,props,feed}') @> '["search", "explore"]'::jsonb,
          'the feed words keep search and add explore');
select ok((private.tracking_plan() #> '{feed_viewed,props,feed}') @> '["trending", "explore"]'::jsonb
          and (private.tracking_plan() #> '{card_impression,props,feed}') @> '["trending", "explore"]'::jsonb
          and (private.tracking_plan() #> '{card_tapped,props,feed}') @> '["trending", "explore"]'::jsonb,
          'feed_viewed, card_impression and card_tapped hold both trending and explore');
select ok(private.tracking_plan() ? 'plan_shared' and (private.tracking_plan() #> '{plan_shared,props}') ?& array['via', 'minutes_from_create', 'mode', 'shape'],
          'plan_shared keeps mode and shape and adds via and minutes_from_create');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'private' and p.proname = 'tracking_plan'), 1, 'there is one tracking_plan function');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'private' and p.proname = 'tracked_screens'), 1, 'there is one tracked_screens function');
select ok(not has_function_privilege('anon', 'private.tracking_plan()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.tracking_plan()', 'EXECUTE'),
          'the app roles still cannot read the plan function');
select ok(not has_function_privilege('anon', 'private.tracked_screens()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.tracked_screens()', 'EXECUTE'),
          'the app roles still cannot read the screens function');

-- 2. A new client event is accepted, from a phone and from the server --------------------------------------
select is(pg_temp.track(null, jsonb_build_array(e), 'client') ->> 'accepted', '1', 'accepted from a phone: ' || label)
from (values
  ('explore_viewed all', pg_temp.ev('explore_viewed', '{"window": "tonight", "tab": "all", "personal": true}')),
  ('explore_viewed with a picked day', pg_temp.ev('explore_viewed', '{"window": "day"}')),
  ('explore_viewed trending tab', pg_temp.ev('explore_viewed', '{"window": "weekend", "tab": "trending", "personal": false}')),
  ('why_opened', pg_temp.ev('why_opened', '{"target": "activity", "sheet": "why_good_for"}')),
  ('not_for_me', pg_temp.ev('not_for_me', '{"target": "place"}')),
  ('trending_tapped', pg_temp.ev('trending_tapped', '{"window": "now", "position": 2, "target": "event"}')),
  ('good_for_tapped', pg_temp.ev('good_for_tapped', '{"tag": "date_night", "level": "strong"}')),
  ('card_tapped from explore', pg_temp.ev('card_tapped', '{"feed": "explore", "position": 1, "target": "place"}')),
  ('feed_viewed explore', pg_temp.ev('feed_viewed', '{"feed": "explore"}')),
  ('alert_opened with a new type', pg_temp.ev('alert_opened', '{"type": "deal_alert"}'))
) t(label, e);

-- 3. A new server event is accepted ---------------------------------------------------------------------------
select is(pg_temp.track(null, jsonb_build_array(e)) ->> 'accepted', '1', 'accepted from the server: ' || label)
from (values
  ('handoff_made', pg_temp.ev('handoff_made', '{"party_size": 4, "reasons": 2}')),
  ('alert_muted', pg_temp.ev('alert_muted', '{"type": "saved_trending", "how": "alert_action"}')),
  ('alert_muted all ideas, no type', pg_temp.ev('alert_muted', '{"how": "all_ideas"}')),
  ('alert_muted auto pause', pg_temp.ev('alert_muted', '{"type": "take_counted", "how": "auto_pause"}')),
  ('alert_unmuted', pg_temp.ev('alert_unmuted', '{"type": "watch_match", "how": "undo"}')),
  ('watch_made', pg_temp.ev('watch_made', '{"kind": "activity"}')),
  ('watch_ended', pg_temp.ev('watch_ended', '{"kind": "event", "why": "matched"}')),
  ('experiment_shown', pg_temp.ev('experiment_shown', '{"experiment": "x3", "arm": "b"}')),
  ('alert_sent in app with a new type', pg_temp.ev('alert_sent', '{"type": "taste_match", "channel": "in_app"}')),
  ('plan_created from a watch with its Ask run', pg_temp.ev('plan_created', jsonb_build_object('from', 'watch', 'run_id', gen_random_uuid()))),
  ('plan_shared with via and minutes', pg_temp.ev('plan_shared', '{"mode": "simple", "shape": "rsvp", "via": "crew", "minutes_from_create": 12}'))
) t(label, e);

-- ...and the old words still work.
select is(pg_temp.track(null, jsonb_build_array(e)) ->> 'accepted', '1', 'the old words are still accepted: ' || label)
from (values
  ('alert_sent push win_back', pg_temp.ev('alert_sent', '{"type": "win_back", "channel": "push"}')),
  ('plan_created from tilly', pg_temp.ev('plan_created', '{"from": "tilly", "kind": "plan"}')),
  ('plan_shared without the new props', pg_temp.ev('plan_shared', '{"mode": "open", "shape": "pick_both"}')),
  ('card_tapped from search', pg_temp.ev('card_tapped', '{"feed": "search", "target": "plan"}'))
) t(label, e);

-- 4. Refusals: a word outside its list, a missing or extra property, the wrong kind ----------------------------
select is(pg_temp.track(null, jsonb_build_array(e), 'client') -> 'reasons', jsonb_build_object(why, 1), 'refused: ' || label)
from (values
  ('explore_viewed with an unlisted window', pg_temp.ev('explore_viewed', '{"window": "yesterday"}'), 'bad_property'),
  ('explore_viewed with an unlisted tab', pg_temp.ev('explore_viewed', '{"window": "now", "tab": "friends"}'), 'bad_property'),
  ('explore_viewed with personal as a word', pg_temp.ev('explore_viewed', '{"window": "now", "personal": "yes"}'), 'bad_property'),
  ('explore_viewed with no window', pg_temp.ev('explore_viewed', '{"tab": "all"}'), 'missing_property'),
  ('explore_viewed with typed words', pg_temp.ev('explore_viewed', '{"window": "now", "query": "rooftop bars"}'), 'unknown_property'),
  ('trending_tapped with the Explore-only window today', pg_temp.ev('trending_tapped', '{"window": "today"}'), 'bad_property'),
  ('trending_tapped with a picked day', pg_temp.ev('trending_tapped', '{"window": "day"}'), 'bad_property'),
  ('trending_tapped with a negative position', pg_temp.ev('trending_tapped', '{"window": "now", "position": -1}'), 'bad_property'),
  ('why_opened with an unlisted sheet', pg_temp.ev('why_opened', '{"target": "place", "sheet": "why_not"}'), 'bad_property'),
  ('why_opened with no sheet', pg_temp.ev('why_opened', '{"target": "place"}'), 'missing_property'),
  ('not_for_me with a place name', pg_temp.ev('not_for_me', '{"target": "place", "name": "Nyama Choma Hut"}'), 'unknown_property'),
  ('not_for_me with an unlisted target', pg_temp.ev('not_for_me', '{"target": "plan"}'), 'bad_property'),
  ('good_for_tapped with an unlisted tag', pg_temp.ev('good_for_tapped', '{"tag": "romantic"}'), 'bad_property'),
  ('good_for_tapped with an unlisted level', pg_temp.ev('good_for_tapped', '{"tag": "outdoor", "level": "maybe"}'), 'bad_property'),
  ('card_tapped with an unlisted feed', pg_temp.ev('card_tapped', '{"feed": "trending_now"}'), 'bad_property'),
  ('alert_opened with an unlisted type', pg_temp.ev('alert_opened', '{"type": "spam_offer"}'), 'bad_property'),
  ('an event the plan does not know', pg_temp.ev('explore_scrolled', '{}'), 'unknown_event')
) t(label, e, why);

select is(pg_temp.track(null, jsonb_build_array(e)) -> 'reasons', jsonb_build_object(why, 1), 'refused: ' || label)
from (values
  ('alert_sent with an unlisted channel', pg_temp.ev('alert_sent', '{"type": "deal_alert", "channel": "sms"}'), 'bad_property'),
  ('alert_sent with an unlisted type', pg_temp.ev('alert_sent', '{"type": "daily_digest", "channel": "push"}'), 'bad_property'),
  ('alert_muted with an unlisted how', pg_temp.ev('alert_muted', '{"how": "unsubscribed"}'), 'bad_property'),
  ('alert_muted with no how', pg_temp.ev('alert_muted', '{"type": "deal_alert"}'), 'missing_property'),
  ('alert_unmuted with a mute word', pg_temp.ev('alert_unmuted', '{"how": "auto_pause"}'), 'bad_property'),
  ('watch_made with no kind', pg_temp.ev('watch_made', '{}'), 'missing_property'),
  ('watch_made with the words it was made from', pg_temp.ev('watch_made', '{"kind": "place", "words": "quiet rooftop"}'), 'unknown_property'),
  ('watch_ended with an unlisted why', pg_temp.ev('watch_ended', '{"kind": "place", "why": "forgotten"}'), 'bad_property'),
  ('watch_ended with no why', pg_temp.ev('watch_ended', '{"kind": "place"}'), 'missing_property'),
  ('experiment_shown with an unlisted experiment', pg_temp.ev('experiment_shown', '{"experiment": "x7", "arm": "a"}'), 'bad_property'),
  ('experiment_shown with an unlisted arm', pg_temp.ev('experiment_shown', '{"experiment": "x1", "arm": "d"}'), 'bad_property'),
  ('experiment_shown with no arm', pg_temp.ev('experiment_shown', '{"experiment": "x1"}'), 'missing_property'),
  ('handoff_made with no party size', pg_temp.ev('handoff_made', '{"reasons": 1}'), 'missing_property'),
  ('handoff_made with a party size as a word', pg_temp.ev('handoff_made', '{"party_size": "four"}'), 'bad_property'),
  ('plan_created from an unlisted source', pg_temp.ev('plan_created', '{"from": "whatsapp"}'), 'bad_property'),
  ('plan_created with an Ask run that is no ID', pg_temp.ev('plan_created', '{"run_id": "run-1"}'), 'bad_property'),
  ('plan_shared with an unlisted via', pg_temp.ev('plan_shared', '{"mode": "simple", "shape": "rsvp", "via": "sms"}'), 'bad_property'),
  ('plan_shared with minutes over the int limit', pg_temp.ev('plan_shared', '{"mode": "simple", "shape": "rsvp", "minutes_from_create": 1000001}'), 'bad_property')
) t(label, e, why);

-- 5. A phone cannot send what only the server knows ------------------------------------------------------------
select is(pg_temp.track(null, jsonb_build_array(pg_temp.ev(n, p)), 'client') -> 'reasons', '{"server_only": 1}'::jsonb,
          'a phone cannot send ' || n)
from (values
  ('handoff_made', '{"party_size": 4}'::jsonb),
  ('alert_muted', '{"how": "settings"}'::jsonb),
  ('alert_unmuted', '{"how": "settings"}'::jsonb),
  ('watch_made', '{"kind": "place"}'::jsonb),
  ('watch_ended', '{"kind": "place", "why": "removed"}'::jsonb),
  ('experiment_shown', '{"experiment": "x2", "arm": "a"}'::jsonb)
) t(n, p);

-- 6. The table refuses what the function refuses, for a direct insert too --------------------------------------
select throws_ok($$ insert into public.events_raw (name, occurred_at, properties) values ('explore_viewed', now(), '{"window": "yesterday"}') $$,
                 '23514', null, 'a direct insert of explore_viewed with a word off the list fails');
select lives_ok($$ insert into public.events_raw (name, occurred_at, properties) values ('explore_viewed', now(), '{"window": "tonight"}') $$,
                'a direct insert of explore_viewed with a listed word works');

select * from finish();
rollback;
