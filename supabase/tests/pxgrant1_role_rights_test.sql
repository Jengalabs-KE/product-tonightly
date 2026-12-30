-- pxgrant1: a role that may write or read a table may also run every function the database runs, in that
-- role's own name, when it does so. If not, the write is refused ("permission denied for function ..."),
-- however right the grant on the table is. That is how the event collector stopped being able to write a place:
-- a trigger rule was added with a function its role could not run.
--
-- In the role's own name run: the WHEN rule of a trigger, a trigger function without "security definer",
-- a check, a default, a computed column, an index expression, a row-level policy, and a function inside a view. What those call
-- counts too. A security-definer function runs as its owner, so the search stops there.
--
-- It reads the rights as they are, so no list has to be kept. The other half, "does each role have the rights
-- its own code asks for", is scripts/test/role-rights.test.mjs, which also runs this file.
begin;
select plan(16);

create temp table roles as select rolname::text as role from pg_roles
 where rolname in ('anon', 'authenticated', 'service_role', 'tonightly_discovery', 'tonightly_warehouse');

-- A made-up table with a computed column, for check 1: the collector may change its word and may not add a row.
create table public.fx_pxgrant1_computed (word text, kept_out boolean generated always as (private.is_kept_out(word)) stored);
revoke all on public.fx_pxgrant1_computed from anon, authenticated, service_role;
grant update (word) on public.fx_pxgrant1_computed to tonightly_discovery;

-- Our own functions and tables. What an extension or the platform brings is not ours to grant.
create temp table fn as
select p.oid, n.nspname || '.' || p.proname as name, p.oid::regprocedure::text as sig, p.prosecdef, p.pronamespace,
       regexp_replace(p.prosrc, '--[^\n]*', '', 'g') as body
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname in ('public', 'private', 'ranking', 'wh_export')
   and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e');
create temp table rel as
select c.oid, n.nspname || '.' || c.relname as name, c.relkind, c.relrowsecurity, c.relnamespace
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname in ('public', 'private', 'ranking', 'wh_export') and c.relkind in ('r', 'p', 'v', 'm');

-- What each role may do, table by table. One column is enough.
create temp table may as
select r.role, t.oid as rel, v.verb from roles r, rel t, (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) v(verb)
 where has_schema_privilege(r.role, t.relnamespace, 'USAGE')
   and case when v.verb = 'DELETE' then has_table_privilege(r.role, t.oid, 'DELETE')
            else has_any_column_privilege(r.role, t.oid, v.verb) end;

-- What runs in the role's own name behind each of those.
create temp table behind as
-- the WHEN rule of a trigger (tgtype: 4 insert, 8 delete, 16 update)
select distinct m.role, d.refobjid as fn, 'trigger ' || t.tgname || ' on ' || m.rel::regclass as why
  from may m join pg_trigger t on t.tgrelid = m.rel and not t.tgisinternal and t.tgenabled <> 'D'
   and case m.verb when 'INSERT' then t.tgtype & 4 when 'DELETE' then t.tgtype & 8 when 'UPDATE' then t.tgtype & 16 else 0 end <> 0
  join pg_depend d on d.classid = 'pg_trigger'::regclass and d.objid = t.oid and d.refclassid = 'pg_proc'::regclass
   and d.refobjid <> t.tgfoid
union
-- checks, defaults and index expressions, on a write
select distinct m.role, d.refobjid, 'check ' || c.conname || ' on ' || m.rel::regclass
  from may m join pg_constraint c on c.conrelid = m.rel and c.contype = 'c' and m.verb in ('INSERT', 'UPDATE')
  join pg_depend d on d.classid = 'pg_constraint'::regclass and d.objid = c.oid and d.refclassid = 'pg_proc'::regclass
