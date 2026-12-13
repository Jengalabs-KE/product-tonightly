-- pt31 (plan/17 T31): a Take can tag a dish, and the place page shows "Popular here".
--
-- What this does:
--   1. public.takes gets `dishes`: up to 3 dish or drink names the author had ("Mbuzi choma"). The API
--      cleans each name (trimmed, 1 to 60 characters, no phone numbers, emails or listed words) before
--      it is stored; the check here keeps the count and refuses empty entries. Reads use the table's
--      existing select grant (takes are public under takes_read), so the column needs no new grant.
--   2. private.place_popular_dishes(place, n): the dishes a place's Takes mention most, for the
--      "Popular here" strip and the "Tag a dish" picker. It counts Takes, not mentions: a dish named on
--      the Take and again on one of its photos counts once. The rules:
--        * the place is live and has no open or decided takedown (hidden places show nothing);
--        * only live Takes, not deleted, not under a takedown, by authors whose Takes are for everyone
--          (a friends-only Take never feeds a public strip), never a blocked or suspended author's;
--        * a dish shows only once two different people named it, so one person's typed words never
--          reach the page on their own;
--        * names are matched without case or extra spaces; the spelling most people used is shown
--          (on a tie, the one in sentence case).
--      It returns names and counts only: never who named a dish, and never a Take's text or photo.
--
-- Grants: execute on the new function to service_role only (the API reads it with the service key).
-- Nothing is granted to anon or authenticated.

alter table public.takes
  add column dishes text[] not null default '{}'
    constraint takes_dishes_check check (
      cardinality(dishes) <= 3
      and array_position(dishes, null) is null
      and array_position(dishes, '') is null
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
