-- pt3: testers' data stays apart from demo data.
--
-- One mark per account: a tester (signed in with a personal invite code) or a made-up demo person. The
-- mark lasts as long as the account: invite codes are deleted 30 days after they end, the mark is not.
-- An account can't carry both and a mark never changes, so the demo reset, which works from the demo
-- mark alone, can never pick a tester. A demo person's name always ends "(demo)", as a made-up venue's
-- does, so every screen, message and list that shows the name shows the label too.
--
-- Safe to run again: a second run changes nothing.

create table if not exists public.account_marks (
  user_id    uuid primary key references public.users (id) on delete cascade,
  mark       text not null check (mark in ('tester', 'demo')),
  marked_at  timestamptz not null default now()
);
comment on table public.account_marks is
  'pt3: accounts of the test group (tester) and made-up people (demo). Goes with the account. API and server scripts only.';
alter table public.account_marks enable row level security;
revoke all on public.account_marks from anon, authenticated;
revoke truncate, trigger, references on public.account_marks from service_role;

-- 1. A mark never changes, and only a made-up person can be marked demo --------------------------
create or replace function private.account_marks_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'an account''s mark never changes' using errcode = 'check_violation';
  end if;
  if new.mark = 'demo' and (exists (select 1 from public.tester_codes t where t.user_id = new.user_id)
                            or exists (select 1 from public.staff_roles s where s.user_id = new.user_id)) then
    raise exception 'a tester or a member of staff can''t be marked as a demo person' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists account_marks_guard on public.account_marks;
create trigger account_marks_guard before insert or update on public.account_marks
  for each row execute function private.account_marks_guard();

-- 2. The label is part of a demo person's name, and nobody else can wear it ----------------------
create or replace function private.users_demo_label() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  bare text := nullif(btrim(regexp_replace(new.first_name, '(\s*\(demo\)\s*)+$', '', 'i')), '');
begin
  if exists (select 1 from public.account_marks m where m.user_id = new.id and m.mark = 'demo') then
    new.first_name := coalesce(left(bare, 33) || ' ', '') || '(demo)';   -- 40 characters at most, as the API allows
  elsif new.first_name ~* '\(demo\)\s*$' then
    new.first_name := bare;
  end if;
  return new;
end $$;
drop trigger if exists users_demo_label on public.users;
create trigger users_demo_label before insert or update of first_name on public.users
  for each row execute function private.users_demo_label();

create or replace function private.account_marks_label() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.users set first_name = first_name, updated_at = now() where id = new.user_id;
  return null;
end $$;
drop trigger if exists account_marks_label on public.account_marks;
create trigger account_marks_label after insert on public.account_marks
  for each row when (new.mark = 'demo') execute function private.account_marks_label();

