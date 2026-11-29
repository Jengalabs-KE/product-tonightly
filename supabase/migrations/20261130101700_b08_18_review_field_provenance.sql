-- B08 schema v1, part 18 (final review, fix 4): field provenance for writers that set places
-- columns directly (the Overture loader, and any job that updates a place row).
-- The capture trigger compared the whole row with what the source had given before. Two faults:
--   * A bulk reload that sent the same value as last time saw "nothing new" and stopped, leaving
--     its value in the column, on top of a venue's own answer. So the venue's answer was lost from
--     the page on the next reload, although it was still marked as the winner.
--   * An update that touched no listing field at all (last_seen, last_verified, an embedding)
--     found values in the row that the bulk source had never given (a venue's phone, a vendor's
--     website) and stored them as the bulk source's own. Purging or taking down the real source
--     then left its value behind under another source's name and licence.
-- Now only the columns a statement actually changes are that writer's doing, and whenever a
-- statement changes a listing column on a place with other sources, the winners are put back.

create or replace function private.place_capture_fields() returns trigger
language plpgsql security definer set search_path = '' set plan_cache_mode = force_custom_plan as $$
declare
  src record;
  have jsonb := '{}'::jsonb;
  new_j jsonb := to_jsonb(new);
  old_j jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  touched text[];
  changed text[];
  dropped text[] := '{}';
  others boolean := false;
begin
  if current_setting('tonightly.recompute', true) = 'on' then
    return null;
  end if;
  -- The listing columns this statement changed (on insert: the ones it filled).
  select coalesce(array_agg(f), '{}') into touched
    from unnest(private.place_field_columns()) f
   where (new_j -> f) is distinct from (old_j -> f)
     and (tg_op = 'UPDATE' or coalesce(new_j -> f, 'null'::jsonb) <> 'null'::jsonb);
  if cardinality(touched) = 0 then
    return null;
  end if;

  select id, licence_class into src from public.sources
   where key = coalesce(nullif(current_setting('tonightly.source', true), ''),
                        (select min(k) from jsonb_object_keys(new.source_ids) k having count(*) = 1));
  if src.id is null then
    -- A writer that does not name itself may not change the fields of a place with several
    -- sources: its values could not be traced or purged. The API writes place_field_values and
    -- calls recompute_place_fields; a loader sets tonightly.source.
    if (select count(*) from jsonb_object_keys(new.source_ids)) > 1 then
      raise exception 'place % has several sources: set tonightly.source before changing its fields', new.id
        using errcode = 'check_violation';
    end if;
    return null;
  end if;

  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(field, value), '{}'::jsonb) into have
      from (select distinct on (field) field, value from public.place_field_values
            where place_id = new.id and source_id = src.id order by field, fetched_at desc, created_at desc) x;
    select coalesce(array_agg(f), '{}') into dropped
      from unnest(touched) f
     where have ? f and coalesce(new_j -> f, 'null'::jsonb) = 'null'::jsonb;
    others := exists (select 1 from public.place_field_values where place_id = new.id and source_id <> src.id);
  end if;
  select coalesce(array_agg(f), '{}') into changed
    from unnest(touched) f
   where coalesce(new_j -> f, 'null'::jsonb) <> 'null'::jsonb and (have -> f) is distinct from (new_j -> f);

  if cardinality(dropped) > 0 then
    delete from public.place_field_values where place_id = new.id and source_id = src.id and field = any (dropped);
  end if;
  if not others then
    -- The only source (every bulk-loaded place): its values are the winners and the columns
    -- already hold them, so no recompute is needed. This keeps a full city load fast.
    if cardinality(changed) > 0 then
      if tg_op = 'UPDATE' then
        update public.place_field_values set is_current = false
         where place_id = new.id and source_id = src.id and is_current and field = any (changed);
      end if;
      insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence, is_current)
      select new.id, f, new_j -> f, src.id, src.licence_class, new.confidence, true from unnest(changed) f;
    end if;
  else
    if cardinality(changed) > 0 then
      insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence)
      select new.id, f, new_j -> f, src.id, src.licence_class, new.confidence from unnest(changed) f;
    end if;
    -- The statement wrote over listing columns: put the winning values back, changed or not.
    perform private.recompute_place_fields(new.id, dropped, false);
  end if;
  return null;
end $$;
