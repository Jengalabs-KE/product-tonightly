import { bad, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { publicProfiles } from "../users/routes";

export const followHandlers: Handlers = {
  follow: handler("follow", async ({ deps, user, params }) => {
    if (params.userId === user.userId) throw bad("You can't follow yourself.");
    // Only people the caller can see: the public profile view hides people who chose "hide from
    // search" (unless you already share a group), web guests and blocked pairs.
    const [visible] = await deps.db.asUser(user.userId, (tx) => publicProfiles(tx, [params.userId]));
    if (!visible || visible.kind !== "member") throw notFound("No such person.");
    await deps.db.service(user.userId, async (tx) => {
      await tx`insert into public.follows (follower_id, followed_id) values (${user.userId}, ${params.userId})
               on conflict do nothing`;
    });
    return { following: true };
  }),

  unfollow: handler("unfollow", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, (tx) => tx`
      delete from public.follows where follower_id = ${user.userId} and followed_id = ${params.userId}`);
    return { following: false };
  }),

  // Blocks: the database's private.is_blocked_between() already hides each side from the other
  // (profiles, Takes, plans, search); these routes add and remove the row.
  blockUser: handler("blockUser", async ({ deps, user, params }) => {
    if (params.userId === user.userId) throw bad("You can't block yourself.");
    await deps.db.service(user.userId, async (tx) => {
      // The same answer whether or not the account exists, so blocking can't be used to probe for one.
      const [u] = await tx<{ id: string }[]>`select id from public.users where id = ${params.userId} and deleted_at is null`;
      if (!u) return;
      await tx`insert into public.blocks (blocker_id, blocked_id) values (${user.userId}, ${params.userId})
               on conflict do nothing`;
      // A block ends following both ways.
      await tx`delete from public.follows
                where (follower_id = ${user.userId} and followed_id = ${params.userId})
                   or (follower_id = ${params.userId} and followed_id = ${user.userId})`;
    });
    return { blocked: true };
  }),

  unblockUser: handler("unblockUser", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, (tx) => tx`
      delete from public.blocks where blocker_id = ${user.userId} and blocked_id = ${params.userId}`);
    return { blocked: false };
  }),

  listBlocks: handler("listBlocks", async ({ deps, user }) => ({
    blocked: await deps.db.service(user.userId, (tx) => tx<{ id: string; handle: string | null; firstName: string | null; photoPath: string | null; blockedAt: Date }[]>`
      select u.id, u.handle, u.first_name, u.photo_path, b.created_at as blocked_at
        from public.blocks b join public.users u on u.id = b.blocked_id
       where b.blocker_id = ${user.userId} and u.deleted_at is null
       order by b.created_at desc`).then((rows) => rows.map((r) => ({ ...r, blockedAt: r.blockedAt.toISOString() }))),
  })),

  listFollowing: handler("listFollowing", async ({ deps, user }) => ({
    users: await deps.db.asUser(user.userId, async (tx) => {
      const ids = await tx<{ id: string }[]>`select followed_id as id from public.follows where follower_id = ${user.userId}`;
      return publicProfiles(tx, ids.map((r) => r.id));
    }),
  })),

  listFollowers: handler("listFollowers", async ({ deps, user }) => ({
    users: await deps.db.asUser(user.userId, async (tx) => {
      const ids = await tx<{ id: string }[]>`select follower_id as id from public.follows where followed_id = ${user.userId}`;
      return publicProfiles(tx, ids.map((r) => r.id));
    }),
  })),
};
