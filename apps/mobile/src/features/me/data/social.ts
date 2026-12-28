import { useApi, useSession } from "@/src/shell/Shell";
import { useLoad } from "./load";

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
  const out = new Set((following.data?.users ?? []).map((u) => u.id));
  const inn = new Set((followers.data?.users ?? []).map((u) => u.id));
  return {
    following: out,
    followers: inn,
    isMutual: (id: string | null | undefined) => !!id && out.has(id) && inn.has(id),
    reload: async () => {
      await Promise.all([following.reload(), followers.reload()]);
    },
    lists: { following, followers },
  };
}
