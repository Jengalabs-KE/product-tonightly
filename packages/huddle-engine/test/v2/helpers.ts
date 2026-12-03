// Made-up test data only. No real people, phone numbers or locations.
import type { Option, Person, Plan, Vote, VoteValue } from "../../src/v2/index.js";

export const OFFSET = 180; // Nairobi, UTC+3
export const MIN = 60 * 1000;
export const HR = 60 * MIN;

/** Local Nairobi time on a made-up Friday, 4 Dec 2026 (day 0), or `dayShift` days later. */
export function at(hh: number, mm = 0, dayShift = 0): number {
  return Date.UTC(2026, 11, 4 + dayShift, hh, mm) - OFFSET * MIN;
}

export function person(id: string, over: Partial<Person> = {}): Person {
  const name = id.charAt(0).toUpperCase() + id.slice(1);
  return { id, kind: "member", name, in: true, reachable: true, joinedAt: at(9), ...over };
}

export function opt(id: string, fit = 0.5, over: Partial<Option> = {}): Option {
  const name = `Place ${id.toUpperCase()}`;
  return { placeId: id, name, fit, ...over };
}

let seq = 0;
export function vote(personId: string, placeId: string, value: VoteValue = "in", kind: Vote["kind"] = "vote", t?: number): Vote {
  seq++;
  return { personId, placeId, value, kind, at: t ?? at(12) + seq };
}

export function pick(personId: string, placeId: string, t?: number): Vote {
  return vote(personId, placeId, "in", "pick", t);
}

export function plan(over: Partial<Plan> = {}): Plan {
  return {
    id: "plan-v2",
    mode: "simple",
    shape: "pick_place",
    state: "open",
    organiserId: "org",
    createdAt: at(13),
    sharedAt: at(13, 5),
    tableTime: at(20),
    utcOffsetMin: OFFSET,
    ...over,
  };
}
