-- pfgdel: a person who joined a Plan by its link, with no account, can delete what Plansy keeps about them.
-- The API checks who asks (their own guest token) and holds the Plan row; this removes the data in one step.
-- The tables come from the foreign keys to plan_guests, so a new table that cascades is covered by itself.
-- supabase/tests/pfgdel_guest_deletion_test.sql names them all and fails when one is added, so someone looks.

-- 1. The name the organiser typed --------------------------------------------------------------------------
-- Someone who joined from a name chip can change the name. When they delete their data their own words go,
-- and the organiser's list gets back the name the organiser wrote.
alter table public.plan_guests add column added_name text check (char_length(added_name) <= 40);
comment on column public.plan_guests.added_name is
  'The name the organiser typed, kept only when the person who joined with it changed it. Null: first_name is it.';

create function private.keep_added_name() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.added_name is null then new.added_name := old.first_name; end if;
  return new;
end $$;
create trigger plan_guests_keep_added_name before update of first_name on public.plan_guests
  for each row when (old.kind = 'named' and old.token_hash is not null and new.token_hash is not null
                     and new.first_name is distinct from old.first_name)
  execute function private.keep_added_name();

-- 2. Every table that goes with a guest --------------------------------------------------------------------
create function private.guest_columns() returns table (table_name text, column_name text, on_delete text)
language sql stable security definer set search_path = '' as $$
  select c.relname::text, a.attname::text, case k.confdeltype when 'c' then 'cascade' when 'n' then 'set null' else k.confdeltype::text end
    from pg_catalog.pg_constraint k
    join pg_catalog.pg_class c on c.oid = k.conrelid
    join pg_catalog.pg_attribute f on f.attrelid = k.confrelid and f.attname = 'id'
    join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[array_position(k.confkey, f.attnum)]
   where k.contype = 'f' and k.confrelid = 'public.plan_guests'::regclass
$$;

-- 3. The deletion --------------------------------------------------------------------------------------------
-- 'deleted': the guest is gone. 'name_stays': they had joined with a name the organiser added; everything
-- they said is gone and the name is the organiser's again. Null: no such guest on this Plan.
create function private.delete_guest(p_plan uuid, p_guest uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  g public.plan_guests;
  live boolean;
  bill_ids uuid[];
  t record;
begin
  -- The Plan first, as every other writer does; then the guest.
  select status in ('gathering', 'voting', 'locked', 'booking', 'booked') into live from public.plans where id = p_plan for update;
  select * into g from public.plan_guests where id = p_guest and plan_id = p_plan for update;
  -- A name nobody joined with is the organiser's, not a guest's.
  if not found or g.token_hash is null then
    return null;
  end if;

  -- Their part in a Square up goes, as a member's does with their account. Locked, so a payment marked right
  -- now is counted when we see whether anybody still owes.
  select coalesce(array_agg(x.id), '{}') into bill_ids
    from (select s.id from public.square_ups s
           where s.plan_id = p_plan
              or exists (select 1 from public.square_up_guest_shares h where h.square_up_id = s.id and h.guest_id = p_guest)
           order by s.id for update) x;
  delete from public.square_up_guest_shares where guest_id = p_guest;
  if found then
    perform private.settle_square_ups(bill_ids);
  end if;
  update public.square_ups set draft = private.draft_without_person(draft, p_guest), updated_at = now()
   where id = any (bill_ids) and draft::text ilike '%' || p_guest::text || '%';

  -- "I decide": what they suggested is kept in the Plan's settings.
  update public.plans p
     set settings = jsonb_set(p.settings, '{i_decide,suggestions}',
           (select coalesce(jsonb_agg(s.v order by s.n), '[]'::jsonb)
              from jsonb_array_elements(p.settings #> '{i_decide,suggestions}') with ordinality as s (v, n)
             where s.v ->> 'guest_id' is distinct from p_guest::text)),
         updated_at = now()
   where p.id = p_plan and jsonb_typeof(p.settings #> '{i_decide,suggestions}') = 'array'
     and p.settings #> '{i_decide,suggestions}' @> jsonb_build_array(jsonb_build_object('guest_id', p_guest));

  -- The organiser's own notifications hold the guest's ID in the key that stops a repeat ("running late").
  update public.notifications set dedupe_key = replace(dedupe_key, p_guest::text, gen_random_uuid()::text)
   where dedupe_key like '%:' || p_plan::text || ':' || p_guest::text || '%';

  -- Photos: the files are queued by the table's trigger. An upload link works for two hours, so a photo younger
  -- than that is queued once more for when its link has run out.
  perform set_config('tonightly.storage_reason', 'guest deletion', true);
  insert into public.storage_deletions (path, from_table, reason, not_before)
  select a.path, 'plan_album_photos', 'guest deletion', a.created_at + interval '2 hours 5 minutes'
    from public.plan_album_photos a
   where a.guest_id = p_guest and a.path is not null and a.created_at > now() - interval '2 hours 5 minutes';

  for t in select * from private.guest_columns() where on_delete = 'cascade' loop
    -- A name the organiser added keeps its place in the line.
    continue when t.table_name = 'plan_seat_line' and g.kind = 'named';
    execute format('delete from public.%I where %I = $1', t.table_name, t.column_name) using p_guest;
  end loop;
  perform set_config('tonightly.storage_reason', '', true);

  -- A place they suggested is withdrawn by the triggers of plan_guests, unless it is the one decided on.
  if g.kind = 'light' then
    delete from public.plan_guests where id = p_guest;
    return 'deleted';
  end if;

  -- Anyone with the link can take a name nobody has joined with. So a name the organiser added is never
  -- removed from here: it goes back to how the organiser left it.
  update public.plan_guests
     set token_hash = null, first_name = coalesce(added_name, first_name), added_name = null,
         joined_via = 'added_by_organiser', reachable = false, answered_at = null, updated_at = now(),
         state = case when state = 'out' then 'invited' else state end
   where id = p_guest;
  if live and g.state <> 'in' then
    begin
      update public.plan_guests set state = 'in' where id = p_guest;
    exception when sqlstate 'PT036' then
      null;   -- the Plan has its most people going: the name waits
    end;
  end if;
  return 'name_stays';
end $$;

-- 4. Rights ----------------------------------------------------------------------------------------------------
revoke execute on function private.keep_added_name(), private.guest_columns(), private.delete_guest(uuid, uuid)
  from public, anon, authenticated;
grant execute on function private.delete_guest(uuid, uuid), private.guest_columns() to service_role;
