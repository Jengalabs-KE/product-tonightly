-- B08 schema v1, part 9: purge by source, winning values, review-text switch, retention sweep,
-- account deletion and data export (plan/02 section 14, plan/03 section 11).
-- Every function here runs with the service key only (the worker, the API or ops).

-- updated_at on every table that has it -------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select c.relname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'updated_at' and not a.attisdropped
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
      and not exists (select 1 from pg_trigger t where t.tgrelid = c.oid and t.tgname = c.relname || '_touch')
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()',
                   r.relname || '_touch', r.relname);
  end loop;
end $$;

-- Winning values ---------------------------------------------------------------------------------
-- The value shown is the winner among place_field_values: venue claim, our checks, open data,
-- partner, public page, vendor; then higher confidence, then newer. Losers stay, so a purge never
-- leaves a hole where another source exists.

create or replace function private.place_field_columns() returns text[]
language sql immutable set search_path = '' as $$
  select array['name', 'category', 'subcategory', 'location', 'address', 'locality', 'country', 'phone',
               'whatsapp', 'website', 'instagram', 'hours', 'status', 'opens_on', 'price_band',
               'price_per_head_minor', 'currency', 'booking_method', 'group_capacity', 'age_limit', 'description']
$$;

-- Recomputes winners for one place. `lost_fields` are fields that had values from a purged source:
-- with no value left, a nullable column is cleared; a required one (name, category, location)
-- hides the place instead. Returns true if the place was hidden.
create or replace function private.recompute_place_fields(p uuid, lost_fields text[] default '{}')
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  f text;
  v jsonb;
  hide boolean := false;
begin
  update public.place_field_values set is_current = false where place_id = p and is_current;
  update public.place_field_values v set is_current = true
    from (select id, row_number() over (partition by field
                   order by private.licence_rank(licence_class), confidence desc nulls last, fetched_at desc) as rn
          from public.place_field_values where place_id = p) r
   where r.id = v.id and r.rn = 1;

  foreach f in array private.place_field_columns() loop
    select value into v from public.place_field_values where place_id = p and field = f and is_current;
    if found then
      execute format('update public.places set %1$I = (jsonb_populate_record(null::public.places, jsonb_build_object(%2$L, $1))).%1$I
                      where id = $2 and %1$I is distinct from (jsonb_populate_record(null::public.places, jsonb_build_object(%2$L, $1))).%1$I',
                     f, f) using v, p;
    elsif f = any (lost_fields) then
      if f in ('name', 'category', 'location') then
        hide := true;
      else
        execute format('update public.places set %I = null where id = $1', f) using p;
      end if;
    end if;
  end loop;

  if hide then
    update public.places set listing_status = 'hidden' where id = p and listing_status = 'live';
  end if;
  return hide;
end $$;

