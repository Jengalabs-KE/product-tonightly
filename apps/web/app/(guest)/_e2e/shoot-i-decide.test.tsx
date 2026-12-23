/**
 * Draws the six example "I decide" pictures (plan/25) into design/i-decide-2026-12-22, and checks each is
 * under WhatsApp's limit. Made-up places and names. From apps/web: SHOOT=1 pnpm exec vitest run "app/(guest)/_e2e/shoot-i-decide.test.tsx"
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { hourIn, wallpaperFor, type GuestIDecide } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { MAX_CARD_BYTES } from "../_og/card";
import { iDecideCard } from "../_og/i-decide-card";

const zone = "Africa/Nairobi";
const facts = (name: string, start: string, category: string, over: Partial<GuestIDecide> = {}): GuestIDecide => ({
  phase: "asking", rev: 1, place: { name, area: null, kind: "place" }, start, end: new Date(Date.parse(start) + 3 * 3600_000).toISOString(), timeZone: zone, timeFixed: false,
  wallpaper: wallpaperFor({ kind: over.place?.kind ?? "place", category, hour: hourIn(start, zone) }), inCount: 1, inBeforeChange: 0, changed: null, askAgain: false, full: false, mySuggestion: null, ...over,
});

const EXAMPLES: Array<[file: string, facts: GuestIDecide, organiser: string | null]> = [
  ["1-morning-coffee", facts("Kahawa Corner", "2026-12-26T06:30:00Z", "food"), "Zawadi"],
  ["2-daytime-food", facts("Pepper Court", "2026-12-26T10:00:00Z", "food"), null],
  ["3-dusk-rooftop", facts("Mlima Rooftop", "2026-12-25T15:30:00Z", "food"), "Amani"],
  ["4-night-dinner-very-long-name", facts("The Original Grandmother's Kitchen, Garden Terrace and Wood-Fired Grill House at Riverside Lane, Upper Floor", "2026-12-25T16:00:00Z", "food"), "Amani"],
  ["5-night-out-its-on", facts("Taarab Live at Blue Door", "2026-12-26T18:00:00Z", "nightlife", { phase: "on", place: { name: "Taarab Live at Blue Door", area: null, kind: "event" } }), "Amani"],
  ["6-outdoors", facts("Jacaranda Garden Picnic", "2026-12-27T09:00:00Z", "getaways"), null],
];

describe("the example pictures", () => {
  it.each(EXAMPLES)("%s is a full-size PNG under the limit", async (file, f, organiser) => {
    const res = await iDecideCard(f, organiser);
    const png = Buffer.from(await res.arrayBuffer());
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(png.byteLength).toBeLessThanOrEqual(MAX_CARD_BYTES);
    // More than the plain fallback would be: the wallpaper is really there.
    expect(png.byteLength).toBeGreaterThan(18_000);
    if (process.env.SHOOT === "1") { writeFileSync(join(process.cwd(), "../../design/i-decide-2026-12-22", `${file}.png`), png); }
  });
});
