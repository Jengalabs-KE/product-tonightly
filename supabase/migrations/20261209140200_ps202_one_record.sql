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
-- Idempotent (create or replace).

-- Is anyone using this place? Saves, Takes, pitches, bookings, a pending or verified claim, venue
-- staff, or a claimed owner. Such a place is never hidden by the automatic merge.
create or replace function private.place_in_use(p_place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.places x where x.id = p_place and x.claimed_by is not null)
      or exists (select 1 from public.saves x where x.place_id = p_place)
      or exists (select 1 from public.takes x where x.place_id = p_place)
      or exists (select 1 from public.pitches x where x.place_id = p_place)
      or exists (select 1 from public.bookings x where x.place_id = p_place)
      or exists (select 1 from public.venue_claims x where x.place_id = p_place and x.status in ('pending', 'verified'))
      or exists (select 1 from public.venue_staff x where x.place_id = p_place)
$$;

create or replace function private.auto_merge_places(p_kept uuid, p_merged uuid, p_score real)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  merge_id uuid;
  moved_ids uuid[] := '{}';
  copied_ids uuid[] := '{}';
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
    raise exception 'the place to hide has saves, Takes, plans, bookings, a claim or venue staff; a person decides'
      using errcode = '55000';
  end if;

  -- From here on, exactly what admin_record_merge does for places.
  select listing_status into was from public.places where id = p_merged;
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
                       'score', p_score, 'automatic', true));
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

-- Rights: the job and the API hold the service key; nobody else calls these.
revoke execute on function private.place_in_use(uuid), private.auto_merge_places(uuid, uuid, real),
  private.place_credit_ids(uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.auto_merge_places(uuid, uuid, real), private.place_credit_ids(uuid) to service_role;

comment on function private.auto_merge_places(uuid, uuid, real) is
  'ps202: the duplicate job''s merge. Service key only. Same refusals and audit detail as admin_record_merge; by_staff null; undo with admin_merge_undo.';
