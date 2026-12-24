-- pwfix-pause: one answer to "is this agent paused now?", for the API and the discovery reader.
-- Staff set the switches in the console (`agent_pauses`); until now nothing that does the work read them.
-- Safe to run again.

-- `agent`: this agent, or everything, is paused. `venue`: this place is. `city`: this city is; when only the
-- place is given, its own city. A pause counts until it is lifted or its end has passed.
create or replace function private.agent_pauses_on(p_agent text, p_place uuid default null, p_city text default null)
returns table (agent boolean, venue boolean, city boolean)
language sql stable security definer set search_path = '' as $$
  with live as (
    select a.scope, a.target from public.agent_pauses a where a.until is null or a.until > now()
  ), town as (
    select coalesce(p_city, (select c.slug from public.places p join public.cities c on c.id = p.city_id where p.id = p_place)) as slug
  )
  select exists (select 1 from live where scope = 'all' or (scope = 'agent' and target = p_agent)),
         exists (select 1 from live where scope = 'venue' and target = p_place::text),
         exists (select 1 from live, town where scope = 'city' and target = town.slug)
$$;

revoke all on function private.agent_pauses_on(text, uuid, text) from public, anon, authenticated;
grant execute on function private.agent_pauses_on(text, uuid, text) to service_role, tonightly_discovery;
comment on function private.agent_pauses_on(text, uuid, text) is
  'pwfix-pause: whether a staff pause covers this agent, this place or this city now. Asked before an agent works. Yes or no only.';
