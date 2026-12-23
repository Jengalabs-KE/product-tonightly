-- pxneworg: a deleted person's name leaves the lines Plansy wrote, and only those.
begin;
select * from no_plan();
\ir _fixtures.psql

create function pg_temp.strip(l text, n text) returns text language sql as $$ select private.line_without_name(l, n) $$;
select is(pg_temp.strip('Al picked Kito Grill.', 'Al'), 'A former member picked Kito Grill.', 'who picked');
select is(pg_temp.strip('Plansy''s pick, confirmed by Al.', 'Al'), 'Plansy''s pick, confirmed by a former member.', 'who confirmed');
select is(pg_temp.strip('["Al''s pick, 3 in"]', 'Al'), '["A former member''s pick, 3 in"]', 'inside JSON');
select is(pg_temp.strip('Hal picked Al Kito. Alma confirmed it.', 'Al'), 'Hal picked Al Kito. Alma confirmed it.', 'other people and places keep their names');
select is(pg_temp.strip('A.l (x) picked it.', 'A.l (x)'), 'A former member picked it.', 'a name with signs in it is only a name');
select is(pg_temp.strip('Abl (x) picked it.', 'A.l (x)'), 'Abl (x) picked it.', '...and never a pattern');

insert into public.plan_changes (plan_id, what, by_kind, summary) values (pg_temp.id('plan'), 'organiser', 'system', 'This plan has a new organiser.');
select pass('the change can be logged');
select throws_ok($$ insert into public.plan_changes (plan_id, what, by_kind, summary) values (pg_temp.id('plan'), 'nonsense', 'system', 'x') $$, '23514', null, 'and nothing else new');

insert into public.plan_messages (id, plan_id, author_kind, kind, body) values
  ('00000000-0000-4000-8000-000000000e01', pg_temp.id('plan'), 'system', 'locked', (select first_name from public.users where id = pg_temp.uid('bob')) || ' picked Kito Grill.');
delete from public.users where id = pg_temp.uid('bob');
select is((select body from public.plan_messages where id = '00000000-0000-4000-8000-000000000e01'), 'A former member picked Kito Grill.', 'an account removed any way: the name goes');
select isnt(pg_temp.try('carol', $$select private.line_without_name('a', 'b')$$), 'ok', 'the apps cannot run it');

select * from finish();
rollback;
