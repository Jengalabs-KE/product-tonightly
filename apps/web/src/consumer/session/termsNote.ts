// What a sign-in said about an account that cannot answer the terms yet, or has answered already. It is no answer and is
// never sent; it goes with the rest at sign-out. Apart from terms.ts, which is on every page.
// - "ask": waiting to be deleted, with no record at the API. Asked once the account is kept (DataRights.tsx).
// - "has": the API has the record, so the name step does not ask again.
import { read, termsKey, termsWait } from "./terms";

export function noteTerms(userId: string, note: "ask" | "has"): void {
  // An answer still on its way from this browser stands.
  if (termsWait(userId)) return;
  try {
    localStorage.setItem(termsKey(userId), JSON.stringify({ note }));
  } catch {
    // Storage blocked: asked at the next sign-in.
  }
}

export const mustAskTerms = (userId: string): boolean => read(userId)?.note === "ask";

/** Ticked for this account, or the API has it. A copy from before terms records never went to the API: it does not count. */
export function hasTerms(userId: string): boolean {
  const kept = read(userId);
  return typeof kept?.sent === "boolean" || kept?.note === "has";
}
