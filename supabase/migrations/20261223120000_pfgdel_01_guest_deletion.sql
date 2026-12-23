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

-- 3. The bill in the plan chat --------------------------------------------------------------------------------
-- The payer's app posts the split in the chat: "Square up for <venue>: KSh 6,000 in all. Zuri KSh 2,000,
-- Sal KSh 2,000. Please send it to ..." (splitMessage, web and phone). This takes the entry "<name> KSh <amount>"
-- out of that text with its separator or, with p_new_name, puts that name in its place. Only a whole entry of the
-- list counts: "Al" is not part of "Sal", and "KSh 200" is not the start of "KSh 200,000". The first p_others
-- entries that read the same are somebody else's and stay.
create function private.square_up_text(p_body text, p_name text, p_amount_minor bigint, p_others integer, p_new_name text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  amount constant text := ' KSh ' || to_char(p_amount_minor / 100, 'FM999,999,999,999,999');
  entry constant text := p_name || amount;
  body text := p_body;
  others integer := p_others;
  done integer := 0;       -- characters already looked at
  hop integer;
  is_first boolean;
  head text;
  tail text;
begin
  loop
    hop := strpos(substr(body, done + 1), entry);
    if hop is null or hop = 0 then
      return body;
    end if;
    head := left(body, done + hop - 1);
    tail := substr(body, done + hop + char_length(entry));
    done := done + hop;
    is_first := head ~ '^Square up( for .*)?: KSh [0-9,]+ in all\. $';
    continue when not ((is_first or head ~ ' KSh [0-9]{1,3}(,[0-9]{3})*, $')
                       and (tail like ', %' or tail like '. Please send it to %'));
    if others > 0 then
      others := others - 1;
    elsif p_new_name is not null then
      head := head || p_new_name || amount;
      body := head || tail;
      done := char_length(head);
    else
      -- The first entry goes with the ", " or ". " after it, any other with the ", " before it.
      if is_first then tail := substr(tail, 3); else head := left(head, -2); end if;
      body := head || tail;
      done := char_length(head);
    end if;
  end loop;
end $$;

-- 4. The deletion --------------------------------------------------------------------------------------------
-- 'deleted': the guest is gone. 'name_stays': they had joined with a name the organiser added; everything
-- they said is gone and the name is the organiser's again, with its part of a bill. Null: no such guest on this Plan.
create function private.delete_guest(p_plan uuid, p_guest uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  g public.plan_guests;
  list_name text;   -- the name the organiser typed; null for somebody who joined with their own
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
  if g.kind = 'named' then
    list_name := coalesce(g.added_name, g.first_name);
  end if;

  -- The bill message in the plan chat, for every Square up they were ever in: "Start over" leaves the old message.
  -- Somebody else on that bill can have the same name and amount: their entry stays. (The payer is never listed.)
  for t in
    select m.id, e.first_name, e.amount_minor,
           (select count(*)::integer from public.square_up_guest_shares h
             where h.square_up_id = b.id and h.guest_id is distinct from p_guest
               and h.first_name = e.first_name and h.amount_minor = e.amount_minor)
         + (select count(*)::integer from public.square_up_shares h join public.users u on u.id = h.user_id
             where h.square_up_id = b.id and h.user_id is distinct from b.created_by
               and u.first_name = e.first_name and h.amount_minor = e.amount_minor) as others
      from public.plan_messages m
      cross join (select distinct h.first_name, h.amount_minor
                    from public.square_up_guest_shares h join public.square_ups s on s.id = h.square_up_id
                   where s.plan_id = p_plan and h.guest_id = p_guest and h.first_name is not null and h.amount_minor > 0) e
      left join lateral (select s.id, s.created_by from public.square_ups s
                          where s.plan_id = p_plan and s.created_at <= m.created_at
                          order by s.created_at desc limit 1) b on true
     where m.plan_id = p_plan and m.body like 'Square up%'
  loop
    update public.plan_messages m set body = x.body, updated_at = now()
      from (select private.square_up_text(o.body, t.first_name, t.amount_minor, t.others, list_name) as body
              from public.plan_messages o where o.id = t.id) x
     where m.id = t.id and m.body is distinct from x.body;
  end loop;

  -- Their part in a Square up goes, as a member's does with their account. Locked, so a payment marked right
  -- now is counted when we see whether anybody still owes. On a name the organiser added the part stays, under
  -- that name: anyone with the link can take the name, and must not be able to clear what is owed on it.
  select coalesce(array_agg(x.id), '{}') into bill_ids
    from (select s.id from public.square_ups s
           where s.plan_id = p_plan
              or exists (select 1 from public.square_up_guest_shares h where h.square_up_id = s.id and h.guest_id = p_guest)
           order by s.id for update) x;
  if g.kind = 'named' then
    update public.square_up_guest_shares set first_name = list_name, updated_at = now()
     where guest_id = p_guest and first_name <> list_name;
  else
    delete from public.square_up_guest_shares where guest_id = p_guest;
    if found then
      perform private.settle_square_ups(bill_ids);
    end if;
    update public.square_ups set draft = private.draft_without_person(draft, p_guest), updated_at = now()
     where id = any (bill_ids) and draft::text ilike '%' || p_guest::text || '%';
  end if;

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
     set token_hash = null, first_name = list_name, added_name = null,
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

-- 5. Rights ----------------------------------------------------------------------------------------------------
revoke execute on function private.keep_added_name(), private.guest_columns(), private.delete_guest(uuid, uuid),
  private.square_up_text(text, text, bigint, integer, text)
  from public, anon, authenticated;
grant execute on function private.delete_guest(uuid, uuid), private.guest_columns() to service_role;
