import { ApiCallError } from "@tonightly/contracts";
import type { SessionStore } from "./session";

/**
 * Sends one call with the session's access token, refreshed before it runs out, and once more after a 401 (the token
 * expired between the check and the call).
 *
 * The call belongs to the account signed in when it was made. If someone else has signed in since, it is not sent,
 * first time or again: it would go out in their name. An answer that arrives after they left is dropped: it counts as a
 * failure, so nothing draws or keeps it.
 */
export async function asOneAccount<R>(session: Pick<SessionStore, "getAccessToken" | "invalidateAccess" | "getState" | "accountId">, send: (token: string | null) => Promise<R>): Promise<R> {
  const state = session.getState();
  const account = state.status === "signedIn" ? state.user.id : null;
  const theirs = (got: R): R => {
    const now = session.getState();
    if (account !== null && !(now.status === "signedIn" && now.user.id === account)) throw new ApiCallError(401, "unauthorised", "You signed out before this answer came.");
    return got;
  };
  const token = await session.getAccessToken();
  if (token && session.accountId() !== account) throw new ApiCallError(401, "unauthorised", "You signed out before this was sent.");
  let answer: R;
  try {
    answer = await send(token);
  } catch (e) {
    if (!(e instanceof ApiCallError) || e.status !== 401 || !token || session.accountId() !== account) throw e;
    // Only the call whose token failed forgets it, so parallel 401s cause one refresh, not many.
    session.invalidateAccess(token);
    const fresh = await session.getAccessToken();
    if (!fresh || fresh === token || session.accountId() !== account) throw e;
    answer = await send(fresh);
  }
  // Outside the try: a dropped answer is never a reason to send the call again.
  return theirs(answer);
}
