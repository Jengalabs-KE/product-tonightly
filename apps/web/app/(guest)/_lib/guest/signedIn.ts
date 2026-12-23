/**
 * Is someone signed in to Plansy in this browser? Then a tap on a plan link is theirs, not a nameless guest's.
 * Only a look at what the account's own code stored (src/consumer/session): the sign-in itself loads with the
 * first tap, so the guest page's first screen stays light.
 */
const KEY = "tn.session.v1";

export function signedInAs(now = Date.now()): { firstName: string | null } | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as { refreshToken?: string; sessionEndsAt?: string; user?: { id?: string; firstName?: string | null } } | null;
    if (!s?.refreshToken || !s.user?.id || !(Date.parse(s.sessionEndsAt ?? "") > now)) return null;
    return { firstName: s.user.firstName ?? null };
  } catch {
    return null;
  }
}
