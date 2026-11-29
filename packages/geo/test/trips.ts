/**
 * 30 made-up but realistic Nairobi trips by car or ride-hail.
 *
 * No real person's trip. Points are well-known public places (malls, hospitals,
 * the UN complex), placed from memory to within a few hundred metres.
 * `expected` is the door-to-door time a Nairobi driver would quote for that
 * time slot, written down BEFORE the estimator was tuned. These are judgement,
 * not measurements: replace them with logged trips once the app has them.
 */
import type { LatLng } from "../src/types.js";

export const P = {
  sarit: { lat: -1.2606, lng: 36.8023 }, // Westlands
  westgate: { lat: -1.257, lng: 36.803 }, // Westlands
  abcPlace: { lat: -1.2577, lng: 36.7792 }, // Westlands, Waiyaki Way
  kicc: { lat: -1.2884, lng: 36.8233 }, // CBD
  yaya: { lat: -1.2928, lng: 36.7877 }, // Kilimani
  prestige: { lat: -1.2995, lng: 36.7856 }, // Kilimani, Ngong Road
  hurlingham: { lat: -1.296, lng: 36.797 }, // Kilimani
  othayaRd: { lat: -1.281, lng: 36.784 }, // Kileleshwa
  riverside: { lat: -1.27, lng: 36.806 }, // Kileleshwa, Riverside Drive
  lavingtonMall: { lat: -1.2797, lng: 36.7707 }, // Lavington
  hubKaren: { lat: -1.3197, lng: 36.7041 }, // Karen
  villageMarket: { lat: -1.2296, lng: 36.8045 }, // Gigiri
  unGigiri: { lat: -1.2335, lng: 36.816 }, // Gigiri
  agaKhan: { lat: -1.2614, lng: 36.8236 }, // Parklands
  southB: { lat: -1.31, lng: 36.8385 }, // South B
  southC: { lat: -1.32, lng: 36.829 }, // South C
  junction: { lat: -1.2985, lng: 36.7615 }, // Ngong Road
  upperHill: { lat: -1.2985, lng: 36.8135 }, // Upper Hill
  twoRivers: { lat: -1.211, lng: 36.795 }, // Ruaka edge, just outside the county
} satisfies Record<string, LatLng>;

export interface RefTrip {
  name: string;
  from: LatLng;
  to: LatLng;
  /** Nairobi local time, with offset. */
  at: string;
  /** Door-to-door minutes, judged. */
  expected: number;
}

const WED = "2026-12-02";
const FRI = "2026-12-04";
const SAT = "2026-12-05";
const SUN = "2026-12-06";
const t = (day: string, hhmm: string) => `${day}T${hhmm}:00+03:00`;

export const TRIPS: RefTrip[] = [
  { name: "Westlands to CBD, weekday morning rush", from: P.sarit, to: P.kicc, at: t(WED, "08:00"), expected: 35 },
  { name: "Westlands to CBD, weekday late morning", from: P.sarit, to: P.kicc, at: t(WED, "11:00"), expected: 15 },
  { name: "Westlands to CBD, weekday evening rush", from: P.sarit, to: P.kicc, at: t(WED, "18:00"), expected: 40 },
  { name: "Westlands to CBD, Saturday late night", from: P.sarit, to: P.kicc, at: t(SAT, "23:00"), expected: 10 },
  { name: "Kilimani to Westlands, weekday evening rush", from: P.yaya, to: P.sarit, at: t(WED, "18:30"), expected: 30 },
  { name: "Kilimani to Westlands, Sunday lunch", from: P.yaya, to: P.sarit, at: t(SUN, "13:00"), expected: 13 },
  { name: "Karen to Westlands, Friday evening rush", from: P.hubKaren, to: P.sarit, at: t(FRI, "18:00"), expected: 60 },
  { name: "Karen to Westlands, Saturday night", from: P.hubKaren, to: P.sarit, at: t(SAT, "21:00"), expected: 30 },
  { name: "Karen to Kilimani, weekday midday", from: P.hubKaren, to: P.yaya, at: t(WED, "12:00"), expected: 25 },
  { name: "Karen to CBD, weekday morning rush", from: P.hubKaren, to: P.kicc, at: t(WED, "08:00"), expected: 55 },
  { name: "Lavington to Kileleshwa, weekday evening", from: P.lavingtonMall, to: P.othayaRd, at: t(WED, "19:00"), expected: 10 },
  { name: "Lavington to Kilimani, Saturday evening", from: P.lavingtonMall, to: P.yaya, at: t(SAT, "20:00"), expected: 9 },
  { name: "Gigiri to Westlands, weekday evening rush", from: P.villageMarket, to: P.sarit, at: t(WED, "17:30"), expected: 35 },
  { name: "Gigiri to Westlands, Sunday morning", from: P.villageMarket, to: P.sarit, at: t(SUN, "11:00"), expected: 15 },
  { name: "Gigiri to CBD, weekday morning rush", from: P.unGigiri, to: P.kicc, at: t(WED, "08:00"), expected: 45 },
  { name: "Parklands to Westlands, Friday evening", from: P.agaKhan, to: P.sarit, at: t(FRI, "19:00"), expected: 15 },
  { name: "Parklands to CBD, weekday afternoon", from: P.agaKhan, to: P.kicc, at: t(WED, "14:00"), expected: 12 },
  { name: "South B to CBD, weekday evening rush", from: P.southB, to: P.kicc, at: t(WED, "18:00"), expected: 30 },
  { name: "South C to Kilimani, Saturday evening", from: P.southC, to: P.yaya, at: t(SAT, "19:30"), expected: 22 },
  { name: "South B to Westlands, Friday evening rush", from: P.southB, to: P.sarit, at: t(FRI, "18:30"), expected: 55 },
  { name: "South C to Karen, Sunday afternoon", from: P.southC, to: P.hubKaren, at: t(SUN, "14:00"), expected: 35 },
  { name: "Kileleshwa to Westlands, weekday late evening", from: P.othayaRd, to: P.sarit, at: t(WED, "22:30"), expected: 8 },
  { name: "CBD to Kilimani, weekday evening rush", from: P.kicc, to: P.yaya, at: t(WED, "17:30"), expected: 30 },
  { name: "CBD to Gigiri, Saturday night", from: P.kicc, to: P.unGigiri, at: t(SAT, "22:00"), expected: 20 },
  { name: "Ngong Road to Karen, weekday evening rush", from: P.junction, to: P.hubKaren, at: t(WED, "18:00"), expected: 35 },
  { name: "Riverside to Parklands, weekday morning", from: P.riverside, to: P.agaKhan, at: t(WED, "10:30"), expected: 10 },
  { name: "Westgate to ABC Place, Saturday night", from: P.westgate, to: P.abcPlace, at: t(SAT, "21:30"), expected: 8 },
  { name: "Hurlingham to Upper Hill, weekday morning rush", from: P.hurlingham, to: P.upperHill, at: t(WED, "08:30"), expected: 15 },
  { name: "Two Rivers to Westlands, Saturday evening", from: P.twoRivers, to: P.sarit, at: t(SAT, "20:00"), expected: 20 },
  { name: "Kilimani to Karen, Friday late night", from: P.prestige, to: P.hubKaren, at: t(FRI, "22:30"), expected: 20 },
];

/**
 * The stated error band. A trip passes if the estimate is within 35% of the
 * judged time or within 6 minutes, whichever is wider. Across all 30 trips the
 * median error must be 20% or less and the mean error must not lean more than
 * 10% either way.
 */
export const BAND = { relative: 0.35, absoluteMinutes: 6, medianRelative: 0.2, meanBias: 0.1 };
