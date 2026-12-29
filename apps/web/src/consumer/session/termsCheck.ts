// Before anybody is asked for the terms, or let through with nothing noted in this browser, the API is asked once whether
// it has a record: for a person signed in from before the note, and for one who left the terms step here and agreed on
// another device. The answer becomes the note (termsNote.ts). With no clear answer (no connection, slow, refused, an API
// from before) nothing is noted, and the next opening asks again. Not for an account that waits to be deleted.
import type { Client } from "@tonightly/contracts";
import { termsKey } from "./terms";
import { hasTerms } from "./termsNote";

/** How long a page waits for the answer. After that it goes on, and a later answer does not count. */
export const TERMS_CHECK_MS = 3000;

/** One question for each account until the page is loaded again: everything that needs the answer waits for the same one. */
const checks = new Map<string, Promise<void>>();

/** Never throws. `still`: this account is the one signed in; an answer that comes back for somebody who left is dropped. */
export function checkTerms(api: Pick<Client, "call">, userId: string, still: () => boolean): Promise<void> {
  if (hasTerms(userId)) return Promise.resolve();
  let check = checks.get(userId);
  if (!check) checks.set(userId, (check = askApi(api, userId, still).catch(() => undefined)));
  return check;
}

async function askApi(api: Pick<Client, "call">, userId: string, still: () => boolean): Promise<void> {
  if (!still()) return;
  const key = termsKey(userId);
  const before = localStorage.getItem(key);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((done) => (timer = setTimeout(() => done(null), TERMS_CHECK_MS)));
  const said = await Promise.race([api.call("getMyTerms"), late]).finally(() => clearTimeout(timer));
  // Only a plain yes or no counts, and a tick or a new sign-in meanwhile stands.
  if (typeof said?.agreed !== "boolean" || !still() || localStorage.getItem(key) !== before) return;
  try {
    localStorage.setItem(key, JSON.stringify({ note: said.agreed ? "has" : "ask" }));
  } catch {
    // Nothing new can be kept: an "ask" left here must not go on asking somebody the API has a record of.
    if (said.agreed) localStorage.removeItem(key);
  }
}

/** For tests: as if the page was loaded again. */
export const _resetTermsChecks = () => checks.clear();
