/**
 * Hard limits are hard (doc 07, rule 5): diet, allergies, faith (no alcohol),
 * age and budget cap are filters, never score terms.
 *
 * When we cannot know (allergens), we never claim a place is safe. We keep the
 * place only if nothing points to the allergen, and add a plain caution.
 */
import { isRefused } from '../finder/rules.js';
import type { HardLimits, Place, TonightEvent } from '../types.js';
import { OTHER_ALLERGY } from './said.js';

/** A food code as words for a person: "tree_nut" is "tree nuts". */
export function foodName(code: string): string {
  const plural: Record<string, string> = { peanut: 'peanuts', tree_nut: 'tree nuts', egg: 'eggs', [OTHER_ALLERGY]: 'the allergy you named' };
  return plural[code] ?? code.replace(/_/g, ' ');
}

/** How a menu note names an allergen, beside the allergen's own name. "Nuts" on a menu can be either kind. */
const NOTE_WORDS: Record<string, RegExp> = {
  nuts: /nut|cashew|almond|pistachio|karanga|njugu|korosho/,
  peanut: /peanut|groundnut|karanga|njugu|\bnuts?\b/,
  tree_nut: /tree[ _-]?nut|walnut|hazelnut|cashew|almond|pistachio|macadamia|pecan|korosho|\bnuts?\b/,
  dairy: /dairy|milk|lactose|cheese|butter|cream|maziwa/,
  egg: /\begg(?!plant)|mayai/,
  gluten: /gluten|wheat|ngano/,
  fish: /fish|seafood|samaki/,
  shellfish: /seafood|prawn|shrimp|crab|lobster|oyster/,
  // The food is not known, so any allergen on the menu can be the one.
  [OTHER_ALLERGY]: /\S/,
};
/** A kind of place that says itself what it serves. Sushi is fish, whether or not the place is marked as seafood. */
const SERVES: Record<string, RegExp> = {
  fish: /\b(?:sea ?food|fish(?:es|ery)?|samaki|sushi|sashimi|omakase|maki|nigiri|poke|ceviche|japanese|tilapia|salmon|tuna|omena|oysters?|prawns?|lobsters?|crabs?)\b/i,
  shellfish: /\b(?:sea ?food|shellfish|oysters?|prawns?|shrimps?|lobsters?|crabs?|calamari|sushi|sashimi|omakase|maki|nigiri|japanese)\b/i,
};

/** Do these words (a name, a kind, tags) say that the allergen is what they serve? */
export function servesAllergen(words: readonly string[], allergen: string): boolean {
  return SERVES[allergen.toLowerCase()]?.test(words.join(' ').replace(/[_-]+/g, ' ')) ?? false;
}

/** Is this place known to hold the allergen: by its menu notes, or because its kind is named for it? */
function holds(p: Place, allergen: string): boolean {
  const code = allergen.toLowerCase();
  const notes = (p.allergenNotes ?? []).join(' ').toLowerCase();
  if (notes && (notes.includes(code.replace(/s$/, '')) || NOTE_WORDS[code === 'eggs' ? 'egg' : code]?.test(notes))) return true;
  return servesAllergen([p.name, p.subcategory ?? '', ...p.tags], code);
}

/** The caution every card carries for an allergy: we never say a place is safe. */
export function allergyCaution(allergen: string): string {
  return `Allergen info for ${foodName(allergen)} not confirmed. Tell the venue before you order.`;
}

/** A listing's own word that a food is not in its dishes ("gluten-free"), by allergen. */
const FREE_OF: Record<string, string> = {
  nuts: '(?:pea|tree )?nut', peanut: '(?:pea)?nut', tree_nut: '(?:tree )?nut', dairy: 'dairy|lactose|milk', eggs: 'egg', egg: 'egg', gluten: 'gluten|wheat',
  fish: 'fish', shellfish: 'shellfish|fish', sesame: 'sesame', soy: 'soya?', [OTHER_ALLERGY]: '(?:pea|tree )?nut|dairy|lactose|milk|egg|gluten|wheat|fish|shellfish|sesame|soya?|allergen',
};
/**
 * A card that carries the caution for a food does not carry the listing's "free of it" as well: the two would
 * read as opposites. The name of the place stays as it is.
 */
export function withoutDietWord<O extends { why: string; subtitle?: string; cautions: string[] }>(o: O): O {
  const codes = Object.keys(FREE_OF).filter((a) => o.cautions.includes(allergyCaution(a)));
  if (!codes.length) return o;
  const word = new RegExp(`^(?:${codes.map((a) => FREE_OF[a]).join('|')})s?[\\s_-]?free\\b|^(?:co?eliac)`, 'i');
  const clean = (line: string) => line.split(' · ').map((part) => part.split(', ').filter((w) => !word.test(w.trim())).join(', ')).filter(Boolean).join(' · ');
  return { ...o, why: clean(o.why), ...(o.subtitle !== undefined ? { subtitle: clean(o.subtitle) || undefined } : {}) };
}

/** A tag about alcohol: nothing somebody under 18 is offered, at a bar or anywhere else. */
export function isAlcoholTag(tag: string): boolean {
  return /(?:^|[ _-])(?:cocktails?|happy[ _-]?hour|wine|wines|beers?|craft[ _-]?beer|whisk(?:e)?y|gin|rum|vodka|tequila|spirits|shots|brewery|taproom|sundowners?|bottomless|alcohol)(?:$|[ _-])/i.test(tag);
}

/** A bar or a club, also one filed under another category ("wine bar" under stays). */
const isBar = (p: Place): boolean => p.alcoholFocus || isRefused({ kind: 'place', title: p.name, category: p.category, subcategory: p.subcategory }, ['drinks', 'nightlife']);