-- Purge by source ------------------------------------------------------------------------------
-- Stops reads at once (paused), deletes every row that came from the source, recomputes winners,
-- hides listings with no source left, clears embeddings and cached answers, tombstones the
-- warehouse rows, and returns a report kept in purge_runs and the audit log.
create or replace function private.purge_source(p_source uuid, p_takedown uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  src_key text;
  run uuid;
  t0 timestamptz := clock_timestamp();
  n bigint;
  rep jsonb := '{}'::jsonb;
  places_hit uuid[];
  events_hit uuid[];
  lost record;
  hidden_by_field integer := 0;
  places_hidden bigint;
  events_hidden bigint;
begin
  select key into src_key from public.sources where id = p_source;
  if src_key is null then
    raise exception 'no source %', p_source;
  end if;

  update public.sources set paused = true where id = p_source;
  insert into public.purge_runs (source_id, takedown_request_id, requested_by)
  values (p_source, p_takedown, private.actor()) returning id into run;

  select coalesce(array_agg(distinct place_id), '{}') into places_hit from (
    select place_id from public.place_field_values where source_id = p_source
    union select place_id from public.place_ratings_external where source_id = p_source
    union select place_id from public.place_review_excerpts where source_id = p_source
    union select place_id from public.place_photos where source_id = p_source
    union select place_id from public.place_sources where source = src_key
    union select place_id from public.place_external_ids where system = src_key) s;
  select coalesce(array_agg(distinct event_id), '{}') into events_hit
    from public.event_sources where source_id = p_source;

  -- Which (place, field) pairs lose a value.
  if to_regclass('pg_temp.purge_lost') is not null then drop table pg_temp.purge_lost; end if;
  create temp table purge_lost on commit drop as
    select place_id, array_agg(distinct field) as fields
    from public.place_field_values where source_id = p_source group by place_id;

  delete from public.place_field_values where source_id = p_source;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('place_field_values', n);
  delete from public.place_ratings_external where source_id = p_source;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('place_ratings_external', n);
  delete from public.place_review_excerpts where source_id = p_source;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('place_review_excerpts', n);
  delete from public.event_sources where source_id = p_source;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('event_sources', n);
  delete from public.place_sources where source = src_key;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('place_sources', n);
  delete from public.place_photos where source_id = p_source;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('place_photos', n);
  delete from public.place_external_ids where system = src_key;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('place_external_ids', n);
  update public.places set source_ids = source_ids - src_key where id = any (places_hit) and source_ids ? src_key;
  delete from public.candidates where source_id = p_source;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('candidates', n);
  delete from public.page_cache where source_id = p_source;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('page_cache', n);
  update public.deals set listing_status = 'removed' where source_id = p_source and listing_status <> 'removed';
  get diagnostics n = row_count; rep := rep || jsonb_build_object('deals_removed', n);

  for lost in select place_id, fields from purge_lost loop
    if private.recompute_place_fields(lost.place_id, lost.fields) then
      hidden_by_field := hidden_by_field + 1;
    end if;
  end loop;

  -- Listings with no source left are hidden, not broken.
  update public.places p set listing_status = 'hidden'
   where p.id = any (places_hit) and p.listing_status = 'live'
     and not exists (select 1 from public.place_sources s where s.place_id = p.id)
     and not exists (select 1 from public.place_field_values v where v.place_id = p.id);
  get diagnostics places_hidden = row_count;
  update public.events e set listing_status = 'hidden'
   where e.id = any (events_hit) and e.listing_status = 'live'
     and not exists (select 1 from public.event_sources s where s.event_id = e.id);
  get diagnostics events_hidden = row_count;

  -- Search text is a generated column and rebuilds itself; embeddings are cleared for re-embedding.
  update public.places set embedding = null where id = any (places_hit) and embedding is not null;
  update public.events set embedding = null where id = any (events_hit) and embedding is not null;
  delete from public.answer_cache where result_ids && (places_hit || events_hit);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('answer_cache', n);

  insert into public.warehouse_tombstones (kind, target_id, source_id, reason)
  select 'source_rows', x, p_source, 'purge_source' from unnest(places_hit || events_hit) as x;

  rep := rep || jsonb_build_object(
    'source', src_key,
    'places_affected', cardinality(places_hit),
    'events_affected', cardinality(events_hit),
    'places_hidden', places_hidden + hidden_by_field,
    'events_hidden', events_hidden,
    'seconds', round(extract(epoch from clock_timestamp() - t0)::numeric, 3));
  update public.purge_runs set finished_at = clock_timestamp(), report = rep where id = run;
  perform private.log('purge_source', 'sources', p_source::text, rep);
  return rep;
end $$;

-- Review-text switch: read-time hiding is in the excerpts policy (part 3). This follow-up job
-- deletes excerpts in markets where the switch is off.
create or replace function private.delete_switched_off_excerpts() returns bigint
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  delete from public.place_review_excerpts e where not private.review_text_on(e.place_id, e.market);
  get diagnostics n = row_count;
  return n;
end $$;

-- Audit tables: remove rows past 7 years, oldest first, leaving an anchor for the chain check.
create or replace function private.trim_audit(tbl text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  last_seq bigint;
  last_hash bytea;
  n bigint := 0;
begin
  execute format('select seq, row_hash from public.%I where created_at < now() - interval ''7 years''
                  order by seq desc limit 1', tbl) into last_seq, last_hash;
  if last_seq is null then
    return 0;
  end if;
  perform set_config('tonightly.audit_retention', 'on', true);
  execute format('delete from public.%I where seq <= $1', tbl) using last_seq;
  get diagnostics n = row_count;
  perform set_config('tonightly.audit_retention', 'off', true);
  insert into public.audit_anchors (table_name, last_seq, last_hash, rows_removed) values (tbl, last_seq, last_hash, n);
  return n;
end $$;

-- Retention sweep --------------------------------------------------------------------------------
-- Applies every "kept for" rule in plan/02 nightly. Returns rows removed (or cleared) per table.
create or replace function private.retention_sweep() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  report jsonb := '{}'::jsonb;
  n bigint;
  part record;
begin
  -- Places and sources
  update public.place_sources set raw_facts = '{}'::jsonb
   where fetched_at < now() - interval '24 months' and raw_facts <> '{}'::jsonb;
  get diagnostics n = row_count; report := report || jsonb_build_object('place_sources.raw_facts', n);
  report := report || jsonb_build_object('place_review_excerpts', private.delete_switched_off_excerpts());
  delete from public.menus m using (
    select id, row_number() over (partition by place_id order by fetched_at desc) as rn from public.menus) r
   where m.id = r.id and r.rn > 5;
  get diagnostics n = row_count; report := report || jsonb_build_object('menus', n);
  delete from public.deals where valid_to < current_date - interval '12 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('deals', n);
  delete from public.venue_claims where ended_at < now() - interval '7 years';
  get diagnostics n = row_count; report := report || jsonb_build_object('venue_claims', n);
  delete from public.venue_messaging_optins where opted_out_at < now() - interval '7 years';
  get diagnostics n = row_count; report := report || jsonb_build_object('venue_messaging_optins', n);

  -- Events
  update public.event_submissions set poster_path = null
   where poster_path is not null and not consent_reuse_poster and decided_at < now() - interval '30 days';
  get diagnostics n = row_count; report := report || jsonb_build_object('event_submissions.poster_path', n);

  -- People
  delete from public.devices where last_seen < now() - interval '90 days';
  get diagnostics n = row_count; report := report || jsonb_build_object('devices', n);
  delete from public.data_requests where created_at < now() - interval '3 years';
  get diagnostics n = row_count; report := report || jsonb_build_object('data_requests', n);
  perform set_config('tonightly.audit_retention', 'on', true);
  delete from public.consents where created_at < now() - interval '7 years';
  get diagnostics n = row_count; report := report || jsonb_build_object('consents', n);
  delete from public.user_approvals where created_at < now() - interval '7 years';
  get diagnostics n = row_count; report := report || jsonb_build_object('user_approvals', n);
  perform set_config('tonightly.audit_retention', 'off', true);

  -- Plans (private needs first: they go 30 days after the date, the Plan after 12 months)
  delete from public.plan_private_needs n2 using public.plans p
   where p.id = n2.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - 30;
  get diagnostics n = row_count; report := report || jsonb_build_object('plan_private_needs', n);
  delete from public.party_rsvps r using public.plans p
   where p.id = r.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - 90;
  get diagnostics n = row_count; report := report || jsonb_build_object('party_rsvps', n);
  update public.party_details d set questions = '[]'::jsonb from public.plans p
   where p.id = d.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - 90 and d.questions <> '[]'::jsonb;
  delete from public.plans
   where not saved_as_memory and coalesce(plan_date, created_at::date) < current_date - interval '12 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('plans', n);

  -- Bookings and payments
  update public.booking_messages set body = null where body is not null and created_at < now() - interval '90 days';
  get diagnostics n = row_count; report := report || jsonb_build_object('booking_messages.body', n);
  delete from public.bookings where created_at < now() - interval '24 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('bookings', n);
  delete from public.job_timers where fired_at < now() - interval '30 days';
  get diagnostics n = row_count; report := report || jsonb_build_object('job_timers', n);
  delete from public.square_ups where created_at < now() - interval '24 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('square_ups', n);
  delete from public.refunds where created_at < now() - interval '7 years';
  get diagnostics n = row_count; report := report || jsonb_build_object('refunds', n);
  delete from public.payment_intents i where created_at < now() - interval '7 years'
   and not exists (select 1 from public.refunds r where r.intent_id = i.id);
  get diagnostics n = row_count; report := report || jsonb_build_object('payment_intents', n);

  -- Takes and social
  delete from public.take_drafts where created_at < now() - interval '7 days';
  get diagnostics n = row_count; report := report || jsonb_build_object('take_drafts', n);
  delete from public.visits where visit_date < current_date - interval '24 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('visits', n);
  delete from public.reports where created_at < now() - interval '3 years';
  get diagnostics n = row_count; report := report || jsonb_build_object('reports', n);
  delete from public.moderation_actions where created_at < now() - interval '3 years';
  get diagnostics n = row_count; report := report || jsonb_build_object('moderation_actions', n);

  -- Notifications and messaging
  delete from public.notifications where created_at < now() - interval '90 days';
  get diagnostics n = row_count; report := report || jsonb_build_object('notifications', n);
  update public.whatsapp_messages set body = null where body is not null and created_at < now() - interval '30 days';
  get diagnostics n = row_count; report := report || jsonb_build_object('whatsapp_messages.body', n);
  delete from public.whatsapp_messages where created_at < now() - interval '12 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('whatsapp_messages', n);
  delete from public.whatsapp_contacts where coalesce(last_inbound_at, created_at) < now() - interval '12 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('whatsapp_contacts', n);

  -- Verification and data operations
  delete from public.discovery_runs where started_at < now() - interval '12 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('discovery_runs', n);
  delete from public.candidates where (decision = 'held' and created_at < now() - interval '7 days')
                                   or created_at < now() - interval '12 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('candidates', n);
  delete from public.verification_queue where created_at < now() - interval '24 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('verification_queue', n);
  delete from public.spot_checks where created_at < now() - interval '24 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('spot_checks', n);
  delete from public.field_reports where created_at < now() - interval '12 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('field_reports', n);
  delete from public.takedown_requests where created_at < now() - interval '7 years';
  get diagnostics n = row_count; report := report || jsonb_build_object('takedown_requests', n);
  delete from public.purge_runs where created_at < now() - interval '7 years';
  get diagnostics n = row_count; report := report || jsonb_build_object('purge_runs', n);
  delete from public.warehouse_tombstones where exported_at < now() - interval '90 days';
  get diagnostics n = row_count; report := report || jsonb_build_object('warehouse_tombstones', n);

  -- Agents and caches
  delete from public.ask_texts where created_at < now() - interval '90 days';
  get diagnostics n = row_count; report := report || jsonb_build_object('ask_texts', n);
  delete from public.agent_runs where started_at < now() - interval '12 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('agent_runs', n);
  delete from public.usage_counters where day < current_date - interval '13 months';
  get diagnostics n = row_count; report := report || jsonb_build_object('usage_counters', n);
  delete from public.answer_cache where expires_at < now();
  get diagnostics n = row_count; report := report || jsonb_build_object('answer_cache', n);
  delete from public.page_cache where fetched_at < now() - interval '24 hours';
  get diagnostics n = row_count; report := report || jsonb_build_object('page_cache', n);

  -- Audit chains: 7 years, with an anchor
  report := report || jsonb_build_object(
    'agent_actions', private.trim_audit('agent_actions'),
    'booking_events', private.trim_audit('booking_events'),
    'payment_events', private.trim_audit('payment_events'),
    'audit_log', private.trim_audit('audit_log'));

  -- Analytics: 30 days in Postgres
  n := 0;
  for part in
    select c.relname from pg_inherits i
    join pg_class c on c.oid = i.inhrelid join pg_class p on p.oid = i.inhparent
    where p.relname = 'events_raw' and c.relname ~ '^events_raw_[0-9]{8}$'
      and to_date(right(c.relname, 8), 'YYYYMMDD') < current_date - 30
  loop
    execute format('drop table public.%I', part.relname);
    n := n + 1;
  end loop;
  report := report || jsonb_build_object('events_raw_partitions_dropped', n);
  delete from public.events_raw_default where occurred_at < now() - interval '30 days';
  get diagnostics n = row_count; report := report || jsonb_build_object('events_raw_default', n);
  perform private.ensure_events_raw_partitions(7);

  perform private.log('retention_sweep', null, null, report);
  return report;
end $$;

-- Opt-outs honoured: live listings whose sources match an opt-out pattern. Should return none.
create or replace function private.optout_violations()
returns table (kind text, item_id uuid, pattern text)
language sql stable security definer set search_path = '' as $$
  select 'event', e.id, o.pattern
  from public.events e
  join public.event_sources s on s.event_id = e.id
  join public.source_optouts o on s.url ilike '%' || o.pattern || '%'
  where e.listing_status = 'live'
  union all
  select 'place', p.id, o.pattern
  from public.places p
  join public.source_optouts o on p.website ilike '%' || o.pattern || '%'
                               or p.instagram ilike '%' || o.pattern || '%'
  where p.listing_status = 'live'
$$;

-- Personal data map ---------------------------------------------------------------------------
-- Every column that points at a user: each foreign key to public.users, plus the record tables
-- that keep a bare user ID on purpose (proof that outlives the account).
create or replace function private.user_columns()
returns table (table_name text, column_name text, kept_after_deletion boolean)
language sql stable set search_path = '' as $$
  select c.relname::text, a.attname::text, false
  from pg_constraint k
  join pg_class c on c.oid = k.conrelid
  join pg_namespace n on n.oid = c.relnamespace
  join pg_attribute a on a.attrelid = k.conrelid and a.attnum = any (k.conkey)
  where k.contype = 'f' and k.confrelid = 'public.users'::regclass and n.nspname = 'public'
    and cardinality(k.conkey) = 1
  union all
  select * from (values
    ('consents', 'user_id', true),
    ('data_requests', 'user_id', true),
    ('user_approvals', 'user_id', true),
    ('payment_intents', 'payer_id', true),
    ('venue_claims', 'user_id', true),
    ('agent_actions', 'on_behalf_of', true),
    -- Staff IDs on decisions, kept for accountability.
    ('audit_log', 'actor', true),
    ('moderation_actions', 'staff_id', true),
    ('reports', 'decided_by', true),
    ('verification_queue', 'assigned_to', true),
    ('verification_queue', 'decided_by', true),
    ('takedown_requests', 'decided_by', true),
    ('venue_changes', 'checked_by', true),
    ('spot_checks', 'checked_by', true),
    ('merges', 'by_staff', true),
    ('agent_pauses', 'set_by', true),
    ('staff_roles', 'granted_by', true),
    ('purge_runs', 'requested_by', true)) v(t, c, k)
  union all
  -- Who changed a row, in every history table.
  select c.relname::text, 'changed_by', true
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and c.relname like '%\_history'
$$;

-- Data export: one JSON document with everything held about the user.
create or replace function private.export_user_data(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  rows jsonb;
  out_doc jsonb := jsonb_build_object('user_id', p_user, 'exported_at', now(), 'tables', '{}'::jsonb);
begin
  if not exists (select 1 from public.users where id = p_user) then
    raise exception 'no user %', p_user;
  end if;
  select to_jsonb(u) into rows from public.users u where u.id = p_user;
  out_doc := jsonb_set(out_doc, '{account}', rows);
  for r in select * from private.user_columns() order by 1, 2 loop
    execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t where %I = $1',
                   r.table_name, r.column_name) into rows using p_user;
    if rows <> '[]'::jsonb then
      out_doc := jsonb_set(out_doc, array['tables', r.table_name || '.' || r.column_name], rows);
    end if;
  end loop;
  perform private.log('data_export', 'users', p_user::text, '{}'::jsonb);
  return out_doc;
end $$;

-- Account deletion: removes the account, sensitive rows, sessions, devices, drafts and chat lines;
-- removes or anonymises Takes by the user's choice; removes the pseudonym key so warehouse rows
-- can no longer be linked; leaves only the records listed as kept_after_deletion in
-- private.user_columns(), which hold a bare ID that now links to nothing.
create or replace function private.delete_account(p_user uuid, keep_takes boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  report jsonb := '{}'::jsonb;
  n bigint;
  take_ids uuid[];
begin
  if not exists (select 1 from public.users where id = p_user) then
    raise exception 'no user %', p_user;
  end if;
  update public.users set status = 'deletion_pending' where id = p_user;

  select coalesce(array_agg(id), '{}') into take_ids from public.takes where author_id = p_user;
  if keep_takes then
    update public.takes set author_id = null, former_user = true where id = any (take_ids);
    get diagnostics n = row_count; report := report || jsonb_build_object('takes_anonymised', n);
    update public.takes_history set row_data = row_data || '{"author_id": null}'::jsonb
     where row_id = any (take_ids);
  else
    delete from public.takes where id = any (take_ids);
    get diagnostics n = row_count; report := report || jsonb_build_object('takes_deleted', n);
    delete from public.takes_history where row_id = any (take_ids);
  end if;

  delete from public.plan_messages where author_id = p_user;
  get diagnostics n = row_count; report := report || jsonb_build_object('plan_messages', n);
  delete from public.whatsapp_contacts where user_id = p_user;
  get diagnostics n = row_count; report := report || jsonb_build_object('whatsapp_contacts', n);
  delete from public.event_submissions where submitter_id = p_user and status in ('received', 'rejected');
  delete from public.ask_texts a using public.agent_runs r where r.id = a.run_id and r.user_id = p_user;

  insert into public.warehouse_tombstones (kind, target_id, reason) values ('user', p_user, 'account_deletion');

  -- Everything with a foreign key to users cascades or is set to null from here, including the
  -- pseudonym key, sensitive profile, devices, drafts, memberships, votes and private needs.
  delete from public.users where id = p_user;
  delete from auth.users where id = p_user;           -- sessions and identities go with it

  update public.data_requests set status = 'done', done_date = current_date
   where user_id = p_user and type = 'delete' and status <> 'done';
  perform private.log('account_deleted', 'users', p_user::text, report);
  return report;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on all functions in schema private to service_role;
-- Policy helpers stay callable by the app roles (they only answer yes or no about the caller).
grant execute on function private.actor(), private.is_staff(text[]), private.is_blocked_between(uuid, uuid),
  private.flag_on(text, uuid), private.flag_on_country(text, char), private.place_is_live(uuid),
  private.source_readable(uuid), private.is_venue_staff(uuid, text[]), private.review_text_on(uuid, char),
  private.event_is_live(uuid), private.is_crew_member(uuid), private.is_plan_member(uuid),
  private.is_plan_host(uuid), private.plan_setting(uuid, text), private.has_accepted_rsvp(uuid),
  private.audience_allows(uuid, text), private.take_visible(uuid), private.booking_plan(uuid)
  to anon, authenticated;
-- config_value is used by flag_on (security definer); the apps read public settings directly.
