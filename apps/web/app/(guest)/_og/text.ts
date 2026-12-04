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

/** "Amina invited you to", or "A friend invited you to" when the first name is not known. */
export function inviteOverline(firstName: string | null | undefined): string {
  const name = firstName?.trim();
  return `${name ? name : "A friend"} invited you to`;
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
