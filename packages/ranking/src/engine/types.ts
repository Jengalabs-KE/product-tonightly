/**
 * The one suggestion engine (plan/19 3b.2, T6, T22, T23): the shapes it takes and gives back.
 *
 * Today, Explore, Pitch a spot and Tilly (suggest and pick) all send an `EngineAsk` and a list of
 * `EngineItem`s and get `EnginePick`s back in one order. Each caller finds its own candidates (the
 * search SQL, a Plan's area, a feed) and maps them to `EngineItem` with the facts it holds; a fact
 * it does not hold stays unset, and the engine then neither scores it up nor states it in a reason.
 */

export const SURFACES = ["today", "explore", "pitch", "tilly_suggest", "tilly_pick"] as const;
export type Surface = (typeof SURFACES)[number];

export type EngineKind = "place" | "event";

/** Opening hours in city time: weekday (0 is Sunday) to spans of `HH:MM`. A span whose end is not after its start runs past midnight. */
export type WeeklyHours = Partial<Record<0 | 1 | 2 | 3 | 4 | 5 | 6, [string, string][]>>;

/** Saves, pitches and Takes, as counts. */
export interface ActivityCounts {
  saves: number;
  pitches: number;
  takes: number;
}

/** The activity behind trending (T22). Counts are per week. */
export interface Activity {
  /** This week. */
  recent: ActivityCounts;
  /** The place's own normal week (average over the weeks before). */
  baseline: ActivityCounts;
  /** A normal week for a place of the same category in the city (average per place). */
  categoryBaseline?: ActivityCounts;
}

export interface EngineItem {
  id: string;
  kind: EngineKind;
  name: string;
  /** Category slug: food, drinks, nightlife, events, culture, family, ... */
  category: string;
  /** Tag slugs: rooftop, nyama_choma, live_music, ... */
  tags?: string[];
  area?: string | null;
  lat?: number | null;
  lng?: number | null;
  /** Distance from the ask's origin when the caller already knows it (the search SQL does). */
  distanceKm?: number | null;
  /** Per head in KES; for events the lowest ticket. */
  pricePerHead?: number | null;
  free?: boolean | null;
  /** Listing status: `open`, `closed_permanently`, `closed_temporarily`, `cancelled`, ... */
  status?: string | null;
  /** Weekly hours in city time; null or absent: unknown. */
  hours?: WeeklyHours | null;
  /**
   * What the caller already knows about the asked time, when it has no weekly hours: true open,
   * false closed (never picked), null or absent unknown. Weekly hours, when present, win.
   */
  openAtAsk?: boolean | null;
  /** The last check of the place by a person or the venue; absent: never. Older than 7 days, its hours are said as "usually". */
  verifiedAt?: string | Date | null;
  /** Events. */
  startsAt?: string | Date | null;
  endsAt?: string | Date | null;
  /** Seats or standing room for a group. */
  capacity?: number | null;
  /** The youngest age let in. */
  ageLimit?: number | null;
  /** Diets the place confirms ("vegetarian", "halal"). */
  dietsYes?: string[];
  /** Allergens the place confirms a safe dish for. */
  allergenSafe?: string[];
  /** Allergens the place says it cannot keep out. */
  allergenUnsafe?: string[];
  /** Hard limits the database already found this row to break (`diet`, `allergy`, `age`, `budget`, `faith`). */
  limitsHit?: string[];
  /** Only alcohol is served (a bar with no soft drinks or food). */
  alcoholOnly?: boolean | null;
  kidsOk?: boolean | null;
  setting?: "indoor" | "outdoor" | "both" | null;
  /** 0 to 5, only when enough Takes exist. */
  rating?: number | null;
  ratingCount?: number | null;
  /** The asker's taste match (0 to 1), when the caller already worked it out (the search SQL does). */
  taste?: number | null;
  /** How many of the asker's friends saved it. Absent: not known (a Plan never shares this). */
  friendsSaved?: number | null;
  activity?: Activity | null;
  /** Weeks since it was listed. */
  listedWeeks?: number | null;
  /** A paid placement: never picked by Tilly (G6). */
  promoted?: boolean | null;
  /** Flags the caller already holds for the card ("unconfirmed:diet:vegetarian", "hours not confirmed"). */
  flags?: string[];
}

