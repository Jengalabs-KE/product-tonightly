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
