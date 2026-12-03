-- plsblock 01: across a block, neither person sees the other's comments (made-up fixture people only).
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

-- Everybody else is unaffected.
select is(pg_temp.rows('dave', 'select 1 from public.take_comments'), 2::bigint, 'a third person still sees both');
select is(pg_temp.rows('anon', 'select 1 from public.take_comments'), 2::bigint, '...and so does a signed-out visitor');
select is(pg_temp.rows('mo', 'select 1 from public.take_comments'), 2::bigint, '...and a moderator, who must be able to read a reported comment');

-- Only the person who blocked can read the block.
select is(pg_temp.rows('bob', 'select 1 from public.blocks'), 0::bigint, 'the blocked person cannot see that they were blocked');
select is(pg_temp.rows('carol', 'select 1 from public.blocks'), 1::bigint, 'the blocker sees their own block');

select * from finish();
rollback;
