import { describe, expect, it } from "vitest";
import { createRanking, tonightEnd, travelFor } from "../src/client.js";
import type { Queryable } from "../src/db.js";

describe("tonightEnd", () => {
  it("is 05:00 the next morning in Nairobi, or this morning after midnight", () => {
    expect(tonightEnd(new Date("2027-02-05T16:00:00Z")).toISOString()).toBe("2027-02-06T02:00:00.000Z");
    expect(tonightEnd(new Date("2027-02-05T22:30:00Z")).toISOString()).toBe("2027-02-06T02:00:00.000Z");
  });
});

describe("travelFor", () => {
  it("is slower in the Friday evening rush than at night", () => {
    expect(travelFor(new Date("2027-02-05T15:00:00Z")).speed_kmh).toBeLessThan(travelFor(new Date("2027-02-05T21:00:00Z")).speed_kmh);
  });
});

describe("createRanking", () => {
  const calls: { text: string; values?: unknown[] }[] = [];
  const db: Queryable = {
    async query(text, values) {
      calls.push({ text, values });
      if (text.includes("ranking.vocabulary")) return { rows: [{ v: { areas: [{ id: "a1", slug: "westlands", name: "Westlands", aliases: [] }], tags: [], categories: [], subcategories: [] } }] } as never;
      if (text.includes("ranking.settings")) return { rows: [{ s: { mix: { page: 10 } } }] } as never;
      if (text.includes("ranking.search")) {
        const body = JSON.parse(String(values?.[1]));
        if (body.filters?.area_ids) return { rows: [] } as never;
        return { rows: [{ kind: "place", id: "p1", score: 0.5, relevance: 0.5, parts: {}, flags: [], display: {} }] } as never;
      }
      return { rows: [] } as never;
    },
  };
  it("sends the parsed area, and widens when the area leaves almost nothing", async () => {
    const r = createRanking({ db, now: () => new Date("2027-02-05T16:00:00Z") });
    const res = await r.search("u1", { q: "pizza westlands" });
    const searches = calls.filter((c) => c.text.includes("ranking.search"));
    expect(JSON.parse(String(searches[0]!.values![1])).filters.area_ids).toEqual(["a1"]);
    expect(res.results[0]!.flags).toContain("outside_area");
    expect(searches[0]!.values![0]).toBe("u1");
  });
  it("refuses an unknown feed", async () => {
    const r = createRanking({ db });
    await expect(r.feed(null, "nope" as never)).rejects.toThrow(/unknown feed/);
  });
});
