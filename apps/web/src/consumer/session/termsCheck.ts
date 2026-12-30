// Before anybody is asked for the terms, or let through with nothing noted in this browser, the API is asked once whether
// it has a record: for a person signed in from before the note, and for one who left the terms step here and agreed on
// another device. The answer becomes the note (termsNote.ts). With no clear answer (no connection, slow, refused, an API
// from before) nothing is noted, and the next opening asks again. A page or a link waits for it for a few seconds, each by its own limit, and then goes on;
// an answer that comes later is noted all the same, and counts from the next opening. Not for an account that waits to be deleted.
import type { Client } from "@tonightly/contracts";
import { termsKey } from "./terms";
import { hasTerms, late, mustAskTerms, TERMS_PAGE_CHECK_MS } from "./termsNote";

/** One question for each account until the page is loaded again: everything that needs the answer waits for the same one. */
const checks = new Map<string, Promise<void>>();

/**
 * Never throws. `still`: this account is the one signed in; an answer that comes back for somebody who left is dropped.
 * `limit`: how long the caller waits. The first to ask sets it for everybody who waits for the same question.
 */
export function checkTerms(api: Pick<Client, "call">, userId: string, still: () => boolean, limit = TERMS_PAGE_CHECK_MS): Promise<void> {
  if (hasTerms(userId)) return Promise.resolve();
  let check = checks.get(userId);
  if (!check) checks.set(userId, (check = askApi(api, userId, still, limit).catch(() => undefined)));
  return check;
}

async function askApi(api: Pick<Client, "call">, userId: string, still: () => boolean, limit: number): Promise<void> {
  if (!still()) return;
  const key = termsKey(userId);
  const before = localStorage.getItem(key);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let slow = false;
  const wait = new Promise<void>((done) => (timer = setTimeout(() => done(void (slow = true)), limit)));
  const answer = api.call("getMyTerms").then((said) => {
    // Only a plain yes or no counts, and a tick or a new sign-in meanwhile stands.
    if (typeof said?.agreed !== "boolean" || !still() || localStorage.getItem(key) !== before) return;
    if (slow && !said.agreed && !mustAskTerms(userId)) late.add(userId);
    try {
      localStorage.setItem(key, JSON.stringify({ note: said.agreed ? "has" : "ask" }));
    } catch {
      // Nothing new can be kept: an "ask" left here must not go on asking somebody the API has a record of.
      if (said.agreed) localStorage.removeItem(key);
    }
  });
  await Promise.race([answer, wait]).finally(() => clearTimeout(timer));
}

/** For tests: as if the page was loaded again. */
export const _resetTermsChecks = () => {
  checks.clear();
  late.clear();
};
