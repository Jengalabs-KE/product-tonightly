-- pxblock 01 and 03: across a block, neither person sees the other's comments, nor an answer to one, and no
-- message about one reaches the other (made-up fixture people only).
begin;
select * from no_plan();
\ir _fixtures.psql

-- Bob and Carol both comment on Alice's live Take, which everyone can see.
insert into public.take_comments (take_id, author_id, body) values
  (pg_temp.id('take_live'), pg_temp.uid('bob'), 'Test comment from Bob'),
  (pg_temp.id('take_live'), pg_temp.uid('carol'), 'Test comment from Carol');
select is(pg_temp.rows('dave', 'select 1 from public.take_comments'), 2::bigint, 'before a block, a third person sees both comments');
select is(pg_temp.rows('carol', 'select 1 from public.take_comments'), 2::bigint, '...and Carol sees Bob''s');

-- Carol blocks Bob.
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.uid('carol'), pg_temp.uid('bob'));
select is(pg_temp.rows('carol', format('select 1 from public.take_comments where author_id = %L', pg_temp.uid('bob'))), 0::bigint,
          'the person who blocked no longer sees the other''s comment');
select is(pg_temp.rows('bob', format('select 1 from public.take_comments where author_id = %L', pg_temp.uid('carol'))), 0::bigint,
          'the blocked person no longer sees the blocker''s comment');
select is(pg_temp.rows('carol', format('select 1 from public.take_comments where author_id = %L', pg_temp.uid('carol'))), 1::bigint,
          'each still sees their own comment');
select is(pg_temp.rows('bob', format('select 1 from public.take_comments where author_id = %L', pg_temp.uid('bob'))), 1::bigint,
          '...both of them');

-- An answer goes with the comment it answers: Dave answers Bob.
insert into public.take_comments (take_id, author_id, body, parent_id)
  select take_id, pg_temp.uid('dave'), 'Test answer from Dave', id from public.take_comments where author_id = pg_temp.uid('bob');
select is(pg_temp.rows('carol', 'select 1 from public.take_comments where parent_id is not null'), 0::bigint, 'an answer to a hidden comment is hidden too');
select is(pg_temp.rows('bob', 'select 1 from public.take_comments where parent_id is not null'), 1::bigint, '...and stays for its reader without a block');
delete from public.take_comments where parent_id is not null;

-- Everybody else is unaffected.
select is(pg_temp.rows('dave', 'select 1 from public.take_comments'), 2::bigint, 'a third person still sees both');
select is(pg_temp.rows('anon', 'select 1 from public.take_comments'), 2::bigint, '...and so does a signed-out visitor');
select is(pg_temp.rows('mo', 'select 1 from public.take_comments'), 2::bigint, '...and a moderator, who must be able to read a reported comment');

-- Only the person who blocked can read the block.
select is(pg_temp.rows('bob', 'select 1 from public.blocks'), 0::bigint, 'the blocked person cannot see that they were blocked');
select is(pg_temp.rows('carol', 'select 1 from public.blocks'), 1::bigint, 'the blocker sees their own block');

-- What a notice is about, both ways round; a notice about the plan itself names nobody.
select ok(private.notice_across_block(a, t, p), t || ' about the other is held back')
  from (values
    (pg_temp.uid('bob'),   'plan_join_request', jsonb_build_object('userId', pg_temp.uid('carol'))),
    (pg_temp.uid('carol'), 'night_home_safe',   jsonb_build_object('memberId', pg_temp.uid('bob'))),
    (pg_temp.uid('carol'), 'night_ask_home_safe', jsonb_build_object('askerId', upper(pg_temp.uid('bob')::text))),
    (pg_temp.uid('bob'),   'take_comment',      jsonb_build_object('comment_id', (select id from public.take_comments where author_id = pg_temp.uid('carol')))),
    (pg_temp.uid('carol'), 'take_comment_reply', jsonb_build_object('comment_id', (select id from public.take_comments where author_id = pg_temp.uid('bob'))))) v(a, t, p);
select ok(not private.notice_across_block(a, t, p), t || ' that is not about the other goes out')
  from (values
    (pg_temp.uid('alice'), 'plan_join_request', jsonb_build_object('userId', pg_temp.uid('carol'))),
    (pg_temp.uid('bob'),   'night_home_safe',   jsonb_build_object('memberId', pg_temp.uid('bob'))),
    (pg_temp.uid('bob'),   'plan_invite',       jsonb_build_object('planId', pg_temp.id('plan'))),
    (pg_temp.uid('bob'),   'plan_locked',       jsonb_build_object('planId', pg_temp.id('plan'))),
    (pg_temp.uid('bob'),   'plan_locked',       '{"userId": "not an id"}'::jsonb)) v(a, t, p);
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.uid('bob'), pg_temp.uid('alice'));
select ok(private.notice_across_block(pg_temp.uid('bob'), 'plan_invite', jsonb_build_object('planId', pg_temp.id('plan'))),
          'an invitation from the other is held back');
select ok(not has_function_privilege('authenticated', 'private.notice_across_block(uuid, text, jsonb)', 'execute'), 'only the service can ask');

select * from finish();
rollback;
