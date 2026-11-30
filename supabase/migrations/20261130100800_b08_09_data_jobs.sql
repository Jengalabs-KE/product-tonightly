-- B08 schema v1, part 9: winning values and field provenance, purge by source, review-text switch,
-- retention sweep, account deletion and data export (plan/02 section 14, plan/03 section 11).
-- Every job here runs with the service key only (the worker, the API or ops).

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
-- The value shown is the winner among place_field_values from sources that are not paused or
-- opted out: venue claim, our checks, open data, partner, public page, vendor; then higher
-- confidence, then newer. Losers stay, so a purge never leaves a hole where another source exists.

create or replace function private.place_field_columns() returns text[]
language sql immutable set search_path = '' as $$
  select array['name', 'category', 'subcategory', 'location', 'address', 'locality', 'country', 'phone',
               'whatsapp', 'website', 'instagram', 'hours', 'status', 'opens_on', 'price_band',
               'price_per_head_minor', 'currency', 'booking_method', 'group_capacity', 'age_limit', 'description']
$$;

-- Recomputes winners for one place and writes them into the places row. `lost_fields` are fields
-- that lost values (purge, pause, the source dropping them): with no value left, a nullable column
-- is cleared; a required one (name, category, location) hides the place if `hide_on_required`.
-- Returns true if the place was hidden.
create or replace function private.recompute_place_fields(p uuid, lost_fields text[] default '{}',
                                                          hide_on_required boolean default true)
returns boolean language plpgsql security definer set search_path = '' set plan_cache_mode = force_custom_plan as $$
declare
  f text;
  v jsonb;
  hide boolean := false;
  was text := current_setting('tonightly.recompute', true);
begin
  perform set_config('tonightly.recompute', 'on', true);
  update public.place_field_values set is_current = false where place_id = p and is_current;
  update public.place_field_values v set is_current = true
    from (select pv.id, row_number() over (partition by pv.field
                   order by private.licence_rank(pv.licence_class), pv.confidence desc nulls last, pv.fetched_at desc) as rn
          from public.place_field_values pv join public.sources s on s.id = pv.source_id
          where pv.place_id = p and not s.paused and not s.opted_out) r
   where r.id = v.id and r.rn = 1;

  foreach f in array private.place_field_columns() loop
    select value into v from public.place_field_values where place_id = p and field = f and is_current;
    if found then
      execute format('update public.places set %1$I = (jsonb_populate_record(null::public.places, jsonb_build_object(%2$L, $1))).%1$I
                      where id = $2 and %1$I is distinct from (jsonb_populate_record(null::public.places, jsonb_build_object(%2$L, $1))).%1$I',
                     f, f) using v, p;
    elsif f = any (lost_fields) then
      if f in ('name', 'category', 'location') then
        hide := hide_on_required;
      elsif f = 'status' then
        update public.places set status = 'unverified' where id = p and status <> 'unverified';
      else
        execute format('update public.places set %1$I = null where id = $1 and %1$I is not null', f) using p;
      end if;
    end if;
  end loop;

  if hide then
    update public.places set listing_status = 'hidden' where id = p and listing_status = 'live';
  end if;
  perform set_config('tonightly.recompute', coalesce(was, 'off'), true);
  return hide;
end $$;

-- Field provenance for writers that set places columns directly (the B01 Overture loader).
-- The writer can name itself with set_config('tonightly.source', '<sources.key>', true); if it
-- does not, the single source in places.source_ids is taken. New or changed values become
-- place_field_values rows from that source; values the source no longer gives are dropped; then
-- the winners are recomputed, so a bulk load cannot overwrite a venue's own answer.
-- plan_cache_mode: during a bulk load place_field_values grows from empty, so a plan cached at the
-- start (a sequential scan) would make every later row slower. Plan each query fresh instead.
create or replace function private.place_capture_fields() returns trigger
language plpgsql security definer set search_path = '' set plan_cache_mode = force_custom_plan as $$
declare
  src record;
  have jsonb := '{}'::jsonb;
  new_j jsonb := to_jsonb(new);
  old_j jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  changed text[];
  dropped text[] := '{}';
  others boolean := false;
