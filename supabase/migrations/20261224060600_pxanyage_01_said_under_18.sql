-- pxanyage (founder, 23 Dec 2026): Plansy is for anyone, and nobody is asked their age.
--
-- * "I'm under 18" gets a value of its own, `users.said_under_18`. Before this, `declared_18_plus = false`
--   meant both "said no" and "never answered". Those older rows count as no answer; none is changed.
-- * Only something a person has said themselves keeps 18+ and 21+ places away from them: this value, or a
--   date of birth they gave. No answer leaves nothing out.
-- * Every 18+ or 21+ place and event carries its age limit as a flag, whoever is looking. The venue checks
--   at the door.
--
-- Safe to run again.

alter table public.users add column if not exists said_under_18 boolean not null default false;
comment on column public.users.said_under_18 is
  'The person said themselves that they are under 18: 18+ and 21+ places are kept away from them. False is no answer, never "18 or older".';
-- No grant to the apps: staff can read the granted columns of this table. The person reads theirs through the API.

-- One answer to "has this person said they are under 18?" for plans and parties: their own "I'm under 18", or
-- a date of birth they gave, while they agree to it being used. No answer is false.
create or replace function private.said_under_18(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select u.said_under_18
           or coalesce(s.date_of_birth > (now() at time zone 'Africa/Nairobi')::date - interval '18 years', false)
      from public.users u
      left join lateral (select c.granted from public.consents c where c.user_id = u.id and c.type = 'sensitive_profile'
                          order by c.seq desc limit 1) sc on true
      left join public.user_sensitive s on s.user_id = u.id and sc.granted
     where u.id = p_user), false)
$$;
revoke execute on function private.said_under_18(uuid) from public, anon, authenticated;
grant execute on function private.said_under_18(uuid) to service_role;

-- The one age flag. 18 keeps its old word; a stricter limit says its number ("age_limit:21").
create or replace function ranking.age_flag(age_limit integer) returns text
language sql immutable parallel safe as $$
  select case when age_limit = 18 then 'adults_only' when age_limit > 18 then 'age_limit:' || age_limit end
$$;
do $$
begin
  -- The same callers as the function that uses it.
  execute (select coalesce(string_agg(format('grant execute on function ranking.age_flag(integer) to %s;',
                                             case when a.grantee = 0 then 'public' else quote_ident(a.grantee::regrole::text) end), ' '), 'select 1')
             from pg_proc p, aclexplode(p.proacl) a
            where p.oid = 'ranking.place_flags(ranking.pdoc,ranking.prow,ranking.ctx)'::regprocedure and a.privilege_type = 'EXECUTE');
end $$;

-- Four functions change by a line or two each. The rest of each is kept as it is in the database, and the
-- migration stops if a line is not there exactly once. A function that already has its new line is left alone.
-- The search function sets trigram and vector settings for its own run, so load both libraries first (as in b25_02).
select extensions.similarity('a', 'b'),
       '[1,2]'::extensions.vector operator(extensions.<=>) '[1,2]'::extensions.vector;
do $$
declare
  ch record;
  def text;
begin
  for ch in select * from (values
    (1, 'ranking.context(uuid,jsonb)',
     $a$min(coalesce(ranking.age_on(s.date_of_birth, (least(c.at, now()) at time zone c.tz)::date),
                        case when u2.declared_18_plus then 18 else 0 end))$a$,
     $b$min(least(ranking.age_on(s.date_of_birth, (least(c.at, now()) at time zone c.tz)::date),
                     case when u2.said_under_18 then 17 end))$b$),
    (2, 'ranking.place_flags(ranking.pdoc,ranking.prow,ranking.ctx)',
     $a$case when p.age_limit >= 18 and c.min_age is null then 'adults_only' end,
        case when p.age_limit >= 18 and c.min_age is not null and not coalesce(c.ages_known, false) then 'age_unconfirmed' end,$a$,
     $b$ranking.age_flag(p.age_limit),$b$),
    (3, 'ranking.event_flags(ranking.edoc,ranking.erow,ranking.ctx,integer,integer)',
     $a$case when greatest(e.age_limit, e.venue_age_limit) >= 18 and c.min_age is null then 'adults_only' end,$a$,
     $b$ranking.age_flag(greatest(e.age_limit, e.venue_age_limit)),$b$),
    (4, 'ranking.search(uuid,jsonb)',
     $a$case when greatest((x.e).age_limit, (x.e).venue_age_limit) >= 18 and c.min_age is null then 'adults_only' end,$a$,
     $b$ranking.age_flag(greatest((x.e).age_limit, (x.e).venue_age_limit)),$b$)
  ) v(n, fn, was, now_is) order by n
  loop
    def := pg_get_functiondef(ch.fn::regprocedure);
    continue when strpos(def, ch.was) = 0 and strpos(def, ch.now_is) > 0;
    if (length(def) - length(replace(def, ch.was, ''))) <> length(ch.was) then
      raise exception 'pxanyage: % does not hold the age line exactly once', ch.fn;
    end if;
    execute replace(def, ch.was, ch.now_is);
  end loop;
end $$;

comment on column ranking.ctx.min_age is
  'Lowest age the people here have said themselves (date of birth; 17 for "I''m under 18"). Null: nobody has said.';
