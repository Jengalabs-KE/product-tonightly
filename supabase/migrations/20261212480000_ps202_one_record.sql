-- ps202: one record per place across sources (plan/19 row 2.2, plan/17 T1).
--
-- The duplicate job (services/ingest, `python -m tonightly_ingest.dedupe`) merges pairs it is sure
-- of through private.auto_merge_places. It is admin_record_merge without a staff member: the same
-- refusals, the same audit detail (so admin_merge_undo splits it exactly), merges.by_staff null,
-- plus the job's own safety rules checked again here, under the row locks:
--   * only two live places merge automatically;
--   * never a pair that was split before (either order);
--   * never when the place to hide is in use (saves, Takes, pitches, bookings, a claim, venue
--     staff): a person decides;
--   * never when the place to hide already holds merged places (no chains: three copies end in
--     one kept place).
-- Credits: private.place_credit_ids gives a place and every place merged into it (active merges
-- only, all levels), without removed or held ones, so the API credits every source it draws on.
--
-- Round 1 fixes: the Overture key moves to the kept place on a merge (loaders then refresh the
-- place people see); the split deletes the kept place's values from every source whose ID moves
-- back, so it is exact after a reload; a queue merge on the job's duplicate question really merges.
--
-- Round 2 fix: the split deletes only what its merge brought (copied rows, plus rows of a moved
-- source written after the merge), keeps what other merges into the same place copied, and gives
-- the kept place an Overture key again from a place still merged into it. That later key move is
-- logged against the merge of the place it came from (admin.merge.key_move), so splitting that
-- place takes its key, credit and reloaded values back.
--
-- Idempotent (create or replace).

-- Is anyone or anything using this place? Such a place is never hidden by the automatic merge.
-- Every table that points at a place is here, except internal and derived records, which are not use:
--   sources and source data: place_sources, place_external_ids, place_field_values, place_ratings_external,
--     place_review_excerpts, place_tags, place_kinds, photos that only a source brought;
--   counts and ranking: place_stats, ranking.* , mart_*, discovery_trend_*, linkout_*, reddit_mention_counts,
--     events_raw;
--   staff and job records: hand_check_items, vendor_*, take_takedown_blocks, spot_checks,
--     verification_queue, moderation_actions, merges (checked by the merge itself);
--   whatsapp_claim_codes: always belongs to a claim, which is checked here.
create or replace function private.place_in_use(p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.places x where x.id = p_place and x.claimed_by is not null)
      -- people
      or exists (select 1 from public.saves x where x.place_id = p_place)
      or exists (select 1 from public.takes x where x.place_id = p_place)
      or exists (select 1 from public.take_location_checks x where x.place_id = p_place)
      or exists (select 1 from public.pitches x where x.place_id = p_place)
      or exists (select 1 from public.place_follows x where x.place_id = p_place)
      or exists (select 1 from public.item_hides x where x.place_id = p_place)
      or exists (select 1 from public.collection_items x where x.place_id = p_place)
      or exists (select 1 from public.visits x where x.place_id = p_place)
      or exists (select 1 from public.party_details x where x.place_id = p_place)
      or exists (select 1 from public.plan_repick_asks x where x.preferred_place_id = p_place)
      or exists (select 1 from public.place_submissions x where x.place_id = p_place)
      or exists (select 1 from public.place_photos x
                  where x.place_id = p_place and (x.uploaded_by is not null or x.origin in ('venue', 'user')))
      or exists (select 1 from public.field_reports x where x.target_table = 'places' and x.target_id = p_place)
      or exists (select 1 from public.reports x
                  where x.target_table = 'places' and x.target_id = p_place and x.status in ('open', 'reviewing'))
      -- bookings and money
      or exists (select 1 from public.bookings x where x.place_id = p_place)
      or exists (select 1 from public.booking_desk_requests x where x.place_id = p_place)
      or exists (select 1 from public.deposit_rules x where x.place_id = p_place)
      -- the venue
      or exists (select 1 from public.venue_claims x where x.place_id = p_place and x.status in ('pending', 'verified'))
      or exists (select 1 from public.venue_staff x where x.place_id = p_place)
      or exists (select 1 from public.venue_replies x where x.place_id = p_place)
      or exists (select 1 from public.venue_messaging_optins x where x.place_id = p_place)
      -- listings that happen at or belong to the place
      or exists (select 1 from public.events x where x.place_id = p_place)
      or exists (select 1 from public.event_series x where x.usual_place_id = p_place)
      or exists (select 1 from public.activities x where x.place_id = p_place)
      or exists (select 1 from public.deals x where x.place_id = p_place)
      or exists (select 1 from public.menus x where x.place_id = p_place)
      or exists (select 1 from public.venue_changes x where x.place_id = p_place)
      or exists (select 1 from public.editorial_picks x where x.place_id = p_place)
