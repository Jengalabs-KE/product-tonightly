-- plsblock 01: across a block, neither person sees the other's comments.
--
-- Takes, profiles, feeds and invitations already look at private.is_blocked_between. Comments did
-- not: the comment policy asked only whether the Take is visible, so a person you blocked still
-- showed under somebody else's Take. Same rule as the Takes policy: your own comments always show;
-- a comment from anyone you share a block with does not.
--
-- Staff keep their read (moderation needs to see a reported comment); the API's comment routes
-- repeat the block rule in their query, so a moderator on the app routes sees what everyone sees.

drop policy if exists take_comments_read on public.take_comments;
create policy take_comments_read on public.take_comments for select to anon, authenticated
  using ((status = 'live' and private.take_visible(take_id)
          and (author_id is null or auth.uid() is null or not private.is_blocked_between(author_id, auth.uid())))
         or author_id = auth.uid()
         or private.is_staff(array['moderator', 'founder']));