begin
  if current_setting('tonightly.recompute', true) = 'on' then
    return null;
  end if;
  select id, licence_class into src from public.sources
   where key = coalesce(nullif(current_setting('tonightly.source', true), ''),
                        (select min(k) from jsonb_object_keys(new.source_ids) k having count(*) = 1));
  if src.id is null then
    -- A writer that does not name itself may not change the fields of a place with several
    -- sources: its values could not be traced or purged. The API writes place_field_values and
    -- calls recompute_place_fields; a loader sets tonightly.source.
    if (select count(*) from jsonb_object_keys(new.source_ids)) > 1
       and exists (select 1 from unnest(private.place_field_columns()) f
                   where (new_j -> f) is distinct from (old_j -> f) and (tg_op = 'UPDATE' or coalesce(new_j -> f, 'null'::jsonb) <> 'null'::jsonb)) then
      raise exception 'place % has several sources: set tonightly.source before changing its fields', new.id
        using errcode = 'check_violation';
    end if;
    return null;
  end if;
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(field, value), '{}'::jsonb) into have
      from (select distinct on (field) field, value from public.place_field_values
            where place_id = new.id and source_id = src.id order by field, fetched_at desc) x;
    select coalesce(array_agg(f), '{}') into dropped
      from unnest(private.place_field_columns()) f
     where have ? f and coalesce(new_j -> f, 'null'::jsonb) = 'null'::jsonb;
    others := exists (select 1 from public.place_field_values where place_id = new.id and source_id <> src.id);
  end if;
  select coalesce(array_agg(f), '{}') into changed
    from unnest(private.place_field_columns()) f
   where coalesce(new_j -> f, 'null'::jsonb) <> 'null'::jsonb and (have -> f) is distinct from (new_j -> f);
  if cardinality(changed) = 0 and cardinality(dropped) = 0 then
    return null;
  end if;

  if cardinality(dropped) > 0 then
    delete from public.place_field_values where place_id = new.id and source_id = src.id and field = any (dropped);
  end if;
  if not others then
    -- The only source (every bulk-loaded place): its values are the winners and the columns
    -- already hold them, so no recompute is needed. This keeps a full city load fast.
    if tg_op = 'UPDATE' then
      update public.place_field_values set is_current = false
       where place_id = new.id and source_id = src.id and is_current and field = any (changed);
    end if;
    insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence, is_current)
    select new.id, f, new_j -> f, src.id, src.licence_class, new.confidence, true from unnest(changed) f;
  else
    insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence)
    select new.id, f, new_j -> f, src.id, src.licence_class, new.confidence from unnest(changed) f;
    perform private.recompute_place_fields(new.id, dropped, false);
  end if;
  return null;
end $$;
create trigger places_capture_fields after insert or update on public.places
  for each row execute function private.place_capture_fields();

-- Places loaded before this migration (schema v0) get their field values too.
insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence, is_current)
select p.id, f, to_jsonb(p) -> f, s.id, s.licence_class, p.confidence, true
from public.places p
join public.sources s on s.key = (select min(k) from jsonb_object_keys(p.source_ids) k having count(*) = 1)
cross join unnest(private.place_field_columns()) f
where coalesce(to_jsonb(p) -> f, 'null'::jsonb) <> 'null'::jsonb;

-- Pausing a source stops its values being served at once; unpausing brings them back.
create or replace function private.source_pause_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select place_id, array_agg(distinct field) as fields
           from public.place_field_values where source_id = new.id group by place_id loop
    perform private.recompute_place_fields(r.place_id, r.fields, false);
  end loop;
  return null;
end $$;
create trigger sources_pause_changed after update of paused, opted_out on public.sources
  for each row when (old.paused is distinct from new.paused or old.opted_out is distinct from new.opted_out)
  execute function private.source_pause_changed();

-- Purge by source ------------------------------------------------------------------------------
-- Stops reads at once (paused), deletes every row that came from the source, recomputes winners,
-- hides listings with no source left and clears their content, deletes the old versions of every
-- touched listing, clears embeddings and cached answers, tombstones the warehouse rows, and returns
-- a report kept in purge_runs and the audit log.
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
  deals_hit uuid[];
  lost record;
  hidden_by_field integer := 0;
  places_hidden bigint;
  events_hidden bigint;
  disc jsonb;