union
-- (a computed column is worked out again when a row is changed, a plain default is not)
select distinct m.role, d.refobjid, case when c.attgenerated <> '' then 'computed column on ' else 'default on ' end || m.rel::regclass
  from may m join pg_attrdef a on a.adrelid = m.rel
  join pg_attribute c on c.attrelid = a.adrelid and c.attnum = a.adnum
   and (m.verb = 'INSERT' or (m.verb = 'UPDATE' and c.attgenerated <> ''))
  join pg_depend d on d.classid = 'pg_attrdef'::regclass and d.objid = a.oid and d.refclassid = 'pg_proc'::regclass
union
select distinct m.role, d.refobjid, 'index ' || i.indexrelid::regclass || ' on ' || m.rel::regclass
  from may m join pg_index i on i.indrelid = m.rel and m.verb in ('INSERT', 'UPDATE')
  join pg_depend d on d.classid = 'pg_class'::regclass and d.objid = i.indexrelid and d.refclassid = 'pg_proc'::regclass
union
-- row-level policies of this role
select distinct m.role, d.refobjid, 'policy ' || p.polname || ' on ' || m.rel::regclass
  from may m join pg_policy p on p.polrelid = m.rel
   and p.polcmd in ('*', case m.verb when 'SELECT' then 'r' when 'INSERT' then 'a' when 'UPDATE' then 'w' else 'd' end::"char")
  join pg_roles x on x.rolname = m.role and not x.rolbypassrls
  join pg_depend d on d.classid = 'pg_policy'::regclass and d.objid = p.oid and d.refclassid = 'pg_proc'::regclass
 where p.polroles = '{0}' or exists (select 1 from unnest(p.polroles) o where o <> 0 and pg_has_role(m.role, o, 'USAGE'))
union
-- functions inside a view the role reads
select distinct m.role, d.refobjid, 'view ' || m.rel::regclass
  from may m join pg_rewrite w on w.ev_class = m.rel and m.verb = 'SELECT'
  join pg_depend d on d.classid = 'pg_rewrite'::regclass and d.objid = w.oid and d.refclassid = 'pg_proc'::regclass;
delete from behind b where not exists (select 1 from fn where fn.oid = b.fn);

-- Function bodies that run in the caller's name: trigger functions that fire, what stands behind a table, and
-- what the role may call itself. With what they call, and what that calls.
create temp table calls as
select f.oid as caller, g.oid as callee from fn f join fn g on g.oid <> f.oid
   and f.body ~ ('\m' || replace(g.name, '.', '\.') || '\s*\(')
 where not f.prosecdef;
create temp table runs as
with recursive r(role, fn, why) as (
  select role, fn, why from behind
  union
  select distinct m.role, t.tgfoid, 'trigger ' || t.tgname || ' on ' || m.rel::regclass
    from may m join pg_trigger t on t.tgrelid = m.rel and not t.tgisinternal and t.tgenabled <> 'D'
     and case m.verb when 'INSERT' then t.tgtype & 4 when 'DELETE' then t.tgtype & 8 when 'UPDATE' then t.tgtype & 16 else 0 end <> 0
    join fn on fn.oid = t.tgfoid and not fn.prosecdef
  union
  select o.role, f.oid, 'called by the role itself' from roles o, fn f
   where not f.prosecdef and has_function_privilege(o.role, f.oid, 'EXECUTE')
  union
  select r.role, c.callee, 'called in ' || f.name from r join fn f on f.oid = r.fn and not f.prosecdef
    join calls c on c.caller = f.oid
)
select * from r;