-- 3. The demo reset ------------------------------------------------------------------------------
-- A print of every row that belongs to anyone who is not a demo person: rows that name such an
-- account, and everything on a plan or in a crew that such an account made or is in, or on a plan a
-- guest with no account is on (demo_reset picks the plans and crews). One entry per
-- table: how many rows, and a sum over their contents. Any change to any of them changes the print.
create or replace function private.not_demo_print(p_demo uuid[], p_plans uuid[], p_crews uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t record;
  one text;
  out jsonb := '{}'::jsonb;
begin
  for t in
    select c.oid::regclass::text as tab, string_agg(
             case when k.confrelid = 'public.plans'::regclass or c.oid = 'public.plans'::regclass and a.attname = 'id'
                    then format('x.%I = any ($2)', a.attname)
                  when k.confrelid = 'public.crews'::regclass or c.oid = 'public.crews'::regclass and a.attname = 'id'
                    then format('x.%I = any ($3)', a.attname)
                  else format('(x.%1$I is not null and x.%1$I <> all ($1))', a.attname) end, ' or ') as belongs
      from pg_catalog.pg_class c
      join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
                                    and a.atttypid = 'uuid'::regtype
      left join lateral (
        select f.confrelid from pg_catalog.pg_constraint f
         where f.conrelid = c.oid and f.contype = 'f' and a.attnum = any (f.conkey)
           and f.confrelid in ('public.users'::regclass, 'public.plans'::regclass, 'public.crews'::regclass,
                               'auth.users'::regclass)
         order by f.oid limit 1) k on true
     where c.relkind in ('r', 'p') and not c.relispartition
       and c.relnamespace in ('public'::regnamespace, 'pseudo'::regnamespace)
       and (k.confrelid is not null or a.attname in ('user_id', 'plan_id')
            or a.attname = 'id' and c.oid in ('public.plans'::regclass, 'public.crews'::regclass))
     group by c.oid
  loop
    -- A plan_id with no foreign key is a plan, not a person.
    execute format('select count(*) || '':'' || coalesce(sum(hashtextextended(x::text, 0)::numeric), 0) from %s x where %s',
                   t.tab, replace(t.belongs, '(x.plan_id is not null and x.plan_id <> all ($1))', 'x.plan_id = any ($2)'))
      into one using p_demo, p_plans, p_crews;
    out := out || jsonb_build_object(t.tab, one);
  end loop;
  return out;
end $$;

-- Deletes the plans demo people made, then the demo people. Each one is undone, and reported as kept,
-- if removing it would add, change or remove a single row that belongs to anyone else.
-- Call it in a "repeatable read" transaction, so people using the app meanwhile can't blur the check.
create or replace function private.demo_reset() returns table (what text, name text, outcome text)
language plpgsql security definer set search_path = '' as $$
declare
  demo uuid[];
  plans uuid[];
  crews uuid[];
  before jsonb;
  touched text;
  r record;
  gone int := 0;
  kept int := 0;
begin
  if current_setting('transaction_isolation') not in ('repeatable read', 'serializable') then
    raise exception 'run the demo reset in a repeatable read transaction';
  end if;
  select coalesce(array_agg(m.user_id), '{}') into demo from public.account_marks m where m.mark = 'demo';
  select coalesce(array_agg(p.id), '{}') into plans from public.plans p
   where p.organiser_id is null or p.organiser_id <> all (demo)
      or exists (select 1 from public.plan_members m where m.plan_id = p.id and m.user_id <> all (demo))
      or exists (select 1 from public.plan_guests g where g.plan_id = p.id);   -- a guest has no account, so no mark: a person
  select coalesce(array_agg(c.id), '{}') into crews from public.crews c
   where c.created_by is null or c.created_by <> all (demo)
      or exists (select 1 from public.crew_members m where m.crew_id = c.id and m.user_id <> all (demo));
  before := private.not_demo_print(demo, plans, crews);

  for r in
    select 1 as step, 'plan' as kind, p.id, coalesce(p.title, 'no title') as label, p.created_at as at from public.plans p
     where p.organiser_id = any (demo)
    union all
    select 2, 'person', u.id, coalesce(u.first_name, 'no name'), u.created_at from public.users u where u.id = any (demo)
    order by 1, 5, 3
  loop
    begin
      if r.kind = 'plan' then
        delete from public.bookings b where b.plan_id = r.id;
        delete from public.plans p where p.id = r.id;
      else
        perform private.delete_account(r.id);
      end if;
      select string_agg(k.key, ', ' order by k.key) into touched
        from jsonb_each(private.not_demo_print(demo, plans, crews)) k where before -> k.key is distinct from k.value;
      if touched is not null then
        raise exception using errcode = 'PT300', message = touched;
      end if;
      gone := gone + 1;
      what := r.kind; name := r.label; outcome := 'removed';
    exception when others then
      kept := kept + 1;
      what := r.kind; name := r.label;
      outcome := case when sqlstate = 'PT300' then 'kept: someone else''s rows are tied to it (' || sqlerrm || ')'
                      else 'kept: the database refused (' || sqlerrm || ')' end;
    end;
    return next;
  end loop;
  perform private.log('demo_reset', 'account_marks', null, jsonb_build_object('removed', gone, 'kept', kept));
end $$;

-- 4. Local seed scripts stop here ----------------------------------------------------------------
create or replace function private.refuse_if_testers() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.account_marks where mark = 'tester')
     or exists (select 1 from public.tester_codes) then
    raise exception 'REFUSED: this database holds testers. Seed made-up data into a database of its own. Nothing was changed.';
  end if;
end $$;

revoke execute on function private.account_marks_guard(), private.users_demo_label(), private.account_marks_label(),
  private.not_demo_print(uuid[], uuid[], uuid[]), private.demo_reset(), private.refuse_if_testers()
  from public, anon, authenticated, service_role;

-- Testers who used their code before this step.
insert into public.account_marks (user_id, mark)
select distinct t.user_id, 'tester' from public.tester_codes t where t.user_id is not null and t.first_used_at is not null
on conflict (user_id) do nothing;

-- The demo people already here (docs/ops/DEMO-PLANS.md), by their fixed made-up numbers.
do $$ begin
  if exists (select 1 from public.users where phone_hash is not null) then
    insert into public.account_marks (user_id, mark)
    select u.id, 'demo' from public.users u
     where u.id in (private.user_by_phone('+254000150001'), private.user_by_phone('+254000150002'), private.user_by_phone('+254000150003'))
       and not exists (select 1 from public.tester_codes t where t.user_id = u.id)
       and not exists (select 1 from public.staff_roles s where s.user_id = u.id)
    on conflict (user_id) do nothing;
  end if;
end $$;
