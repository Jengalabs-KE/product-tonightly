-- pxblock 03: no message about one person reaches the other across a block.
--
-- The senders already leave a blocked pair out when they write a notice. This is for one written before the
-- block and not sent yet, and for the Activity list, which keeps the words. One rule, used by the block route,
-- the notification service and the Activity list.
--
-- A notice is about a person when its payload names them (who asked to join, who is home safe, who asks), when
-- it is about their comment, or when it is their invitation. Notices about a plan itself name nobody and stay.

create or replace function private.notice_across_block(p_user uuid, p_type text, p_payload jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from (
      select case when v.id ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then v.id::uuid end as id
        from (values (p_payload ->> 'userId'), (p_payload ->> 'memberId'), (p_payload ->> 'askerId')) as v(id)
      union all
      select c.author_id from public.take_comments c
       where p_type in ('take_comment', 'take_comment_reply') and c.id::text = p_payload ->> 'comment_id'
      union all
      select p.organiser_id from public.plans p
       where p_type = 'plan_invite' and p.id::text = p_payload ->> 'planId') who
     where who.id is not null and who.id <> p_user and private.is_blocked_between(who.id, p_user))
$$;
revoke all on function private.notice_across_block(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function private.notice_across_block(uuid, text, jsonb) to service_role;
