// Huddle votes on the web (founder decisions of 30 Nov 2026, DECISIONS.md).
// #17: three votes in the app, In, Maybe and Pass. The database keeps room for Love, so a Love
//      already stored counts and shows as In.
// #4:  live totals stay on in small Plans, and the screen says plainly that they can show how the
//      others voted.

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

/** Said next to the vote, in every Plan: totals are live, so a small Plan is not anonymous. */
export const VOTE_TOTALS_NOTE =
  "Everyone in the plan sees live vote totals. In a small plan, the totals can show how each person voted.";
