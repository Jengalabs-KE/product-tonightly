// What stays in this browser when a sign-in ends (a sign-out, a deletion, the API's refusal, its end date). Everything
// else this app keeps goes, so a new key goes by itself. `browserKeys.test.tsx` lists every key; add new ones there.
// This is on every page: keep it small.

/** Stays: about the browser and not a person, an answer about Tilly that may not be saved yet (it does not say whose: tillyAnswer.ts), or another sign-in with its own Sign out (the venue pages). */
const STAYS = /^(tn\.(theme|low-data|tilly-(off|yes)|had\.v1|device\.v1|viewas\.v1|venue\..+|guest\.(session|device)\.v1)|plansy\.reloaded)$/;
/** The sign-in made on a plan link (app/(guest)/_lib/store.ts), and that page's ID for the API's limits. */
const LINK = ["tn.guest.session.v1", "tn.guest.device.v1"] as const;

/** Clears this browser. `left`: the sign-in ended by itself, so a question to Tilly that waits here stays, for its own
 * person only (lib/askHold.ts). Returns the refresh token of a plan-link sign-in of the same account, for the API to end. */
export function clearBrowser(userId: string | undefined, left?: boolean): string | null {
  let link: string | null = null;
  try {
    // Somebody else on a plan link stays signed in there, so what is noted about their terms stays too.
    const onLink = localStorage.getItem(LINK[0]) ?? "";
    const theirs = (k: string) => /^tonightly\.terms\./.test(k) && !k.endsWith(`${userId}`) && onLink.includes(`"${k.slice(16)}"`);
    for (const s of [localStorage, sessionStorage]) for (const k of Object.keys(s)) if (/^(tn|tonightly|plansy)\./.test(k) && !STAYS.test(k) && !theirs(k) && !(left && k === "tonightly.ask.held")) s.removeItem(k);
    const kept = JSON.parse(localStorage.getItem(LINK[0]) ?? "{}") as { userId?: string; refreshToken?: string };
    if (userId && kept.userId === userId) {
      link = kept.refreshToken ?? null;
      LINK.forEach((k) => localStorage.removeItem(k));
    }
  } catch {
    // Storage off or damaged: nothing more to clear.
  }
  return link;
}
