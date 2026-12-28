// The terms answer (pxterms). The proof is at the API, which sets the time. This browser keeps a copy under the
// account until the sign-in ends: `sent: false` means the API has not taken it yet, so it is sent again later
// (TermsLater.tsx). A copy from before this has no `sent`: it is never sent, as its time would be wrong, and the
// person is asked once at their next sign-in. TermsLater is on every page: keep this small.
import type { Client } from "@tonightly/contracts";

/** `note`: see termsNote.ts. */
type Kept = { version: string; acceptedAt: string; sent?: boolean; note?: string };

export function termsKey(userId: string): string {
  return `tonightly.terms.${userId}`;
}

export function read(userId: string): Partial<Kept> | null {
  try {
    return JSON.parse(localStorage.getItem(termsKey(userId)) ?? "null") as Partial<Kept> | null;
  } catch {
    return null;
  }
}

function write(userId: string, kept: Kept) {
  try {
    localStorage.setItem(termsKey(userId), JSON.stringify(kept));
  } catch {
    // Storage full or blocked: the answer still goes to the API. An "ask" left here would send them round in a circle.
    try {
      localStorage.removeItem(termsKey(userId));
    } catch {
      // Nothing is kept, so nothing asks.
    }
  }
}

/** Ticked here, and the API does not have it yet. */
export const termsWait = (userId: string) => read(userId)?.sent === false;

const sending = new Set<string>();

/** Sends the answer. Never throws, and nothing waits for it. After a sign-out (`still` is false) nothing is written. */
async function send(api: Pick<Client, "call">, userId: string, kept: Kept, still = () => true): Promise<void> {
  if (sending.has(userId)) return;
  sending.add(userId);
  try {
    await api.call("recordTerms", { body: { document: "terms_of_use", version: kept.version } });
    if (still()) write(userId, { ...kept, sent: true });
  } catch {
    // Still marked as not sent.
  } finally {
    sending.delete(userId);
  }
}

/** The box was ticked: kept here, then sent. `api` is for this account only (accountClient): it fails after a sign-out.
 * Null while the account waits to be deleted, as the API takes nothing then: TermsLater sends it once it is kept. */
export function agreeToTerms(api: Pick<Client, "call"> | null, userId: string, version: string): void {
  const kept = { version, acceptedAt: new Date().toISOString(), sent: false };
  write(userId, kept);
  if (api) void send(api, userId, kept);
}

/** Sends an answer that did not get through before, while `still` says this account is the one signed in. */
export function sendWaitingTerms(api: Pick<Client, "call">, userId: string, still: () => boolean): void {
  if (still() && termsWait(userId)) void send(api, userId, read(userId) as Kept, still);
}
