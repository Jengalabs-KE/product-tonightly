/**
 * The four card lines of the group-loop Plan view (plan/12 5.3): "What changed", "Who's waiting on
 * whom", "Your say counted" and the head count line ("Booked for 6: 4 joined here, 2 added by
 * Wanjiru").
 *
 * This runs with the service key, so row security does not protect anything here: every rule below
 * is applied in code.
 *
 *   - Only counts and the organiser can ever be named. Nobody is named behind a Pass, a Can't, a
 *     budget, or a missing reply (plan/12 1.5).
 *   - A person who has not joined yet (state `invited`, or not approved) sees counts and no first
 *     name at all (plan/12 1.10: before "I'm in" the card shows a count, no friends' names).
 *   - A named guest is counted, never named, whether or not "they know" is ticked. The only name
 *     that can appear for a guest is the one of the person who added them, and only to someone who
 *     has joined and only when that person is themselves in the Plan.
 *   - "Your say counted" is about the caller's own votes and picks. It carries no one else's.
 *   - The line says "Booked for" only when the Plan's status is `booked`.
 */
import type { Tx } from "../../lib/db";

export interface CardChange {
  what: string;
  summary: string;
  at: string;
}

export interface CardWaiting {
  /** Who or what the Plan is waiting for. Never a friend. */
  on: "replies" | "organiser" | "venue";
  /** For `replies`: how many replies are still to come. A count, never who. */
  count: number | null;
  line: string;
}

export interface CardYourSay {
  kind: "pick" | "vote";
  /** How many places the caller has a pick or a vote on. */
  places: number;
  line: string;
}

export interface CardHeadCount {
  members: number;
  lightGuests: number;
  namedGuests: number;
  /** The head count set by hand, else everyone who is in and approved. */
  total: number;
  setByHand: boolean;
  line: string;
}

export interface PlanCard {
  whatChanged: CardChange | null;
  waiting: CardWaiting | null;
  yourSay: CardYourSay | null;
  headCount: CardHeadCount;
}

/** The plan row fields the card needs. */
export interface CardPlan {
  id: string;
  status: string;
  organiserId: string | null;
  headCount: number | null;
  lockReason: string | null;
}

