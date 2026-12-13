-- ps209 part 2: own sources, their recorded decisions, and import blocks (plan/20 S2, S3, S4, S9).
--
-- S2. `own_sources`: what a `sources` row cannot hold for an own source (platform, kinds of file,
--     the credit label shown to users, onboarding counts).
-- S3. `source_decisions`: who switched an own source on, changed its markets, its review text or
--     reopened it after a purge, when and why. Append-only, kept 7 years.
-- S4. A trigger on `sources` that refuses an own source being switched on, or its markets changed,
--     without a named person and a reason, whatever door the change comes through.
-- S9 (table only; the takedown function is in part 3): `own_import_blocks`, append-only keys that
--     stop a taken-down item, or a whole platform, coming back from any own source.

-- S2 ----------------------------------------------------------------------------------------------
create table public.own_sources (
  source_id     uuid primary key references public.sources (id) on delete restrict,
  platform      text not null check (platform in ('google_maps', 'instagram', 'tiktok', 'facebook', 'web', 'other')),
  kinds         text[] not null check (kinds <@ array['places', 'reviews', 'events', 'trends']::text[]
                                       and cardinality(kinds) > 0),
  -- S2: a social platform delivers trend counts only (no places, reviews or events from it).
  constraint own_sources_social_trends_only
    check (platform not in ('instagram', 'tiktok', 'facebook') or kinds <@ array['trends']::text[]),
  credit_label  text not null check (char_length(credit_label) between 2 and 60),
  onboarded     boolean not null default false,   -- choice C4: 20 items checked, at most 2 corrections
  checks        integer not null default 0 check (checks >= 0),
  corrections   integer not null default 0 check (corrections >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.own_sources is
  'ps209: one row per own-data source (sources.type = own): platform, file kinds, credit label, onboarding.';
create trigger own_sources_touch before update on public.own_sources
  for each row execute function public.touch_updated_at();

create or replace function private.own_sources_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.sources s
                  where s.id = new.source_id and s.type = 'own' and s.licence_class = 'own_collected') then
    raise exception 'own_sources rows need a source of type own with licence class own_collected'
      using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and new.platform <> old.platform then
    raise exception 'an own source''s platform cannot change; add a new source' using errcode = '55000';
  end if;
  return new;
end $$;
create trigger own_sources_check before insert or update on public.own_sources
  for each row execute function private.own_sources_check();

-- S3 ----------------------------------------------------------------------------------------------
create table public.source_decisions (
  id          uuid primary key default gen_random_uuid(),
  source_id   uuid not null references public.sources (id) on delete restrict,
  action      text not null check (action in ('on', 'off', 'market', 'review_text', 'reopen_purged')),
  detail      jsonb not null default '{}'::jsonb,
  decided_by  uuid not null references public.users (id) on delete restrict,   -- a staff member (S3)
  reason      text not null check (char_length(reason) >= 10),
  decided_at  timestamptz not null default now()
);
create index source_decisions_source_idx on public.source_decisions (source_id, decided_at desc);
comment on table public.source_decisions is
  'ps209: who switched an own source on, changed its markets or reopened it, when and why. Append-only; kept 7 years.';

-- S9 (table) --------------------------------------------------------------------------------------
create table public.own_import_blocks (
  id                   uuid primary key default gen_random_uuid(),
  scope                text not null check (scope in ('item', 'platform')),
  platform             text not null check (platform in ('google_maps', 'instagram', 'tiktok', 'facebook', 'web', 'other')),
  external_id          text,
  place_id             uuid,
  event_id             uuid,
  item_kind            text check (item_kind in ('place', 'event', 'trend')),
  takedown_request_id  uuid references public.takedown_requests (id) on delete set null,
  created_by           uuid,
  created_at           timestamptz not null default now(),
  check (scope <> 'item' or external_id is not null or place_id is not null or event_id is not null)
);
create index own_import_blocks_platform_idx on public.own_import_blocks (platform, scope);
create index own_import_blocks_place_idx on public.own_import_blocks (place_id) where place_id is not null;
create index own_import_blocks_event_idx on public.own_import_blocks (event_id) where event_id is not null;
comment on table public.own_import_blocks is
  'ps209: taken-down own-data items and platforms. Keys only, never content. Append-only; outlives a purge.';

-- Append-only: no update, no delete (the same rule as B08's discovery history).
create or replace function private.ps209_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = '55000';
end $$;
create trigger source_decisions_append_only before update or delete on public.source_decisions
  for each row execute function private.ps209_append_only();
create trigger own_import_blocks_append_only before update or delete on public.own_import_blocks
  for each row execute function private.ps209_append_only();

-- Is a platform blocked as a whole (a platform's notice, plan/20 section 6.3)?
create or replace function private.own_platform_blocked(p_platform text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.own_import_blocks b where b.scope = 'platform' and b.platform = p_platform)
$$;

-- S4 ----------------------------------------------------------------------------------------------
-- The reason a door gives for its change. `admin_source_update` and `own-import` set it with
-- set_config('tonightly.decision_reason', <reason>, true) inside the same transaction.
create or replace function private.ps209_decision_reason() returns text
language sql stable set search_path = '' as $$
  select nullif(btrim(coalesce(current_setting('tonightly.decision_reason', true), '')), '')
$$;

-- Is this person a founder, an active user with the founder role in staff_roles (S4)? A UUID that
-- a connection merely sets in `tonightly.actor` does not count: it must be on the staff list.
create or replace function private.ps209_is_founder(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null and exists (
    select 1 from public.staff_roles r join public.users u on u.id = r.user_id
     where r.user_id = p_user and r.role = 'founder' and u.status = 'active')
$$;

-- A new own source is created paused and off in every market.
create or replace function private.sources_own_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.type = 'own' and (not new.paused or new.market_switches <> '{}'::jsonb) then
    raise exception 'a new own source must start paused with no market switched on' using errcode = '55000';
  end if;
  return new;
end $$;
create trigger sources_own_insert before insert on public.sources
  for each row execute function private.sources_own_insert();

create or replace function private.sources_own_decision() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := private.actor();
  why text := private.ps209_decision_reason();
  plat text;
  last_purge timestamptz;
  last_reopen timestamptz;
  turning_on boolean;
begin
  if (old.type = 'own') <> (new.type = 'own') then
    raise exception 'a source cannot change into or out of type own' using errcode = '55000';
  end if;
  if new.type <> 'own' then
    return new;
  end if;
  turning_on := (old.paused and not new.paused) or (old.opted_out and not new.opted_out);
  if turning_on or new.market_switches is distinct from old.market_switches then
    if not private.ps209_is_founder(who) or why is null or char_length(why) < 10 then
      raise exception 'switching an own source on or changing its markets needs the founder and a reason of 10 or more characters'
        using errcode = '55000';
    end if;
    if jsonb_typeof(new.market_switches) <> 'object' or exists (
         select 1 from jsonb_each(new.market_switches) m
          where jsonb_typeof(m.value) <> 'boolean' or not (m.key ~ '^[A-Z]{2}$' or m.key ~ '^city:[a-z0-9-]+$')) then
      raise exception 'market switches are {"KE": true} or {"city:<slug>": false}' using errcode = '22023';
    end if;
  end if;
  if turning_on then
    select o.platform into plat from public.own_sources o where o.source_id = new.id;
    if plat is null then
      raise exception 'own source % has no own_sources row', new.key using errcode = '55000';
    end if;
    if private.own_platform_blocked(plat) then
      raise exception 'platform % is blocked by a takedown; no own source for it can be switched on', plat
        using errcode = '55000';
    end if;
    select max(started_at) into last_purge from public.purge_runs where source_id = new.id;
    select max(decided_at) into last_reopen from public.source_decisions
     where source_id = new.id and action = 'reopen_purged';
    if last_purge is not null and (last_reopen is null or last_reopen < last_purge) then
      raise exception 'own source % was purged; switching it on needs a reopen_purged decision first', new.key
        using errcode = '55000';
    end if;
    insert into public.source_decisions (source_id, action, detail, decided_by, reason)
    values (new.id, 'on', jsonb_build_object('paused', new.paused, 'opted_out', new.opted_out), who, why);
  end if;
  if new.market_switches is distinct from old.market_switches then
    insert into public.source_decisions (source_id, action, detail, decided_by, reason)
    values (new.id, 'market', jsonb_build_object('from', old.market_switches, 'to', new.market_switches), who, why);
  end if;
  -- Switching off never needs a reason (anyone allowed may stop a source at once); it is recorded
  -- when a person is named.
  if (new.paused and not old.paused) and who is not null
     and exists (select 1 from public.users u where u.id = who) then
    insert into public.source_decisions (source_id, action, detail, decided_by, reason)
    values (new.id, 'off', '{}'::jsonb, who, coalesce(case when char_length(why) >= 10 then why end,
                                                       'switched off (no reason given)'));
  end if;
  return new;
end $$;
create trigger sources_own_decision before update of paused, opted_out, market_switches, type on public.sources
  for each row execute function private.sources_own_decision();

-- B21's console door: the same function, now passing its reason to the S4 trigger. Unchanged
-- otherwise (b21_01_admin_actions.sql, section 10).
create or replace function private.admin_source_update(p_actor uuid, p_source uuid, p_changes jsonb, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  s public.sources;
  m jsonb;
begin
  perform private.admin_check_keys(p_changes, array['paused', 'opted_out', 'human_only', 'risk_tier', 'schedule', 'market_switches']);
  select * into s from public.sources where id = p_source for update;
  if not found then
    raise exception 'source not found' using errcode = 'P0002';
  end if;
  if s.key = 'staff' then
    raise exception 'the staff source cannot be changed here' using errcode = '22023';
  end if;
  if v_role <> 'founder' and (
       (s.paused and p_changes -> 'paused' = 'false'::jsonb)
    or (s.opted_out and p_changes -> 'opted_out' = 'false'::jsonb)
    or p_changes ? 'market_switches') then
    raise exception 'only the founder can turn a source back on or change its market switches' using errcode = '42501';
  end if;
  if p_changes ? 'risk_tier' and (jsonb_typeof(p_changes -> 'risk_tier') <> 'number'
       or (p_changes ->> 'risk_tier')::numeric not in (1, 2, 3, 4)) then
    raise exception 'risk tier is 1 to 4' using errcode = '22023';
  end if;
  if p_changes ? 'market_switches' and jsonb_typeof(p_changes -> 'market_switches') <> 'object' then
    raise exception 'market switches must be an object' using errcode = '22023';
  end if;
  foreach m in array array[p_changes -> 'paused', p_changes -> 'opted_out', p_changes -> 'human_only'] loop
    if m is not null and jsonb_typeof(m) <> 'boolean' then
      raise exception 'paused, opted_out and human_only are yes or no' using errcode = '22023';
    end if;
  end loop;
  perform set_config('tonightly.decision_reason', reason, true);
  m := to_jsonb(s) || p_changes;
  update public.sources set paused = (m ->> 'paused')::boolean, opted_out = (m ->> 'opted_out')::boolean,
         human_only = (m ->> 'human_only')::boolean, risk_tier = (m ->> 'risk_tier')::smallint,
         schedule = m ->> 'schedule', market_switches = m -> 'market_switches'
   where id = p_source;
  perform set_config('tonightly.decision_reason', '', true);
  perform private.admin_log('source.update', 'sources', p_source::text, v_role,
    jsonb_build_object('changes', p_changes, 'reason', reason, 'key', s.key));
  return jsonb_build_object('id', p_source);
end $$;

-- Rights ------------------------------------------------------------------------------------------
alter table public.own_sources enable row level security;
alter table public.source_decisions enable row level security;
alter table public.own_import_blocks enable row level security;
create policy own_sources_staff_read on public.own_sources for select to authenticated
  using (private.is_staff(array['ops', 'curator', 'founder']));
create policy source_decisions_staff_read on public.source_decisions for select to authenticated
  using (private.is_staff(array['ops', 'curator', 'founder']));
create policy own_import_blocks_staff_read on public.own_import_blocks for select to authenticated
  using (private.is_staff(array['ops', 'curator', 'founder']));
revoke all on public.own_sources, public.source_decisions, public.own_import_blocks from anon, authenticated;
grant select on public.own_sources, public.source_decisions, public.own_import_blocks to authenticated;
grant all on public.own_sources, public.source_decisions, public.own_import_blocks to service_role;

revoke execute on function private.own_sources_check(), private.ps209_append_only(), private.own_platform_blocked(text),
  private.ps209_decision_reason(), private.sources_own_insert(), private.sources_own_decision(),
  private.ps209_is_founder(uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.own_platform_blocked(text) to service_role;