$$;

-- The Overture loader finds its place by places.source_ids ->> 'overture'. If the hidden place holds
-- that key and the kept one has none, the key moves to the kept place (and the Overture credit row
-- with it), so later Overture loads refresh the place people see. Returns what moved, for the undo:
-- {"overture": "<id>"}, or {} when nothing moved.
create or replace function private.place_move_overture_key(p_kept uuid, p_merged uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  oid text;
  was text := current_setting('tonightly.recompute', true);
begin
  select source_ids ->> 'overture' into oid from public.places where id = p_merged;
  if oid is null or exists (select 1 from public.places where id = p_kept and source_ids ? 'overture') then
    return '{}'::jsonb;
  end if;
  -- Only the key moves: the field capture trigger must not file the places' values under a source.
  perform set_config('tonightly.recompute', 'on', true);
  update public.places set source_ids = source_ids - 'overture' where id = p_merged;
  update public.places set source_ids = source_ids || jsonb_build_object('overture', oid) where id = p_kept;
  perform set_config('tonightly.recompute', coalesce(was, 'off'), true);
  update public.place_sources set place_id = p_kept where source = 'overture' and source_id = oid and place_id = p_merged;
  return jsonb_build_object('overture', oid);
end $$;

create or replace function private.auto_merge_places(p_kept uuid, p_merged uuid, p_score real)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  merge_id uuid;
  moved_ids uuid[] := '{}';
  copied_ids uuid[] := '{}';
  moved_src jsonb := '{}'::jsonb;
  was text;
begin
  if p_kept is null or p_merged is null or p_kept = p_merged then
    raise exception 'pick two different records' using errcode = '22023';
  end if;
  if p_score is null or p_score < 0 or p_score > 1 then
    raise exception 'the score must be between 0 and 1' using errcode = '22023';
  end if;
  -- An automatic merge names no staff member.
  perform set_config('tonightly.actor', '', true);
  -- Lock both in a fixed order (as admin_record_merge does), then check: the checks hold to commit.
  perform 1 from public.places where id in (p_kept, p_merged) order by id for update;
  if (select count(*) from public.places where id in (p_kept, p_merged)) <> 2 then
    raise exception 'place not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from unnest(private.admin_merge_family('place', p_kept) || private.admin_merge_family('place', p_merged)) f
              where private.admin_takedown_hold('places', f) is not null) then
    raise exception 'a takedown covers one of these records; decide it first' using errcode = '55000';
  end if;
  if exists (select 1 from public.places where id in (p_kept, p_merged) and listing_status = 'removed') then
    raise exception 'one of these records is removed; nothing merges with it' using errcode = '55000';
  end if;
  if exists (select 1 from public.places where id in (p_kept, p_merged) and listing_status <> 'live') then
    raise exception 'only two live places merge automatically' using errcode = '55000';
  end if;
  if exists (select 1 from public.merges where kind = 'place' and merged_id = p_merged and undone_at is null) then
    raise exception 'this place is already merged into another' using errcode = '55000';
  end if;
  if exists (select 1 from public.merges where kind = 'place' and merged_id = p_kept and undone_at is null) then
    raise exception 'the place to keep is itself merged into another; merge into that one' using errcode = '55000';
  end if;
  if exists (select 1 from public.merges where kind = 'place' and kept_id = p_merged and undone_at is null) then
    raise exception 'the place to hide holds other merged places; a person decides' using errcode = '55000';
  end if;
  if exists (select 1 from public.merges
              where kind = 'place' and undone_at is not null
                and ((kept_id = p_kept and merged_id = p_merged) or (kept_id = p_merged and merged_id = p_kept))) then
    raise exception 'this pair was split before; a person decides' using errcode = '55000';
  end if;
  if private.place_in_use(p_merged) then
    raise exception 'the place to hide is in use (people, bookings, the venue or listings point at it); a person decides'
      using errcode = '55000';
  end if;

  -- From here on, exactly what admin_record_merge does for places.
  select listing_status into was from public.places where id = p_merged;
  moved_src := private.place_move_overture_key(p_kept, p_merged);
  with moved as (
    update public.place_external_ids set place_id = p_kept
     where place_id = p_merged
       and not exists (select 1 from public.place_external_ids k where k.place_id = p_kept and k.system = place_external_ids.system)
    returning id)
  select coalesce(array_agg(id), '{}') into moved_ids from moved;
  with copied as (
    insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, confidence, is_current)
    select p_kept, v.field, v.value, v.source_id, v.licence_class, v.fetched_at, v.confidence, false
      from public.place_field_values v join public.sources s on s.id = v.source_id
     where v.place_id = p_merged and v.is_current and not s.paused and not s.opted_out
    returning id)
  select coalesce(array_agg(id), '{}') into copied_ids from copied;
  perform private.recompute_place_fields(p_kept, '{}', false);
  update public.places set listing_status = 'hidden' where id = p_merged;

  insert into public.merges (kind, kept_id, merged_id, score, by_staff) values ('place', p_kept, p_merged, p_score, null)
  returning id into merge_id;
  -- The same action and detail as a staff merge, so admin_merge_undo finds and reverses it.
  perform private.admin_log('merge.create', 'merges', merge_id::text, 'automatic',
    jsonb_build_object('kind', 'place', 'kept_id', p_kept, 'merged_id', p_merged, 'reason', 'automatic: the same venue in two records',
                       'merged_was', was, 'moved_ids', to_jsonb(moved_ids), 'copied_value_ids', to_jsonb(copied_ids),
                       'moved_source_ids', moved_src, 'score', p_score, 'automatic', true));
  return jsonb_build_object('merge_id', merge_id, 'kept_id', p_kept, 'merged_id', p_merged);