/** An admin advisory for an area and a city date (T30): `warn` keeps the area with a note, `hide` leaves it out. An item with no area set is kept with the note either way, unless the notice is for `*`. */
export interface Advisory {
  /** Area names; `*` for the whole city. */
  areas: string[];
  /** City date, `YYYY-MM-DD`. */
  date: string;
  action: "warn" | "hide";
  /** The words to show ("Protests expected in the CBD today. Plan around it."). */
  note: string;
}

export interface EngineAsk {
  surface: Surface;
  /** The instant the ask is made. The engine never reads a clock. */
  at: Date;
  /** When they want to go. Default: from `at` for the next two hours ("now"). */
  window?: { start: Date; end: Date };
  /**
   * Events may start up to here, later than the window's end. Places are still checked against the
   * window. For feeds whose events run a week ahead (For You, Nearby).
   */
  eventsUntil?: Date;
  /** Asked areas, by name. */
  areas?: string[];
  /** Where distance is measured from, and what it is (`device` can say "near you"). */
  origin?: { lat: number; lng: number; kind: "device" | "area" | "plan" | "home" };
  /** Furthest the picks may be, in km, when no area is asked. */
  maxKm?: number;
  /** The most a head in KES. A hard limit. */
  budgetMax?: number;
  /** Free only. A hard limit. */
  free?: boolean;
  groupSize?: number;
  kinds?: EngineKind[];
  /** Categories wanted. A pick must be one of them when they are given. */
  categories?: string[];
  /** Vibe, cuisine and venue words, as tag slugs. A strong pull, never a filter. */
  tags?: string[];
  /** Diets that must be confirmed. A hard limit. */
  diets?: string[];
  /** Allergens: a place that says it cannot keep one out is never picked; one that does not say is flagged. */
  allergies?: string[];
  /** Nobody drinks: a place that serves only alcohol is never picked. */
  noAlcohol?: boolean;
  /**
   * The person or the group asked for bars and clubs. Without it they are left out (`nightlife` in
   * `leftOut`), unless `categories` names drinks or nightlife. Rule: engine/nightlife.ts.
   */
  nightlife?: boolean;
  /** The youngest person going. A hard limit. */
  minAge?: number;
  kids?: boolean;
  setting?: "indoor" | "outdoor";
  /** The asker's taste weights (0 to 1) by category or tag slug. */
  tastes?: Record<string, number>;
  /** Ids never to pick (already pitched). */
  exclude?: string[];
  /** How many picks. Default by surface. */
  limit?: number;
}

/** The facts behind a score, each 0 to 1 (null: not known, so it neither helps nor hurts). */
export interface EngineSignals {
  fit: number;
  distance: number | null;
  distanceKm: number | null;
  /** Open at the asked time: true, or null when the hours are not known. Closed rows never reach a pick. */
  open: boolean | null;
  taste: number | null;
  trending: number | null;
  friends: number | null;
  budget: number | null;
  quality: number | null;
}

export interface EnginePick {
  id: string;
  kind: EngineKind;
  name: string;
  /** 0 to 1, rounded to 3 places. */
  score: number;
  /** One line from facts we hold ("4 friends saved it · near you · open now"). */
  reason: string;
  signals: EngineSignals;
  /** Card flags (unknown hours, unconfirmed needs, advisory). */
  flags: string[];
  /** Advisory notes that touch this pick. */
  warnings: string[];
  area?: string;
  category: string;
  pricePerHead?: number;
}

export interface EngineResult {
  picks: EnginePick[];
  /** How many were left out and why, each row once: `hours`, `budget`, `diet`, `not_going_out`, `started`, ... */
  leftOut: Record<string, number>;
  /** Advisory notes for the ask's areas and time, to show above the picks. */
  advisories: string[];
  /** The asked areas had too few picks, so nearby areas were added. */
  widened: boolean;
}

export interface EngineOptions {
  /** City time zone. Default `Africa/Nairobi`. */
  timeZone?: string;
  advisories?: Advisory[];
  /** Area name to its neighbours, for "near Westlands". */
  neighbours?: Record<string, string[]>;
  /** Area name to its centre, when the ask names an area and gives no origin. */
  centres?: Record<string, { lat: number; lng: number }>;
  /** Fewer picks than this in the asked areas: widen to their neighbours, then the city. Default 3. */
  widenBelow?: number;
  /** The caller already chose and widened its items: asked areas come first and none is left out for its area. */
  keepOtherAreas?: boolean;
  /** Trending floor: the least weekly activity that can count (T22). Default 6. */
  trendingFloor?: number;
}
