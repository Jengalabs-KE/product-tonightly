import { DEFAULT_CONFIG, type EngineConfig } from "./config.js";
import { CLOSED_WORDS, closedDuring } from "./time.js";
import { finite, normKey } from "./util.js";
import type { Constraint, ConstraintKind, Diet, Member, Place, TimeRange } from "./types.js";

export interface FilterResult {
  /** Passes every hard limit (unknowns allowed). */
  eligible: boolean;
  failures: Constraint[];
  unknowns: Constraint[];
}

export interface FilterContext {
  /** Members who are in. */
  members: Member[];
  /** The agreed window, or the booking slot. */
  window: TimeRange;
  /** Group size, if known. Defaults to the number of members. */
  groupSize?: number;
  /**
   * People whose limits count (diet, allergy, budget, "not tonight", area) but who are not scored and
   * do not change the group size: guests. Anyone who said "Can't go" must not be passed here.
   */
  limitOnly?: Member[];
  config?: EngineConfig;
}

/** Limits that come from a person, not from the place. Others may only learn their effect, never which kind it is. */
const PERSONAL: ReadonlySet<string> = new Set<ConstraintKind>(["diet", "allergy", "not_tonight", "age", "budget", "area"]);
export const isPersonal = (kind: string): boolean => PERSONAL.has(kind);

const DIET_WORDS: Record<Diet, string> = {
  vegan: "vegan",
  vegetarian: "vegetarian",
  pescatarian: "pescatarian",
  jain: "Jain",
  hindu_vegetarian: "Hindu vegetarian",
  halal: "halal",
  kosher: "kosher",
  no_pork: "no pork",
  no_alcohol: "alcohol-free",
};

/**
 * Whether a place supports a diet: true, false or undefined (unknown).
 * Uses what other answers imply: vegan, Jain or Hindu vegetarian options mean
 * vegetarian options; halal or kosher means pork-free options; no vegetarian
 * options rules out vegan, Jain and Hindu vegetarian.
 */
export function dietSupport(place: Place, diet: Diet): boolean | undefined {
  const d = safeMap(place.diets) as Partial<Record<Diet, boolean>>;
  const key = normKey(diet) as Diet;
  const explicit = d[key];
  if (explicit !== undefined) return explicit;
  switch (key) {
    case "vegetarian":
      if (d.vegan || d.jain || d.hindu_vegetarian) return true;
      return undefined;
    case "pescatarian":
      if (d.vegetarian || d.vegan) return true;
      return undefined;
    case "vegan":
    case "jain":
    case "hindu_vegetarian":
      if (d.vegetarian === false) return false;
      return undefined;
    case "no_pork":
      if (d.halal || d.kosher) return true;
      return undefined;
    default:
      return undefined;
  }
}

/**
 * Place data keyed by diet or allergen, with keys in `normKey` form. If the
 * same key appears twice with different answers, "not supported" wins.
 */
function safeMap(rec: Partial<Record<string, boolean>> | undefined): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(rec ?? {})) {
    if (typeof v !== "boolean") continue;
    const nk = normKey(k);
    out[nk] = nk in out ? out[nk]! && v : v;
  }
  return out;
}

function dietWord(diet: string): string {
  return DIET_WORDS[diet as Diet] ?? diet.replace(/_/g, " ");
}

function add(list: Constraint[], kind: ConstraintKind, status: Constraint["status"], memberId: string, detail: string | undefined, publicText: string): void {
  const found = list.find((c) => c.kind === kind && c.detail === detail);
  if (found) {
    if (!found.memberIds.includes(memberId)) found.memberIds.push(memberId);
    return;
  }
  const c: Constraint = { kind, status, memberIds: [memberId], publicText };
  if (detail !== undefined) c.detail = detail;
  list.push(c);
}

function allergenWord(a: string): string {
  return a.replace(/_/g, " ");
}

/**
 * A personal limit in words for the person it is about, and for nobody else.
 * Built from the kind and the detail alone, so it cannot depend on who else has the same limit.
 */
export function ownLimitText(c: Constraint): string {
  const word = (c.detail ?? "").replace(/_/g, " ");
  switch (c.kind) {
    case "diet":
      return `it has no ${dietWord(c.detail ?? "")} options for you`;
    case "allergy":
      return `it's not safe for your ${word} allergy`;
    case "not_tonight":
      return `you said no ${word} tonight`;
    case "area":
      return "it's in an area you can't travel to";
    case "budget":
      return "it's over your budget";
    case "age":
      return "it's 18+ and you told us you're under 18";
    default:
      return c.publicText;
  }
}

/**
 * Apply the hard filters to one place. A place can win only if it passes all of them:
 * open for the whole window, every member's allergy, diet, faith and "not tonight"
 * rules, price at or below the lowest budget cap plus 10%, capacity, and age rules.
 * Unknown data is allowed but listed in `unknowns`.
 */
