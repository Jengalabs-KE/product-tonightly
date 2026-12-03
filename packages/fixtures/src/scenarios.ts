/**
 * Scenario fixtures for the group-loop test suite (G10, `tests/scenarios/`).
 *
 * One fixed clock and a few made-up crews and places. Every name is invented;
 * no real person, number or venue is used. The shapes match the huddle engine
 * v2 `Person` and `Option` types structurally, so this package does not need
 * to depend on the engine.
 */

/** Nairobi is UTC+3 all year. */
export const SCENARIO_UTC_OFFSET_MIN = 180;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * The scenario day: Friday 5 February 2027 in Nairobi (inside the pilot's
 * desk days, Thursday to Sunday). Midnight local time, as epoch milliseconds.
 */
export const SCENARIO_DAY_START = Date.parse("2027-02-04T21:00:00.000Z");

/** The local date of the scenario day. */
export const SCENARIO_DATE = "2027-02-05";

/**
 * Epoch milliseconds for a Nairobi local time on the scenario day.
 * `dayOffset` moves days: -1 is Thursday 4 Feb, 1 is Saturday 6 Feb.
 */
export function scenarioTime(hhmm: string, dayOffset = 0): number {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return SCENARIO_DAY_START + dayOffset * DAY + h * HOUR + m * MINUTE;
}

/** The local "HH:MM" of an epoch time (Nairobi), for readable test names and lines. */
export function scenarioClock(at: number): string {
  const local = new Date(at + SCENARIO_UTC_OFFSET_MIN * MINUTE);
  return `${String(local.getUTCHours()).padStart(2, "0")}:${String(local.getUTCMinutes()).padStart(2, "0")}`;
}

export type ScenarioPersonKind = "member" | "light_guest" | "named_guest";

export interface ScenarioPerson {
  id: string;
  kind: ScenarioPersonKind;
  /** A made-up first name. */
  name: string;
  in: boolean;
  /** A member (push), or a light guest who took WhatsApp updates. */
  reachable: boolean;
  joinedAt: number;
  hasStartArea?: boolean;
}

export interface ScenarioPlace {
  placeId: string;
  /** A made-up place name. */
  name: string;
  /** Fit score, 0 to 1. */
  fit: number;
  /** Area in the made-up Nairobi, for readability only. */
  area: string;
}

/** Six made-up places, best fit first. None is a real venue. */
export const SCENARIO_PLACES: readonly ScenarioPlace[] = [
  { placeId: "sc-place-kito", name: "Kito Grill", fit: 0.82, area: "Westlands" },
  { placeId: "sc-place-baobab", name: "Baobab Terrace", fit: 0.78, area: "Kilimani" },
  { placeId: "sc-place-jacaranda", name: "Jacaranda Kitchen", fit: 0.74, area: "Lavington" },
  { placeId: "sc-place-mvua", name: "Mvua Rooftop", fit: 0.7, area: "Upper Hill" },
  { placeId: "sc-place-simba", name: "Simba Lounge", fit: 0.66, area: "Karen" },
  { placeId: "sc-place-tamu", name: "Tamu Tamu Cafe", fit: 0.6, area: "Parklands" },
];

/** A seventh place, for the "list is full" row. */
export const SCENARIO_EXTRA_PLACE: ScenarioPlace = {
  placeId: "sc-place-nyota",
  name: "Nyota Garden",
  fit: 0.64,
  area: "Kileleshwa",
};

interface CrewSeed {
  key: string;
  why: string;
  people: Omit<ScenarioPerson, "joinedAt" | "in">[];
}

/**
 * Made-up crews. The first person of each crew is the organiser.
 * Ids start with `sc-` so they can never collide with the fixture world.
 */
export const SCENARIO_CREWS: readonly CrewSeed[] = [
  {
    key: "five-friends",
    why: "Five signed-in members, all reachable: the plain Simple mode night.",
    people: [
      { id: "sc-wanjiru", kind: "member", name: "Wanjiru", reachable: true, hasStartArea: true },
      { id: "sc-brian", kind: "member", name: "Brian", reachable: true, hasStartArea: true },
      { id: "sc-sam", kind: "member", name: "Sam", reachable: true, hasStartArea: true },
      { id: "sc-akinyi", kind: "member", name: "Akinyi", reachable: true },
      { id: "sc-musa", kind: "member", name: "Musa", reachable: true },
    ],
  },
  {
    key: "mixed-reach",
    why: "Members, light guests (one took WhatsApp updates) and a named guest.",
    people: [
      { id: "sc-otieno", kind: "member", name: "Otieno", reachable: true },
      { id: "sc-zuri", kind: "member", name: "Zuri", reachable: true },
      { id: "sc-guest-lena", kind: "light_guest", name: "Lena", reachable: true },
      { id: "sc-guest-tom", kind: "light_guest", name: "Tom", reachable: false },
      { id: "sc-named-kip", kind: "named_guest", name: "Kip", reachable: false },
    ],
  },
  {
    key: "whatsapp-only",
    why: "An organiser whose friends answer only in their own WhatsApp group.",
    people: [
      { id: "sc-neema", kind: "member", name: "Neema", reachable: true },
      { id: "sc-named-dan", kind: "named_guest", name: "Dan", reachable: false },
      { id: "sc-named-eve", kind: "named_guest", name: "Eve", reachable: false },
      { id: "sc-named-fay", kind: "named_guest", name: "Fay", reachable: false },
    ],
  },
];

export interface CrewOptions {
  /** People who are not in yet (by id). Everyone else is in. */
  out?: string[];
  /** When the first person joined; later people join one minute apart. */
  joinedFrom?: number;
}

/** A fresh copy of a crew's people, ready for one scenario. */
export function scenarioCrew(key: string, opts: CrewOptions = {}): ScenarioPerson[] {
  const crew = SCENARIO_CREWS.find((c) => c.key === key);
  if (!crew) throw new Error(`Unknown scenario crew: ${key}`);
  const from = opts.joinedFrom ?? scenarioTime("16:00");
  const out = new Set(opts.out ?? []);
  return crew.people.map((p, i) => ({ ...p, in: !out.has(p.id), joinedAt: from + i * MINUTE }));
}

/** A late joiner, made up, for rows 8, 25, 43 and 44. */
export function scenarioLateJoiner(at: number, kind: ScenarioPersonKind = "light_guest"): ScenarioPerson {
  return { id: `sc-late-${kind}`, kind, name: "Juma", in: true, reachable: kind === "member", joinedAt: at };
}
