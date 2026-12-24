-- Last step: takes Drill Cafe off staging too, so no made-up venue stays live.
-- Run sheet: docs/runbooks/takedown-drill-staging.md. Made-up names only.
\set ON_ERROR_STOP on
-- Never on a real database: its name must say staging, test or drill.
select current_database() ~ '(staging|test|drill)' as safe_db \gset
\if :safe_db
\else
  \warn 'REFUSED: the name of this database does not say staging, test or drill. Nothing was done.'
  do $$ begin raise exception 'refused: not a staging, test or drill database'; end $$;
\endif
\if :{?terrace}
\else
  \warn 'Give the IDs that seed.sql printed: -v terrace=... -v cafe=... -v night=...'
  do $$ begin raise exception 'the seeded IDs are missing'; end $$;
\endif
begin;
select user_id as founder from staff_roles where role = 'founder' limit 1 \gset
select id as open_cafe from places where id = :'cafe' and name = 'Drill Cafe (demo)' and listing_status = 'live' \gset
insert into takedown_requests (channel, scope, targets) values ('email', 'venue', '[]') returning id as req \gset
select private.admin_takedown_targets(:'founder', :'req', jsonb_build_array(jsonb_build_object('table', 'places', 'id', :'open_cafe')));
select private.admin_takedown_act(:'founder', :'req', 'hide');
select private.admin_takedown_act(:'founder', :'req', 'remove', 'made-up drill: removal asked for');
select name, listing_status from places where id = :'open_cafe';
commit;
