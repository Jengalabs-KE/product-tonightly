// Made-up test data only. No real people, phone numbers or locations.
import type { DecideInput } from "../src/decide.js";
import type { Member, Pitch, Place, Plan, Vote, VoteValue } from "../src/types.js";

export const H = 60 * 60 * 1000;
export const M = 60 * 1000;
/** Friday 19:00 on a fixed made-up day. */
export const T0 = Date.UTC(2026, 11, 4, 16, 0, 0); // 19:00 Nairobi (UTC+3)

export function member(id: string, over: Partial<Member> = {}): Member {
  return { id, joinedAt: T0 - 10 * H, diets: [], allergies: [], taste: {}, ...over };
}

export function place(id: string, over: Partial<Place> = {}): Place {
  return {
    id,
    name: `Place ${id.toUpperCase()}`,
    tags: [],
    opening: [{ start: T0 - 4 * H, end: T0 + 8 * H }],
    bookability: "instant",
    pricePerHead: 1500,
    lastCheckedAt: T0 - 24 * H,
    ...over,
  };
}

export function plan(memberIds: string[], over: Partial<Plan> = {}): Plan {
  return {
    id: "plan-1",
    organiserId: memberIds[0] ?? "a",
    occasion: "dinner",
    createdAt: T0 - 6 * H,
    suggestedWindow: { start: T0 + 30 * M, end: T0 + 3 * H },
    answers: Object.fromEntries(memberIds.map((id) => [id, { kind: "works" as const }])),
    memberIds,
    ...over,
  };
}

let pitchSeq = 0;
export function pitch(placeId: string, by: string, at = T0 - 5 * H + pitchSeq): Pitch {
  pitchSeq++;
  return { id: `p-${placeId}-${by}-${pitchSeq}`, placeId, by, source: by === "concierge" ? "concierge" : "search", at };
}

export function vote(memberId: string, placeId: string, value: VoteValue, at = T0 - 4 * H): Vote {
  return { memberId, placeId, value, at };
}

/** Build a decide input with every place pitched by the first member (or the concierge). */
export function input(
  members: Member[],
  places: Place[],
  votes: Vote[] = [],
  over: Partial<DecideInput> = {},
): DecideInput {
  const ids = members.map((m) => m.id);
  const p = over.plan ?? plan(ids);
  return {
    plan: p,
    members,
    places,
    pitches: places.map((pl, i) => pitch(pl.id, "concierge", T0 - 5 * H + i)),
    votes,
    now: T0 - 2 * H,
    ...over,
  };
}
