/**
 * Words for a thing to do's facts (docs/product/20-explore-and-things-to-do.md), and the time a plan
 * made from one starts with. Only what a source states is said; a missing price is never "Free".
 */
import type { Activity, ActivityCard } from "@tonightly/contracts";
import type { ArtKind } from "@tonightly/ui-native";
import { money } from "../explore/hub/words";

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

/** The drawn art for a kind of thing to do, as on the web. */
export function thingArt(kind: string): ArtKind {
  if (kind === "shows_and_screens") return "comedy";
  if (kind === "wellness") return "pool";
  if (kind === "sights_and_culture") return "expo";
  if (kind === "family_and_kids" || kind === "classes_and_making") return "brunch";
  return "rooftop";
}

/** The date of the map file or import that listed it. Nobody checked it, so it is not called a check. */
export function listedLine(at: string | null, now: Date = new Date()): string | null {
  if (!at) return null;
  const year = (d: Date) => new Intl.DateTimeFormat("en-GB", { year: "numeric", timeZone: "Africa/Nairobi" }).format(d);
  const then = new Date(at);
  return `Listed in our sources, ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", ...(year(then) === year(now) ? {} : { year: "numeric" }), timeZone: "Africa/Nairobi" }).format(then)}`;
}

export const DAY_PART_WORDS: Record<Activity["dayParts"][number], string> = {
  morning: "Morning", afternoon: "Afternoon", sundowner: "Sundowner", evening: "Evening", late: "Late",
};

/** Minutes after midnight on the plan's day, as the time slider counts them. */
const PART_WINDOW: Record<Activity["dayParts"][number], [number, number]> = {
  morning: [9 * 60, 12 * 60], afternoon: [14 * 60, 17 * 60], sundowner: [17 * 60, 19 * 60 + 30],
  evening: [19 * 60, 22 * 60], late: [22 * 60, 25 * 60],
};

/** The window of the first part of the day this is good in. */
export function thingWindow(dayParts: Activity["dayParts"]): [number, number] | null {
  const first = (Object.keys(PART_WINDOW) as Activity["dayParts"]).find((p) => dayParts.includes(p));
  return first ? PART_WINDOW[first] : null;
}
