import { personId, personSeed } from "./people.js";
import { areaId } from "./reference.js";
import type { MenuItemRow, PlaceRow } from "./types.js";

/**
 * Adapters to the shapes `@tonightly/huddle-engine` reads. They are written
 * structurally (no import) so this package stays stand-alone. Money is KES
 * whole units, as the engine expects.
 */

const ENGINE_DIETS = ["vegan", "vegetarian", "pescatarian", "jain", "hindu_vegetarian", "halal", "kosher", "no_pork", "no_alcohol"] as const;
type EngineDiet = (typeof ENGINE_DIETS)[number];

export interface EngineMember {
  id: string;
  joinedAt: number;
  diets: EngineDiet[];
  allergies: string[];
  budget?: { usual?: number; cap?: number };
  startArea?: string;
  taste: Record<string, number>;
  under18?: boolean;
  notTonight?: string[];
}

export function toEngineMember(key: string, opts: { joinedAt?: number; cap?: number; notTonight?: string[]; anchorDate?: string } = {}): EngineMember {
  const p = personSeed(key);
  const diets = [...p.diet, ...p.faith].filter((d): d is EngineDiet => (ENGINE_DIETS as readonly string[]).includes(d));
  const onDate = opts.anchorDate ?? "2027-02-05";
  const [by, bm, bd] = p.born.split("-").map(Number) as [number, number, number];
  const [y, m, d] = onDate.split("-").map(Number) as [number, number, number];
  const age = y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
  return {
    id: personId(key),
    joinedAt: opts.joinedAt ?? 0,
    diets,
    allergies: p.allergies,
    budget: { usual: p.spend, ...(opts.cap !== undefined ? { cap: opts.cap } : {}) },
    startArea: areaId(p.starts[0]!),
    taste: p.likes,
    ...(age < 18 ? { under18: true } : {}),
    ...(opts.notTonight ? { notTonight: opts.notTonight } : {}),
  };
}

export interface EngineCandidate {
  id: string;
  name: string;
  tags: string[];
  pricePerHead?: number;
  capacity?: number;
  adultsOnly?: boolean;
  diets?: Partial<Record<EngineDiet, boolean>>;
  allergenSafe?: Partial<Record<string, boolean>>;
  bookability?: "instant" | "whatsapp_fast" | "call" | "walkin_queue" | "unknown";
  lastCheckedAt?: number;
}

/**
 * A fixture place as an engine candidate. Diets the place supports are
 * true; others are left unknown (never false) unless the place clearly
 * cannot serve them. Allergen safety comes only from venue-confirmed menus.
 */
export function toEngineCandidate(p: PlaceRow, menuItems: MenuItemRow[] = []): EngineCandidate {
  const diets: Partial<Record<EngineDiet, boolean>> = {};
  for (const d of p.diet_support) if ((ENGINE_DIETS as readonly string[]).includes(d)) diets[d as EngineDiet] = true;
  if (p.diet_support.includes("vegetarian")) diets.hindu_vegetarian = true;
  const allergenSafe: Record<string, boolean> = {};
  const confirmed = menuItems.filter((i) => i.allergens_confirmed);
  if (confirmed.length) {
    for (const a of ["peanut", "tree_nut", "gluten", "dairy", "egg", "fish", "shellfish", "soy", "sesame"]) {
      allergenSafe[a] = confirmed.some((i) => !i.allergens.includes(a) && i.section !== "Drinks");
    }
  }
  const bookability = p.booking_method === "whatsapp" ? "whatsapp_fast" : p.booking_method === "call" ? "call" : p.booking_method === "walk_in" ? "walkin_queue" : p.booking_method === "partner" || p.booking_method === "tickets" ? "instant" : "unknown";
  return {
    id: p.id,
    name: p.name,
    tags: p.tag_slugs,
    pricePerHead: p.price_per_head_minor / 100,
    capacity: p.group_capacity,
    adultsOnly: p.age_limit === 18,
    diets,
    allergenSafe,
    bookability,
    ...(p.last_verified ? { lastCheckedAt: Date.parse(p.last_verified) } : {}),
  };
}
