-- G3 plg3p1: the group loop's pilot events (marks B1 to B8) are in the tracking plan, and `private.track_events`
-- takes them. Same style as b32_warehouse_test.sql. Names only: nothing records these events yet (plg3p2).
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

-- 1. The plan holds the events ---------------------------------------------------------------------------
select is((select array_agg(k order by k) from jsonb_object_keys(private.tracking_plan()) k
           where k in ('plan_shared', 'first_friend_reply', 'guest_joined', 'plan_happened', 'plan_expired', 'message_sent',
                       'link_opened', 'taps_to_in', 'organiser_taps_total')),
          array['first_friend_reply', 'guest_joined', 'link_opened', 'message_sent', 'organiser_taps_total',
                'plan_expired', 'plan_happened', 'plan_shared', 'taps_to_in'],
          'the nine pilot events are in the tracking plan');
select is((select array_agg(k order by k) from jsonb_each(private.tracking_plan()) t(k, v)
           where k in ('plan_shared', 'first_friend_reply', 'guest_joined', 'plan_happened', 'plan_expired', 'message_sent')
             and v ->> 'from' <> 'server'), null, 'the six that the API knows are server events');
select is((select array_agg(k order by k) from jsonb_each(private.tracking_plan()) t(k, v)
           where k in ('link_opened', 'taps_to_in', 'organiser_taps_total') and v ->> 'from' <> 'client'), null,
          'the three the apps send are client events');
