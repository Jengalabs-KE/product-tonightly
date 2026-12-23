// Who can be in the bill calculator: the plan's members, and the guests who came by the plan link. Guests are not in
// `plan.members`: the organiser reads them from the guest list, everyone else from the plan's own "who is coming".
import { ApiCallError, comingGuests, comingOf, type Client } from "@tonightly/contracts";
import type { Plan } from "./words";

export interface Payer {
  id: string;
  name: string;
  organiser: boolean;
  /** Starts in the split. Someone who hasn't answered, or said no, is listed and can be added. */
  paying: boolean;
}

/** The guests this person can see, and why the organiser's list did not load, if it did not. */
export interface GuestsLoad {
  guests: Payer[];
  failed: boolean;
}

const guest = (id: string, name: string, paying = true): Payer => ({ id, name, organiser: false, paying });

export function memberPayers(plan: Plan): Payer[] {
  return plan.members.filter((m) => m.joinApproved).map((m) => ({ id: m.userId, name: m.firstName ?? "Guest", organiser: m.role === "organiser", paying: m.state !== "out" }));
}

/**
 * The guests in the plan's own count. No guest id is in it, so each gets one for this page only: the calculator
 * saves nothing. Someone who is counted but not named to this person still pays a share. A head count set by hand
 * says how big the table is, not who is in, so it adds nobody: the page says how many are missing (`handCountLeftOut`).
 */
export function countedGuests(plan: Plan): Payer[] {
  const c = comingOf(plan);
  const named = comingGuests(c).map((n, i) => guest(`guest-${i}`, `${n} (guest)`));
  if (c.setByHand) return named;
  const membersIn = plan.members.filter((m) => m.joinApproved && m.state === "in").length;
  const unnamed = Math.max(0, c.count - membersIn - named.length);
  return [...named, ...Array.from({ length: unnamed }, (_, i) => guest(`unnamed-${i}`, unnamed === 1 ? "Another person" : `Another person ${i + 1}`))];
}

/** The organiser's list has the guests who haven't answered too. A refusal means this kind of plan has no such list. */
export async function loadGuests(api: Client, plan: Plan): Promise<GuestsLoad> {
  if (plan.myRole !== "organiser") return { guests: countedGuests(plan), failed: false };
  try {
    const r = await api.call("listPlanGuests", { params: { planId: plan.id } });
    return { guests: r.guests.filter((g) => g.approved && g.state !== "out").map((g) => guest(g.guestId, `${g.firstName} (guest)`, g.state === "in")), failed: false };
  } catch (e) {
    if (e instanceof ApiCallError && (e.status === 400 || e.status === 403 || e.status === 404)) return { guests: countedGuests(plan), failed: false };
    return { guests: [], failed: true };
  }
}
