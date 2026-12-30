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

describe("the pages of a search (pxsearch1-fix1)", () => {
  /** A database that answers with these rows, whatever is asked, and keeps the questions. */
  const answering = (rows: { id: string; score: number; kind?: string }[]) => {
    const asked: { text: string; body: { kinds: string[]; offset: number } }[] = [];
    const db: Queryable = {
      async query(text, values) {
        if (!text.includes("ranking.search")) return { rows: [] } as never;
        asked.push({ text, body: JSON.parse(String(values?.[1])) });
        return { rows: rows.map((r) => ({ kind: "place", relevance: null, parts: {}, flags: [], display: {}, ...r })) } as never;
      },
    };
    return { asked, search: createRanking({ db }).search };
  };

  it("asks for places alone when a filter only places have is on, and for both otherwise", async () => {
    const kindsFor = async (filters: object, kinds?: ("place" | "event")[]) => {
      const { asked, search } = answering([]);
      await search(null, { kinds, filters });
      return asked[0]!.body.kinds;
    };
    for (const f of [{ bookable: true }, { minRating: 4 }, { maxPriceBand: 2 as const }, { tagsAll: ["rooftop"] }, { vibes: ["chill"] }, { diets: ["halal"] }, { allergenFree: ["peanut"] }]) {
      expect(await kindsFor(f), JSON.stringify(f)).toEqual(["place"]);
      expect(await kindsFor(f, ["event", "place"]), JSON.stringify(f)).toEqual(["place"]);
      expect(await kindsFor(f, ["event"]), JSON.stringify(f)).toEqual(["event"]);
    }
    for (const f of [{}, { bookable: false }, { minRating: 0 }, { tagsAll: [] }, { vibes: [] }, { diets: [] }, { allergenFree: [] }, { openNow: true }, { radiusKm: 3 }, { maxPriceMinor: 1000 }, { categories: ["food"] }]) {
      expect(await kindsFor(f), JSON.stringify(f)).toEqual(["place", "event"]);
    }
  });

  it("keeps the database's order for one kind, and asks for the whole score", async () => {
    const { asked, search } = answering([{ id: "c", score: 0.5 }, { id: "a", score: 0.5 }, { id: "b", score: 0.5 }]);
    expect((await search(null, { kinds: ["place"] })).results.map((r) => r.id)).toEqual(["c", "a", "b"]);
    expect(asked[0]!.text).toContain("score::float8 as score");
  });
});
