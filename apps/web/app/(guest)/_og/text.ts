// Words for the share cards. Plain functions, so they can be tested without drawing an image.

/** Said under the title on the site card and on any card whose page cannot be read. */
export const SITE_CARD = { title: "Everyone's in.", line: "Find a place, vote with your crew, go." };

/** The footer line on every card. */
export const CARD_FOOTER = "Everyone's in.";

/** The head count is shown from this many people up; fewer would read as an empty plan. */
export const MIN_HEADCOUNT = 3;

/** "Fri 4 Dec · 7:30 to 10pm": the time range reads "to", not an en dash. */
export function readableWhen(when: string): string {
  return when.replace(" – ", " to ");
}

/** The invite line: when, then "5 people" only from 3 people up. */
export function inviteLine(when: string, memberCount: number | null | undefined): string {
  const w = readableWhen(when);
  if (typeof memberCount !== "number" || memberCount < MIN_HEADCOUNT) return w;
  return `${w} · ${memberCount} people`;
}

/**
 * The public link preview never names the organiser or host: anyone holding the link sees it, so the
 * first name stays out of the picture, the page title and the Open Graph and Twitter text.
 */
export const INVITE_WHO = "A friend";

/** "A friend invited you to": the over-line on the invite picture. */
export function inviteOverline(): string {
  return `${INVITE_WHO} invited you to`;
}

/** "A friend invited you: Friday dinner": the page title and the Open Graph and Twitter title. */
export function inviteTitle(planTitle: string): string {
  return `${INVITE_WHO} invited you: ${planTitle}`;
}

/** Place card over-line: the area only, in sentence case ("Milimani"), never "Business · Milimani". */
export function placeOverline(area: string | null | undefined): string {
  return area?.trim() || "Nairobi";
}

/** Titles are cut at two lines by the layout; this is a backstop for very long unbroken text. */
export function clampTitle(title: string, max = 90): string {
  const t = title.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}
