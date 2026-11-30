-- Final review, fix 2: columns every Plan member can read must never hold per-member data.
-- The Huddle engine's full result carries each member's vote, budget fit and travel time
-- (PlaceScore.members) and who failed a hard limit (Constraint.memberIds). plan_results.score_parts,
-- plan_results.reasons and pitches.hard_limit_flags are readable by the whole Plan, so the database
-- refuses that shape and any member's ID in them.
begin;
select * from no_plan();
\ir _fixtures.psql

create or replace function pg_temp.result_sql(parts jsonb, reasons jsonb default '[]') returns text language sql as $f$
  select format($$insert into public.plan_results (plan_id, winning_pitch_id, score_parts, reasons, locked_how, engine_version, weights_version)
                  values (%L, %L, %L, %L, 'all_voted', 'test', 'test')$$, pg_temp.id('plan'), pg_temp.id('pitch'), parts, reasons)
$f$;

-- The engine's full result for a place, as it comes out of scorePlace().
select is(pg_temp.try('service', pg_temp.result_sql(jsonb_build_object(pg_temp.id('pitch')::text, jsonb_build_object(
            'parts', jsonb_build_object('meanU', 0.6, 'minU', 0.1, 'total', 0.55),
            'members', jsonb_build_array(jsonb_build_object('memberId', pg_temp.uid('bob'), 'vote', 'no', 'V', 0, 'B', 0.2, 'travelMinutes', 35)))))),
          '23514', 'the engine''s per-member scores (votes, budget fit, travel) cannot be stored where the Plan can read them');
select is(pg_temp.try('service', pg_temp.result_sql(jsonb_build_object('failures', jsonb_build_array(
            jsonb_build_object('kind', 'budget', 'status', 'fail', 'memberIds', jsonb_build_array('m1'), 'publicText', 'over someone''s budget'))))),
          '23514', 'nor who failed a hard limit');
select is(pg_temp.try('service', pg_temp.result_sql(jsonb_build_object('least_happy', pg_temp.uid('bob')))),
          '23514', 'a member''s ID is refused under any key');
select is(pg_temp.try('service', pg_temp.result_sql('{}', jsonb_build_array(jsonb_build_object('text', 'Closest for everyone', 'user_id', pg_temp.uid('dave'))))),
          '23514', 'the reasons shown follow the same rule');
select is(pg_temp.try('service', pg_temp.result_sql(jsonb_build_object(pg_temp.id('pitch')::text, jsonb_build_object(
            'meanU', 0.6, 'minU', 0.1, 'fairnessTravel', 0.7, 'quality', 0.8, 'bookability', 0.5,
            'penalties', jsonb_build_object('extraNos', 0, 'total', 0), 'total', 0.55,
            'votes', jsonb_build_object('love', 1, 'yes', 0, 'fine', 0, 'no', 1))),
            '[{"text": "Works for every budget"}]')),
          'ok', 'group-level score parts, vote totals and reasons are stored');
select is(pg_temp.rows('dave', 'select 1 from public.plan_results'), 1::bigint, '...and members can read them');
select is(pg_temp.try('service', format($$update public.plan_results set score_parts = '{"members": []}' where plan_id = %L$$, pg_temp.id('plan'))),
          '23514', 'an update cannot add per-member data later');

-- Hard-limit flags on a pitch: "no names, ever" (plan/02).
select is(pg_temp.try('service', format($$update public.pitches set hard_limit_flags =
            '[{"kind":"budget","memberIds":["x"],"publicText":"over someone''s budget"}]' where id = %L$$, pg_temp.id('pitch'))),
          '23514', 'a pitch''s hard-limit flags cannot say who the limit belongs to');
select is(pg_temp.try('service', format($$update public.pitches set hard_limit_flags = %L where id = %L$$,
            jsonb_build_object('diet', pg_temp.uid('bob')), pg_temp.id('pitch'))),
          '23514', '...by key or by ID');
select is(pg_temp.try('service', format($$update public.pitches set hard_limit_flags =
            '[{"kind":"budget","status":"fail","publicText":"over someone''s budget"}]' where id = %L$$, pg_temp.id('pitch'))),
          'ok', 'the public text of a flag is stored');
select is(pg_temp.rows('dave', $$select 1 from public.plan_pitches where hard_limit_flags::text like '%budget%'$$), 1::bigint,
          '...and members read it');

-- Plan settings that decide who sees what are real yes/no values, so they cannot be misread.
select is(pg_temp.try('service', format($$update public.plans set settings = settings || '{"anonymous_pitches":"true"}' where id = %L$$, pg_temp.id('plan'))),
          '23514', 'a Plan setting that is text instead of yes or no is refused');
select is(pg_temp.try('service', format($$update public.plans set settings = '[]' where id = %L$$, pg_temp.id('plan'))),
          '23514', 'settings must be an object');
select is(pg_temp.try('service', format($$update public.plans set settings = settings || '{"anonymous_pitches":true}' where id = %L$$, pg_temp.id('plan'))),
          'ok', 'a real yes is accepted');
select is(pg_temp.rows('dave', 'select 1 from public.plan_pitches where pitched_by is not null'), 0::bigint,
          '...and with anonymous pitches on, nobody sees who pitched');

select * from finish();
rollback;
