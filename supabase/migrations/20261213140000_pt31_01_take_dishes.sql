-- pt31 (plan/17 T31): a Take can tag a dish, and the place page shows "Popular here".
--
-- What this does:
--   1. public.takes gets `dishes`: up to 3 dish or drink names the author had ("Mbuzi choma"). The API
--      cleans each name (trimmed, 1 to 60 characters, no phone numbers, emails or listed words) before
--      it is stored; the check here keeps the count and refuses empty entries. Reads use the table's
--      existing select grant (takes are public under takes_read), so the column needs no new grant.
--      The check also refuses blank entries and names over 60 characters, as the API does.
--   2. private.place_popular_dishes(place, n): the dishes a place's Takes mention most, for the
--      "Popular here" strip and the "Tag a dish" picker. It counts Takes, not mentions: a dish named on
--      the Take and again on one of its photos counts once. The rules:
--        * the place is live and has no open or decided takedown (hidden places show nothing);
--        * only live Takes, not deleted, not under a takedown, by authors whose Takes are for everyone
--          (a friends-only Take never feeds a public strip), never a deleted or suspended author's
--          (blocks between two people do not apply: the strip has no viewer and carries no names);
--        * a Take named by an open takedown request counts for nothing, both as a listing target
--          {"table":"takes"} and as the console's item target "item:take:<id>";
--        * a dish shows only once two different people named it, so one person's typed words never
--          reach the page on their own;
--        * names are matched without case or extra spaces; the spelling most people used is shown
--          (on a tie, the one in sentence case).
--      It returns names and counts only: never who named a dish, and never a Take's text or photo.
--   3. private.take_takedown also empties `dishes`: a takedown erases what the author wrote (ps2013 G5).
--
-- Grants: execute on place_popular_dishes to service_role only (the API reads it with the service
-- key). The column check's helper private.pt31_dishes_ok (pure, reads nothing) to anon,
-- authenticated and service_role, since a check runs as whoever writes the row.

-- Each name is not blank and at most 60 characters (a check constraint cannot hold a subquery).
create or replace function private.pt31_dishes_ok(p_dishes text[]) returns boolean
language sql immutable set search_path = '' as $$
  select not exists (select 1 from unnest(p_dishes) d where btrim(d) = '' or char_length(d) > 60)
$$;
-- The check runs as whoever writes the row (people under row security, the service key, or any
-- trigger that touches a Take), so every app role may run it. It reads nothing and only answers yes
-- or no about the value given.
revoke all on function private.pt31_dishes_ok(text[]) from public;
grant execute on function private.pt31_dishes_ok(text[]) to anon, authenticated, service_role;

alter table public.takes
  add column dishes text[] not null default '{}'
    constraint takes_dishes_check check (
      cardinality(dishes) <= 3
      and array_position(dishes, null) is null
      and array_position(dishes, '') is null
      and private.pt31_dishes_ok(dishes)
    );

create or replace function private.place_popular_dishes(p_place uuid, p_limit int default 8)
returns table (name text, takes int)
language sql stable security definer set search_path = '' as $$
  with live_place as (
    select pl.id from public.places pl
     where pl.id = p_place and pl.listing_status = 'live'
       and private.admin_takedown_hold('places', pl.id) is null
  ),
  visible as (
    select k.id, k.author_id, k.dishes from public.takes k
      join live_place lp on lp.id = k.place_id
      left join public.users u on u.id = k.author_id
      left join public.user_profiles pr on pr.user_id = k.author_id
     where k.status = 'live' and k.deleted_at is null
       and private.admin_takedown_hold('takes', k.id) is null
       and not exists (select 1 from public.takedown_requests t
                         where t.state in ('received', 'hidden', 'escalated')
                           and t.targets @> jsonb_build_array('item:take:' || lower(k.id::text)))
       and (k.author_id is null
            or (u.deleted_at is null and coalesce(u.status, 'active') = 'active'
                and coalesce(pr.privacy ->> 'takes', 'everyone') = 'everyone'))
  ),
  named as (
    select v.id as take_id, v.author_id, d as spelling from visible v, unnest(v.dishes) as d
    union all
    select v.id, v.author_id, btrim(m.dish_tag) from visible v
      join public.take_media m on m.take_id = v.id
     where m.dish_tag is not null and btrim(m.dish_tag) <> ''
  ),
  keyed as (
    select take_id, author_id, spelling, lower(regexp_replace(btrim(spelling), '\s+', ' ', 'g')) as k from named
  ),
  counted as (
    select k, count(distinct take_id)::int as takes, count(distinct author_id)::int as people from keyed group by k
  ),
  -- The spelling most people used; on a tie, sentence case ("Mbuzi choma"), then the first in order.
  spelt as (
    select distinct on (k) k, spelling as shown from keyed
     group by k, spelling
     order by k, count(*) desc, (spelling ~ '^[[:upper:]][^[:upper:]]*$') desc, spelling collate "C"
  )
  select sp.shown, c.takes from counted c join spelt sp using (k)
   where c.people >= 2
   order by c.takes desc, c.people desc, sp.shown
   limit greatest(1, least(coalesce(p_limit, 8), 20))
$$;

revoke all on function private.place_popular_dishes(uuid, int) from public, anon, authenticated;
grant execute on function private.place_popular_dishes(uuid, int) to service_role;

-- 3. A takedown of one Take empties its dishes too (same function as ps2013, plus `dishes = '{}'`).
create or replace function private.take_takedown(p_take uuid, p_request uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  k public.takes;
  h text;
  media integer;
begin
  select * into k from public.takes where id = p_take for update;
  if k.id is null then
    raise exception 'no Take %', p_take using errcode = 'no_data_found';
  end if;
  h := case when k.body is not null and btrim(k.body) <> '' then private.b27_excerpt_hash(k.body) end;
  insert into private.take_takedown_blocks (take_id, place_id, event_id, body_sha256, takedown_request_id)
  values (k.id, k.place_id, k.event_id, h, p_request)
  on conflict (take_id) do nothing;
  perform set_config('tonightly.take_takedown', 'on', true);
  update public.takes set status = 'removed', body = null, tags = '{}', criteria = '{}'::jsonb,
         verification_evidence = '{}'::jsonb, dishes = '{}'
   where id = k.id;
  perform set_config('tonightly.take_takedown', '', true);
  delete from public.take_media where take_id = k.id;          -- files go to the deletion queue (B08)
  get diagnostics media = row_count;
  delete from public.takes_history where row_id = k.id;        -- old versions held the text
  perform private.log('take_takedown', 'takes', k.id::text,
                      jsonb_build_object('request', p_request, 'photos', media, 'blocked', h is not null));
  return jsonb_build_object('take', k.id, 'removed', true, 'photos', media, 'blocked', h is not null,
                            'takedown', p_request);
end $$;
