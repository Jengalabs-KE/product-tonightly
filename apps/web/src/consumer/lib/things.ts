// Things to do (docs/product/20-explore-and-things-to-do.md): the words for their facts, and the part
// of a new plan that comes from one. Only what a source states is said; a missing price is never "Free".
import type { Activity, ActivityCard } from "@tonightly/contracts";
import type { ArtKind } from "@tonightly/ui-web";
import { money, pastDay } from "./format";

export function thingPrice(a: Pick<ActivityCard, "priceMinMinor" | "priceMaxMinor" | "currency">): string {
  const { priceMinMinor: min, priceMaxMinor: max, currency } = a;
  if (min === 0 && max === 0) return "Free";
  if (min !== null && max !== null) return min === max ? money(min, currency)! : `${money(min, currency)} to ${money(max, currency)}`;
  if (min !== null && min > 0) return `From ${money(min, currency)}`;
  if (max !== null && max > 0) return `Up to ${money(max, currency)}`;
  return "Price not stated";
}

/** The price on a pitched thing to do, per head, in its page's words. Null when none is stated. */
export function pitchedThingPrice(min: number | null, max: number | null, currency: string | null): string | null {
  if (min !== null && max !== null && min !== max) return min > 0 ? `From ${money(min, currency)} a head` : `Up to ${money(max, currency)} a head`;
  const words = thingPrice({ priceMinMinor: min, priceMaxMinor: max, currency: currency ?? "KES" });
  if (words === "Price not stated") return null;
  return words === "Free" ? words : `${words} a head`;
}

/** The date of the map file or import that listed it. Nobody checked it, so it is not called a check. */
export const listedLine = (at: string | null, now: Date = new Date()) => (at ? `Listed in our sources, ${pastDay(at, now)}` : null);

export function thingArt(kind: string): ArtKind {
  if (kind === "shows_and_screens") return "comedy";
  if (kind === "wellness") return "pool";
  if (kind === "sights_and_culture") return "expo";
  if (kind === "family_and_kids" || kind === "classes_and_making") return "brunch";
  return "rooftop";
}

export const DAY_PART_WORDS: Record<Activity["dayParts"][number], string> = {
  morning: "Morning", afternoon: "Afternoon", sundowner: "Sundowner", evening: "Evening", late: "Late",
};

const minutes = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`);

export function thingDuration(a: Pick<Activity, "durationMinMinutes" | "durationMaxMinutes">): string | null {
  const { durationMinMinutes: lo, durationMaxMinutes: hi } = a;
  if (lo && hi) return lo === hi ? minutes(lo) : `${minutes(lo)} to ${minutes(hi)}`;
  return lo ? `At least ${minutes(lo)}` : hi ? `Up to ${minutes(hi)}` : null;
}

// Minutes after midnight on the plan's day, as the New plan time slider counts them.
const PART_WINDOW: Record<Activity["dayParts"][number], [number, number]> = {
  morning: [9 * 60, 12 * 60], afternoon: [14 * 60, 17 * 60], sundowner: [17 * 60, 19 * 60 + 30],
  evening: [19 * 60, 22 * 60], late: [22 * 60, 25 * 60],
};

/** The time window a new plan starts with: the first part of the day this is good in. */
export function thingWindow(dayParts: Activity["dayParts"]): [number, number] | null {
  const first = (Object.keys(PART_WINDOW) as Activity["dayParts"]).find((p) => dayParts.includes(p));
  return first ? PART_WINDOW[first] : null;
}

/** When a plan is: made from a thing to do, it goes as a request with that one card. */
export function planWhen(activityId: string | null, planDate: string, window: { start: string; end: string }) {
  return activityId ? { request: { planDate, window, cards: [{ activityId }] } } : { planDate, proposedWindow: window };
}