begin
  select key into src_key from public.sources where id = p_source;
  if src_key is null then
    raise exception 'no source %', p_source;
  end if;

  update public.sources set paused = true where id = p_source and not paused;
  insert into public.purge_runs (source_id, takedown_request_id, requested_by)
  values (p_source, p_takedown, private.actor()) returning id into run;

  select coalesce(array_agg(distinct place_id), '{}') into places_hit from (
    select place_id from public.place_field_values where source_id = p_source
    union select place_id from public.place_ratings_external where source_id = p_source
    union select place_id from public.place_review_excerpts where source_id = p_source
    union select place_id from public.place_photos where source_id = p_source
    union select place_id from public.place_sources where source = src_key
    union select place_id from public.place_external_ids where system = src_key
    union select place_id from public.venue_changes where source_id = p_source) s;
  select coalesce(array_agg(distinct event_id), '{}') into events_hit
    from public.event_sources where source_id = p_source;
  select coalesce(array_agg(id), '{}') into deals_hit from public.deals where source_id = p_source;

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
  delete from public.deals where id = any (deals_hit);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('deals', n);
  delete from public.candidates where source_id = p_source;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('candidates', n);
  delete from public.page_cache where source_id = p_source;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('page_cache', n);
  perform set_config('tonightly.purging_source', p_source::text, true);
  delete from public.venue_changes where source_id = p_source;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('venue_changes', n);
  perform set_config('tonightly.purging_source', '', true);
  -- B02's discovery store (part 12), when it exists.
  if to_regprocedure('private.purge_discovery_source(uuid)') is not null then
    execute 'select private.purge_discovery_source($1)' into disc using p_source;
    rep := rep || coalesce(disc, '{}'::jsonb);
  end if;

  perform set_config('tonightly.recompute', 'on', true);   -- no re-capture while we tidy up
  update public.places set source_ids = source_ids - src_key where id = any (places_hit) and source_ids ? src_key;
  perform set_config('tonightly.recompute', 'off', true);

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
  -- An event with no source left keeps only the bare facts that hold the page (title, time, venue).
  update public.events e set description = null, ticket_url = null, affiliate_tag = null, organiser_name = null,
         performers = '{}', dress_code = null, price_tiers = '[]'::jsonb, price_from_minor = null
   where e.id = any (events_hit) and not exists (select 1 from public.event_sources s where s.event_id = e.id);

  -- Search text is a generated column and rebuilds itself; embeddings are cleared for re-embedding.
  perform set_config('tonightly.recompute', 'on', true);
  update public.places set embedding = null where id = any (places_hit) and embedding is not null;
  perform set_config('tonightly.recompute', 'off', true);
  update public.events set embedding = null where id = any (events_hit) and embedding is not null;
  delete from public.answer_cache where result_ids && (places_hit || events_hit);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('answer_cache', n);

  -- Old versions of touched listings may hold the source's values: they go too.
  delete from public.places_history where row_id = any (places_hit);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('places_history', n);
  delete from public.events_history where row_id = any (events_hit);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('events_history', n);
  delete from public.deals_history where row_id = any (deals_hit);
  get diagnostics n = row_count; rep := rep || jsonb_build_object('deals_history', n);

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
-- Positions follow the database clock (set inside the chain lock), so seq order is time order.
create or replace function private.trim_audit(tbl text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  cut_seq bigint;
  cut_hash bytea;
  n bigint := 0;
begin
  execute format('select seq, row_hash from public.%I where created_at < now() - interval ''7 years''
                  order by seq desc limit 1', tbl) into cut_seq, cut_hash;
  if cut_seq is null then
    return 0;
  end if;
  perform set_config('tonightly.audit_retention', 'on', true);
  execute format('delete from public.%I where seq <= $1', tbl) using cut_seq;
  get diagnostics n = row_count;
  perform set_config('tonightly.audit_retention', 'off', true);
  insert into public.audit_anchors (table_name, last_seq, last_hash, rows_removed) values (tbl, cut_seq, cut_hash, n);
  return n;
end $$;

-- Hard delete of Takes, with their old versions.
create or replace function private.hard_delete_takes(ids uuid[]) returns bigint
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  delete from public.takes where id = any (ids);
  get diagnostics n = row_count;
  delete from public.takes_history where row_id = any (ids);
  return n;
end $$;

-- One sweep step: DML returns rows touched; a SELECT returns its own count. Used by the sweep.
create or replace function private.sweep_step(sql text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  if sql ~* '^\s*select' then
    execute sql into n;
  else
    execute sql;
    get diagnostics n = row_count;
  end if;
  return coalesce(n, 0);
end $$;

-- Retention sweep --------------------------------------------------------------------------------
-- Applies every "kept for" rule in plan/02 nightly. Each step runs in its own savepoint: one
-- failing step is reported and the others still run. Returns rows removed (or cleared) per step.
create or replace function private.retention_sweep() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  rep jsonb := '{}'::jsonb;
  step record;
begin
  perform set_config('tonightly.audit_retention', 'on', true);   -- lets the 7-year proof rules run
  for step in select * from (values
    -- Accounts marked for deletion are completed at the next nightly run: well inside the 14 days
    -- of reg. 12 (Data Protection (General) Regulations 2021). The API sets deleted_at on request.
    ('users.deleted', $q$select count(private.delete_account(u.id, coalesce((select (r.detail ->> 'keep_takes')::boolean
        from public.data_requests r where r.user_id = u.id and r.type = 'delete' order by r.created_at desc limit 1), false)))
        from public.users u where u.deleted_at is not null and u.deleted_at <= now()$q$),
    -- Places and sources
    ('place_sources.raw_facts', $q$update public.place_sources set raw_facts = '{}'::jsonb
        where fetched_at < now() - interval '24 months' and raw_facts <> '{}'::jsonb$q$),
    ('place_review_excerpts', $q$select private.delete_switched_off_excerpts()$q$),
    ('menus', $q$delete from public.menus m using (select id, row_number() over (partition by place_id order by fetched_at desc) as rn
        from public.menus) r where m.id = r.id and r.rn > 5$q$),
    ('deals', $q$delete from public.deals where valid_to < current_date - interval '12 months'$q$),
    ('venue_claims', $q$delete from public.venue_claims where ended_at < now() - interval '7 years'$q$),
    ('venue_messaging_optins', $q$delete from public.venue_messaging_optins where opted_out_at < now() - interval '7 years'$q$),
    -- Site forms (B05): the waitlist goes 90 days after launch unless the person joined; contact
    -- details on claims, events and takedowns go 12 months after the last contact.
    ('waitlist', $q$delete from public.waitlist where converted_user_id is null
        and exists (select 1 from public.cities c where c.launched_on is not null
                    and c.launched_on + coalesce((private.config_value('waitlist.keep_days_after_launch') #>> '{}')::int, 90) < current_date)$q$),
    ('venue_claims.contact', $q$update public.venue_claims set contact_enc = null, contact_hash = null
        where channel = 'site' and contact_enc is not null and updated_at < now() - interval '12 months'$q$),
    ('event_submissions.contact', $q$update public.event_submissions set contact_enc = null, contact_hash = null
        where channel = 'site' and contact_enc is not null and updated_at < now() - interval '12 months'$q$),
    ('takedown_requests.contact', $q$update public.takedown_requests set requester_contact_enc = null, contact_hash = null
        where requester_contact_enc is not null and state in ('removed', 'corrected', 'rejected')
          and updated_at < now() - interval '12 months'$q$),
    -- Events
    ('event_submissions.poster_path', $q$update public.event_submissions set poster_path = null
        where poster_path is not null and not consent_reuse_poster and decided_at < now() - interval '30 days'$q$),
    -- People
    ('devices', $q$delete from public.devices where last_seen < now() - interval '90 days'$q$),
    ('data_requests', $q$delete from public.data_requests where created_at < now() - interval '3 years'$q$),
    ('consents', $q$delete from public.consents where created_at < now() - interval '7 years'$q$),
    ('user_approvals', $q$delete from public.user_approvals where created_at < now() - interval '7 years'$q$),
    -- Plans: private needs 30 days after the date; party answers and the address 90 days after;
    -- chat 12 months after; the Plan 12 months after unless saved as a memory.
    ('plan_private_needs', $q$delete from public.plan_private_needs n using public.plans p
        where p.id = n.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - 30$q$),
    ('party_rsvps', $q$delete from public.party_rsvps r using public.plans p
        where p.id = r.plan_id and not p.saved_as_memory and coalesce(p.plan_date, p.created_at::date) < current_date - 90$q$),
    ('party_details.answers_and_address', $q$update public.party_details d set questions = '[]'::jsonb, private_address_enc = null
        from public.plans p where p.id = d.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - 90
          and (d.questions <> '[]'::jsonb or d.private_address_enc is not null)$q$),
    ('plan_messages', $q$delete from public.plan_messages m using public.plans p
        where p.id = m.plan_id and coalesce(p.plan_date, p.created_at::date) < current_date - interval '12 months'$q$),
    ('plans', $q$delete from public.plans
        where not saved_as_memory and coalesce(plan_date, created_at::date) < current_date - interval '12 months'$q$),
    ('crews.deleted', $q$delete from public.crews where deleted_at < now() - interval '14 days'$q$),
    -- Bookings and payments
    ('booking_messages.body', $q$update public.booking_messages set body = null
        where body is not null and created_at < now() - interval '90 days'$q$),
    ('bookings', $q$delete from public.bookings where created_at < now() - interval '24 months'$q$),
    ('job_timers', $q$delete from public.job_timers where fired_at < now() - interval '30 days'$q$),
    ('square_ups', $q$delete from public.square_ups where created_at < now() - interval '24 months'$q$),
    ('refunds', $q$delete from public.refunds where created_at < now() - interval '7 years'$q$),
    ('payment_txn_refs', $q$delete from public.payment_txn_refs where delete_after < now()$q$),
    ('payment_intents', $q$delete from public.payment_intents i where created_at < now() - interval '7 years'
        and not exists (select 1 from public.refunds r where r.intent_id = i.id)$q$),
    -- Takes and social
    ('takes.deleted', $q$select private.hard_delete_takes(array(select id from public.takes
        where deleted_at < now() - interval '14 days'))$q$),
    ('take_drafts', $q$delete from public.take_drafts where created_at < now() - interval '7 days'$q$),
    ('visits', $q$delete from public.visits where visit_date < current_date - interval '24 months'$q$),
    ('reports', $q$delete from public.reports where created_at < now() - interval '3 years'$q$),
    ('moderation_actions', $q$delete from public.moderation_actions where created_at < now() - interval '3 years'$q$),
    -- Notifications and messaging (opt-outs are kept: they are what stops us messaging again)
    ('notifications', $q$delete from public.notifications where created_at < now() - interval '90 days'$q$),
    ('whatsapp_messages.body', $q$update public.whatsapp_messages set body = null
        where body is not null and created_at < now() - interval '30 days'$q$),
    ('whatsapp_messages', $q$delete from public.whatsapp_messages where created_at < now() - interval '12 months'$q$),
    ('whatsapp_contacts', $q$delete from public.whatsapp_contacts
        where not opted_out and coalesce(last_inbound_at, created_at) < now() - interval '12 months'$q$),
    -- Verification and data operations
    ('discovery_runs', $q$delete from public.discovery_runs where started_at < now() - interval '12 months'$q$),
    ('candidates', $q$delete from public.candidates where (decision = 'held' and created_at < now() - interval '7 days')
        or created_at < now() - interval '12 months'$q$),
    ('verification_queue', $q$delete from public.verification_queue where created_at < now() - interval '24 months'$q$),
    ('spot_checks', $q$delete from public.spot_checks where created_at < now() - interval '24 months'$q$),
    ('field_reports', $q$delete from public.field_reports where created_at < now() - interval '12 months'$q$),
    ('takedown_requests', $q$delete from public.takedown_requests where created_at < now() - interval '7 years'$q$),
    ('purge_runs', $q$delete from public.purge_runs where created_at < now() - interval '7 years'$q$),
    ('warehouse_tombstones', $q$delete from public.warehouse_tombstones where exported_at < now() - interval '90 days'$q$),
    -- Agents and caches
    ('ask_texts', $q$delete from public.ask_texts where created_at < now() - interval '90 days'$q$),
    ('agent_runs', $q$delete from public.agent_runs where started_at < now() - interval '12 months'$q$),
    ('usage_counters', $q$delete from public.usage_counters where day < current_date - interval '13 months'$q$),
    ('answer_cache', $q$delete from public.answer_cache where expires_at < now()$q$),
    ('page_cache', $q$delete from public.page_cache where fetched_at < now() - interval '24 hours'$q$),
    -- Audit chains: 7 years, with an anchor
    ('agent_actions', $q$select private.trim_audit('agent_actions')$q$),
    ('booking_events', $q$select private.trim_audit('booking_events')$q$),
    ('payment_events', $q$select private.trim_audit('payment_events')$q$),
    ('audit_log', $q$select private.trim_audit('audit_log')$q$),
    -- Analytics: 30 days in Postgres, then make the coming days' partitions
    ('events_raw', $q$select private.drop_old_events_raw(30)$q$),
    ('events_raw_partitions_made', $q$select private.ensure_events_raw_partitions(7)$q$)
  ) as s(label, sql) loop
    begin
      rep := rep || jsonb_build_object(step.label, private.sweep_step(step.sql));
    exception when others then
      rep := rep || jsonb_build_object(step.label, 'failed: ' || sqlerrm);
    end;
  end loop;
  perform set_config('tonightly.audit_retention', 'off', true);
  perform private.log('retention_sweep', null, null, rep);
  return rep;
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
-- that keep a bare user ID on purpose (proof that outlives the account, staff decisions).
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
    ('payment_intents', 'organiser_id', true),
    ('payer_pauses', 'lifted_by', true),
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
  -- Who changed a row, in every history table (cleared when the account is deleted).
  select c.relname::text, 'changed_by', false
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  join pg_attribute a on a.attrelid = c.oid and a.attname = 'changed_by' and not a.attisdropped
  where n.nspname = 'public' and c.relkind = 'r' and c.relname like '%\_history'
$$;

-- Data that belongs to the user through another row (no direct user column).
create or replace function private.user_linked_rows(p_user uuid)
returns table (section text, rows jsonb)
language sql stable security definer set search_path = '' as $$
  select 'ask_texts', coalesce(jsonb_agg(to_jsonb(a)), '[]') from public.ask_texts a
    join public.agent_runs r on r.id = a.run_id where r.user_id = p_user
  union all
  select 'whatsapp_messages', coalesce(jsonb_agg(to_jsonb(m)), '[]') from public.whatsapp_messages m
    join public.whatsapp_contacts c on c.id = m.contact_id where c.user_id = p_user
  union all
  select 'take_media', coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.take_media t
    join public.takes k on k.id = t.take_id where k.author_id = p_user
  union all
  select 'collection_items', coalesce(jsonb_agg(to_jsonb(i)), '[]') from public.collection_items i
    join public.collections c on c.id = i.collection_id where c.owner_id = p_user
  union all
  select 'refunds', coalesce(jsonb_agg(to_jsonb(f)), '[]') from public.refunds f
    join public.payment_intents i on i.id = f.intent_id where i.payer_id = p_user
  union all
  select 'payment_events', coalesce(jsonb_agg(jsonb_build_object('intent_id', e.intent_id, 'kind', e.kind,
           'raw_result_code', e.raw_result_code, 'created_at', e.created_at)), '[]')
    from public.payment_events e join public.payment_intents i on i.id = e.intent_id where i.payer_id = p_user
$$;

-- Data export: one JSON document with everything held about the user. Rows where the user is
-- only the other side and was not told (who blocked them, who has their number) are left out.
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
  for r in select * from private.user_columns()
           where (table_name, column_name) not in (('blocks', 'blocked_id'), ('contact_matches', 'matched_user_id'),
                                                   ('payment_intents', 'organiser_id'))   -- other people's payments
           order by 1, 2 loop
    execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t where %I = $1',
                   r.table_name, r.column_name) into rows using p_user;
    if rows <> '[]'::jsonb then
      out_doc := jsonb_set(out_doc, array['tables', r.table_name || '.' || r.column_name], rows);
    end if;
  end loop;
  for r in select * from private.user_linked_rows(p_user) loop
    if r.rows <> '[]'::jsonb then
      out_doc := jsonb_set(out_doc, array['tables', r.section], r.rows);
    end if;
  end loop;
  perform private.log('data_export', 'users', p_user::text, '{}'::jsonb);
  return out_doc;
end $$;

-- Account deletion: removes the account, sensitive rows, sessions, devices, drafts, chat lines and
-- messages; removes or anonymises Takes by the user's choice; removes the pseudonym key so
-- warehouse rows can no longer be linked; clears the user's ID from every history table. Leaves
-- only the records listed as kept_after_deletion in private.user_columns(), which hold a bare ID
-- that now links to nothing. Returns the storage paths the API must delete from Storage.
create or replace function private.delete_account(p_user uuid, keep_takes boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  rep jsonb := '{}'::jsonb;
  n bigint;
  take_ids uuid[];
  paths text[];
  h record;
begin
  if not exists (select 1 from public.users where id = p_user) then
    raise exception 'no user %', p_user;
  end if;
  update public.users set status = 'deletion_pending' where id = p_user;

  select coalesce(array_agg(id), '{}') into take_ids from public.takes where author_id = p_user;
  -- Files in Storage that belong to the user (the API deletes them).
  select coalesce(array_agg(x) filter (where x is not null), '{}') into paths from (
    select photo_path as x from public.users where id = p_user
    union all select audio_path from public.take_drafts where author_id = p_user
    union all select storage_path from public.place_photos where uploaded_by = p_user
    union all select poster_path from public.event_submissions where submitter_id = p_user
    union all select m.storage_path from public.take_media m where m.take_id = any (take_ids) and not keep_takes) s;

  if keep_takes then
    update public.takes set author_id = null, former_user = true where id = any (take_ids);
    get diagnostics n = row_count; rep := rep || jsonb_build_object('takes_anonymised', n);
    update public.takes_history set row_data = row_data || '{"author_id": null}'::jsonb where row_id = any (take_ids);
  else
    rep := rep || jsonb_build_object('takes_deleted', private.hard_delete_takes(take_ids));
  end if;

  delete from public.plan_messages where author_id = p_user;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('plan_messages', n);
  delete from public.whatsapp_messages m using public.whatsapp_contacts c where c.id = m.contact_id and c.user_id = p_user;
  get diagnostics n = row_count; rep := rep || jsonb_build_object('whatsapp_messages', n);
  delete from public.whatsapp_contacts where user_id = p_user and not opted_out;
  update public.whatsapp_contacts set user_id = null where user_id = p_user;   -- an opt-out stays, unlinked
  delete from public.event_submissions where submitter_id = p_user and status in ('received', 'rejected');
  delete from public.ask_texts a using public.agent_runs r where r.id = a.run_id and r.user_id = p_user;
  update public.bookings set table_name = null where requested_by = p_user and table_name is not null;
  update public.party_details set private_address_enc = null where host_id = p_user;

  update public.places set claimed_by = null where claimed_by = p_user;
  insert into public.warehouse_tombstones (kind, target_id, reason) values ('user', p_user, 'account_deletion');

  -- Everything with a foreign key to users cascades or is set to null from here, including the
  -- pseudonym key, sensitive profile, devices, drafts, memberships, votes and private needs.
  delete from public.users where id = p_user;
  delete from auth.users where id = p_user;           -- sessions and identities go with it

  -- History tables (after the delete, whose cascades write history too): no version names the user.
  for h in select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
           join pg_attribute a on a.attrelid = c.oid and a.attname = 'changed_by' and not a.attisdropped
           where s.nspname = 'public' and c.relkind = 'r' and c.relname like '%\_history' loop
    execute format('update public.%I set changed_by = null where changed_by = $1', h.relname) using p_user;
  end loop;
  update public.places_history set row_data = row_data || '{"claimed_by": null}'::jsonb
   where row_data ->> 'claimed_by' = p_user::text;

  update public.data_requests set status = 'done', done_date = current_date
   where user_id = p_user and type = 'delete' and status <> 'done';
  perform private.log('account_deleted', 'users', p_user::text, rep);
  return rep || jsonb_build_object('storage_paths', to_jsonb(paths));
end $$;

-- Rights ---------------------------------------------------------------------------------------

-- Audit tables: the service key may insert and read, nothing else. Anchors only come from the
-- retention job.
revoke update, delete, truncate, trigger, references on public.agent_actions, public.booking_events,
  public.payment_events, public.audit_log, public.audit_anchors, public.consents, public.venue_changes,
  public.user_approvals from service_role;
revoke insert on public.audit_anchors from service_role;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on all functions in schema private to service_role;
-- Policy helpers stay callable by the app roles. Schema `private` is not exposed through the API,
-- so they are reachable only from inside policies and views.
grant execute on function private.actor(), private.caller_role(), private.is_staff(text[]),
  private.is_blocked_between(uuid, uuid), private.flag_on(text, uuid), private.flag_on_country(text, char),
  private.place_is_live(uuid), private.source_readable(uuid), private.is_venue_staff(uuid, text[]),
  private.review_text_on(uuid, char), private.event_is_live(uuid), private.is_crew_member(uuid),
  private.is_plan_member(uuid), private.is_plan_host(uuid), private.is_plan_organiser(uuid),
  private.plan_setting(uuid, text), private.has_accepted_rsvp(uuid), private.audience_allows(uuid, text),
  private.take_visible(uuid), private.booking_plan(uuid), private.shares_group(uuid)
  to anon, authenticated;
