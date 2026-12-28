-- pxblock 03: no message about one person reaches the other across a block.
--
-- The senders already leave a blocked pair out when they write a notice. This is for one written before the
-- block and not sent yet, and for the Activity list, which keeps the words. One rule, used by the block route,
-- the notification service and the Activity list.
--
-- A notice is about a person when its payload names them (who asked to join, who is home safe, who asks), when
-- it is about their comment, when it is their invitation, or when they ask to be paid back. Notices about a plan itself name nobody and stay.

create or replace function private.notice_across_block(p_user uuid, p_type text, p_payload jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  with ids as (
    select max(v.id::text) filter (where v.k = 'userId')::uuid as user_id, max(v.id::text) filter (where v.k = 'memberId')::uuid as member_id,
           max(v.id::text) filter (where v.k = 'askerId')::uuid as asker_id, max(v.id::text) filter (where v.k = 'comment_id')::uuid as comment_id,
           max(v.id::text) filter (where v.k = 'planId')::uuid as plan_id
      from (select k, case when p_payload ->> k ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then (p_payload ->> k)::uuid end as id
              from unnest(array['userId', 'memberId', 'askerId', 'comment_id', 'planId']) as k) v
  )
  select exists (
    select 1 from (
      select unnest(array[i.user_id, i.member_id, i.asker_id]) as id from ids i
      union all
      select c.author_id from public.take_comments c join ids i on c.id = i.comment_id
       where p_type in ('take_comment', 'take_comment_reply')
      union all
      select p.organiser_id from public.plans p join ids i on p.id = i.plan_id where p_type = 'plan_invite'
      union all
      select s.created_by from public.square_ups s join ids i on s.plan_id = i.plan_id
       where p_type in ('squareup_request', 'squareup_reminder') and s.status = 'open') who
     where who.id is not null and who.id <> p_user and private.is_blocked_between(who.id, p_user))
$$;
revoke all on function private.notice_across_block(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function private.notice_across_block(uuid, text, jsonb) to service_role;
