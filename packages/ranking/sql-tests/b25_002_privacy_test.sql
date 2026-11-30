-- B25 privacy: ranking.can_see (for a viewer named by the API) gives exactly the answer of B08's
-- private.audience_allows (for the signed-in caller), for every pair, setting and privacy choice,
-- with follows one way, both ways, and a block.
begin;
select * from no_plan();
\ir _b08_fixtures.psql

insert into public.user_profiles (user_id) values (pg_temp.uid('alice')), (pg_temp.uid('bob')), (pg_temp.uid('carol')), (pg_temp.uid('dave'))
on conflict (user_id) do nothing;
insert into public.follows (follower_id, followed_id) values
  (pg_temp.uid('alice'), pg_temp.uid('bob')), (pg_temp.uid('bob'), pg_temp.uid('alice')),   -- mutual
  (pg_temp.uid('carol'), pg_temp.uid('alice')),                                             -- one way
  (pg_temp.uid('dave'), pg_temp.uid('alice')), (pg_temp.uid('alice'), pg_temp.uid('dave'))  -- mutual, then blocked
on conflict do nothing;
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.uid('alice'), pg_temp.uid('dave'));

create temp table answers (viewer text, owner text, setting text, choice text, b08 boolean, b25 boolean);

do $$
declare
  v text; o text; s text; ch text;
  b08 boolean; b25 boolean;
begin
  foreach ch in array array['everyone', 'friends', 'only_me'] loop
    update public.user_profiles set privacy = jsonb_build_object('visits', ch, 'takes', ch, 'plans', ch, 'hide_from_search', false)
     where user_id = any (array[pg_temp.uid('alice'), pg_temp.uid('bob'), pg_temp.uid('carol'), pg_temp.uid('dave')]);
    foreach v in array array['alice', 'bob', 'carol', 'dave', 'signed_out'] loop
      foreach o in array array['alice', 'bob', 'carol', 'dave'] loop
        foreach s in array array['visits', 'takes', 'plans'] loop
          if v = 'signed_out' then
            perform set_config('request.jwt.claims', '{"role":"anon"}', true);
            perform set_config('request.jwt.claim.sub', '', true);
          else
            perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(v), 'role', 'authenticated')::text, true);
            perform set_config('request.jwt.claim.sub', pg_temp.uid(v)::text, true);
          end if;
          b08 := private.audience_allows(pg_temp.uid(o), s);
          perform set_config('request.jwt.claims', '', true);
          perform set_config('request.jwt.claim.sub', '', true);
          b25 := ranking.can_see(case when v = 'signed_out' then null else pg_temp.uid(v) end, pg_temp.uid(o), s);
          insert into answers values (v, o, s, ch, b08, b25);
        end loop;
      end loop;
    end loop;
  end loop;
end $$;

select is((select count(*)::int from answers), 180, '180 combinations checked');
select is((select count(*)::int from answers where b08 is distinct from b25), 0, 'ranking.can_see agrees with B08 in every case');
select ok((select bool_and(not b25) from answers where viewer = 'dave' and owner = 'alice'), 'a block hides everything');
select ok((select bool_and(not b25) from answers where viewer = 'carol' and owner = 'alice' and choice = 'friends'), 'a one-way follow is not a friend');
select ok((select bool_and(b25) from answers where viewer = 'bob' and owner = 'alice' and choice = 'friends'), 'a mutual follow is');
select ok((select bool_and(not b25) from answers where viewer <> owner and choice = 'only_me'), 'only me means only me');

-- The Friends feed uses it: with Takes on "only me", Alice's Take never reaches Bob.
insert into public.takes (id, author_id, place_id, overall, body, status, created_at)
values ('00000000-0000-4000-8000-00000000b25a', pg_temp.uid('alice'), pg_temp.id('P1'), 4, 'Lovely grill', 'live', now() - interval '1 day');
update public.user_profiles set privacy = '{"visits":"friends","takes":"only_me","plans":"friends","hide_from_search":false}' where user_id = pg_temp.uid('alice');
select is((select count(*)::int from ranking.feed(pg_temp.uid('bob'), 'friends', '{}') where id = '00000000-0000-4000-8000-00000000b25a'), 0,
  'an "only me" Take is not in a friend''s feed');
update public.user_profiles set privacy = '{"visits":"friends","takes":"friends","plans":"friends","hide_from_search":false}' where user_id = pg_temp.uid('alice');
select is((select count(*)::int from ranking.feed(pg_temp.uid('bob'), 'friends', '{}') where id = '00000000-0000-4000-8000-00000000b25a'), 1,
  'a "friends" Take reaches a mutual follower');
select is((select count(*)::int from ranking.feed(pg_temp.uid('carol'), 'friends', '{}') where id = '00000000-0000-4000-8000-00000000b25a'), 0,
  'but not someone who only follows');

select * from finish();
rollback;
