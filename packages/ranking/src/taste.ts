import type { Queryable } from "./db.js";

/**
 * The first taste profile, from onboarding (docs/product/03 A6 and P1): the persona sets starting
 * category weights, and each taste tile the person taps lifts its category and adds its tags. The
 * result is stored in `taste_profiles` (category weights, top tags); the embeddings job then adds
 * the taste vector from the same words. Learning from saves, votes and visits (A9) is V1.
 */

export type Persona = "student" | "young_professional" | "founder_exec" | "family" | "visitor";

export interface TasteTile {
  id: string;
  label: string;
  category: string;
  /** Tag slugs or subcategory words; documents name both the same way. */
  words: string[];
}

/** The going-out tiles (A6). Words match tags and subcategories in the place data. */
export const TASTE_TILES: TasteTile[] = [
  { id: "nyama-choma", label: "Nyama choma", category: "food", words: ["nyama-choma", "grill"] },
  { id: "indian", label: "Indian", category: "food", words: ["indian", "curry"] },
  { id: "ethiopian", label: "Ethiopian", category: "food", words: ["ethiopian"] },
  { id: "sushi", label: "Sushi", category: "food", words: ["sushi", "japanese"] },
  { id: "pizza", label: "Pizza", category: "food", words: ["pizza", "italian"] },
  { id: "street-food", label: "Street food", category: "food", words: ["street-food"] },
  { id: "fine-dining", label: "Fine dining", category: "food", words: ["fine-dining", "fancy"] },
  { id: "cafes", label: "Cafés", category: "food", words: ["cafe", "coffee"] },
  { id: "brunch", label: "Brunch", category: "hospitality", words: ["brunch", "weekend-brunch"] },
  { id: "rooftops", label: "Rooftops", category: "drinks", words: ["rooftop"] },
  { id: "cocktails", label: "Cocktails", category: "drinks", words: ["cocktail-bar", "good-cocktails"] },
  { id: "craft-beer", label: "Craft beer", category: "drinks", words: ["craft-beer"] },
  { id: "live-music", label: "Live music", category: "nightlife", words: ["live-music"] },
  { id: "clubs", label: "Clubs", category: "nightlife", words: ["club", "dancing"] },
  // Prototype v3's taste pick (pb2): gardens and late nights, next to rooftops, choma, live music and brunch.
  { id: "gardens", label: "Gardens", category: "food", words: ["garden", "outdoor"] },
  { id: "late-nights", label: "Late nights", category: "nightlife", words: ["late-night", "club"] },
  { id: "karaoke", label: "Karaoke", category: "nightlife", words: ["karaoke"] },
  { id: "comedy", label: "Comedy", category: "nightlife", words: ["comedy"] },
  { id: "concerts", label: "Concerts", category: "events", words: ["concert", "concert-venue"] },
  { id: "football", label: "Football on screens", category: "drinks", words: ["sports-screens"] },
  { id: "art", label: "Art and galleries", category: "culture", words: ["gallery", "art"] },
  { id: "theatre", label: "Theatre and film", category: "culture", words: ["theatre", "cinema"] },
  { id: "networking", label: "Networking", category: "business", words: ["networking", "meetup"] },
  { id: "kids", label: "With the kids", category: "family", words: ["kids-welcome", "kids-play"] },
  { id: "spa", label: "Spa days", category: "wellness", words: ["spa"] },
  { id: "getaways", label: "Weekends away", category: "getaways", words: ["lodge", "beach-hotel"] },
];

/** Starting category weights per persona (P1). No persona is assumed to like bars or clubs: the person says so with a tile or a follow. */
export const PERSONA_WEIGHTS: Record<Persona, Record<string, number>> = {
  student: { food: 0.6, events: 0.5, culture: 0.4 },
  young_professional: { food: 0.7, events: 0.5, culture: 0.4, business: 0.3 },
  founder_exec: { business: 0.8, food: 0.7, hospitality: 0.4 },
  family: { family: 0.8, food: 0.7, culture: 0.4, wellness: 0.3 },
  visitor: { food: 0.7, culture: 0.6, getaways: 0.6, hospitality: 0.5 },
};

export interface OnboardingAnswers {
  persona?: Persona;
  /** Tile IDs in the order tapped. Unknown IDs are ignored. */
  tiles: string[];
  /** Categories followed directly (P2), weight 0.9. */
  follows?: string[];
}

export interface TasteProfileInput {
  categoryWeights: Record<string, number>;
  topTags: string[];
}

const CATEGORIES = new Set(["food", "drinks", "nightlife", "events", "hospitality", "business", "family", "culture", "wellness", "getaways"]);

export function tasteFromOnboarding(a: OnboardingAnswers): TasteProfileInput {
  const weights: Record<string, number> = { ...(a.persona ? PERSONA_WEIGHTS[a.persona] : {}) };
  const tags: string[] = [];
  for (const id of a.tiles) {
    const tile = TASTE_TILES.find((t) => t.id === id);
    if (!tile) continue;
    weights[tile.category] = Math.max(weights[tile.category] ?? 0, 0.8);
    for (const w of tile.words) if (!tags.includes(w)) tags.push(w);
  }
  for (const c of a.follows ?? []) if (CATEGORIES.has(c)) weights[c] = Math.max(weights[c] ?? 0, 0.9);
  const categoryWeights = Object.fromEntries(
    Object.entries(weights)
      .filter(([k, v]) => CATEGORIES.has(k) && Number.isFinite(v))
      .map(([k, v]) => [k, Math.round(Math.max(-1, Math.min(1, v)) * 100) / 100]),
  );
  return { categoryWeights, topTags: tags.slice(0, 20) };
}

/** The tiles whose words are all in a stored profile: what the person picked, read back. */
export function tilesFromTags(tags: readonly string[]): string[] {
  const has = new Set(tags);
  return TASTE_TILES.filter((t) => t.words.every((w) => has.has(w))).map((t) => t.id);
}

/**
 * Store the onboarding profile. Returns false when the person already has a learned profile (not
 * replaced unless `replaceLearned`). The taste vector follows on the next embeddings run.
 */
export async function saveOnboardingTaste(db: Queryable, personId: string, answers: OnboardingAnswers, replaceLearned = false): Promise<boolean> {
  const p = tasteFromOnboarding(answers);
  const res = await db.query<{ ok: boolean }>("select ranking.set_onboarding_taste($1, $2::jsonb, $3::text[], $4) as ok", [
    personId,
    JSON.stringify(p.categoryWeights),
    p.topTags,
    replaceLearned,
  ]);
  return res.rows[0]?.ok === true;
}
