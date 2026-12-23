import { ApiCallError } from "@tonightly/contracts";
import type { SessionStore } from "./session";

/**
 * Sends one call with the session's access token, refreshed before it runs out, and once more after a 401 (the token
 * expired between the check and the call).
 *
 * The call belongs to the account signed in when it was made. If someone else has signed in since, it is not sent,
 * first time or again: it would go out in their name.
 */
export async function asOneAccount<R>(session: Pick<SessionStore, "getAccessToken" | "invalidateAccess" | "getState" | "accountId">, send: (token: string | null) => Promise<R>): Promise<R> {
  const state = session.getState();
  const account = state.status === "signedIn" ? state.user.id : null;
  const token = await session.getAccessToken();
  if (token && session.accountId() !== account) throw new ApiCallError(401, "unauthorised", "You signed out before this was sent.");
  try {
    return await send(token);
  } catch (e) {
    if (!(e instanceof ApiCallError) || e.status !== 401 || !token || session.accountId() !== account) throw e;
    // Only the call whose token failed forgets it, so parallel 401s cause one refresh, not many.
    session.invalidateAccess(token);
    const fresh = await session.getAccessToken();
    if (!fresh || fresh === token || session.accountId() !== account) throw e;
    return send(fresh);
  }
}
