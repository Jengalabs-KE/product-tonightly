/**
 * LOCAL MOCK state for the venue routes B09 has not built yet. Server only, in memory, made-up
 * data from @tonightly/fixtures. Kept on globalThis so a dev reload does not wipe it. Delete with
 * the rest of `_mock/` when B09's routes land.
 */
import { buildWorld, TAGS } from "@tonightly/fixtures";
import type {
  Allergen, BookingState, DietLabel, FieldSource, ListingFieldName, ListingFields, MenuDraft, MenuItem, Photo, VenueBooking, VenueRequest, WeekHours,
} from "../_lib/types";

export type PlaceRecord = {
  placeId: string;
  name: string;
  category: string;
  subcategory: string | null;
  address: string | null;
  areaName: string | null;
  currency: string;
  fields: ListingFields;
  sources: Partial<Record<ListingFieldName, FieldSource>>;
  lastVerified: string | null;
  photos: Photo[];
  menu: { id: string; source: "venue_upload" | "venue_site"; updatedAt: string; confirmedAt: string | null; items: MenuItem[] } | null;
  drafts: Map<string, MenuDraft & { readyAt: number }>;
  bookings: VenueBooking[];
  requests: VenueRequest[];
  /** G4: every risk ever read from the menu, by dish name (B08 request 7 keeps this per place). */
  lockedByName: Map<string, Allergen[]>;
  /** Every edit, as the API's audit log would keep it. */
  log: Array<{ at: string; by: string; fields: string[] }>;
};

export type UploadRecord = { token: string; path: string; userId: string; placeId: string | null; purpose: string; contentType: string; maxBytes: number; expiresAt: number; bytes?: Buffer };

type Store = { places: Map<string, PlaceRecord>; uploads: Map<string, UploadRecord>; files: Map<string, { contentType: string; bytes: Buffer }> };

const g = globalThis as unknown as { __tnVenueMock?: Store };
export function store(): Store {
  g.__tnVenueMock ??= { places: new Map(), uploads: new Map(), files: new Map() };
  return g.__tnVenueMock;
}
export function resetStore() {
  g.__tnVenueMock = undefined;
}

let world: ReturnType<typeof buildWorld> | null = null;
export const fixtureWorld = () => (world ??= buildWorld());

export const TAG_OPTIONS = TAGS.map((t) => ({ slug: t.slug, label: t.slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()), group: t.group }));

const RANGE = /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/;
export function asWeek(h: Record<string, unknown> | null | undefined): WeekHours | null {
  if (!h) return null;
  const out = {} as WeekHours;
  let any = false;
  for (const k of ["0", "1", "2", "3", "4", "5", "6"] as const) {
    const v = h[k];
    const list = Array.isArray(v) ? v.filter((r): r is string => typeof r === "string" && RANGE.test(r)) : [];
    out[k] = list;
    if (list.length) any = true;
  }
  return any ? out : null;
}

/** Made-up menu items for a place: the fixture menu if it has one. */
export function fixtureMenu(placeId: string): MenuItem[] {
  const w = fixtureWorld();
  const t = w.tables;
  const menu = t.menus.find((m) => m.place_id === placeId);
  if (!menu) return [];
  return t.menu_items
    .filter((i) => i.menu_id === menu.id)
    .map((i) => ({
      id: i.id,
      name: i.name,
      section: i.section ?? null,
      priceMinor: i.price_minor ?? null,
      dietLabels: i.allergens_confirmed ? (i.diet_labels ?? []).filter((d): d is DietLabel => ["vegetarian", "vegan", "halal", "jain"].includes(d)) : [],
      allergens: i.allergens_confirmed ? (i.allergens as Allergen[]) : [],
      // Unconfirmed fixture allergens are what a reading found: risks to check, never facts.
      mayContain: i.allergens_confirmed ? [] : (i.allergens as Allergen[]),
      mayContainFromMenu: i.allergens_confirmed ? [] : (i.allergens as Allergen[]),
      allergensConfirmed: !!i.allergens_confirmed,
    }));
}

/** Dishes a reading "finds" on an uploaded menu: the fixture dish list for the category. */
export function readingFor(category: string, seed: string) {
  const w = fixtureWorld();
  const items = w.tables.menu_items.slice(0, 400);
  // Pick a stable, varied set of 9 dishes from the fixture world.
  let h = 0;
  for (const c of seed + category) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const picked: typeof items = [];
  const names = new Set<string>();
  for (let i = 0; i < items.length && picked.length < 9; i++) {
    const it = items[(h + i * 7) % items.length]!;
    if (names.has(it.name)) continue;
    names.add(it.name);
    picked.push(it);
  }
  // Every reading carries at least one risk to check; some seeds would otherwise pick none.
  if (!picked.some((p) => p.allergens?.length)) {
    const risky = items.find((it) => it.allergens?.length && !names.has(it.name));
    if (risky) picked[picked.length - 1] = risky;
  }
  return picked.map((it, i) => ({
    key: `d${i}-${it.id.slice(0, 8)}`,
    name: it.name,
    section: it.section ?? null,
    priceMinor: it.price_minor ?? null,
    confidence: i === 2 ? 0.62 : i === 5 ? 0.74 : 0.93,
    dietLabels: (it.diet_labels ?? []).filter((d): d is DietLabel => ["vegetarian", "vegan", "halal", "jain"].includes(d)),
    // The reading flags the dish's allergens as risks to check; it never marks a dish safe.
    mayContain: (it.allergens ?? []) as Allergen[],
    note: i === 2 ? "Price was hard to read: check it." : i === 5 ? "Name may be cut off." : null,
  }));
}

const FIRST = ["Amani", "Halima", "Dev", "Otieno", "Zara", "Wanjiru", "Kevin", "Achieng", "Brian", "Nyokabi"];
const STATES: BookingState[] = ["confirmed", "waiting", "confirmed", "deposit_info", "confirmed", "completed", "completed", "no_show", "declined", "cancelled_by_user"];
const ROUTES: VenueBooking["route"][] = ["whatsapp", "whatsapp", "call_self", "human", "whatsapp", "whatsapp", "whatsapp", "whatsapp", "whatsapp", "self_whatsapp"];

/** Made-up bookings around now: five upcoming, five past. */
export function demoBookings(placeId: string, now = Date.now()): VenueBooking[] {
  const day = 24 * 3600_000;
  const offsets = [0.35, 0.4, 1.05, 1.3, 2.05, -1.7, -2.6, -4.6, -6.3, -8.7];
  return offsets.map((o, i) => {
    const slot = new Date(Math.round((now + o * day) / (15 * 60_000)) * 15 * 60_000);
    return {
      id: `00000000-0000-4000-8000-${placeId.slice(-4)}${String(i).padStart(8, "0")}`,
      code: `TNL-${(placeId.charCodeAt(0) * 7 + i * 131).toString(36).toUpperCase().padStart(4, "X").slice(-4)}`,
      state: STATES[i]!,
      slot: slot.toISOString(),
      partySize: [5, 8, 4, 12, 6, 4, 2, 6, 10, 3][i]!,
      tableName: FIRST[i]!,
      route: ROUTES[i]!,
      requestedAt: new Date(slot.getTime() - (2 + i) * 3600_000).toISOString(),
    };
  });
}
