-- pxblock 02: in a plan somebody else runs both people stay, and neither reads the other's words there.
--
-- 1. Plan chat: a message whose author shares a block with the reader is hidden. Lines of the app and of
--    Tilly have no author and stay. "X is home safe" carries its author, so it goes too.
-- 2. Places put forward: the place stays (the group votes on it). The note and who put it there do not
--    cross a block.

drop policy if exists plan_messages_member_read on public.plan_messages;
create policy plan_messages_member_read on public.plan_messages for select to authenticated
  using (private.is_plan_member(plan_id)
         and (author_id is null or author_id = auth.uid() or not private.is_blocked_between(author_id, auth.uid())));

create or replace view public.plan_pitches with (security_barrier = true) as
  select p.id, p.plan_id, p.place_id, p.event_id, p.by_tilly,
         case when p.pitched_by is null or not coalesce(private.is_blocked_between(p.pitched_by, auth.uid()), false)
              then p.note end as note,
         p.source, p.reason,
         p.hard_limit_flags, p.status, p.created_at,
         case when private.plan_setting(p.plan_id, 'show_pitched_by')
                   and not private.plan_setting(p.plan_id, 'anonymous_pitches')
                   and not coalesce(private.is_blocked_between(p.pitched_by, auth.uid()), false)
              then p.pitched_by end as pitched_by,
         case when p.guest_id is not null
                   and private.plan_setting(p.plan_id, 'show_pitched_by')
                   and not private.plan_setting(p.plan_id, 'anonymous_pitches')
                   and (private.is_plan_host(p.plan_id)
                        or exists (select 1 from public.plan_members m
                                   where m.plan_id = p.plan_id and m.user_id = auth.uid()
                                     and m.join_approved and m.state = 'in'))
              then (select g.first_name from public.plan_guests g
                     where g.id = p.guest_id and g.plan_id = p.plan_id
                       and (g.kind = 'light' or g.they_know)) end as guest_first_name
  from public.pitches p
  where private.is_plan_member(p.plan_id);

-- The note is read through the view only: a direct read of the table would show it across a block.
revoke select (note) on public.pitches from anon, authenticated;
