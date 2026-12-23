// Search words and search-engine data keep to the 7-day rule (screen claims U4, U6).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openWords } from "@/app/(consumer)/search/model";
import { placeJsonLd } from "../lib/structured";
import { placeChecked } from "../components/cards";

const now = new Date("2026-12-22T15:00:00Z");
const FRESH = "2026-12-18T09:00:00Z";
const OLD = "2026-12-10T09:00:00Z";

describe("open words on a search card (U4)", () => {
  it("'Open now' only when somebody checked in the last 7 days", () => {
    expect(openWords({ open_now: true, status: "open", verified_at: FRESH }, now)).toBe("Open now");
    expect(openWords({ open_now: true, status: "open", verified_at: OLD }, now)).toBe("Usually open now");
    expect(openWords({ open_now: true, status: "open" }, now)).toBe("Usually open now");
    expect(openWords({ status: "open" }, now)).toBeNull();
  });
});

describe("what search engines are told (U4, U6)", () => {
  const place = (lastVerified: string | null, hours: unknown = { "0": ["12:00-22:00"] }) => ({
    id: "00000000-0000-4000-8000-000000000001", name: "Test Kitchen", category: "food", subcategory: "restaurant", location: { lat: -1.26, lng: 36.8 }, areaId: null,
    priceBand: 2, pricePerHeadMinor: null, currency: "KES", status: "open", isClaimed: false, distanceM: null, address: "Test Lane", cityId: null, phone: null, whatsapp: null,
    website: null, instagram: null, hours, bookingMethod: null, groupCapacity: null, ageLimit: null, description: null, opensOn: null, lastVerified, lastSeen: null, credits: [],
  }) as never;
  const json = (p: never) => JSON.stringify(placeJsonLd(p, null, "https://example.test/p", now));
  it("hours go out only when checked in 7 days", () => {
    expect(json(place(FRESH))).toContain("openingHoursSpecification");
    expect(json(place(OLD))).not.toContain("peningHoursSpecification");
    expect(json(place(null))).not.toContain("peningHoursSpecification");
  });
  it("a special closed day goes out with them", () => {
    expect(json(place(FRESH, { "0": ["12:00-22:00"], special: [{ date: "2026-12-25", ranges: [] }] }))).toContain("2026-12-25");
  });
});

it("a place check is stale after 7 days", () => {
  expect(placeChecked({ lastVerified: FRESH, lastSeen: null }, now).stale).toBe(false);
  expect(placeChecked({ lastVerified: OLD, lastSeen: null }, now).stale).toBe(true);
});

it("the home page no longer promises a source on each card (U3)", () => {
  expect(readFileSync(join(import.meta.dirname, "../../../app/(consumer)/page.tsx"), "utf8")).not.toContain("each with its source");
});