end $$;

-- A place and every place merged into it, at any depth, through merges that are not undone.
-- Removed places and places under a takedown are left out, so their sources are not credited.
create or replace function private.place_credit_ids(p_place uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  with recursive below(id) as (
    select m.merged_id from public.merges m
     where m.kind = 'place' and m.kept_id = p_place and m.undone_at is null
    union
    select m.merged_id from below b join public.merges m on m.kept_id = b.id
     where m.kind = 'place' and m.undone_at is null
  )
  select array[p_place] || coalesce(array_agg(b.id) filter (
           where p.listing_status <> 'removed' and private.admin_takedown_hold('places', b.id) is null), '{}')
    from below b join public.places p on p.id = b.id
$$;

-- Older functions changed by ps202 (copied from 20261202170000_b21_01_admin_actions.sql; create or
-- replace keeps their grants).

-- A staff merge of two places also moves the Overture key to the kept place, as the job's merge does.
create or replace function private.admin_record_merge(p_actor uuid, p_kind text, p_kept uuid, p_merged uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  merge_id uuid;
  moved_ids uuid[] := '{}';
  copied_ids uuid[] := '{}';
  moved_src jsonb := '{}'::jsonb;
  was text;
begin
  if p_kind not in ('place', 'event') then
    raise exception 'only places and events can be merged' using errcode = '22023';
  end if;
  if p_kept is null or p_merged is null or p_kept = p_merged then
    raise exception 'pick two different records' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(private.admin_merge_family(p_kind, p_kept) || private.admin_merge_family(p_kind, p_merged)) f
              where private.admin_takedown_hold(p_kind || 's', f) is not null) then
    raise exception 'a takedown covers one of these records; decide it first' using errcode = '55000';
  end if;
  execute format('select count(*)::text from public.%I where id in ($1, $2) and listing_status = $3', p_kind || 's')
    into was using p_kept, p_merged, 'removed';
  if was <> '0' then
    raise exception 'one of these records is removed; nothing merges with it' using errcode = '55000';
  end if;
  was := null;
  if p_kind = 'place' then
    -- Lock both in a fixed order, so two merges of the same pair cannot deadlock.
    perform 1 from public.places where id in (p_kept, p_merged) order by id for update;
    if (select count(*) from public.places where id in (p_kept, p_merged)) <> 2 then
      raise exception 'place not found' using errcode = 'P0002';
    end if;
    select listing_status into was from public.places where id = p_merged;
    if exists (select 1 from public.merges where merged_id = p_merged and undone_at is null) then
      raise exception 'this place is already merged into another' using errcode = '55000';
    end if;
    if exists (select 1 from public.merges where merged_id = p_kept and undone_at is null) then
      raise exception 'the place to keep is itself merged into another; merge into that one' using errcode = '55000';
    end if;
    moved_src := private.place_move_overture_key(p_kept, p_merged);
    with moved as (
      update public.place_external_ids set place_id = p_kept
       where place_id = p_merged
         and not exists (select 1 from public.place_external_ids k where k.place_id = p_kept and k.system = place_external_ids.system)
      returning id)
    select coalesce(array_agg(id), '{}') into moved_ids from moved;
    with copied as (
      insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, confidence, is_current)
      select p_kept, v.field, v.value, v.source_id, v.licence_class, v.fetched_at, v.confidence, false
        from public.place_field_values v join public.sources s on s.id = v.source_id
       where v.place_id = p_merged and v.is_current and not s.paused and not s.opted_out
      returning id)
    select coalesce(array_agg(id), '{}') into copied_ids from copied;
    perform private.recompute_place_fields(p_kept, '{}', false);
    update public.places set listing_status = 'hidden' where id = p_merged;
  else
    perform 1 from public.events where id in (p_kept, p_merged) order by id for update;
    if (select count(*) from public.events where id in (p_kept, p_merged)) <> 2 then
      raise exception 'event not found' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.merges where merged_id = p_merged and undone_at is null) then
      raise exception 'this event is already merged into another' using errcode = '55000';
    end if;
    if exists (select 1 from public.merges where merged_id = p_kept and undone_at is null) then
      raise exception 'the event to keep is itself merged into another; merge into that one' using errcode = '55000';
    end if;
    select listing_status into was from public.events where id = p_merged;
    with moved as (
      update public.event_sources set event_id = p_kept
       where event_id = p_merged
         and not exists (select 1 from public.event_sources k where k.event_id = p_kept and k.url = event_sources.url)
      returning id)
    select coalesce(array_agg(id), '{}') into moved_ids from moved;
    update public.events set listing_status = 'hidden' where id = p_merged;
  end if;
  insert into public.merges (kind, kept_id, merged_id, by_staff) values (p_kind, p_kept, p_merged, p_actor)
  returning id into merge_id;
  perform private.admin_log('merge.create', 'merges', merge_id::text, v_role,
    jsonb_build_object('kind', p_kind, 'kept_id', p_kept, 'merged_id', p_merged, 'reason', reason,
                       'merged_was', was, 'moved_ids', to_jsonb(moved_ids), 'copied_value_ids', to_jsonb(copied_ids),
                       'moved_source_ids', moved_src));
  return jsonb_build_object('merge_id', merge_id, 'kept_id', p_kept, 'merged_id', p_merged);