/** Used only when a change was logged without a line. */
const CHANGE_FALLBACK: Record<string, string> = {
  place: "The place changed.",
  time: "The time changed.",
  date: "The day changed.",
  head_count: "The head count changed.",
  lock: "The plan was locked.",
  booking: "The booking changed.",
  co_organiser: "The co-organiser changed.",
  mode: "The way the group decides changed.",
  cancel: "The plan was cancelled.",
};

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export async function planCard(tx: Tx, plan: CardPlan, callerId: string): Promise<PlanCard> {
  const [me] = await tx<{ state: string; joinApproved: boolean }[]>`
    select state, join_approved from public.plan_members where plan_id = ${plan.id} and user_id = ${callerId}`;
  // First names are for people who have joined. Everyone else gets counts.
  const canSeeNames = !!me && me.joinApproved && me.state === "in";

  const [change] = await tx<{ what: string; summary: string | null; createdAt: Date }[]>`
    select what, summary, created_at from public.plan_changes
     where plan_id = ${plan.id} order by created_at desc, id desc limit 1`;

  const [m] = await tx<{ inCount: number; pending: number }[]>`
    select count(*) filter (where state = 'in')::int as in_count,
           count(*) filter (where state = 'invited')::int as pending
      from public.plan_members where plan_id = ${plan.id} and join_approved`;
  const guestRows = await tx<{ kind: "light" | "named"; state: string; addedBy: string | null; claimed: boolean }[]>`
    select kind, state, added_by, (token_hash is not null or joined_via = 'name_chip') as claimed
      from public.plan_guests where plan_id = ${plan.id} and join_approved`;

  const members = m?.inCount ?? 0;
  const lightGuests = guestRows.filter((g) => g.kind === "light" && g.state === "in").length;
  const namedIn = guestRows.filter((g) => g.kind === "named" && g.state === "in");
  const namedGuests = namedIn.length;
  // A claimed name is a person who joined from the link (as a light guest does), not one the
  // organiser is still holding a place for: the line counts it under "joined here".
  const namedClaimed = namedIn.filter((g) => g.claimed).length;
  const namedAdded = namedIn.filter((g) => !g.claimed);
  const pending = (m?.pending ?? 0) + guestRows.filter((g) => g.state === "invited").length;

  // The only first names the card can use: the organiser and the people who added a named guest.
  const nameIds = new Set<string>();
  if (plan.organiserId) nameIds.add(plan.organiserId);
  for (const g of namedIn) if (g.addedBy) nameIds.add(g.addedBy);
  const nameOf = new Map<string, string>();
  const inPlan = new Set<string>();
  if (canSeeNames && nameIds.size > 0) {
    const ids = [...nameIds];
    const users = await tx<{ id: string; firstName: string | null }[]>`
      select id, first_name from public.users where id = any(${ids}::uuid[])`;
    for (const u of users) nameOf.set(u.id, u.firstName ?? "A friend");
    const mine = await tx<{ userId: string }[]>`
      select user_id from public.plan_members
       where plan_id = ${plan.id} and join_approved and state = 'in' and user_id = any(${ids}::uuid[])`;
    for (const r of mine) inPlan.add(r.userId);
  }
  const who = (id: string | null, fallback: string): string => {
    if (id === callerId) return "you";
    if (canSeeNames && id && inPlan.has(id)) return nameOf.get(id) ?? fallback;
    return fallback;
  };

  // The head count line.
  const total = plan.headCount ?? members + lightGuests + namedGuests;
  const joinedHere = members + lightGuests + namedClaimed;
  const parts: string[] = [];
  if (joinedHere > 0 || namedAdded.length === 0) parts.push(`${joinedHere} joined here`);
  if (namedAdded.length > 0) {
    const byAdder = new Map<string | null, number>();
    for (const g of namedAdded) byAdder.set(g.addedBy, (byAdder.get(g.addedBy) ?? 0) + 1);
    const groups = [...byAdder.entries()].map(([id, n]) => ({ n, name: who(id, plural(n, "a friend", "friends")) }));
    // Several adders with the same fallback are merged so "friends" is not repeated.
    const merged = new Map<string, number>();
    for (const g of groups) merged.set(g.name, (merged.get(g.name) ?? 0) + g.n);
    let first = true;
    for (const [name, n] of merged) {
      parts.push(first ? `${n} added by ${name}` : `${n} by ${name}`);
      first = false;
    }
  }
  const lead = plan.status === "booked" ? `Booked for ${total}` : `${total} going`;
  const headCount: CardHeadCount = {
    members,
    lightGuests,
    namedGuests,
    total,
    setByHand: plan.headCount != null,
    line: `${lead}${plan.headCount != null ? " (set by hand)" : ""}: ${parts.join(", ")}`,
  };

  // Who's waiting on whom: a count of replies, or the organiser, or the venue. Never a friend.
  const organiser = plan.organiserId ? who(plan.organiserId, "the organiser") : "the organiser";
  let waiting: CardWaiting | null = null;
  if (plan.status === "gathering" || plan.status === "voting") {
    waiting = pending > 0
      ? { on: "replies", count: pending, line: `Waiting for ${pending} more ${plural(pending, "reply", "replies")}, then ${organiser} ${organiser === "you" ? "lock" : "locks"} the plan.` }
      : { on: "organiser", count: null, line: `Waiting on ${organiser} to lock the plan.` };
  } else if (plan.status === "locked" && plan.lockReason !== "outside") {
    waiting = { on: "organiser", count: null, line: `Waiting on ${organiser} to book.` };
  } else if (plan.status === "booking") {
    waiting = { on: "venue", count: null, line: "Waiting for the venue to confirm." };
  }

  // Your say counted: only the caller's own picks and votes.
  const own = await tx<{ kind: string }[]>`
    select v.kind from public.votes v join public.pitches p on p.id = v.pitch_id
     where v.plan_id = ${plan.id} and v.user_id = ${callerId} and p.status = 'active'`;
  let yourSay: CardYourSay | null = null;
  if (own.length > 0) {
    const kind = own.every((v) => v.kind === "pick") ? "pick" : "vote";
    yourSay = {
      kind,
      places: own.length,
      line: kind === "pick" ? "Your pick counted." : `Your say counted: ${own.length} ${plural(own.length, "place", "places")}.`,
    };
  }

  return {
    whatChanged: change
      ? { what: change.what, summary: change.summary ?? CHANGE_FALLBACK[change.what] ?? "The plan changed.", at: change.createdAt.toISOString() }
      : null,
    waiting,
    yourSay,
    headCount,
  };
}
