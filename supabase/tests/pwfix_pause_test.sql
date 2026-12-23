-- pwfix-pause: private.agent_pauses_on says which staff pauses cover an agent's work now.
begin;
select * from no_plan();
\ir _fixtures.psql

create function pg_temp.on_(a text, p uuid default null, c text default null) returns text language sql as $$
  select concat_ws(' ', case when agent then 'agent' end, case when venue then 'venue' end, case when city then 'city' end)
    from private.agent_pauses_on(a, p, c)
$$;
create function pg_temp.pause(s text, t text, u timestamptz default null) returns void language sql as $$
  insert into public.agent_pauses (scope, target, set_by, reason, until) values (s, t, pg_temp.uid('bob'), 'Made-up reason', u)
$$;
delete from public.agent_pauses;

select is(pg_temp.on_('finder', pg_temp.id('P1'), 'nairobi'), '', 'no pause: nothing is off');

select pg_temp.pause('agent', 'finder');
select is(pg_temp.on_('finder'), 'agent', 'a paused agent is off');
select is(pg_temp.on_('booking'), '', 'the others go on');

delete from public.agent_pauses;
select pg_temp.pause('all', null);
select is(pg_temp.on_('finder'), 'agent', 'everything paused covers the finder');
select is(pg_temp.on_('extraction'), 'agent', 'and every other agent');

update public.agent_pauses set until = now() - interval '1 second';
select is(pg_temp.on_('finder'), '', 'a lifted or ended pause counts no more');
update public.agent_pauses set until = now() + interval '1 hour';
select is(pg_temp.on_('finder'), 'agent', 'a pause with an end counts until then');

delete from public.agent_pauses;
select pg_temp.pause('venue', pg_temp.id('P1')::text);
select is(pg_temp.on_('booking', pg_temp.id('P1')), 'venue', 'a paused venue');
select is(pg_temp.on_('booking', pg_temp.id('P2')), '', 'and no other venue');

delete from public.agent_pauses;
select pg_temp.pause('city', c.slug) from public.places p join public.cities c on c.id = p.city_id where p.id = pg_temp.id('P1');
select is(pg_temp.on_('booking', pg_temp.id('P1')), 'city', 'a paused city is found from the place');
select is(pg_temp.on_('finder', null, 'made-up-city'), '', 'and no other city');

select ok(not has_function_privilege('anon', 'private.agent_pauses_on(text, uuid, text)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'private.agent_pauses_on(text, uuid, text)', 'EXECUTE'), 'the app roles cannot ask');
select ok(has_function_privilege('service_role', 'private.agent_pauses_on(text, uuid, text)', 'EXECUTE')
          and has_function_privilege('tonightly_discovery', 'private.agent_pauses_on(text, uuid, text)', 'EXECUTE'), 'the API and the discovery reader can');

select * from finish();
rollback;