-- 1. The search finds what is known to be there, so an empty answer below means something.
select ok(exists (select 1 from behind b join fn on fn.oid = b.fn where b.role = 'tonightly_discovery' and fn.name = 'private.is_kept_out')
          and exists (select 1 from behind b join fn on fn.oid = b.fn where b.role = 'tonightly_discovery' and fn.name = 'public.is_category')
          and exists (select 1 from behind b join fn on fn.oid = b.fn where b.role = 'tonightly_discovery' and fn.name = 'ranking.norm')
          and exists (select 1 from behind b join fn on fn.oid = b.fn where b.role = 'authenticated' and fn.name = 'private.is_staff')
          and exists (select 1 from behind b join fn on fn.oid = b.fn where b.role = 'tonightly_warehouse' and fn.name = 'wh_export.place_facts')
          and exists (select 1 from behind b join fn on fn.oid = b.fn where b.role = 'tonightly_discovery' and fn.name = 'private.is_kept_out'
                       and b.why = 'computed column on fx_pxgrant1_computed'),
  'the search finds trigger rules, checks, computed columns, indexes, policies and views');

-- 2. Every one may be run. A trigger function itself needs no right to fire, only what it calls does.
select is(
  (select string_agg(distinct format('%s may not run %s (%s)', x.role, fn.sig, x.why), E'\n')
     from (select role, fn, why from behind union select role, fn, why from runs where why like 'called in %') x
     join fn on fn.oid = x.fn
    where not (has_function_privilege(x.role, fn.oid, 'EXECUTE') and has_schema_privilege(x.role, fn.pronamespace, 'USAGE'))
      -- Views for a signed-in person: they show only what that person may see, so the service key, which is
      -- nobody, would get no row. No code reads them with it.
      and not (x.role = 'service_role' and x.why in ('view plan_vote_totals', 'view admin_source_quality'))),
  null, 'each role may run every function the database runs in its name');

-- 3. A trigger function that runs in the role's name reaches only tables the role may reach.
select is(
  (select string_agg(distinct format('%s may not %s %s (in %s)', u.role, u.verb, rel.name, u.fname), E'\n')
     from (select r.role, f.name as fname, m.p[2] as tab,
                  case when m.p[1] ~* 'insert' then 'INSERT' when m.p[1] ~* 'update' then 'UPDATE'
                       when m.p[1] ~* 'delete' then 'DELETE' else 'SELECT' end as verb
             from (select distinct role, fn from runs where why <> 'called by the role itself') r
             join fn f on f.oid = r.fn and not f.prosecdef,
             regexp_matches(f.body, '(insert\s+into|update|delete\s+from|from|join)\s+((?:public|private|ranking|wh_export)\.\w+)(?!\w*\s*\()', 'gi') as m(p)) u
     join rel on rel.name = lower(u.tab)
    where not exists (select 1 from may where may.role = u.role and may.rel = rel.oid and may.verb = u.verb)),
  null, 'each role may reach every table a trigger reaches in its name');

-- 4. A job's own role that was given a table has a policy there too; without one it sees and writes nothing.
select is(
  (select string_agg(format('%s has no policy for %s on %s', m.role, m.verb, rel.name), E'\n')
     from may m join rel on rel.oid = m.rel and rel.relrowsecurity
     join pg_roles x on x.rolname = m.role and not x.rolbypassrls
    where m.role in ('tonightly_discovery', 'tonightly_warehouse')
      and not exists (select 1 from pg_policy p where p.polrelid = m.rel and p.polpermissive
                         and p.polcmd in ('*', case m.verb when 'SELECT' then 'r' when 'INSERT' then 'a' when 'UPDATE' then 'w' else 'd' end::"char")
                         and (p.polroles = '{0}' or exists (select 1 from unnest(p.polroles) o where o <> 0 and pg_has_role(m.role, o, 'USAGE'))))),
  null, 'a table given to a job is not shut again by row-level security');

-- 5. The cases that were found, done for real, in the role's own name.
create function pg_temp.as_role(r text, q text) returns text language plpgsql as $$
declare n int;
begin
  perform set_config('role', r, true);
  execute q; get diagnostics n = row_count;
  perform set_config('role', 'none', true);
  return 'ok ' || n;
