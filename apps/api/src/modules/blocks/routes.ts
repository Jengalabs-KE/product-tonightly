/**
 * Block, unblock and "who I blocked" (App Store 1.2, Google Play user content).
 *
 * The rules, in one place:
 * - A block belongs to the person who made it. They can list it and undo it; nobody else can see it.
 * - Nobody is told. The blocked person gets no notice, no error that names a block, and no change they
 *   could tell from the other person keeping their profile private (`GET /users/:id` answers "no such
 *   person" for a hidden, a missing and a blocking person alike; their Takes list is simply empty).
 * - Across a block neither side sees the other's Takes, comments, profile or feed items. The database
 *   decides that with `private.is_blocked_between` (policies, views and feeds); this module only
 *   writes the row. The comment rule is in migration plsblock_01.
 * - Blocking someone ends the follows between you, in both directions, and cancels invitations that
 *   are still waiting in plans either of you organises. It also takes the blocked person off every
 *   Plan you organise (any answer, unless the Plan is over) and out of every Crew you own, so they can
 *   no longer read or post in those chats. Nothing is written about it: no notice, no chat line. They
 *   may still notice the Plan or Crew is gone from their list; that is a known trade-off.
 *   In Plans and Crews somebody else runs, both stay; the database hides each one's chat messages from
 *   the other (migration plsblock_02). Nobody can invite or add the other: Crew and Plan invites, and
 *   joining by link, already refuse a blocked pair.
 * - Unblocking removes only your own block. If they also blocked you, that block stays, silently.
 *   Follows and invitations do not come back.
 */
import { isoReq } from "../../lib/db";
import { bad, notFound } from "../../lib/errors";
import { isOpen } from "../plans/engine";
import { queueLockCheck } from "../plans/routes";
import { takeHandler, type TakeHandlers } from "../takes/binder";

export const blockHandlers: TakeHandlers = {
  listBlocks: takeHandler("listBlocks", async ({ deps, user }) => {
    // Only the caller's own rows (blocker_id), read as the service so the join to users needs no policy.
    const rows = await deps.db.service(user.userId, (tx) => tx<{ id: string; handle: string | null; firstName: string | null; photoPath: string | null; blockedAt: Date }[]>`
      select u.id, u.handle, u.first_name, u.photo_path, b.created_at as blocked_at
        from public.blocks b join public.users u on u.id = b.blocked_id
       where b.blocker_id = ${user.userId} and u.deleted_at is null
       order by b.created_at desc, u.id`);
    return { blocked: rows.map((r) => ({ id: r.id, handle: r.handle, firstName: r.firstName, photoPath: r.photoPath, blockedAt: isoReq(r.blockedAt) })) };
  }),

  blockUser: takeHandler("blockUser", async ({ deps, user, params }) => {
    if (params.userId === user.userId) throw bad("You can't block yourself.");
    await deps.db.service(user.userId, async (tx) => {
      // Any account that exists, whether or not its profile is visible to the caller: a person you
      // met in a plan may keep their profile private and you can still block them.
      const [u] = await tx`select 1 from public.users where id = ${params.userId} and deleted_at is null`;
      if (!u) throw notFound("No such person.");
      await tx`insert into public.blocks (blocker_id, blocked_id) values (${user.userId}, ${params.userId}) on conflict do nothing`;
      await tx`delete from public.follows
                where (follower_id = ${user.userId} and followed_id = ${params.userId})
                   or (follower_id = ${params.userId} and followed_id = ${user.userId})`;
      // Invitations nobody answered yet, in plans either of you organises.
      await tx`delete from public.plan_members m
                using public.plans p
                where m.plan_id = p.id and m.state = 'invited' and m.role <> 'organiser'
                  and ((p.organiser_id = ${user.userId} and m.user_id = ${params.userId})
                    or (p.organiser_id = ${params.userId} and m.user_id = ${user.userId}))`;
      // Plans the blocker organises: the blocked person goes, whatever they answered, so they can
      // no longer read or post in that chat. Plans that are over keep their rows (history stays as
      // it was; the chat policy hides the messages instead). Same clean-up as the organiser removing
      // someone, minus the removal note and any chat line: nobody is told.
      const gone = await tx<{ planId: string; status: string }[]>`
        delete from public.plan_members m
         using public.plans p
         where m.plan_id = p.id and p.kind = 'plan' and p.organiser_id = ${user.userId}
           and m.user_id = ${params.userId} and m.role <> 'organiser'
           and p.status not in ('happened', 'cancelled', 'expired')
        returning p.id as plan_id, p.status`;
      for (const g of gone) {
        if (isOpen(g.status)) {
          await tx`update public.pitches set status = 'withdrawn', updated_at = now()
                    where plan_id = ${g.planId} and pitched_by = ${params.userId} and status = 'active'`;
          await queueLockCheck(tx, g.planId);
        }
      }
      // Crews the blocker owns: the blocked person leaves them.
      await tx`delete from public.crew_members cm
                using public.crew_members o, public.crews c
                where cm.crew_id = c.id and c.deleted_at is null
                  and o.crew_id = c.id and o.user_id = ${user.userId} and o.role = 'owner'
                  and cm.user_id = ${params.userId} and cm.role <> 'owner'`;
    });
    return { blocked: true };
  }),

  unblockUser: takeHandler("unblockUser", async ({ deps, user, params }) => {
    // Only the caller's own row. Never touches a block the other person made.
    await deps.db.service(user.userId, (tx) => tx`
      delete from public.blocks where blocker_id = ${user.userId} and blocked_id = ${params.userId}`);
    return { blocked: false };
  }),
};
