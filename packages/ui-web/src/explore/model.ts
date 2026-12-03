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
  /** The reason code, such as "time.open_till". Not shown. */
  code?: string;
  /** The exact sentence, already filled in. */
  text: string;
  /** A personal reason (taste, friends, distance): only for that person, only with personalisation on. */
  personal?: boolean;
  /** A sensitive fact (health, faith, diet). Never shown as a reason. */
  sensitive?: boolean;
};

/** One source of a card: its name, link and when it was checked ("2h ago"). */
export type ExploreSource = { name: string; href?: string; checked?: string };

/** The most reasons a card shows. */
export const MAX_CARD_REASONS = 2;

/**
 * The reasons that may be shown. A sensitive fact is dropped. A personal reason is dropped on a shared
 * screen (a plan, a shared link, a group vote) and when personalisation is off.
 */
export function shownReasons(reasons: readonly ExploreReason[], opts: { shared?: boolean; personalised?: boolean } = {}): ExploreReason[] {
  const { shared = false, personalised = true } = opts;
  return reasons.filter((r) => !r.sensitive && (!r.personal || (!shared && personalised)));
}

/** "Found on Mama Grill's site, checked 2h ago". */
export function sourceText(source: string, checked?: string): string {
  return `Found on ${source}${checked ? `, checked ${checked}` : ""}`;
}

/** The words the personalisation switch uses until the advocate approves the final ones (D7). */
export const PERSONALISATION_LABEL = "Use my taste and friends to pick";
export const PERSONALISATION_HELP = "Off means everyone sees the same order. Hidden items stay hidden.";
