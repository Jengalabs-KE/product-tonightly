/**
 * Is someone signed in to Plansy in this browser? Then a tap on a plan link is theirs, not a nameless guest's.
 * Only a look at what the account's own code stored (src/consumer/session): the sign-in itself loads with the
 * first tap, so the guest page's first screen stays light.
 */
import { DEFAULT_GUEST_NAME, type GuestCard } from "./contract";

const KEY = "tn.session.v1";

export function signedInAs(now = Date.now()): { firstName: string | null } | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as { refreshToken?: string; sessionEndsAt?: string; user?: { id?: string; firstName?: string | null } } | null;
    if (!s?.refreshToken || !s.user?.id || !(Date.parse(s.sessionEndsAt ?? "") > now)) return null;
    return { firstName: s.user.firstName ?? null };
  } catch {
    return null;
  }
}

/** "This browser is already on the plan as Amani." Asked wherever a guest place could become an account's. */
export const alreadyHere = (guestName: string) => `This browser is already on the plan as ${guestName === DEFAULT_GUEST_NAME ? "a guest with no name" : guestName}.`;
export const IF_THATS_YOU = "If that's you, the votes, answers, photos and any part of the bill from this browser move to your account, and they can't be moved back. If not, that person stays on the plan and you answer for yourself.";
/** The same question about a name the organiser added: it never moves. */
export const IF_ADDED_NAME = "The organiser added this name, so it stays on the plan either way. If it's you, we let them know, and you answer for yourself.";
export const addedNameStays = (guestName: string) => `The organiser added the name ${guestName}, so it can't move to your account. Only they can take it off the plan. Answer for yourself on the plan.`;

/** The card as someone who is not this browser's guest may see it: none of that guest's answers. */
export function asStranger(card: GuestCard): GuestCard {
  return {
    ...card,
    you: null,
    names: null,
    options: card.options.map((o) => ({ ...o, counts: null, mine: null, picked: false })),
    // "Used" and "say you're in first" are about that guest.
    ...(card.suggest === "used" || card.suggest === "out" ? { suggest: "open" as const } : {}),
    ...(card.stillComing ? { stillComing: { ...card.stillComing, answer: null } } : {}),
    ...(card.seats ? { seats: { ...card.seats, you: null } } : {}),
    ...(card.iDecide ? { iDecide: { ...card.iDecide, askAgain: false, mySuggestion: null, ...(card.iDecide.words ? { words: { ...card.iDecide.words, mine: null } } : {}) } } : {}),
  };
}
