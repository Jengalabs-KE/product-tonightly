// What each v3 Explore screen shows, worked out from the state. Mirrors the web (visible, pointerFor) so both apps agree.
import { AREA_CHIPS, EXPLORE_PLACES, areaPointer, chipWords, matchesChips, searchExplore, type ExplorePlace, type ScreenId, type V3State } from "@tonightly/contracts";

/** Places that match the chips (every area when `area` is null): best match first, unknown hours after the rest. */
export const visible = (area: string | null, chips: readonly string[]): ExplorePlace[] =>
  EXPLORE_PLACES.filter((p) => (area === null || p.area === area) && matchesChips(p, chips))
    .sort((a, b) => Number(a.openUntil === null) - Number(b.openUntil === null) || b.match - a.match);

export const areaPlaces = (area: string, chips: readonly string[] = []) => visible(area, chips);

/** The other area with the most matches, from data and the chips that are on. Null when none has any. */
export const pointerFor = (area: string, chips: readonly string[]) =>
  areaPointer(AREA_CHIPS.map((a) => ({ area: a, matches: visible(a, chips).length })), area, chipWords(chips));

/** The per-area counts the empty screens take. */
export const areaCounts = (chips: readonly string[]) => AREA_CHIPS.map((a) => ({ area: a, matches: visible(a, chips).length }));

/** The screen to draw: a list or map with no match becomes the empty screen; a search with no match, the empty search. */
export function effectiveScreen(s: V3State): ScreenId {
  if (s.screen === "explore-filtered" && !visible(null, s.chips).length) return "explore-empty";
  if (s.screen === "explore-area" && !areaPlaces(s.area, s.chips).length) return "explore-empty";
  if (s.screen === "explore-map" && !areaPlaces(s.area, s.chips).length) return "explore-map-empty";
  if (s.screen === "search" && s.q && searchExplore(s.q).total === 0) return "search-empty";
  return s.screen;
}

/** The search text without the words behind one "Looking for" chip. */
export function withoutLooking(q: string, chip: string): string {
  const words = q.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (searchExplore(w).looking.includes(chip)) continue;
    if (words[i + 1] && searchExplore(`${w} ${words[i + 1]}`).looking.includes(chip)) { i++; continue; }
    out.push(w);
  }
  return out.join(" ");
}

/** The setting `EXPO_PUBLIC_EXPLORE_V3=1`: on only for "1". */
export function exploreV3From(value: string | undefined): boolean {
  return value?.trim() === "1";
}
