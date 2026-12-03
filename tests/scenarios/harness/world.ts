/**
 * Builders for one scenario: a plan, its people, its places and their answers,
 * all on the fixed scenario clock. Defaults: Wanjiru's five friends, a Simple
 * mode `pick_place` plan made at 16:00 for a table at 20:00 on Friday 5 Feb 2027
 * (the "Made 4:00pm" column of plan/12 1.6).
 */
import type { Cant, Option, Person, Plan, Vote, VoteValue } from "./engine.js";
import {
  SCENARIO_EXTRA_PLACE,
  SCENARIO_PLACES,
  SCENARIO_UTC_OFFSET_MIN,
  scenarioCrew,
  scenarioTime,
  type CrewOptions,
} from "./fixtures.js";

export const MIN = 60_000;
export const HOUR = 60 * MIN;

/** Nairobi local time on the scenario day (Friday 5 Feb 2027), as epoch ms. */
export const at = scenarioTime;

/** A crew's people as engine `Person`s. */
export function crew(key = "five-friends", opts: CrewOptions = {}): Person[] {
  return scenarioCrew(key, opts);
}

/** The first `n` made-up places as engine options (best fit first). `extra` adds the seventh. */
export function places(n = 3, opts: { extra?: boolean } = {}): Option[] {
  const list = SCENARIO_PLACES.slice(0, n).map((p) => ({ placeId: p.placeId, name: p.name, fit: p.fit }));
  if (opts.extra) list.push({ placeId: SCENARIO_EXTRA_PLACE.placeId, name: SCENARIO_EXTRA_PLACE.name, fit: SCENARIO_EXTRA_PLACE.fit });
  return list;
}

/** Short names for the places, in fit order: A Kito Grill, B Baobab Terrace, C Jacaranda Kitchen, D, E, F. */
export const A = SCENARIO_PLACES[0]!.placeId;
export const B = SCENARIO_PLACES[1]!.placeId;
export const C = SCENARIO_PLACES[2]!.placeId;
export const D = SCENARIO_PLACES[3]!.placeId;

let planSeq = 0;

/** A plan with the defaults above; override anything. */
export function plan(p: Partial<Plan> = {}): Plan {
  planSeq++;
  const createdAt = p.createdAt ?? at("16:00");
  return {
    id: `sc-plan-${planSeq}`,
    mode: "simple",
    shape: "pick_place",
    state: "open",
    organiserId: "sc-wanjiru",
    createdAt,
    sharedAt: createdAt,
    tableTime: at("20:00"),
    utcOffsetMin: SCENARIO_UTC_OFFSET_MIN,
    ...p,
  };
}

/** Simple mode: "I'm in, B works". */
export function pick(personId: string, placeId: string, when: number): Vote {
  return { personId, placeId, value: "in", kind: "pick", at: when };
}

/** The open vote: In, Maybe or Pass on one place. */
export function vote(personId: string, placeId: string, value: VoteValue, when: number): Vote {
  return { personId, placeId, value, kind: "vote", at: when };
}

/** A quick re-pick vote. */
export function repickVote(personId: string, placeId: string, value: VoteValue, when: number): Vote {
  return { personId, placeId, value, kind: "repick", at: when };
}

export function cant(personId: string, placeId: string, source: "member" | "guest", when: number): Cant {
  return { personId, placeId, source, at: when };
}