export interface LimitCheck {
  ok: boolean;
  reasons: string[]; // why it was dropped, in general terms (never names a member)
  cautions: string[]; // shown on the card
}

export function checkPlace(p: Place, l: HardLimits): LimitCheck {
  const reasons: string[] = [];
  const cautions: string[] = [];
  for (const d of l.diet) {
    if (d === 'vegetarian' && (p.diet.includes('vegetarian') || p.diet.includes('vegan'))) continue;
    if (!p.diet.includes(d)) reasons.push(`no ${d.replace('_', '-')} options listed`);
  }
  for (const a of l.allergies) {
    if (holds(p, a)) reasons.push(`menu flagged for ${a}`);
    else cautions.push(allergyCaution(a));
  }
  if (l.noAlcohol && p.alcoholFocus) reasons.push('mainly a drinks venue');
  if (l.ageYears !== undefined && p.ageMin !== undefined && l.ageYears < p.ageMin) reasons.push(`${p.ageMin}+ only`);
  // A drinks-led place with no stated age is not a yes for someone under 18.
  // Nor is a bar with a lower age: nobody under 18 is offered a bar.
  else if (l.ageYears !== undefined && l.ageYears < 18 && isBar(p)) reasons.push('18+ likely');
  if (l.budgetMaxKes !== undefined && p.avgSpendKes !== undefined && p.avgSpendKes > l.budgetMaxKes) reasons.push('over budget');
  if (l.budgetMaxKes !== undefined && p.avgSpendKes === undefined) cautions.push('Price not listed.');
  checkArea(p.areaId, l, reasons, cautions);
  return { ok: reasons.length === 0, reasons, cautions };
}

/** A no-go area is a reason; an area we cannot place is never shown as fine, it gets a caution. */
export const AREA_NOT_CONFIRMED = 'Area not confirmed. Check it is somewhere you can get to.';
export function checkArea(areaId: string | undefined, l: HardLimits, reasons: string[], cautions: string[]): void {
  const noGo = l.cantTravelAreaIds ?? [];
  if (noGo.length === 0) return;
  if (areaId === undefined) cautions.push(AREA_NOT_CONFIRMED);
  else if (noGo.includes(areaId)) reasons.push('in an area you can\'t travel to');
}

export function checkEvent(e: TonightEvent, l: HardLimits, venue?: Place): LimitCheck {
  const reasons: string[] = [];
  const cautions: string[] = [];
  if (e.status === 'cancelled' || e.status === 'postponed') reasons.push(e.status);
  if (e.status === 'sold_out') reasons.push('sold out');
  // U36: still offered, never as if nothing had changed.
  if (e.status === 'moved') cautions.push('This event moved. Check the new place and time before you go.');
  if (e.status === 'expected') cautions.push('Expected, not confirmed yet. Check before you go.');
  if (l.ageYears !== undefined && e.ageMin !== undefined && l.ageYears < e.ageMin) reasons.push(`${e.ageMin}+ only`);
  // With no age of its own, an event takes the venue's; a club night or an event in a bar is not a yes for someone under 18.
  else if (l.ageYears !== undefined && e.ageMin === undefined && venue?.ageMin !== undefined && l.ageYears < venue.ageMin) reasons.push(`${venue.ageMin}+ only`);
  else if (l.ageYears !== undefined && l.ageYears < 18 && e.ageMin === undefined && (e.category === 'nightlife' || e.category === 'drinks' || (venue && isBar(venue)) || [...e.tags, e.title].some(isAlcoholTag))) reasons.push('18+ likely');
  for (const a of l.allergies) cautions.push(allergyCaution(a));
  if (l.budgetMaxKes !== undefined && e.priceMinKes !== undefined && e.priceMinKes > l.budgetMaxKes) reasons.push('over budget');
  if (l.budgetMaxKes !== undefined && e.priceMinKes === undefined) cautions.push('Price not listed.');
  if (l.noAlcohol && venue?.alcoholFocus) reasons.push('at a drinks venue');
  checkArea(venue?.areaId, l, reasons, cautions);
  return { ok: reasons.length === 0, reasons, cautions };
}

const NO_LIMITS_BUT_AGE: HardLimits = { diet: [], allergies: [], noAlcohol: false, ageYears: 17 };
/** Is it for grown-ups only? The same rule that closes it to somebody of 17. */
export function forGrownUps(x: { place: Place } | { event: TonightEvent; venue?: Place }): boolean {
  const { reasons } = 'place' in x ? checkPlace(x.place, NO_LIMITS_BUT_AGE) : checkEvent(x.event, NO_LIMITS_BUT_AGE, x.venue);
  return reasons.some((r) => /^\d+\+/.test(r));
}

const EATS = /\b(?:food|restaurants?|caf[eé]s?|coffee|bistro|grill|eatery|diner|bakery|pizza\w*|burgers?|brunch|lunch|dinner|breakfast|nyama|choma|sushi|seafood|biryani|buffet|steak\w*|street food|dessert|ice cream|supper)\b/i;
/** Do people eat there: by its category, or by its kind, name or tags ("hotel restaurant", a bar with nyama choma)? */
export function isForEating(category: string | undefined, words: readonly (string | undefined)[]): boolean {
  return category === 'food' || EATS.test([category, ...words].filter(Boolean).join(' ').replace(/[_-]+/g, ' '));
}

export function hasLimits(l: HardLimits): boolean {
  return l.diet.length > 0 || l.allergies.length > 0 || l.noAlcohol || l.ageYears !== undefined || l.budgetMaxKes !== undefined || (l.cantTravelAreaIds ?? []).length > 0;
}
