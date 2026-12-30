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

/**
 * What a host reads about notices. A guest may have turned them off, never said yes to them, have no app, have had
 * three that day, or be in quiet hours. The host is never told which: so the words promise no more than is true for
 * all of them, and ask the host to check.
 */
export const GET_A_NOTICE = "Guests with the app get a notice, unless they turned notices off.";
export const LATER = "It can come later or show only in Activity.";
const CHECK = "Check with anyone who doesn't answer you.";
/** An open page may still show it: on the web until it is loaded again, on a phone until it is back in touch. */
const ADDRESS_GOES = "The address goes from a guest's page when it loads again, and they may have seen it already.";

/** Guests who answered on the web have no app to get a notice in. They are named, and the host tells them. */
export function webWords(web: readonly Guest[]): string {
  const many = web.length > 1;
  return `${names(web.map(guestName))} answered on the web and ${many ? "get" : "gets"} no notice. Tell ${many ? "them" : "this guest"} yourself.`;
}
const onWeb = (g: Guest) => g.kind === "guest";

/** Those a call-off is for: they said going or maybe, and were not told no. */
const concerns = (guests: readonly Guest[]) => guests.filter((g) => g.answer !== "cant" && !g.declined);

/** Who gets a notice of a call-off, and who does not. The same before it and after it. */
function whoIsTold(guests: readonly Guest[] | null): string {
  const to = guests && concerns(guests);
  // "Your list": somebody across a block is not on it, and nothing here says so.
  if (to && !to.length)
    return guests.some((g) => g.answer !== "cant")
      // All of them were told no. One who had been let in may not have read it yet, so there is somebody to check with.
      ? "The guests who said Going or Maybe were told no by you. A notice may not have reached them. Check with anyone you took off the list."
      : "Nobody on your guest list said Going or Maybe, so there is nobody for you to tell.";
  const app = `${GET_A_NOTICE} It goes to those who said Going or Maybe, and can come later or show only in Activity. ${CHECK}`;
  if (!to) return `${app} Anyone who answered on the web gets no notice. Tell them yourself.`;
  const web = to.filter(onWeb);
  return [web.length < to.length ? app : "", web.length ? webWords(web) : ""].filter(Boolean).join(" ");
}

/** Before the host calls it off. */
export const beforeCallOff = (guests: readonly Guest[] | null): string => `${whoIsTold(guests)} ${ADDRESS_GOES} You can't undo this.`;
/** After it. */
export const afterCallOff = (guests: readonly Guest[] | null): string => `You called this party off. ${whoIsTold(guests)}`;

/** Before a guest who was let in is taken off the list. Somebody who can't come gets no notice, and needs none. */
export function beforeTakeOff(g: Guest): string {
  const told = g.answer === "cant" ? "" : onWeb(g) ? `${webWords([g])} ` : `${GET_A_NOTICE} ${LATER} ${CHECK} `;
  return `${told}${ADDRESS_GOES}`;
}

/** The word that stays under a guest who was just told no: only for one who gets no notice of it. */
export const afterNo = (g: Guest): string | null => (g.answer !== "cant" && onWeb(g) ? webWords([g]) : null);

/** What the server says now about a guest whose tap did not stand, or whose row changed under it. */
export function changedText(before: Guest, now: Guest): string | null {
  return before.answer !== now.answer || before.plusOnes !== now.plusOnes ? `${guestName(now)} changed the answer: ${answerText(now)}.` : null;
}
