// The v3 account steps on the web (prototype v3: sign-up, code, name, taste pick, three quick taps),
// as plain data and functions so they can be tested without a browser. The phone app has the same
// lists in apps/mobile/src/features/onboarding/model.ts; the tile keys are the suggestion engine's
// taste tiles (packages/ranking/src/taste.ts), checked by a test.

export const TERMS_VERSION = "TOU-1";

/** The six taste tiles of the v3 taste pick. */
export const TASTES = [
  { key: "nyama-choma", label: "Choma" },
  { key: "brunch", label: "Brunch" },
  { key: "gardens", label: "Gardens" },
  { key: "live-music", label: "Live music" },
  { key: "rooftops", label: "Rooftops" },
  { key: "late-nights", label: "Late nights" },
] as const;

/** Usual spend each, in whole shillings. Kept in this browser only: no consent wording covers money yet. */
export const BUDGET_BANDS = [
  { key: "under_1000", label: "Under KSh 1,000" },
  { key: "1000_2000", label: "KSh 1,000 – 2,000" },
  { key: "2000_4000", label: "KSh 2,000 – 4,000" },
  { key: "4000_plus", label: "KSh 4,000+" },
] as const;

export const AREAS = ["Westlands", "Kilimani", "Karen", "CBD", "Lavington", "Kileleshwa", "Gigiri", "Parklands"] as const;
export const MAX_AREAS = 5;

/** Food needs (v3 "three quick taps"); each maps to the diet or allergy slugs of PUT /me/sensitive. */
export const FOOD_NEEDS: ReadonlyArray<{ key: string; label: string; diet?: string[]; allergies?: string[] }> = [
  { key: "halal", label: "Halal", diet: ["halal"] },
  { key: "vegetarian", label: "Vegetarian", diet: ["vegetarian"] },
  { key: "no_pork", label: "No pork", diet: ["no_pork"] },
  { key: "nut_allergy", label: "Nut allergy", allergies: ["peanut", "tree_nut"] },
  { key: "gluten_free", label: "Gluten-free", allergies: ["gluten"] },
];

/** Diet slugs that are faith rules (the API keeps those apart). Same list as the phone app. */
const FAITH = new Set(["halal", "jain", "hindu_vegetarian", "no_pork", "kosher"]);

/** The body for PUT /me/sensitive from the ticked food needs. */
export function sensitiveFromNeeds(needs: readonly string[]): { allergies: string[]; diet: string[]; faithRules: string[] } {
  const diet: string[] = [];
  const allergies: string[] = [];
  for (const n of FOOD_NEEDS.filter((x) => needs.includes(x.key))) {
    for (const d of n.diet ?? []) if (!diet.includes(d)) diet.push(d);
    for (const a of n.allergies ?? []) if (!allergies.includes(a)) allergies.push(a);
  }
  return { allergies, diet: diet.filter((d) => !FAITH.has(d)), faithRules: diet.filter((d) => FAITH.has(d)) };
}

/** The saved lists the food form reads and writes (GET and PUT /me/sensitive). */
export type SavedFood = { allergies: string[]; diet: string[]; faithRules: string[] };
export type FoodChip = { key: string; label: string; diet?: string[]; allergies?: string[] };

const slugsOf = (c: { diet?: string[]; allergies?: string[] }) => [...(c.diet ?? []), ...(c.allergies ?? [])];
const words = (slug: string) => slug.charAt(0).toUpperCase() + slug.slice(1).replace(/_/g, " ");

/**
 * The food form for what is saved: the usual chips, plus one for each saved fact they don't cover (set in the
 * app, say), so everything saved is on show. `on` is what to tick. A need is ticked only when all of it is saved.
 */
export function foodForm(saved: SavedFood | null): { chips: FoodChip[]; on: string[] } {
  const have = new Set(saved ? [...saved.allergies, ...saved.diet, ...saved.faithRules] : []);
  const full = FOOD_NEEDS.filter((n) => slugsOf(n).every((s) => have.has(s)));
  const covered = new Set(full.flatMap(slugsOf));
  const extra: FoodChip[] = [];
  for (const d of new Set([...(saved?.diet ?? []), ...(saved?.faithRules ?? [])])) if (!covered.has(d)) extra.push({ key: `diet:${d}`, label: words(d), diet: [d] });
  for (const a of new Set(saved?.allergies ?? [])) if (!covered.has(a)) extra.push({ key: `allergy:${a}`, label: `${words(a)} allergy`, allergies: [a] });
  return { chips: [...FOOD_NEEDS, ...extra], on: [...full, ...extra].map((c) => c.key) };
}

/**
 * The body for PUT /me/sensitive, which replaces each list it is sent: what is saved now, with only the person's own
 * ticks and unticks applied. Null when they changed nothing.
 */
