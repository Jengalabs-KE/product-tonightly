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
 *   are still waiting in plans either of you organises. Nobody can invite or add the other: Crew and
 *   Plan invites, and joining by link, already refuse a blocked pair.
 * - Unblocking removes only your own block. If they also blocked you, that block stays, silently.
 *   Follows and invitations do not come back.
 */
import { isoReq } from "../../lib/db";
import { bad, notFound } from "../../lib/errors";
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
