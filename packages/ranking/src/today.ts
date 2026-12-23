/**
 * The Today screen's plan (plan/17 F7, T22, T24): which time chip is on and which rows come first,
 * from the city clock. Pure: no database. The rows' cards come from the one suggestion engine
 * (`engine/`); this only decides the order of the rows and the chips.
 */

export const TODAY_CHIPS = ["right_now", "tonight", "tomorrow", "weekend", "late"] as const;
export type TodayChip = (typeof TODAY_CHIPS)[number];

export const TODAY_CHIP_LABELS: Readonly<Record<TodayChip, string>> = Object.freeze({
  right_now: "Right now",
  tonight: "Tonight",
  tomorrow: "Tomorrow",
  weekend: "This weekend",
  late: "Late night",
});

/** F7 rows (trending near you, on social, what is on, visited, want to go, our picks) and T22 rows (new and rising, reliable). */
export const TODAY_ROWS = ["right_now", "trending_near", "social", "whats_on", "picks", "new_rising", "reliable", "visited", "want_to_go"] as const;
export type TodayRowKey = (typeof TODAY_ROWS)[number];

export const TODAY_ROW_TITLES: Readonly<Record<TodayRowKey, string>> = Object.freeze({
  // Unknown hours are shown here too (decision #8), so the title says so.
  right_now: "Open now, or hours not checked",
  trending_near: "Trending near you",
  social: "Trending on social media",
  whats_on: "What's on nearby",
  picks: "Our picks",
  new_rising: "New and rising",
  reliable: "Reliable",
  visited: "Places you have been",
  want_to_go: "Want to go",
});

export interface TodayPlan {
  /** The chip that is on when the person has not picked one. */
  chip: TodayChip;
  chips: { key: TodayChip; label: string }[];
  rows: TodayRowKey[];
  /** The city's hour and weekday (0 = Sunday), for the screen's greeting. */
  hour: number;
  weekday: number;
}

function clock(at: Date, timeZone: string): { hour: number; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hour12: false, weekday: "short" }).formatToParts(at);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const wd = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  return { hour: h, weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(wd) };
}

const ORDERS: Record<TodayChip, TodayRowKey[]> = {
  // Late at night: what is open now comes first, then what is on.
  late: ["right_now", "whats_on", "trending_near", "social", "picks", "new_rising", "reliable", "want_to_go", "visited"],
  right_now: ["right_now", "trending_near", "whats_on", "picks", "social", "new_rising", "reliable", "want_to_go", "visited"],
  // Evening: where people are going tonight.
  tonight: ["trending_near", "whats_on", "social", "picks", "want_to_go", "new_rising", "reliable", "visited", "right_now"],
  tomorrow: ["whats_on", "picks", "trending_near", "social", "want_to_go", "new_rising", "reliable", "visited", "right_now"],
  weekend: ["whats_on", "trending_near", "picks", "social", "new_rising", "want_to_go", "reliable", "visited", "right_now"],
};

/** The chip for a moment: 22:00 to 05:00 is Late night; a Saturday or Sunday daytime is This weekend; else Tonight. */
export function defaultChip(at: Date, timeZone = "Africa/Nairobi"): TodayChip {
  const { hour, weekday } = clock(at, timeZone);
  if (hour >= 22 || hour < 5) return "late";
  if ((weekday === 6 || weekday === 0) && hour < 17) return "weekend";
  return "tonight";
}

/** Row order follows time and day (T24). A morning or afternoon on a weekday puts picks first. */
export function todayPlan(at: Date, chip?: TodayChip, timeZone = "Africa/Nairobi"): TodayPlan {
  const { hour, weekday } = clock(at, timeZone);
  const on = chip ?? defaultChip(at, timeZone);
  let rows = ORDERS[on];
  if (!chip && on === "tonight" && hour >= 5 && hour < 16 && weekday >= 1 && weekday <= 5) rows = ["picks", ...rows.filter((r) => r !== "picks")];
  return {
    chip: on,
    chips: TODAY_CHIPS.filter((k) => k !== "right_now").map((k) => ({ key: k, label: TODAY_CHIP_LABELS[k] })),
    rows: [...rows],
    hour,
    weekday,
  };
}

/** T22 "Reliable": rated 4.2 or more on 20 or more Takes, best first. Needs both numbers; with either missing it is not reliable. */
export function isReliable(rating: number | null | undefined, count: number | null | undefined): boolean {
  return (rating ?? 0) >= 4.2 && (count ?? 0) >= 20;
}