export function foodChanges(saved: SavedFood | null, chips: readonly FoodChip[], before: readonly string[], after: readonly string[]): SavedFood | null {
  const added = chips.filter((c) => after.includes(c.key) && !before.includes(c.key));
  const removed = chips.filter((c) => before.includes(c.key) && !after.includes(c.key));
  if (added.length === 0 && removed.length === 0) return null;
  const kept = new Set(chips.filter((c) => after.includes(c.key)).flatMap(slugsOf));
  const gone = new Set(removed.flatMap(slugsOf).filter((s) => !kept.has(s)));
  const next: SavedFood = {
    allergies: (saved?.allergies ?? []).filter((s) => !gone.has(s)),
    diet: (saved?.diet ?? []).filter((s) => !gone.has(s)),
    faithRules: (saved?.faithRules ?? []).filter((s) => !gone.has(s)),
  };
  const add = (list: string[], s: string) => { if (!list.includes(s)) list.push(s); };
  for (const c of added) {
    for (const d of c.diet ?? []) add(FAITH.has(d) ? next.faithRules : next.diet, d);
    for (const a of c.allergies ?? []) add(next.allergies, a);
  }
  return next;
}

/** The food facts alone, as a save says what it is based on. */
export const foodFacts = (s: SavedFood | null | undefined): SavedFood => ({ allergies: s?.allergies ?? [], diet: s?.diet ?? [], faithRules: s?.faithRules ?? [] });

/**
 * The body for PUT /me/sensitive from what is saved now: only the needs the person tapped change, and the rest stays.
 * Null when there is nothing to change.
 */
export function foodSave(saved: SavedFood | null, chips: readonly FoodChip[], needs: readonly string[], tapped: readonly string[]): (SavedFood & { was: SavedFood }) | null {
  const now = foodForm(saved);
  const all = [...now.chips, ...chips.filter((c) => !now.chips.some((n) => n.key === c.key))];
  // Every chip whose facts are all saved, also a single fact that a whole need covers by now: taking the need off leaves it.
  const have = new Set(saved ? [...saved.allergies, ...saved.diet, ...saved.faithRules] : []);
  const on = all.filter((c) => slugsOf(c).every((s) => have.has(s))).map((c) => c.key);
  const after = all.map((c) => c.key).filter((k) => (tapped.includes(k) ? needs : on).includes(k));
  const next = foodChanges(saved, all, on, after);
  return next ? { ...next, was: foodFacts(saved) } : null;
}

export function toggle(list: readonly string[], key: string, max = Infinity): string[] {
  if (list.includes(key)) return list.filter((k) => k !== key);
  return list.length >= max ? [...list] : [...list, key];
}

/**
 * Consent words, exactly as docs/legal/07-consent-wording.md v1. Store the version with each answer.
 * Change them only with a new version there (a test compares them with the document).
 */
export const C_PER = {
  type: "personalisation" as const,
  version: "c-per-1",
  title: "Picks made for you?",
  body: "Plansy can learn what you like from what you open, save, vote for and book, and use it to suggest places and events. Turn this off and you'll see what's popular in your city instead.",
  yes: "Personalise for me",
  no: "Show popular picks",
};

export const C_SEN = {
  type: "sensitive_profile" as const,
  version: "c-sen-1",
  title: "Allergies, diet and faith",
  body: "Tell us about allergies or food rules so we can filter places and flag dishes. This can be sensitive information about your health or beliefs. It is used only to filter places. It is never shown to friends or venues, and never used for ads. Allergen information comes from venues; always tell staff about allergies when you order.",
  checkbox: "I agree that Plansy can use this information to filter places for me.",
  yes: "Save",
  no: "Skip",
  ifNo: "You can still search and filter by diet each time, without saving it.",
};

/** C-LOC, for turning location back on in Privacy (pb6). Same words as the phone. */
export const C_LOC = {
  type: "location" as const,
  version: "c-loc-1",
  title: "Use your location?",
  body: "Plansy uses your location while the app is open to show what's near you and to find places that are fair for everyone in your plan. We don't keep a history of where you've been. Friends never see your location unless you share it for a night.",
  yes: "Allow while using the app",
  no: "Not now",
  ifNo: "You can type an area instead, like \"Westlands\".",
};

/** C-CON, for turning contacts back on in Privacy (pb6). Same words as the phone. */
export const C_CON = {
  type: "contacts" as const,
  version: "c-con-1",
  title: "Find friends from your contacts?",
  body: "Your phone scrambles each number before anything leaves it, and we throw away every number that doesn't match a Plansy user. We never see names or other details. We only learn which of your contacts already use Plansy. We never message anyone unless you pick them and tap Send.",
  yes: "Find my friends",
  no: "Invite by link instead",
  ifNo: "Share a plan link on WhatsApp or anywhere else.",
};

/** The v3 steps in order. A new account walks them all but "terms"; a returning one stops after the code, or after "terms" when the API has no answer from it. */
export type Step = "phone" | "code" | "terms" | "name" | "taste" | "needs" | "food-consent" | "done";

/** Where to go once the code is right. */
export function afterCode(user: { firstName: string | null; deleteAt?: string | null }, moved: number): "privacy" | "name" | "done" | "next" {
  if (user.deleteAt) return "privacy";
  if (!user.firstName) return "name";
  return moved > 0 ? "done" : "next";
}

/** The code-error help (v3 "code-error"), with the API's real numbers: codes last 5 minutes. */
export function codeHelp(codeSeconds: number): string {
  const min = Math.max(1, Math.round(codeSeconds / 60));
  return `Check the last text from Plansy. Codes last ${min} minute${min === 1 ? "" : "s"}, so ask for a new one if it's older.`;
}