export function checkPlace(place: Place, ctx: FilterContext): FilterResult {
  const config = ctx.config ?? DEFAULT_CONFIG;
  const failures: Constraint[] = [];
  const unknowns: Constraint[] = [];

  // Opening hours.
  const closed = place.opening === undefined ? null : closedDuring(place.opening, ctx.window);
  if (place.opening === undefined) {
    unknowns.push({ kind: "hours", status: "unknown", memberIds: [], publicText: "opening hours not confirmed" });
  } else if (closed) {
    failures.push({ kind: "hours", status: "fail", memberIds: [], publicText: CLOSED_WORDS[closed] });
  } else if (place.openingStale) {
    unknowns.push({ kind: "hours", status: "unknown", memberIds: [], publicText: "opening hours not confirmed" });
  }

  // Limit-only people (for example guests) count for every limit but not for group size or age.
  const limitMembers = [...ctx.members, ...(ctx.limitOnly ?? [])];
  const safe = safeMap(place.allergenSafe);
  const tags = new Set(place.tags.map(normKey));
  for (const m of limitMembers) {
    for (const rawDiet of m.diets ?? []) {
      const diet = normKey(rawDiet) as Diet;
      const s = dietSupport(place, diet);
      if (s === false) add(failures, "diet", "fail", m.id, diet, `no ${dietWord(diet)} options`);
      else if (s === undefined) add(unknowns, "diet", "unknown", m.id, diet, `${dietWord(diet)} options not confirmed`);
    }
    for (const rawAllergen of m.allergies ?? []) {
      const a = normKey(rawAllergen);
      const s = safe[a];
      if (s === false) add(failures, "allergy", "fail", m.id, a, `not safe for a ${allergenWord(a)} allergy`);
      else if (s === undefined) add(unknowns, "allergy", "unknown", m.id, a, `not confirmed safe for a ${allergenWord(a)} allergy`);
    }
    for (const rawTag of m.notTonight ?? []) {
      const tag = normKey(rawTag);
      if (tags.has(tag)) add(failures, "not_tonight", "fail", m.id, tag, `someone said no ${tag.replace(/_/g, " ")} tonight`);
    }
    const areas = m.cantTravelTo ?? [];
    if (areas.length > 0) {
      if (place.areaId === undefined) add(unknowns, "area", "unknown", m.id, undefined, "area not confirmed");
      else if (areas.includes(place.areaId)) add(failures, "area", "fail", m.id, place.areaId, "in an area someone can't travel to");
    }
  }

  // Budget: price at or below the lowest private cap, with a margin.
  const caps = limitMembers
    .map((m) => ({ id: m.id, cap: finite(m.budget?.cap) }))
    .filter((x): x is { id: string; cap: number } => x.cap !== undefined);
  const price = finite(place.pricePerHead);
  if (caps.length > 0) {
    const lowest = Math.min(...caps.map((c) => c.cap));
    if (price === undefined) {
      unknowns.push({ kind: "budget", status: "unknown", memberIds: [], publicText: "price not known" });
    } else if (price > lowest * (1 + config.budgetMargin)) {
      const over = caps.filter((c) => price > c.cap * (1 + config.budgetMargin)).map((c) => c.id);
      failures.push({ kind: "budget", status: "fail", memberIds: over, publicText: "over someone's budget" });
    }
  }

  // Capacity.
  const size = ctx.groupSize ?? ctx.members.length;
  if (place.capacity !== undefined && place.capacity < size) {
    failures.push({ kind: "capacity", status: "fail", memberIds: [], publicText: `can't take a group of ${size}` });
  }

  // Age: nobody is asked. An 18+ venue is ruled out only by someone who has said themselves they are under 18.
  if (place.adultsOnly) {
    const under = ctx.members.filter((m) => m.under18 === true).map((m) => m.id);
    if (under.length > 0) {
      failures.push({ kind: "age", status: "fail", memberIds: under, publicText: "18+ only" });
    }
  }

  return { eligible: failures.length === 0, failures, unknowns };
}

/** True when an unknown should cost the "not confirmed" penalty (diet, faith, allergy data, and an area not known). */
export function hasUnconfirmedNeeds(r: FilterResult): boolean {
  return r.unknowns.some((u) => u.kind === "diet" || u.kind === "allergy" || u.kind === "area");
}

/**
 * What to do when nothing passes. No limit is dropped: the group adds places, changes the time or splits,
 * and every limit still holds on the next try.
 */
export type NextAction = "add_places" | "change_time" | "split_group";

const KIND_WORDS: Record<ConstraintKind, string> = {
  hours: "opening hours",
  diet: "diet and faith needs",
  allergy: "allergies",
  not_tonight: "\"not tonight\" choices",
  budget: "budget",
  capacity: "group size",
  age: "age rules",
  area: "places people can't travel to",
};

/**
 * When no place passes: which limits block most, in general terms, without
 * naming anyone, and a shared setting to loosen.
 */
export function explainBlockers(results: FilterResult[]): { blockers: ConstraintKind[]; help: string; nextAction: NextAction } {
  const counts = new Map<ConstraintKind, number>();
  for (const r of results) {
    for (const k of new Set(r.failures.map((f) => f.kind))) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const blockers = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const top = blockers.slice(0, 2).map((k) => KIND_WORDS[k]);
  const what = top.length === 0 ? "the group's needs" : top.join(" and ");
  const loosen = blockers.includes("hours")
    ? "Try a different time"
    : blockers.includes("capacity")
      ? "Try splitting the table or a bigger venue"
      : "Try a different time or area, or ask Tilly for more places";
  return {
    blockers,
    help: `Nothing pitched fits everyone: ${what} rule out every place. ${loosen}.`,
    nextAction: blockers.includes("hours") ? "change_time" : blockers.includes("capacity") ? "split_group" : "add_places",
  };
}
