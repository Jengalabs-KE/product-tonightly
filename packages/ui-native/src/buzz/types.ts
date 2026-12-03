/**
 * What the buzz components draw. These are the shapes `ranking.buzzText()` and `ranking.buzzSheet()` return
 * (packages/ranking/src/buzz.ts and buzzSheet.ts); they are repeated here because the kit does not depend on
 * the ranking package. The app calls ranking, then passes the result in. The kit decides nothing about buzz:
 * no label in means nothing drawn.
 */
export type BuzzIconKind = "flame" | "ticket" | "bookmark";

export interface BuzzTextLike {
  icon: BuzzIconKind;
  /** The card pill, 32 characters at most: "120+ this week", "Selling fast", "Saved by 40+". */
  pill: string;
  /** The detail line: "120+ mentions this week · Instagram, Plansy · up from last week". */
  line: string;
  /** The full sentence for screen readers. */
  spoken: string;
}

export interface BuzzSheetLike {
  title: string;
  text: BuzzTextLike;
  ticketLine: string | null;
  families: { family: string; text: string }[];
  links: { family: string; source: string; url: string; when: string }[];
  footer: string;
}
