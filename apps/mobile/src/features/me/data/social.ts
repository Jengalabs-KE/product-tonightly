import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { choose, useKept, useWanted } from "./choices";
import { forgetLoads } from "./memory";
import { useLoad } from "./load";
import { forgetTapped } from "./tapped";

/**
 * Who you follow and who follows you, as ID sets. "Mutual" decides the friends-only reactions
 * (docs/product/06 G9) and the Follow button. One load per screen; small lists at MVP.
 */
export function useFollows() {
  const api = useApi();
  const session = useSession();
  const me = session.status === "signedIn" ? session.user : null;
  const member = me !== null && me.kind === "member";
  const following = useLoad(() => api.call("listFollowing"), "following", member, { remember: true });
  const followers = useLoad(() => api.call("listFollowers"), "followers", member, { remember: true });
  type User = NonNullable<typeof following.data>["users"][number];
  useKept("follow", ({ userId, on, user }) => following.write((d) => {
    const others = d.users.filter((u) => u.id !== userId);
    // Without the person's row (followed from an invite), the next read brings it.
    return { users: on ? [...others, ...(user ? [user as User] : d.users.filter((u) => u.id === userId))] : others };
  }), following.reload);
  const wanted = useWanted("follow");
  const saved = new Set((following.data?.users ?? []).map((u) => u.id));
  /** With what is on its way: an unfollowed person counts as unfollowed from the tap. */
  const followsNow = (id: string) => wanted(id) ?? saved.has(id);
  const inn = new Set((followers.data?.users ?? []).map((u) => u.id));
  return {
    follows: followsNow,
    /** A follow or an unfollow of this person is on its way. */
    saving: (id: string) => wanted(id) !== undefined,
    followers: inn,
    isMutual: (id: string | null | undefined) => !!id && saved.has(id) && followsNow(id) && inn.has(id),
    reload: async () => {
      await Promise.all([following.reload(), followers.reload()]);
    },
    lists: { following, followers },
  };
}

/**
 * Follow or unfollow someone, from any page. "Friends" means both follow each other, so an unfollow protects: it is kept
 * outside the page until the server has it (choices.ts), and one person's taps go in order wherever they were made.
 */
export function useFollow() {
  const api = useApi();
  const analytics = useAnalytics();
  return (p: { userId: string; name: string; user?: unknown }, on: boolean, send?: () => Promise<unknown>) => {
    const forget = () => {
      // What an unfollowed person shared with friends only is not to be drawn again from memory.
      forgetLoads();
      forgetTapped();
    };
    if (!on) forget();
    return choose({
      about: "follow", field: p.userId, queue: p.userId, value: on, what: `${on ? "following" : "unfollowing"} ${p.name}`,
      run: async () => {
        await (send ? send() : api.call(on ? "follow" : "unfollow", { params: { userId: p.userId } }));
        return { userId: p.userId, on, user: p.user };
      },
      ok: () => {
        if (on) analytics.track("follow", { target: "user" });
        // Again: a page read while this was on its way may hold it still.
        else forget();
      },
    });
  };
}
