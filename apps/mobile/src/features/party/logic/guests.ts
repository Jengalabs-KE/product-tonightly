/** The host's guest list, in words and numbers. Pure, so the tests run without a screen. */
import type { ResponseOf } from "@tonightly/contracts";

export type Guest = ResponseOf<"listPartyGuests">["guests"][number];
export type Standing = "waiting" | "let_in" | "refused";

export const standingOf = (g: Pick<Guest, "accepted" | "declined">): Standing => (g.accepted ? "let_in" : g.declined ? "refused" : "waiting");
/** Waiting for the host: said going or maybe, and not decided. Somebody who can't come waits for nothing. */
export const waits = (g: Guest): boolean => g.answer !== "cant" && standingOf(g) === "waiting";
export const guestName = (g: Pick<Guest, "firstName">): string => g.firstName?.trim() || "A guest";

/** "Going + 2", "Maybe", "Can't go". */
export const answerText = (g: Pick<Guest, "answer" | "plusOnes">): string =>
  g.answer === "cant" ? "Can't go" : `${g.answer === "going" ? "Going" : "Maybe"}${g.plusOnes ? ` + ${g.plusOnes}` : ""}`;

export function standingText(g: Guest): string {
  const s = standingOf(g);
  if (s === "refused") return "You said not this time";
  if (g.answer === "cant") return s === "let_in" ? "You had let them in" : "";
  return s === "let_in" ? "On the list" : "Waiting for you";
}

/** What the host may still do with this guest. The server allows a decision to be turned round, both ways. */
export function choices(g: Guest): { letIn: boolean; notThisTime: boolean } {
  const s = standingOf(g);
  return { letIn: g.answer !== "cant" && s !== "let_in", notThisTime: s === "let_in" || waits(g) };
}

/** The API's own counts, from the list on screen, so a tap shows in the numbers at once. */
export function countsOf(guests: readonly Guest[]) {
  const on = guests.filter((g) => !g.declined);
  const said = (a: Guest["answer"]) => on.filter((g) => g.answer === a && (a === "cant" || g.accepted));
  return {
    going: said("going").length,
    maybe: said("maybe").length,
    cant: said("cant").length,
    waiting: on.filter(waits).length,
    plusOnes: said("going").reduce((n, g) => n + g.plusOnes, 0),
  };
}

/**
 * Those waiting come first when the page opens. After that nobody moves, so a second tap never lands on another
 * guest: a new guest is added at the end. `order` is the IDs as they stand.
 */
export function inOrder(guests: readonly Guest[], order: readonly string[]): string[] {
  const fresh = guests.filter((g) => !order.includes(g.userId));
  return [...order.filter((id) => guests.some((g) => g.userId === id)), ...[...fresh.filter(waits), ...fresh.filter((g) => !waits(g))].map((g) => g.userId)];
}

const names = (list: string[]): string =>
  list.length > 4 ? `${list.slice(0, 3).join(", ")} and ${list.length - 3} more` : list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : (list[0] ?? "");

/** The guests who hear that the party is off: they said going or maybe, and were not told no. */
const hears = (guests: readonly Guest[]) => guests.filter((g) => g.answer !== "cant" && !g.declined);

/** Before the host calls it off. */
export function beforeCallOff(guests: readonly Guest[] | null): string {
  const who = guests && hears(guests).length === 0
    ? "Nobody has said Going or Maybe, so there is nobody to tell."
    : "Guests with the app who said Going or Maybe get a notice, also those still waiting for you.";
  return `${who} The address goes from every guest's page. You can't undo this.`;
}

/**
 * After it. Somebody who answered on the web has no app to get a notice in, so "everyone was told" would not be
 * true: they are named, and the host tells them.
 */
export function afterCallOff(guests: readonly Guest[] | null): string {
  const off = "You called this party off.";
  if (!guests) return `${off} Guests with the app who said Going or Maybe get a notice. Anyone who answered on the web does not: tell them yourself.`;
  const to = hears(guests);
  if (!to.length) return `${off} Nobody had said Going or Maybe, so there was nobody to tell.`;
  const web = to.filter((g) => g.kind === "guest");
  if (!web.length) return `${off} Everyone who said Going or Maybe gets a notice.`;
  const them = `${names(web.map(guestName))} answered on the web and ${web.length > 1 ? "get" : "gets"} no notice. Tell ${web.length > 1 ? "them" : "this guest"} yourself.`;
  return web.length === to.length ? `${off} ${them}` : `${off} The guests with the app get a notice. ${them}`;
}

/** What the server says now about a guest whose tap did not stand, or whose row changed under it. */
export function changedText(before: Guest, now: Guest): string | null {
  return before.answer !== now.answer || before.plusOnes !== now.plusOnes ? `${guestName(now)} changed the answer: ${answerText(now)}.` : null;
}