select ok(private.tracking_plan() ? 'web_guest_joined', 'web_guest_joined stays');
select ok((private.tracking_plan() #> '{plan_locked,props,how}') @> '["all_voted", "deadline", "organiser", "extension"]'::jsonb,
          'plan_locked keeps the four old words');
select ok((private.tracking_plan() #> '{plan_locked,props,how}') @> '["early_agree", "default_pick", "organiser_pick",
          "concierge_pick", "outside", "repick_swap", "repick_vote"]'::jsonb, '...and has the group loop''s lock reasons');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'private' and p.proname = 'tracking_plan'), 1, 'there is one tracking_plan function');
select ok(not has_function_privilege('anon', 'private.tracking_plan()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.tracking_plan()', 'EXECUTE'),
          'the app roles still cannot read the plan function');

-- 2. The server events are accepted ----------------------------------------------------------------------------
select is(pg_temp.track(null, jsonb_build_array(e)) ->> 'accepted', '1', 'accepted from the server: ' || label)
from (values
  ('plan_shared simple', pg_temp.ev('plan_shared', '{"mode": "simple", "shape": "pick_place", "create_to_share_ms": 42000, "create_to_share_taps": 6}')),
  ('plan_shared open', pg_temp.ev('plan_shared', '{"mode": "open", "shape": "rsvp"}')),
  ('first_friend_reply', pg_temp.ev('first_friend_reply', '{}')),
  ('guest_joined light', pg_temp.ev('guest_joined', '{"kind": "light"}')),
  ('guest_joined named', pg_temp.ev('guest_joined', '{"kind": "named"}')),
  ('plan_happened', pg_temp.ev('plan_happened', '{}')),
  ('plan_expired', pg_temp.ev('plan_expired', '{}')),
  ('message_sent capped', pg_temp.ev('message_sent', '{"capped": true}')),
  ('message_sent not capped', pg_temp.ev('message_sent', '{"capped": false}'))
) t(label, e);

-- ...and the clients' too, from a client or the server.
select is(pg_temp.track(null, jsonb_build_array(e), 'client') ->> 'accepted', '1', 'accepted from a phone: ' || label)
from (values
  ('link_opened', pg_temp.ev('link_opened', '{}')),
  ('taps_to_in', pg_temp.ev('taps_to_in', '{"taps": 1}')),
  ('organiser_taps_total', pg_temp.ev('organiser_taps_total', '{"taps": 6}'))
) t(label, e);

-- 3. Every lock reason is accepted, the old four and the new ones ----------------------------------------------
select is(pg_temp.track(null, jsonb_build_array(pg_temp.ev('plan_locked', jsonb_build_object('how', how)))) ->> 'accepted', '1',
          'plan_locked accepts how = ' || how)
from unnest(array['all_voted', 'deadline', 'organiser', 'extension',
                  'early_agree', 'default_pick', 'organiser_pick', 'concierge_pick', 'outside', 'repick_swap',
                  'repick_vote']) how;
select is(pg_temp.track(null, jsonb_build_array(pg_temp.ev('plan_locked', '{"how": "tilly_pick"}'))) -> 'reasons',
          '{"bad_property": 1}'::jsonb, 'a lock reason off the list is refused');

-- 4. Refusals, one per case -------------------------------------------------------------------------------
select is(pg_temp.track(null, jsonb_build_array(e)) -> 'reasons', jsonb_build_object(why, 1), 'refused: ' || label)
from (values
  ('plan_shared with a title', pg_temp.ev('plan_shared', '{"mode": "simple", "shape": "rsvp", "title": "Dinner at Amani''s"}'), 'unknown_property'),
  ('plan_shared with a plan_id property', pg_temp.ev('plan_shared', jsonb_build_object('mode', 'simple', 'shape', 'rsvp', 'plan_id', gen_random_uuid())), 'unknown_property'),
  ('plan_shared with no mode', pg_temp.ev('plan_shared', '{"shape": "rsvp"}'), 'missing_property'),
  ('plan_shared with no shape', pg_temp.ev('plan_shared', '{"mode": "simple"}'), 'missing_property'),
  ('plan_shared with a typed mode', pg_temp.ev('plan_shared', '{"mode": "Wanjiru''s plan", "shape": "rsvp"}'), 'bad_property'),
  ('plan_shared with an unknown shape', pg_temp.ev('plan_shared', '{"mode": "simple", "shape": "pick_everything"}'), 'bad_property'),
  ('plan_shared with a negative time', pg_temp.ev('plan_shared', '{"mode": "simple", "shape": "rsvp", "create_to_share_ms": -1}'), 'bad_property'),
  ('plan_shared with a time over the int limit', pg_temp.ev('plan_shared', '{"mode": "simple", "shape": "rsvp", "create_to_share_ms": 1000001}'), 'bad_property'),
  ('plan_shared with taps as a word', pg_temp.ev('plan_shared', '{"mode": "simple", "shape": "rsvp", "create_to_share_taps": "six"}'), 'bad_property'),
  ('first_friend_reply with a name', pg_temp.ev('first_friend_reply', '{"name": "Amani"}'), 'unknown_property'),
  ('guest_joined with no kind', pg_temp.ev('guest_joined', '{}'), 'missing_property'),
  ('guest_joined with a name as kind', pg_temp.ev('guest_joined', '{"kind": "Amani"}'), 'bad_property'),
  ('guest_joined with a phone', pg_temp.ev('guest_joined', '{"kind": "light", "phone": "+254712345678"}'), 'unknown_property'),
  ('plan_happened with a place name', pg_temp.ev('plan_happened', '{"place": "Nyama Choma Hut"}'), 'unknown_property'),
  ('plan_expired with a reason', pg_temp.ev('plan_expired', '{"reason": "nobody replied"}'), 'unknown_property'),
  ('message_sent with no capped', pg_temp.ev('message_sent', '{}'), 'missing_property'),
  ('message_sent with capped as a word', pg_temp.ev('message_sent', '{"capped": "yes"}'), 'bad_property'),
  ('message_sent with the text', pg_temp.ev('message_sent', '{"capped": true, "text": "Are you in tonight?"}'), 'unknown_property'),
  ('message_sent with a number', pg_temp.ev('message_sent', '{"capped": true, "to": "0712345678"}'), 'unknown_property'),
  ('link_opened with a source', pg_temp.ev('link_opened', '{"source": "whatsapp"}'), 'unknown_property'),
  ('taps_to_in with no taps', pg_temp.ev('taps_to_in', '{}'), 'missing_property'),
  ('taps_to_in with a phone number', pg_temp.ev('taps_to_in', '{"taps": 254712345678}'), 'bad_property'),
  ('taps_to_in with a name', pg_temp.ev('taps_to_in', '{"taps": 1, "name": "Amani"}'), 'unknown_property'),
  ('organiser_taps_total with no taps', pg_temp.ev('organiser_taps_total', '{}'), 'missing_property'),
  ('organiser_taps_total with steps', pg_temp.ev('organiser_taps_total', '{"taps": 6, "steps": 4}'), 'unknown_property')
) t(label, e, why);

-- 5. A phone cannot send what only the server knows ---------------------------------------------------------
select is(pg_temp.track(null, jsonb_build_array(pg_temp.ev(n, p)), 'client') -> 'reasons', '{"server_only": 1}'::jsonb,
          'a phone cannot send ' || n)
from (values
  ('plan_shared', '{"mode": "simple", "shape": "rsvp"}'::jsonb),
  ('first_friend_reply', '{}'::jsonb),
  ('guest_joined', '{"kind": "light"}'::jsonb),
  ('plan_happened', '{}'::jsonb),
  ('plan_expired', '{}'::jsonb),
  ('message_sent', '{"capped": true}'::jsonb)
) t(n, p);

-- 6. The plan rides on the event, not in a property ---------------------------------------------------------
select is(pg_temp.track(null, jsonb_build_array(pg_temp.ev('first_friend_reply', '{}', '{"plan_id": "not-a-plan"}'))) -> 'reasons',
          '{"bad_field": 1}'::jsonb, 'a plan ID that is not an ID is refused');
select is(pg_temp.track(null, jsonb_build_array(pg_temp.ev('first_friend_reply', '{}',
            '{"plan_id": "00000000-0000-4000-8000-0000000b32ff"}'))) ->> 'accepted', '1',
          'an ID that is no plan is dropped from the event, not the event');

-- 7. The table refuses what the function refuses, for a direct insert too -------------------------------------
select throws_ok($$ insert into public.events_raw (name, occurred_at, properties) values ('message_sent', now(), '{"text": "hello"}') $$,
                 '23514', null, 'a direct insert of message_sent with free text fails');
select lives_ok($$ insert into public.events_raw (name, occurred_at, properties) values ('message_sent', now(), '{"capped": true}') $$,
                'a direct insert of message_sent with the listed property works');

select * from finish();
rollback;
