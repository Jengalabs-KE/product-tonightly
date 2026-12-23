/** Words about people missing from a bill split, and about a bill nobody can be paid back on. The same on web and phone. */

interface SplitCard {
  people: readonly { id: string; name: string; state: string; organiser: boolean; me: boolean }[];
  /** The plan's own count, and the guests this person may see by name. A card saved by an older app has no `setByHand`. */
  coming?: { count: number; guests: readonly string[]; setByHand?: boolean } | undefined;
}

const more = (n: number, what?: string) => `${n} more ${what ?? (n === 1 ? "person" : "people")}`;
const byHand = (count: number) => ` The head count was set to ${count} by hand.`;

/** "Guests Akinyi, Baraka and 1 more person aren't in this split." `hidden` people are counted, never named. */
function missing(names: readonly string[], hidden: number): string {
  const shown = names.length > 3 ? names.slice(0, 2) : [...names];
  const rest = names.length - shown.length + hidden;
  if (rest) shown.push(more(rest, hidden ? undefined : "guests"));
  const last = shown.pop();
  const lead = names.length > 3 || names.length === 0 ? "" : names.length === 1 ? "Guest " : "Guests ";
  return `${lead}${shown.length ? `${shown.join(", ")} and ` : ""}${last} ${names.length + hidden === 1 ? "isn't" : "aren't"} in this split.`;
}

/**
 * Only the organiser can add guests to a split, and whoever shares a split is the one who gets paid back.
 * So a member is told to ask the organiser only when the organiser paid. Otherwise the guests' part comes off the
 * bill, and the person who paid collects it from them.
 * `picked` is everyone in the split now, the person who paid included.
 */
export function guestsLeftOut(card: SplitCard, paidBy: string, picked: readonly string[]): string | null {
  const { coming, people } = card;
  if (!coming || people.some((p) => p.me && p.organiser)) return null;
  const names = coming.guests;
  // The plan's own count is the people who said yes. A head count set by hand is the whole table, whatever they
  // answered, so whoever is picked for the split is in it.
  const here = coming.setByHand ? picked.length : people.filter((p) => p.state === "in").length;
  const hidden = Math.max(0, coming.count - here - names.length);
  if (names.length + hidden === 0) return null;
  const who = `${missing(names, hidden)}${coming.setByHand && hidden ? byHand(coming.count) : ""}`;
  const payer = people.find((p) => p.id === paidBy);
  if (!payer || payer.me) return `${who} Take their part off the bill first, or everyone else pays too much. Then ask them for it directly.`;
  if (payer.organiser) return `${who} Only ${payer.name} can add them: ask ${payer.name} to share the split. The amount here may be too high until then.`;
  return `${who} Take their part off the bill to see your right share. ${payer.name} needs to do the same, and ask them for it directly.`;
}

/** The calculator with `picked` people in the split, on a plan whose organiser set the head count to `count` by hand. */
export function handCountLeftOut(count: number, picked: number): string | null {
  return count > picked ? `${missing([], count - picked)}${byHand(count)} The shares here may be too high until their part is off the bill.` : null;
}

/** The organiser deleted their account and nobody took over, so there is no one to send people to. */
export const NO_ORGANISER = "This plan has no organiser any more, so we can't name who to settle with.";

/** On a closed bill whose payer is gone, when the plan has no organiser either. */
export const noOrganiserOnBill = (guestsOnBill: boolean): string =>
  `${NO_ORGANISER} Agree it with your group.${guestsOnBill ? " Guests who came by the link can't be added to a new bill: settle their part with them directly." : ""}`;
