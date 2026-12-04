-- plsblock 02: across a block, neither person reads the other's plan chat messages.
--
-- Blocking takes the blocked person off plans the blocker organises. In a plan somebody else
-- organises both stay, so the chat has to hide each one's messages from the other. Same shape as
-- the comments rule (plsblock 01): the old membership rule stays, and a message with an author
-- who shares a block with the reader is hidden. System and Tilly messages have no author and stay.
-- The reader's own messages always show.

drop policy if exists plan_messages_member_read on public.plan_messages;
create policy plan_messages_member_read on public.plan_messages for select to authenticated
  using (private.is_plan_member(plan_id)
         and (author_id is null or author_id = auth.uid() or not private.is_blocked_between(author_id, auth.uid())));
