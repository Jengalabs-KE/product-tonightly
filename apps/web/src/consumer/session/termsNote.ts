// What a sign-in said about the account's terms. It is no answer and is never sent; it stands for that account only, and
// goes with the rest at sign-out. Apart from terms.ts, which is on every page.
// - "ask": no record at the API. Asked whenever a page that needs an account opens (NameGate.tsx), or a plan or party
//   link (useLinkTerms.tsx), until the tick takes its place; an account waiting to be deleted, once it is kept.
// - "has": the API has the record, so the name step does not ask again.
// An API from before says nothing, and nothing is kept.
import { read, termsKey } from "./terms";

/** How long a plan or party link waits for the API's answer about the terms (useLinkTerms.tsx). */
export const TERMS_CHECK_MS = 3000;
// The pages of a signed-in person wait longer (termsCheck.ts). On a slow line all of this must arrive in that time, one
// after the other: the API client with its schemas (about 32 KB, fetched with the first call), then the question and its
// answer. They do not have the line to themselves: a font, the page's later files and the menu's page previews share it.
// Do not shorten it without measuring that on a slow line.
export const TERMS_PAGE_CHECK_MS = 4500;

/** Accounts whose "no record" came after the page had gone on: nobody is taken away from it, the next opening asks. */
export const late = new Set<string>();

export function noteSignIn(s: { askTerms?: boolean; user: { id: string } }): void {
  if (s.askTerms === undefined) return;
  late.delete(s.user.id);
  // An answer still on its way from this browser stands. So does one the API took, unless the API says it has none.
  const sent = read(s.user.id)?.sent;
  if (sent === false || (sent && !s.askTerms)) return;
  try {
    localStorage.setItem(termsKey(s.user.id), JSON.stringify({ note: s.askTerms ? "ask" : "has" }));
  } catch {
    // Storage blocked: asked at the next sign-in.
  }
}

export const mustAskTerms = (userId: string): boolean => read(userId)?.note === "ask" && !late.has(userId);

/** Ticked for this account, or the API has it. A copy from before terms records never went to the API: it does not count. */
export function hasTerms(userId: string): boolean {
  const kept = read(userId);
  return typeof kept?.sent === "boolean" || kept?.note === "has";
}
