// Huddle votes on the web (founder decisions of 30 Nov 2026, DECISIONS.md).
// #17: three votes in the app, In, Maybe and Pass. The database keeps room for Love, so a Love
//      already stored counts and shows as In.
// Totals: when they show, and the words beside the vote, are one rule shared with the app and the
//      guest page (voteTotalsVisible and VOTE_TOTALS_NOTE in the contracts).

export type StoredVote = "love" | "in" | "maybe" | "pass";
export type ShownVote = "in" | "maybe" | "pass";

/** The vote as the app shows it: a stored Love is In. */
export const shownVote = (v: StoredVote | null | undefined): ShownVote | null => (v === "love" ? "in" : v ?? null);

/** "3 in · 1 maybe · 1 pass", with any stored Love counted as In; null before anyone votes. */
export function tallyText(t: { love?: number; in: number; maybe: number; pass: number; total: number } | undefined): string | null {
  if (!t || !t.total) return null;
  const ins = t.in + (t.love ?? 0);
  return [ins ? `${ins} in` : null, t.maybe ? `${t.maybe} maybe` : null, t.pass ? `${t.pass} pass` : null].filter(Boolean).join(" · ");
}

export { VOTE_TOTALS_NOTE } from "@tonightly/contracts";
