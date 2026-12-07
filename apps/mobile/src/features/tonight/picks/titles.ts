/**
 * The words on the picks shelf (UI plan 2.5, G1 and G8). All time is the city's own clock (`cityParts`),
 * never the phone's: Nairobi is UTC+3 whatever zone the phone is set to.
 *
 *   05:00 to 17:00   "For tonight"
 *   17:00 to 23:00   "Tonight near you"
 *   23:00 to 05:00   "Still open near you"
 *
 * "near you" becomes "in <place>" when the picks are not measured from the person ("in Nairobi").
 */
import { CITY_TZ, cityParts } from "../../explore/hub/time";

export type ShelfPhase = "before-evening" | "evening" | "late";

/** 17:00 and 23:00 city time are the switch points (spec 2.5). The night runs to 05:00. */
export const EVENING_FROM = 17;
export const LATE_FROM = 23;
export const NIGHT_ENDS = 5;

export function shelfPhase(now: Date, tz: string = CITY_TZ): ShelfPhase {
  const h = cityParts(now, tz).hh;
  if (h >= LATE_FROM || h < NIGHT_ENDS) return "late";
  return h >= EVENING_FROM ? "evening" : "before-evening";
}

/** "near you" or "in Nairobi". */
export const nearText = (where: { label: string; near: boolean }) => (where.near ? "near you" : `in ${where.label.replace(/^All of /, "")}`);

export function shelfTitle(phase: ShelfPhase, where: { label: string; near: boolean }): string {
  if (phase === "before-evening") return "For tonight";
  return phase === "evening" ? `Tonight ${nearText(where)}` : `Still open ${nearText(where)}`;
}

const COUNT = ["No picks", "One", "Two", "Three"];

/** The Tilly line over the cards: "Three for tonight, near you". It states only what the reply holds. */
export function tillyLineText(count: number, where: { label: string; near: boolean }): string {
  return `${COUNT[Math.min(Math.max(count, 0), 3)]} for tonight, ${nearText(where)}`;
}

/** G8: what the line says when personalisation is off. Nothing personal is used. */
export const NOT_PERSONALISED_LINE = "Not personalised. Turn on in Why this?";

export const SEE_MORE = "See more";
export const EMPTY_TITLE = "Nothing new near you tonight.";
export const EMPTY_BODY = "Try another area.";
export const PICK_AREA = "Pick an area";
