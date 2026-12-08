import type { CollectionDef } from "./defs.ts";

/**
 * What the screen shows before the database decides. The database enforces every one of these
 * again (private.admin_collection_problems) and uses the same sentences; test/collections keeps
 * the two equal. The one rule only the database can see is a takedown request on the venue.
 * The opt-out rule is shared too, but the reader must pass `opted_out` for the preview to show it.
 */
export interface VenueFacts {
  id: string;
  name: string;
  locality?: string | null;
  listing_status: string;
  status: string;
  last_verified: string | null;
  city_id: string | null;
  category: string;
  subcategory: string | null;
  booking_method: string | null;
  age_limit: number | null;
  /**
   * The venue said STOP, paused messages or is on an opt-out list. Only the database can see this, so
   * the reader must ask it. When absent the preview cannot warn, and publish is still refused by the database.
   */
  opted_out?: boolean;
}

const DAY_MS = 86_400_000;

/** One `never` check read from the venue's fields. Null when the venue passes. */
export function neverProblem(check: string | null, v: VenueFacts): string | null {
  switch (check) {
    case "walk_in_only":
      return v.booking_method === "walk_in" ? "it is walk-in only" : null;
    case "adults_only":
      return v.age_limit !== null && v.age_limit >= 18 ? "it is 18+" : null;
    case "alcohol_main":
      return v.category === "drinks" || v.category === "nightlife" ? "its main business is alcohol" : null;
    case "club":
      return v.category === "nightlife" && (v.subcategory === "clubs" || v.subcategory === "nightlife-clubs") ? "it is a club" : null;
    default:
      return null;
  }
}

/** Why a venue may not be in the collection. Empty means it may (apart from a takedown the database checks). */
export function venueProblems(def: Pick<CollectionDef, "recheck_days" | "never">, v: VenueFacts, cityId: string | null, now: Date = new Date()): string[] {
  const out: string[] = [];
  if (v.listing_status !== "live") out.push(`its listing is ${v.listing_status}`);
  if (v.opted_out === true) out.push("the venue opted out");
  if (v.status === "closed_temporarily" || v.status === "closed_permanently") out.push(`it is ${v.status.replaceAll("_", " ")}`);
  if (cityId !== null && v.city_id !== cityId) out.push("it is in another city than this collection");
  const checked = v.last_verified ? new Date(v.last_verified).getTime() : NaN;
  if (v.last_verified === null || Number.isNaN(checked)) {
    out.push("no person has checked it yet");
  } else if (checked < now.getTime() - def.recheck_days * DAY_MS) {
    const days = Math.floor((now.getTime() - checked) / DAY_MS);
    out.push(`its last check was ${days} days ago, and this collection needs a check within ${def.recheck_days} days`);
  }
  for (const rule of def.never) {
    const msg = neverProblem(rule.check, v);
    if (msg) out.push(`it breaks a "never" rule (${rule.text}): ${msg}`);
  }
  return out;
}

export interface EventFacts {
  id: string;
  title: string;
  venue_text?: string | null;
  starts_at: string;
  ends_at: string | null;
  status: string;
  listing_status: string;
  city_id: string | null;
}

/**
 * Why an event may not be in a collection. Empty means it may. The database checks the same things
 * (private.admin_collection_event_problems) and also the takedowns and opt-outs only it can see.
 */
export function eventProblems(e: EventFacts, cityId: string | null, now: Date = new Date()): string[] {
  const out: string[] = [];
  if (e.listing_status !== "live") out.push(`its listing is ${e.listing_status}`);
  if (e.status === "cancelled") out.push("it is cancelled");
  const ends = e.ends_at ? new Date(e.ends_at).getTime() : new Date(e.starts_at).getTime() + 3 * 3_600_000;
  if (ends <= now.getTime()) out.push("it is over");
  if (cityId !== null && e.city_id !== cityId) out.push("it is in another city than this collection");
  return out;
}

export function eventReadiness(
  def: Pick<CollectionDef, "min_items" | "max_items">,
  members: EventFacts[],
  cityId: string | null,
  now: Date = new Date(),
): { failing: { id: string; name: string; problems: string[] }[]; blockers: string[]; canPublish: boolean } {
  const failing = members
    .map((m) => ({ id: m.id, name: m.title, problems: eventProblems(m, cityId, now) }))
    .filter((m) => m.problems.length > 0);
  const blockers: string[] = [];
  if (members.length < def.min_items) blockers.push(`${members.length} of at least ${def.min_items} events`);
  if (members.length > def.max_items) blockers.push(`${members.length} events is over the maximum of ${def.max_items}`);
  for (const f of failing) blockers.push(`${f.name}: ${f.problems.join(", ")}`);
  return { failing, blockers, canPublish: blockers.length === 0 };
}

export interface ManualRule {
  key: string;
  kind: "must" | "never";
  text: string;
}

/** The rules a person confirms by hand when adding a venue: every `must`, and each `never` no field can show. */
export function manualRules(def: Pick<CollectionDef, "must" | "never">): ManualRule[] {
  return [
    ...def.must.map((text, i) => ({ key: `must:${i}`, kind: "must" as const, text })),
    ...def.never.flatMap((r, i) => (r.check === null ? [{ key: `never:${i}`, kind: "never" as const, text: r.text }] : [])),
  ];
}

export interface Readiness {
  count: number;
  min: number;
  max: number;
  /** Members that fail a rule now (stale check, closed, a never rule). */
  failing: { id: string; name: string; problems: string[] }[];
  /** Members whose check runs out within 3 days: re-check them before they fail. */
  dueSoon: { id: string; name: string; days: number }[];
  /** Why it cannot be published yet, in plain words. Empty means it can. */
  blockers: string[];
  canPublish: boolean;
}

export function readiness(
  def: Pick<CollectionDef, "min_items" | "max_items" | "recheck_days" | "never">,
  members: VenueFacts[],
  cityId: string | null,
  now: Date = new Date(),
): Readiness {
  const failing = members
    .map((m) => ({ id: m.id, name: m.name, problems: venueProblems(def, m, cityId, now) }))
    .filter((m) => m.problems.length > 0);
  const dueSoon = members.flatMap((m) => {
    if (!m.last_verified) return [];
    const left = (new Date(m.last_verified).getTime() + def.recheck_days * DAY_MS - now.getTime()) / DAY_MS;
    return left >= 0 && left <= 3 ? [{ id: m.id, name: m.name, days: Math.max(0, Math.ceil(left)) }] : [];
  });
  const blockers: string[] = [];
  if (members.length < def.min_items) blockers.push(`${members.length} of at least ${def.min_items} venues`);
  if (members.length > def.max_items) blockers.push(`${members.length} venues is over the maximum of ${def.max_items}`);
  for (const f of failing) blockers.push(`${f.name}: ${f.problems.join(", ")}`);
  return { count: members.length, min: def.min_items, max: def.max_items, failing, dueSoon, blockers, canPublish: blockers.length === 0 };
}