end $$;

-- Split: undo a merge (staff or automatic). What moved goes back; the merged record is shown again
-- as it was before the merge. For every outside ID that moves back (and the Overture key), the kept
-- place's values from that source are deleted and the source's credit row goes back too: after an
-- OSM or Overture reload those values are the other venue's, not copies. A source the kept place
-- holds through its own ID never moves, so its values stay.
create or replace function private.admin_merge_undo(p_actor uuid, p_merge uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  reason text := private.admin_need_reason(p_reason);
  mg public.merges;
  d jsonb;
  back text;
  back_ids jsonb := '[]'::jsonb;
  lost text[] := '{}';
  oid text;
  other record;
  moved_key jsonb;
  was text := current_setting('tonightly.recompute', true);
begin
  select * into mg from public.merges where id = p_merge for update;
  if not found then
    raise exception 'merge not found' using errcode = 'P0002';
  end if;
  if mg.undone_at is not null then
    raise exception 'this merge is already undone' using errcode = '55000';
  end if;
  if exists (select 1 from unnest(private.admin_merge_family(mg.kind, mg.kept_id)) f
              where private.admin_takedown_hold(mg.kind || 's', f) is not null) then
    raise exception 'a takedown covers this venue or event; decide it before splitting' using errcode = '55000';
  end if;
  select detail into d from public.audit_log
   where action = 'admin.merge.create' and target_table = 'merges' and target_id = p_merge::text
   order by seq desc limit 1;
  -- A key this place gave to the kept place after the merge (an earlier split) counts as moved too.
  d := coalesce(d, '{}'::jsonb) || jsonb_build_object('moved_source_ids',
         coalesce(d -> 'moved_source_ids', '{}'::jsonb)
         || coalesce((select detail -> 'moved_source_ids' from public.audit_log
                       where action = 'admin.merge.key_move' and target_table = 'merges' and target_id = p_merge::text
                       order by seq desc limit 1), '{}'::jsonb));
  back := coalesce(d ->> 'merged_was', 'live');
  if back not in ('live', 'hidden', 'candidate') then
    back := 'hidden';
  end if;
  if mg.kind = 'place' then
    perform 1 from public.places where id in (mg.kept_id, mg.merged_id) order by id for update;
    -- The outside IDs that go back: (system, id) pairs.
    back_ids := coalesce((select jsonb_agg(jsonb_build_object('system', e.system, 'external_id', e.external_id))
                            from public.place_external_ids e
                           where e.place_id = mg.kept_id
                             and e.id in (select x::uuid from jsonb_array_elements_text(coalesce(d -> 'moved_ids', '[]')) x)),
                         '[]'::jsonb)
             || coalesce((select jsonb_agg(jsonb_build_object('system', k, 'external_id', v))
                            from jsonb_each_text(coalesce(d -> 'moved_source_ids', '{}')) e(k, v)), '[]'::jsonb);
    with gone as (
      delete from public.place_field_values
       where place_id = mg.kept_id
         and id in (select x::uuid from jsonb_array_elements_text(coalesce(d -> 'copied_value_ids', '[]')) x)
      returning field)
    select coalesce(array_agg(distinct field), '{}') into lost from gone;
    -- Values of a source whose ID goes back: only those this merge brought. After the merge, a
    -- reload of that source writes new rows (the loaders delete the place's rows of the source and
    -- insert fresh ones, so created_at is after the merge) and those are the other venue's. Rows
    -- from before the merge (the kept place's own, even without an outside ID) stay, and so do the
    -- values another merge into the same place copied.
    with gone as (
      delete from public.place_field_values v using public.sources s
       where v.place_id = mg.kept_id and s.id = v.source_id
         and s.key in (select x ->> 'system' from jsonb_array_elements(back_ids) x)
         and v.created_at > mg.created_at
         and v.id not in (
           select c::uuid
             from public.merges om
             join public.audit_log al on al.action = 'admin.merge.create' and al.target_table = 'merges'
                                     and al.target_id = om.id::text
             cross join lateral jsonb_array_elements_text(coalesce(al.detail -> 'copied_value_ids', '[]')) c
            where om.kind = 'place' and om.kept_id = mg.kept_id and om.undone_at is null and om.id <> p_merge)
      returning v.field)
    select coalesce(array_agg(distinct field), '{}') || lost into lost from gone;
    update public.place_sources set place_id = mg.merged_id
     where place_id = mg.kept_id
       and (source, source_id) in (select x ->> 'system', x ->> 'external_id' from jsonb_array_elements(back_ids) x);
    -- The Overture key goes back to the place it came from.
    oid := d -> 'moved_source_ids' ->> 'overture';
    if oid is not null and exists (select 1 from public.places where id = mg.kept_id and source_ids ->> 'overture' = oid) then
      perform set_config('tonightly.recompute', 'on', true);
      update public.places set source_ids = source_ids - 'overture' where id = mg.kept_id;
      update public.places set source_ids = source_ids || jsonb_build_object('overture', oid) where id = mg.merged_id;
      perform set_config('tonightly.recompute', coalesce(was, 'off'), true);
    end if;
    update public.place_external_ids set place_id = mg.merged_id
     where place_id = mg.kept_id
       and id in (select x::uuid from jsonb_array_elements_text(coalesce(d -> 'moved_ids', '[]')) x);
    -- The kept place holds no Overture key now: a place still merged into it that has one gives it
    -- up (the same rule as on a merge), so that place's Overture reloads reach the kept place.
    if not exists (select 1 from public.places where id = mg.kept_id and source_ids ? 'overture') then
      for other in select om.id, om.merged_id from public.merges om
                    where om.kind = 'place' and om.kept_id = mg.kept_id and om.undone_at is null and om.id <> p_merge
                    order by om.created_at, om.id loop
        moved_key := private.place_move_overture_key(mg.kept_id, other.merged_id);
        if moved_key <> '{}'::jsonb then
          perform private.admin_log('merge.key_move', 'merges', other.id::text, v_role,
            jsonb_build_object('kept_id', mg.kept_id, 'merged_id', other.merged_id,
                               'moved_source_ids', moved_key, 'after_split_of', p_merge));
          exit;
        end if;
      end loop;
    end if;
    -- The fields whose values went: a field left with no value is cleared, not left as the other venue's.
    perform private.recompute_place_fields(mg.kept_id, lost, false);
    if private.admin_takedown_hold('places', mg.merged_id) is null then
      update public.places set listing_status = back where id = mg.merged_id and listing_status = 'hidden';
    end if;
  else
    update public.event_sources set event_id = mg.merged_id
     where event_id = mg.kept_id
       and id in (select x::uuid from jsonb_array_elements_text(coalesce(d -> 'moved_ids', '[]')) x);
    if private.admin_takedown_hold('events', mg.merged_id) is null then
      update public.events set listing_status = back where id = mg.merged_id and listing_status = 'hidden';
    end if;
  end if;
  update public.merges set undone_at = now() where id = p_merge;
  -- B02's rule: a split pair is never merged again automatically.
  perform private.admin_log('merge.undo', 'merges', p_merge::text, v_role,
    jsonb_build_object('kind', mg.kind, 'kept_id', mg.kept_id, 'merged_id', mg.merged_id, 'reason', reason,
                       'restored_status', case when private.admin_takedown_hold(mg.kind || 's', mg.merged_id) is null then back
                                                else 'kept hidden: a takedown covers it' end,
                       'automatic_merge', mg.by_staff is null));
  return jsonb_build_object('merge_id', p_merge, 'undone', true);
end $$;

-- A duplicate question from the job (evidence has dedupe_pair, keep_id and hide_id): Merge really
-- merges the two places it names (the place chosen is kept, the other hidden), and Approve is
-- refused, because there is no new place to publish. Every other item works as before.
create or replace function private.admin_queue_decide(p_actor uuid, p_item uuid, p_decision text,
                                                      p_edits jsonb default null, p_merge_into uuid default null,
                                                      p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  q public.verification_queue;
  c public.candidates;
  result jsonb := '{}'::jsonb;
  reason text;
  pair_keep uuid;
  pair_hide uuid;
begin
  if p_decision is null or p_decision not in ('publish', 'edit_publish', 'merge', 'reject', 'hold') then
    raise exception 'unknown decision' using errcode = '22023';
  end if;
  select * into q from public.verification_queue where id = p_item for update;
  if not found then
    raise exception 'queue item not found' using errcode = 'P0002';
  end if;
  if q.state = 'decided' then
    raise exception 'this item is already decided' using errcode = '55000';
  end if;
  if q.assigned_to is not null and q.assigned_to <> p_actor and q.updated_at > now() - interval '30 minutes' then
    raise exception 'another staff member took this item; take it first if they have left it' using errcode = '55000';
  end if;
  select * into c from public.candidates where id = q.candidate_id for update;
  if not found then
    raise exception 'the candidate behind this item is gone (purged or expired)' using errcode = 'P0002';
  end if;
  if p_decision = 'edit_publish' and (p_edits is null or p_edits = '{}'::jsonb) then
    raise exception 'edit and publish needs at least one edit' using errcode = '22023';
  end if;
  if p_decision <> 'edit_publish' and p_edits is not null and p_edits <> '{}'::jsonb then
    raise exception 'edits are only taken with edit_publish' using errcode = '22023';
  end if;
  if p_decision = 'merge' and p_merge_into is null then
    raise exception 'merge needs the record to merge into' using errcode = '22023';
  end if;
  if p_decision = 'reject' then
    reason := private.admin_need_reason(p_reason);
  elsif p_reason is not null then
    reason := private.admin_need_reason(p_reason);
  end if;
  if c.kind = 'place' and c.evidence ? 'dedupe_pair' then
    pair_keep := (c.evidence ->> 'keep_id')::uuid;
    pair_hide := (c.evidence ->> 'hide_id')::uuid;
    if p_decision in ('publish', 'edit_publish') then
      raise exception 'this item asks whether two places are one venue, so there is nothing to publish; merge them or reject it'
        using errcode = '22023';
    end if;
    if p_decision = 'merge' and p_merge_into not in (pair_keep, pair_hide) then
      raise exception 'merge into one of the two places named on this item' using errcode = '22023';
    end if;
  end if;

  if p_decision in ('publish', 'edit_publish') then
    result := private.admin_publish_candidate(c, p_edits, p_actor);
  elsif p_decision = 'merge' and pair_keep is not null then
    -- A real merge: the other place is hidden. It is refused, with the reason, if the pair can no
    -- longer be merged (a place is removed, already merged, or under a takedown).
    result := private.admin_record_merge(p_actor, 'place', p_merge_into,
                case when p_merge_into = pair_keep then pair_hide else pair_keep end,
                coalesce(reason, 'the same venue (duplicate question)'));
    update public.candidates set decision = 'merged', match_id = p_merge_into where id = c.id;
  elsif p_decision = 'merge' then
    result := private.admin_merge_candidate(c, p_merge_into);
    update public.candidates set decision = 'merged', match_id = p_merge_into where id = c.id;
  elsif p_decision = 'reject' then
    update public.candidates set decision = 'rejected' where id = c.id;
  else
    update public.candidates set decision = 'held' where id = c.id;
  end if;

  update public.verification_queue
     set state = 'decided', decision = p_decision, decided_by = p_actor, decided_at = now(),
         assigned_to = coalesce(assigned_to, p_actor), edit_diff = nullif(coalesce(p_edits, '{}'::jsonb), '{}'::jsonb)
   where id = p_item;
  perform private.admin_log('queue.decide', 'verification_queue', p_item::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('decision', p_decision, 'reason', reason, 'edits', p_edits,
      'candidate_id', c.id, 'source_id', c.source_id, 'published', result, 'merge_into', p_merge_into,
      'reason_codes', to_jsonb(q.reason_codes))));
  return jsonb_build_object('id', p_item, 'decision', p_decision, 'record', result);
end $$;

-- Rights: the job and the API hold the service key; nobody else calls these.
revoke execute on function private.place_in_use(uuid), private.auto_merge_places(uuid, uuid, real),
  private.place_credit_ids(uuid), private.place_move_overture_key(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.auto_merge_places(uuid, uuid, real), private.place_credit_ids(uuid) to service_role;

comment on function private.auto_merge_places(uuid, uuid, real) is
  'ps202: the duplicate job''s merge. Service key only. Same refusals and audit detail as admin_record_merge; by_staff null; undo with admin_merge_undo.';
