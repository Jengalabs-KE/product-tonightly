/**
 * Hard limits are hard (doc 07, rule 5): diet, allergies, faith (no alcohol),
 * age and budget cap are filters, never score terms.
 *
 * When we cannot know (allergens), we never claim a place is safe. We keep the
 * place only if nothing points to the allergen, and add a plain caution.
 */
import type { HardLimits, Place, TonightEvent } from '../types.js';

/** A food code as words for a person: "tree_nut" is "tree nuts". */
export function foodName(code: string): string {
  const plural: Record<string, string> = { peanut: 'peanuts', tree_nut: 'tree nuts', egg: 'eggs' };
  return plural[code] ?? code.replace(/_/g, ' ');
}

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
    const notes = (p.allergenNotes ?? []).join(' ').toLowerCase();
    if (notes.includes(a.toLowerCase().replace(/s$/, ''))) reasons.push(`menu flagged for ${a}`);
    else cautions.push(`Allergen info for ${foodName(a)} not confirmed. Tell the venue before you order.`);
  }
  if (l.noAlcohol && p.alcoholFocus) reasons.push('mainly a drinks venue');
  if (l.ageYears !== undefined && p.ageMin !== undefined && l.ageYears < p.ageMin) reasons.push(`${p.ageMin}+ only`);
  // A drinks-led place with no stated age is not a yes for someone under 18.
  if (l.ageYears !== undefined && l.ageYears < 18 && p.ageMin === undefined && p.alcoholFocus) reasons.push('18+ likely');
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
  if (l.ageYears !== undefined && l.ageYears < 18 && e.ageMin === undefined && venue?.alcoholFocus && venue.ageMin === undefined) reasons.push('18+ likely');
  if (l.budgetMaxKes !== undefined && e.priceMinKes !== undefined && e.priceMinKes > l.budgetMaxKes) reasons.push('over budget');
  if (l.budgetMaxKes !== undefined && e.priceMinKes === undefined) cautions.push('Price not listed.');
  if (l.noAlcohol && venue?.alcoholFocus) reasons.push('at a drinks venue');
  checkArea(venue?.areaId, l, reasons, cautions);
  return { ok: reasons.length === 0, reasons, cautions };
}

export function hasLimits(l: HardLimits): boolean {
  return l.diet.length > 0 || l.allergies.length > 0 || l.noAlcohol || l.ageYears !== undefined || l.budgetMaxKes !== undefined || (l.cantTravelAreaIds ?? []).length > 0;
}
