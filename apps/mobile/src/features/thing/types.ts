/**
 * The thing-to-do page's data (UI plan row pui34; docs/product/20 part 1 and the `GET /activities/:activityId`
 * row). The route is not on `main` yet and packages/contracts has no entry for it, so the shape the page needs
 * is written here, field for field from `public.activities` (pex20) and the sources tables. When the route
 * lands, this file is the checklist: the reply must carry these fields, or this file changes with it.
 */
import type { ExploreReason } from "@tonightly/ui-native/v2";

export type DayPart = "morning" | "afternoon" | "sundowner" | "evening" | "late";
export type BookingMethod = "walk_in" | "link" | "call" | "partner";

/** The fact rows that keep their own source (activity_field_values). */
export type FactField = "dayParts" | "duration" | "price" | "booking" | "kids" | "setting" | "group" | "age" | "place";

/** One source of the thing to do: its name, the page it came from, and when it was last looked at. */
export interface ThingSourceLink {
  id: string;
  name: string;
  /** The page we read. Null for a call or a visit our team made. */
  href: string | null;
  checkedAt: string | null;
}

export interface Thing {
  id: string;
  /** Our own words, never copied from a source. */
  title: string;
  /** The kind, as the app says it: "Outdoors", "Views and sundowners". */
  kindLabel: string;
  /** Where it is: "Gigiri". Always set. */
  area: string;
  /** A photo we may show (venue, partner or our own upload). Null: the "No photo yet" tile. We never copy a source's photo. */
  photo: { url: string; alt?: string } | null;
  /** Every reason, in order, each a code and its sentence (spec 20 part 4). */
  reasons: ExploreReason[];
  dayParts: DayPart[];
  bestAt: "sunrise" | "sunset" | null;
  durationMinutes: { min: number | null; max: number | null } | null;
  /** A head, in the city's currency, minor units. Null: "not stated". 0 and 0: the source page says it is free. */
  price: { minMinor: number; maxMinor: number; currency: string | null } | null;
  booking: { method: BookingMethod; url: string | null } | null;
  setting: "indoor" | "outdoor" | "both" | null;
  weatherMatters: boolean | null;
  group: { min: number | null; max: number | null } | null;
  ageLimit: number | null;
  /** True, false, or null for "not known". */
  goodWithKids: boolean | null;
  /** The place it belongs to. Null for a hike that starts at a gate. */
  place: { id: string; name: string } | null;
  point: { lat: number; lng: number };
  /** Warnings that win over everything else: "Hours may be out of date", "Not re-checked yet". */
  flags: string[];
  lastChecked: string | null;
  /** At least one: a thing to do with no source is never sent. */
  sources: ThingSourceLink[];
  /** For each fact row, the ids (in `sources`) of the sources behind it. */
  factSources: Partial<Record<FactField, string[]>>;
}

export interface ThingResponse {
  activity: Thing;
}

/** What the page can ask of the outside. Tests give it a fake; the app gives it the real one (data.ts). */
export interface ThingSource {
  get(activityId: string): Promise<ThingResponse>;
  /** Save or unsave. Resolves true when it is now saved. Rejects with a "not served" error until the API takes `activityId`. */
  toggleSave(activityId: string, saved: boolean): Promise<boolean>;
  /** The things to do this person has saved (ids). Empty when signed out. */
  savedIds(): Promise<ReadonlySet<string>>;
}
