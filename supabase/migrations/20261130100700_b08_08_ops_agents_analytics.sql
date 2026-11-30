-- B08 schema v1, part 8: verification, takedown and data operations; agent runs and audit;
-- analytics intake (plan/02 sections 10, 11 and 12).
-- B02's discovery_* tables (on its branch, not merged yet) map onto these at merge time; see
-- STATUS.md. Nothing here is readable by members; staff read through their roles.

-- Verification, takedown and data operations ---------------------------------------------------

create table public.discovery_runs (
  id              uuid primary key default gen_random_uuid(),
  source_id       uuid not null references public.sources (id) on delete restrict,
  started_at      timestamptz not null default now(),
  finished_at     timestamptz,
  fetched         integer not null default 0,
  new_count       integer not null default 0,
  changed         integer not null default 0,
  errors          integer not null default 0,
  cost_micro_usd  bigint not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index discovery_runs_source_idx on public.discovery_runs (source_id, started_at);

create table public.candidates (
  id                uuid primary key default gen_random_uuid(),
  kind              text not null check (kind in ('place', 'event', 'venue_change', 'deal')),
  fields            jsonb not null,                 -- normalised fields, fixed shape
  evidence          jsonb not null default '{}'::jsonb,
  source_id         uuid not null references public.sources (id) on delete restrict,
  fetched_at        timestamptz not null default now(),
  confidence        real check (confidence between 0 and 1),
  confidence_parts  jsonb not null default '{}'::jsonb,
  match_id          uuid,
  match_score       real,
  decision          text check (decision in ('auto_published', 'queued', 'held', 'rejected', 'merged')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index candidates_decision_idx on public.candidates (decision, created_at);
create index candidates_source_idx on public.candidates (source_id);

create table public.verification_queue (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid references public.candidates (id) on delete set null,   -- queue rows outlive candidates
  reason_codes  text[] not null check (reason_codes <@ array['mid_confidence', 'new_venue', 'opening_soon', 'closure',
                  'new_source', 'payment_to_personal_number', 'age_18_imagery', 'private_party_like', 'children',
                  'free_at_new_venue', 'paid_business_event_unknown_organiser', 'government_or_brand_claim',
                  'finder_write_back', 'user_report']::text[]),
  urgent        boolean not null default false,           -- starts within 48 hours
  due_by        timestamptz not null,
  assigned_to   uuid,
  state         text not null default 'open' check (state in ('open', 'assigned', 'decided')),
  decision      text check (decision in ('publish', 'edit_publish', 'reject', 'merge', 'hold')),
  decided_by    uuid,
  decided_at    timestamptz,
  edit_diff     jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index verification_queue_work_idx on public.verification_queue (state, urgent, due_by);

create table public.spot_checks (
  id          uuid primary key default gen_random_uuid(),
  item_table  text not null check (item_table in ('places', 'events', 'venue_changes', 'deals')),
  item_id     uuid not null,
  source_id   uuid references public.sources (id) on delete restrict,
  sampled_at  timestamptz not null default now(),
  checked_by  uuid,
  correct     boolean,
  error_type  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index spot_checks_source_idx on public.spot_checks (source_id);

create table public.merges (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('place', 'event')),
  kept_id     uuid not null,
  merged_id   uuid not null,
  score       real,
  by_staff    uuid,                          -- null means automatic
  undone_at   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index merges_kept_idx on public.merges (kept_id);

create table public.field_reports (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references public.users (id) on delete set null,
  target_table  text not null check (target_table in ('places', 'events')),
  target_id     uuid not null,
  field         text,
  claim         text not null check (claim in ('closed', 'moved', 'wrong_hours', 'wrong_price', 'cancelled', 'safety')),
  trust_weight  real not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index field_reports_target_idx on public.field_reports (target_table, target_id);

-- The 24-hour promise: due_at is always received_at + 24 hours.
create table public.takedown_requests (
  id                     uuid primary key default gen_random_uuid(),
  channel                text not null check (channel in ('listing_button', 'email', 'site_form', 'whatsapp', 'legal', 'venue_page')),
  requester_contact_enc  bytea,                          -- encrypted by the API
  requester_verified     boolean not null default false,
  scope                  text not null check (scope in ('item', 'source', 'venue', 'all_from_domain')),
  targets                jsonb not null default '[]'::jsonb,
  legal_notice           boolean not null default false,
  received_at            timestamptz not null default now(),
  due_at                 timestamptz not null,
  hidden_at              timestamptz,
  state                  text not null default 'received' check (state in ('received', 'hidden', 'removed', 'corrected', 'rejected', 'escalated')),
  decided_by             uuid,
  decision_reason        text,
  reply_sent             boolean not null default false,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  check (state <> 'rejected' or decision_reason is not null)
);
create index takedown_requests_work_idx on public.takedown_requests (state, due_at);

create or replace function private.takedown_due() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.due_at := new.received_at + interval '24 hours';
  return new;
end $$;
create trigger takedown_requests_due before insert or update of received_at, due_at on public.takedown_requests
  for each row execute function private.takedown_due();

create table public.source_optouts (
  id          uuid primary key default gen_random_uuid(),
  pattern     text not null unique,           -- domain, handle or venue
  scope       text not null check (scope in ('domain', 'handle', 'venue', 'url')),
  since       timestamptz not null default now(),
  request_id  uuid references public.takedown_requests (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Anonymous. At least 20 users per cell before any outside use.
create table public.demand_signals (
  area_id               uuid not null references public.areas (id) on delete cascade,
  category              text not null check (public.is_category(category)),
  week                  date not null,
  unanswered_asks       integer not null default 0,
  saves_without_supply  integer not null default 0,
  booking_failures      integer not null default 0,
  example_intents       jsonb not null default '[]'::jsonb,    -- parsed intents, never raw text
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  primary key (area_id, category, week)
);

-- Proof for every purge: rows removed per table, listings hidden, time taken.
create table public.purge_runs (
  id                   uuid primary key default gen_random_uuid(),
  source_id            uuid not null references public.sources (id) on delete restrict,
  takedown_request_id  uuid references public.takedown_requests (id) on delete set null,
  requested_by         uuid,
  started_at           timestamptz not null default now(),
  finished_at          timestamptz,
  report               jsonb not null default '{}'::jsonb,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- Items the warehouse must tombstone in its current tables on the next export.
create table public.warehouse_tombstones (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('place', 'event', 'user', 'source_rows')),
  target_id   uuid not null,
  source_id   uuid,
  reason      text not null,
  exported_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Agent runs and audit -------------------------------------------------------------------------

create table public.agent_runs (
  id              uuid primary key default gen_random_uuid(),
  agent           text not null check (agent in ('finder', 'suggest', 'booking', 'plan_manager', 'take_helper',
                    'extraction', 'moderation')),
  user_id         uuid references public.users (id) on delete set null,
  plan_id         uuid references public.plans (id) on delete set null,
  trigger         text not null,
  level_used      smallint check (level_used between 1 and 3),
  model_tiers     text[] not null default '{}',
  tokens_in       integer not null default 0,
  tokens_out      integer not null default 0,
  tool_calls      integer not null default 0,
  cost_micro_usd  bigint not null default 0,
  latency_ms      integer,
  outcome         text,
  prompt_version  text,
  parsed_intent   jsonb,
  started_at      timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index agent_runs_user_idx on public.agent_runs (user_id, started_at);
create index agent_runs_agent_idx on public.agent_runs (agent, started_at);

create table public.ask_texts (
  run_id      uuid primary key references public.agent_runs (id) on delete cascade,
  body        text not null,                -- dropped after 90 days
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.agent_tool_calls (
  id              uuid primary key default gen_random_uuid(),
  run_id          uuid not null references public.agent_runs (id) on delete cascade,
  tool            text not null,
  args_digest     text,
  result_digest   text,
  result_ids      uuid[] not null default '{}',
  cost_micro_usd  bigint not null default 0,
  latency_ms      integer,
  error           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index agent_tool_calls_run_idx on public.agent_tool_calls (run_id);

-- The audit row for any step that messages a venue, changes a booking or touches a payment.
-- Insert only, hash-chained, kept 7 years [A]. IDs and digests, never message bodies.
create table public.agent_actions (
  seq          bigint primary key,      -- set by the chain trigger, in commit order
  run_id           uuid,
  actor            text not null,                      -- agent name, 'staff' or 'system'
  on_behalf_of     uuid,
  action           text not null,
  target_table     text,
  target_id        uuid,
  approval_id      uuid,
  request_digest   text,
  response_digest  text,
  result           text not null check (result in ('done', 'refused', 'failed')),
  refusal_reason   text,
  cost_micro_usd   bigint not null default 0,
  created_at       timestamptz not null default now(),
  prev_hash        bytea not null,
  row_hash         bytea not null
);
create index agent_actions_target_idx on public.agent_actions (target_id);
create index agent_actions_behalf_idx on public.agent_actions (on_behalf_of, created_at);
select private.make_audit('agent_actions');

create table public.agent_pauses (
  id          uuid primary key default gen_random_uuid(),
  scope       text not null check (scope in ('agent', 'venue', 'city', 'all')),
  target      text,                            -- agent name, place id or city slug
  set_by      uuid not null,
  reason      text not null,
  until       timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((scope = 'all') = (target is null))
);
create index agent_pauses_scope_idx on public.agent_pauses (scope, target);

create table public.usage_counters (
  user_id         uuid not null references public.users (id) on delete cascade,
  day             date not null,
  meter           text not null check (meter in ('asks', 'live_asks', 'large_turns', 'pages')),
  count           integer not null default 0,
  cost_micro_usd  bigint not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (user_id, day, meter)
);

create table public.budget_days (
  day             date not null,
  service         text not null,
  spend_micro_usd bigint not null default 0,
  cap_micro_usd   bigint not null,
  breaker_state   text not null default 'ok' check (breaker_state in ('ok', 'warn_70', 'tripped')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (day, service)
);

create table public.answer_cache (
  id          uuid primary key default gen_random_uuid(),
  key         text not null unique,            -- intent, area, date window, budget band
  result_ids  uuid[] not null default '{}',
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.page_cache (
  id              uuid primary key default gen_random_uuid(),
  url_hash        text not null unique,
  source_id       uuid references public.sources (id) on delete cascade,
  content_hash    text,
  extracted       jsonb,
  fetched_at      timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.eval_runs (
  id              uuid primary key default gen_random_uuid(),
  suite           text not null,
  commit_sha      text not null,
  provider_tier   text not null,
  pass_rate       real check (pass_rate between 0 and 1),
  cost_micro_usd  bigint not null default 0,
  failures        jsonb not null default '[]'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index eval_runs_suite_idx on public.eval_runs (suite, created_at);

-- Analytics intake -----------------------------------------------------------------------------
-- No names, numbers or exact coordinates. Partitioned by day; 30 days in Postgres.
create table public.events_raw (
  id              uuid not null default gen_random_uuid(),
  pseudo_user_id  uuid,
  session_id      uuid,
  name            text not null check (name ~ '^[a-z0-9_.]+$'),
  occurred_at     timestamptz not null,
  platform        text check (platform in ('ios', 'android', 'web', 'whatsapp')),
  app_version     text,
  city_id         uuid,
  area_id         uuid,
  screen          text,
  place_id        uuid,
  event_id        uuid,
  plan_id         uuid,
  properties      jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (id, occurred_at)
) partition by range (occurred_at);
create index events_raw_name_time_idx on public.events_raw (name, occurred_at);
create table public.events_raw_default partition of public.events_raw default;

-- Creates the daily partitions (UTC days) from today to `days_ahead`. Rows that already landed in
-- the default partition for that day (a phone with its clock ahead) are moved in first, so the
-- attach cannot fail. The retention sweep calls it nightly.
create or replace function private.ensure_events_raw_partitions(days_ahead integer default 7) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  d date;
  lo timestamptz;
  hi timestamptz;
  part text;
  made integer := 0;
begin
  for d in select generate_series((now() at time zone 'UTC')::date, (now() at time zone 'UTC')::date + days_ahead,
                                  interval '1 day')::date loop
    part := 'events_raw_' || to_char(d, 'YYYYMMDD');
    lo := (d::text || ' 00:00:00+00')::timestamptz;
    hi := ((d + 1)::text || ' 00:00:00+00')::timestamptz;
    if to_regclass('public.' || part) is null then
      execute format('create table public.%I (like public.events_raw including defaults including constraints)', part);
      execute format('insert into public.%I select * from public.events_raw_default where occurred_at >= $1 and occurred_at < $2', part)
        using lo, hi;
      delete from public.events_raw_default where occurred_at >= lo and occurred_at < hi;
      execute format('alter table public.events_raw attach partition public.%I for values from (%L) to (%L)', part, lo, hi);
      execute format('alter table public.%I enable row level security', part);
      made := made + 1;
    end if;
  end loop;
  return made;
end $$;

-- Drops day partitions older than `keep_days` and old rows in the default partition.
create or replace function private.drop_old_events_raw(keep_days integer default 30) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  part record;
  n bigint := 0;
  m bigint;
begin
  for part in
    select c.relname from pg_inherits i
    join pg_class c on c.oid = i.inhrelid join pg_class p on p.oid = i.inhparent
    where p.relname = 'events_raw' and c.relname ~ '^events_raw_[0-9]{8}$'
      and to_date(right(c.relname, 8), 'YYYYMMDD') < (now() at time zone 'UTC')::date - keep_days
  loop
    execute format('select count(*) from public.%I', part.relname) into m;
    execute format('drop table public.%I', part.relname);
    n := n + m;
  end loop;
  delete from public.events_raw_default where occurred_at < now() - make_interval(days => keep_days);
  get diagnostics m = row_count;
  return n + m;
end $$;

select private.ensure_events_raw_partitions(7);

-- Pseudonymous IDs: a separate schema the app roles cannot even see.
create schema if not exists pseudo;
revoke all on schema pseudo from public, anon, authenticated;
create table pseudo.pseudonym_keys (
  user_id     uuid primary key references public.users (id) on delete cascade,
  pseudo_id   uuid not null unique default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table pseudo.pseudonym_keys enable row level security;
grant usage on schema pseudo to service_role;
grant select, insert, update, delete on pseudo.pseudonym_keys to service_role;

-- Row-level security ---------------------------------------------------------------------------

alter table public.discovery_runs       enable row level security;
alter table public.candidates           enable row level security;
alter table public.verification_queue   enable row level security;
alter table public.spot_checks          enable row level security;
alter table public.merges               enable row level security;
alter table public.field_reports        enable row level security;
alter table public.takedown_requests    enable row level security;
alter table public.source_optouts       enable row level security;
alter table public.demand_signals       enable row level security;
alter table public.purge_runs           enable row level security;
alter table public.warehouse_tombstones enable row level security;
alter table public.agent_runs           enable row level security;
alter table public.ask_texts            enable row level security;
alter table public.agent_tool_calls     enable row level security;
alter table public.agent_actions        enable row level security;
alter table public.agent_pauses         enable row level security;
alter table public.usage_counters       enable row level security;
alter table public.budget_days          enable row level security;
alter table public.answer_cache         enable row level security;
alter table public.page_cache           enable row level security;
alter table public.eval_runs            enable row level security;
alter table public.events_raw           enable row level security;
alter table public.events_raw_default   enable row level security;

create policy discovery_runs_staff on public.discovery_runs for select to authenticated using (private.is_staff());
create policy candidates_staff on public.candidates for select to authenticated using (private.is_staff(array['curator', 'ops', 'founder']));
create policy verification_queue_staff on public.verification_queue for select to authenticated using (private.is_staff(array['curator', 'ops', 'founder']));
create policy spot_checks_staff on public.spot_checks for select to authenticated using (private.is_staff(array['curator', 'ops', 'founder']));
create policy merges_staff on public.merges for select to authenticated using (private.is_staff(array['curator', 'ops', 'founder']));
create policy field_reports_read on public.field_reports for select to authenticated
  using (user_id = auth.uid() or private.is_staff(array['curator', 'ops', 'founder']));
create policy takedown_requests_staff on public.takedown_requests for select to authenticated using (private.is_staff(array['curator', 'ops', 'founder']));
create policy source_optouts_staff on public.source_optouts for select to authenticated using (private.is_staff());
create policy demand_signals_staff on public.demand_signals for select to authenticated using (private.is_staff(array['ops', 'founder']));
create policy purge_runs_staff on public.purge_runs for select to authenticated using (private.is_staff(array['ops', 'founder']));
create policy agent_runs_staff on public.agent_runs for select to authenticated using (private.is_staff(array['ops', 'founder']));
create policy ask_texts_staff on public.ask_texts for select to authenticated using (private.is_staff(array['founder']));
create policy agent_tool_calls_staff on public.agent_tool_calls for select to authenticated using (private.is_staff(array['ops', 'founder']));
create policy agent_actions_staff on public.agent_actions for select to authenticated using (private.is_staff(array['ops', 'founder']));
create policy agent_pauses_staff on public.agent_pauses for select to authenticated using (private.is_staff());
create policy usage_counters_own on public.usage_counters for select to authenticated using (user_id = auth.uid());
create policy budget_days_staff on public.budget_days for select to authenticated using (private.is_staff(array['ops', 'founder']));
create policy eval_runs_staff on public.eval_runs for select to authenticated using (private.is_staff());
-- answer_cache, page_cache, warehouse_tombstones, events_raw: service key only (no policy).

grant select on public.discovery_runs, public.candidates, public.verification_queue, public.spot_checks,
  public.merges, public.field_reports, public.takedown_requests, public.source_optouts, public.demand_signals,
  public.purge_runs, public.agent_runs, public.ask_texts, public.agent_tool_calls, public.agent_actions,
  public.agent_pauses, public.usage_counters, public.budget_days, public.eval_runs to authenticated;

-- "What Tilly did": a user's own agent history, without digests or costs.
create view public.my_agent_actions with (security_barrier = true) as
  select a.seq, a.actor, a.action, a.target_table, a.target_id, a.result, a.refusal_reason, a.created_at
  from public.agent_actions a
  where auth.uid() is not null and a.on_behalf_of = auth.uid();
grant select on public.my_agent_actions to authenticated;