exception when others then perform set_config('role', 'none', true); return sqlstate;
end $$;
select is(pg_temp.as_role('tonightly_discovery', $$
  insert into public.places (id, name, category, subcategory, location, listing_status)
  values ('00000000-0000-4000-8000-0000000c0a71', 'Fx Rights Lounge', 'nightlife', 'lounge', 'SRID=4326;POINT(36.80 -1.26)', 'live') $$),
  'ok 1', 'the event collector may write a listed place');
select is(pg_temp.as_role('tonightly_discovery',
  $$ update public.places set last_seen = now() where id = '00000000-0000-4000-8000-0000000c0a71' $$),
  'ok 1', 'and say that it was seen again');

update public.places set listing_status = 'removed' where id = '00000000-0000-4000-8000-0000000c0a71';
select is(pg_temp.as_role('tonightly_discovery',
  $$ update public.places set listing_status = 'live' where id = '00000000-0000-4000-8000-0000000c0a71' $$)
  || ' ' || pg_temp.as_role('service_role',
  $$ update public.places set name = 'Fx Other Name' where id = '00000000-0000-4000-8000-0000000c0a71' $$)
  || ' ' || (select listing_status || ' ' || name from public.places where id = '00000000-0000-4000-8000-0000000c0a71'),
  'ok 1 ok 1 removed Fx Rights Lounge', 'a change to a removed place is ignored, not an error, for the collector and the service key');

insert into public.sources (key, type, name, url_or_handle, licence_class) values
  ('ig:trends', 'social_account', 'Fx trends', 'fx:trends', 'public_page'), ('fx:other', 'site', 'Fx other', 'fx:other', 'public_page')
  on conflict (key) do update set paused = false;
select is(pg_temp.as_role('tonightly_discovery', $$ update public.sources set paused = true where key = 'fx:other' $$),
  '42501', 'the collector may not pause another source');
select is(pg_temp.as_role('tonightly_discovery', $$ update public.sources set paused = true where key = 'ig:trends' $$),
  'ok 1', 'it may pause its own trends source');
select is(pg_temp.as_role('tonightly_discovery', $$ update public.sources set paused = false where key = 'ig:trends' $$),
  '42501', 'it may not lift that pause');
select is(pg_temp.as_role('service_role', $$ update public.sources set paused = false where key = 'ig:trends' $$),
  'ok 1', 'the console may');

-- A login of its own that is a member of the collector's role is held by the same rule.
create role fx_pxgrant1_member in role tonightly_discovery;
grant fx_pxgrant1_member to current_user;
select is(pg_temp.as_role('fx_pxgrant1_member', $$ update public.sources set paused = true where key = 'fx:other' $$),
  '42501', 'a member login may not pause another source');
select is(pg_temp.as_role('fx_pxgrant1_member', $$ update public.sources set paused = true where key = 'ig:trends' $$)
  || ' ' || pg_temp.as_role('fx_pxgrant1_member', $$ update public.sources set paused = false where key = 'ig:trends' $$),
  'ok 1 42501', 'it may pause the trends source and may not lift that pause');
select is(pg_temp.as_role('service_role', $$ update public.sources set paused = false where key = 'ig:trends' $$),
  'ok 1', 'the console may lift that one too');

-- Exactly these columns, so that one more is noticed.
select is(
  (select string_agg(attname, ', ' order by attname) from pg_attribute
    where attrelid = 'public.sources'::regclass and attnum > 0 and not attisdropped
      and has_column_privilege('tonightly_discovery', attrelid, attnum, 'UPDATE')),
  'name, paused, reliability, schedule, updated_at, url_or_handle', 'the collector may change these columns of the sources and no other');
select is(
  (select string_agg(attname, ', ' order by attname) from pg_attribute
    where attrelid = 'public.mart_place_momentum'::regclass and attnum > 0 and not attisdropped
      and has_column_privilege('tonightly_discovery', attrelid, attnum, 'SELECT')),
  'place_id, views, week', 'of the weekly views it may read place, week and views and no other column');

select * from finish();
rollback;
