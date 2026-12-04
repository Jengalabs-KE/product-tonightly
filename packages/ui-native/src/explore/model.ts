// Explore parts: the shared words and rules (docs/product/20-explore-and-things-to-do.md, parts 2 to 4).
// This file is the same, byte for byte, in packages/ui-native and packages/ui-web. Change both.

/** The five time windows, plus "day" for a picked day. Times are city time (spec part 2). */
export type ExploreWindow = "now" | "today" | "tonight" | "tomorrow" | "weekend" | "day";

export const EXPLORE_WINDOWS: ReadonlyArray<{ value: ExploreWindow; label: string; means: string }> = [
  { value: "now", label: "Now", means: "Open or starting within 2 hours, and easy to reach" },
  { value: "today", label: "Today", means: "From now to 17:00" },
  { value: "tonight", label: "Tonight", means: "17:00 to 05:00" },
  { value: "tomorrow", label: "Tomorrow", means: "Tomorrow, day and night" },
  { value: "weekend", label: "This weekend", means: "Friday 17:00 to Sunday midnight" },
  { value: "day", label: "Pick a day", means: "One day you choose, day and night" },
];

/**
 * The pills a time switch draws (pui30). Left out, or with none the switch knows, it is all six: a switch always
 * offers a choice. Otherwise it is the windows asked for, in the spec's order, each once.
 */
export function shownWindows(windows?: ReadonlyArray<ExploreWindow>): ReadonlyArray<(typeof EXPLORE_WINDOWS)[number]> {
  if (!Array.isArray(windows)) return EXPLORE_WINDOWS;
  const picked = EXPLORE_WINDOWS.filter((w) => windows.includes(w.value));
  return picked.length > 0 ? picked : EXPLORE_WINDOWS;
}

/** The ten kinds of thing to do (spec part 1). */
export const EXPLORE_KINDS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "outdoors", label: "Outdoors" },
  { id: "wildlife", label: "Wildlife" },
  { id: "sights-culture", label: "Sights and culture" },
  { id: "active-sport", label: "Active and sport" },
  { id: "games-fun", label: "Games and fun" },
  { id: "classes-making", label: "Classes and making" },
  { id: "wellness", label: "Wellness" },
  { id: "family-kids", label: "Family and kids" },
  { id: "shows-screens", label: "Shows and screens" },
  { id: "views-sundowners", label: "Views and sundowners" },
];

export type ExploreKind = { id: string; label: string };

/** One reason, built from facts in the row (spec part 4). */
export type ExploreReason = {
  /** The reason code, such as "time.open_till". Not shown. It decides if the reason is personal. */
  code?: string;
  /** The exact sentence, already filled in. */
  text: string;
  /** Marks a reason as personal whatever its code says. It can never make a personal code public. */
  personal?: boolean;
  /** A sensitive fact (health, faith, diet). Never shown as a reason. */
  sensitive?: boolean;
};

/**
 * The reason codes anyone may see (spec part 4, "Personal?" is No). Every other code is personal:
 * `taste.*`, `friends.*`, `distance.minutes`, and any code this list does not know.
 */
export const PUBLIC_REASON_CODES: ReadonlySet<string> = new Set([
  "time.starts_in", "time.starts_at", "time.on_now", "time.open_till", "time.open_all_day", "time.best_at_sunset", "time.day_part", "time.takes",
  "distance.area", "price.under_budget", "price.free", "group.fits", "kids.ok", "fresh.checked", "fresh.venue", "buzz.label",
  "weather.dry", "weather.indoors", "new.this_week",
]);

/**
 * Is this reason only for the person it was worked out for? The reply sends a code and a sentence, with no
 * flag, so the code decides. A reason with no code, or a code the list does not know, counts as personal.
 */
export function isPersonalReason(reason: ExploreReason): boolean {
  if (reason.personal) return true;
  return !reason.code || !PUBLIC_REASON_CODES.has(reason.code);
}

/** One source of a card: its name, link and when it was checked ("2h ago"). */
export type ExploreSource = { name: string; href?: string; checked?: string };

/** The most reasons a card shows. */
export const MAX_CARD_REASONS = 2;

/** The one reason that follows the location consent, not personalisation (spec part 4). */
export const LOCATION_REASON_CODE = "distance.minutes";

/**
 * The reasons that may be shown. A sensitive fact is dropped. A personal reason is dropped on a shared
 * screen (a plan, a shared link, a group vote) and when personalisation is off. "distance.minutes" follows
 * the location setting alone: it shows when the screen is not shared and location is on, whatever
 * personalisation says. All of it fails closed: a caller that does not say "not shared", "personalised" and
 * "locationOn" gets no personal reason.
 */
export function shownReasons(
  reasons: readonly ExploreReason[],
  opts: { shared?: boolean; personalised?: boolean; locationOn?: boolean } = {},
): ExploreReason[] {
  const { shared = true, personalised = false, locationOn = false } = opts;
  const personalOk = shared === false && personalised === true;
  const locationOk = shared === false && locationOn === true;
  return reasons.filter((r) => {
    if (!r || r.sensitive) return false;
    // Padded or odd-case spellings of the distance code follow the location rule too. They are never public.
    if (typeof r.code === "string" && r.code.trim().toLowerCase() === LOCATION_REASON_CODE) return locationOk;
    return personalOk || !isPersonalReason(r);
  });
}

/** A link out is only ever http or https. Anything else (javascript:, data:, tel:, an app link) gives no link. */
export function safeHref(href: string | undefined): string | undefined {
  if (!href) return undefined;
  return /^https?:\/\/[^\s]+$/i.test(href.trim()) ? href.trim() : undefined;
}

/** "Found on Mama Grill's site, checked 2h ago". */
export function sourceText(source: string, checked?: string): string {
  return `Found on ${source}${checked ? `, checked ${checked}` : ""}`;
}

/** The words the personalisation switch uses until the advocate approves the final ones (D7). */
export const PERSONALISATION_LABEL = "Use my taste and friends to pick";
export const PERSONALISATION_HELP = "Off means everyone sees the same order. Hidden items stay hidden.";
