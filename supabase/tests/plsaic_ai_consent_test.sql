-- Store readiness (plsaic): the AI consent (C-AI, docs/legal/07) is one more consent type, kept as proof.
-- A yes and a withdrawal are separate rows that cannot be changed or deleted; an unknown type is refused;
-- a person reads only their own answer. Made-up people only.
begin;
select * from no_plan();
\ir _fixtures.psql

select lives_ok($$ insert into public.consents (user_id, type, granted, wording_version, surface)
  values (pg_temp.uid('bob'), 'ai_chat', true, 'c-ai-1', 'ios.ask') $$, 'a yes to the AI consent is recorded');
select lives_ok($$ insert into public.consents (user_id, type, granted, wording_version, surface)
  values (pg_temp.uid('bob'), 'ai_chat', false, 'c-ai-1', 'ios.settings') $$, 'a withdrawal is recorded');
select is((select count(*)::int from public.consents where user_id = pg_temp.uid('bob') and type = 'ai_chat'), 2,
          'the yes and the withdrawal are two rows, not one row changed');
select throws_ok($$ insert into public.consents (user_id, type, granted, wording_version, surface)
  values (pg_temp.uid('bob'), 'ai_training', true, 'c-ai-1', 'ios.ask') $$, '23514', null, 'a consent type that is not on the list is refused');
select throws_ok($$ update public.consents set granted = true where type = 'ai_chat' $$, '42501', null, 'an AI consent row cannot be changed');
select throws_ok($$ delete from public.consents where type = 'ai_chat' $$, '42501', null, 'or deleted');
select is(pg_temp.rows('bob', $$ select 1 from public.consents where type = 'ai_chat' $$), 2::bigint, 'a person reads their own AI answers');
select is(pg_temp.rows('carol', $$ select 1 from public.consents where type = 'ai_chat' $$), 0::bigint, 'and nobody else''s');
select is(pg_temp.try('bob', format($$ insert into public.consents (user_id, type, granted, wording_version, surface)
  values (%L, 'ai_chat', true, 'c-ai-1', 'ios.ask') $$, pg_temp.uid('bob'))), '42501',
  'the phone cannot write the answer itself: only the API records it, so the server stays the proof');

select * from finish();
rollback;
