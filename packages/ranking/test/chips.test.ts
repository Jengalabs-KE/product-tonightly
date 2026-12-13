import { describe, expect, it } from "vitest";
import { createRanking } from "../src/client.js";
import type { Queryable } from "../src/db.js";

/** pt26: the Explore chips reach the search SQL as filters; no chip sends nothing new. */
function capture() {
  const bodies: Record<string, unknown>[] = [];
  const db: Queryable = {
    async query(text, values) {
      if (text.includes("ranking.search")) bodies.push(JSON.parse(String(values?.[1])));
      return { rows: [] } as never;
    },
  };
  return { bodies, r: createRanking({ db, now: () => new Date("2027-02-05T16:00:00Z") }) };
}

describe("search filters from the Explore chips", () => {
  it("sends open now, distance, price, rating and vibes together", async () => {
    const { bodies, r } = capture();
    await r.search(null, {
      city: "nairobi",
      filters: { openNow: true, radiusKm: 2, maxPriceMinor: 250_000, minRating: 4, vibes: ["chill", "good-for-dates"], categories: ["food"] },
    });
    expect(bodies[0]!.filters).toMatchObject({
      open_now: true, radius_km: 2, max_price_minor: 250_000, min_rating: 4, vibes: ["chill", "good-for-dates"], categories: ["food"],
    });
  });

  it("sends no vibes key when no vibe chip is on (the old request, unchanged)", async () => {
    const { bodies, r } = capture();
    await r.search(null, { city: "nairobi", filters: { vibes: [] } });
    await r.search(null, { city: "nairobi" });
    for (const b of bodies) expect(b.filters).not.toHaveProperty("vibes");
  });

  it("sends going_out as its own filter and leaves the typed category alone", async () => {
    const { bodies, r } = capture();
    await r.search(null, { city: "nairobi", q: "nightlife", filters: { goingOut: true, openNow: true } });
    const f = bodies[0]!.filters as Record<string, unknown>;
    expect(f.going_out).toBe(true);
    expect(f.categories).toEqual(["nightlife"]); // the word's own category narrows; no caller list replaces it
  });

  it("sends nothing new when goingOut is off or missing (the old request, unchanged)", async () => {
    const { bodies, r } = capture();
    await r.search(null, { city: "nairobi", filters: { goingOut: false } });
    await r.search(null, { city: "nairobi" });
    for (const b of bodies) expect(b.filters ?? {}).not.toHaveProperty("going_out");
  });

  it("goingOut alone is not a filter: empty words with no other filter do not fall back", async () => {
    const { bodies, r } = capture();
    await r.search(null, { city: "nairobi", q: "zzz nomatch", filters: { goingOut: true } });
    // One call only: the fallback run (words dropped, filters kept) is for real filters.
    expect(bodies).toHaveLength(1);
  });
});
