-- pxblock 01: across a block, neither person sees the other's comments.
--
-- Takes, profiles, feeds and invitations already look at private.is_blocked_between. Comments did not:
-- the policy asked only whether the Take is visible, so a person you blocked still showed under somebody
-- else's Take. A reply under a hidden comment goes with it: on its own it would show that something is missing.
-- Your own comments always show in the table. Staff keep their read (a reported comment must be readable);
-- the API's comment list repeats this rule, so on the app a moderator sees what everyone sees.

-- True when the reader shares a block with the comment's author, or with the author of the comment it answers.
-- Security definer: the policy below cannot read its own table.
create or replace function private.comment_across_block(p_author uuid, p_parent uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
     and (coalesce(private.is_blocked_between(p_author, auth.uid()), false)
          or exists (select 1 from public.take_comments c
                      where c.id = p_parent and private.is_blocked_between(c.author_id, auth.uid())))
$$;
revoke all on function private.comment_across_block(uuid, uuid) from public;
grant execute on function private.comment_across_block(uuid, uuid) to anon, authenticated, service_role;

drop policy if exists take_comments_read on public.take_comments;
create policy take_comments_read on public.take_comments for select to anon, authenticated
  using ((status = 'live' and private.take_visible(take_id) and not private.comment_across_block(author_id, parent_id))
         or author_id = auth.uid()
         or private.is_staff(array['moderator', 'founder']));
