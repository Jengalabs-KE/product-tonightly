/** The "I decide" block of the local mock (mock.ts): made-up, and read in Nairobi time. */
import { GUEST_WORDS_PER_PLAN, hourIn, wallpaperFor, type GuestIDecide, type IDecideSuggestion, type IDecideWhen } from "@tonightly/contracts";
import type { PlanStatus } from "./contract";

const ZONE = "Africa/Nairobi";
export const iDecideMockInstant = (w: IDecideWhen): string => new Date(`${w.day}T${w.time}:00+03:00`).toISOString();

export function iDecideMockCard(p: {
  status: PlanStatus; window: { start: string; end: string }; area: string; place: string; rev: number; inCount: number; guest: { suggestion?: IDecideSuggestion; words?: string; typed?: number } | null;
}): GuestIDecide {
  return {
    phase: p.status === "cancelled" ? "off" : Date.parse(p.window.end) <= Date.now() ? "over" : p.status === "voting" ? "asking" : "on",
    rev: p.rev, place: { name: p.place, area: p.area, kind: "place" }, start: p.window.start, end: p.window.end, timeZone: ZONE, timeFixed: false,
    wallpaper: wallpaperFor({ kind: "place", category: "food", hour: hourIn(p.window.start, ZONE) }),
    inCount: p.inCount, inBeforeChange: 0, changed: null, askAgain: false, full: false, mySuggestion: p.guest?.suggestion ?? null,
    words: { open: p.status === "voting" && Date.parse(p.window.end) > Date.now(), left: GUEST_WORDS_PER_PLAN - (p.guest?.typed ?? 0), mine: p.guest?.words ?? null },
  };
}
