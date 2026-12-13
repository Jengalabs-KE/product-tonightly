import { describe, expect, it } from "vitest";
import { createRanking } from "../src/client.js";
import type { Queryable } from "../src/db.js";

/** ps25: what the client sends the ranking SQL for the area and the event window. Made-up IDs only. */
function fakeDb() {
  const calls: { text: string; body: Record<string, unknown> }[] = [];
  const db: Queryable = {
    async query(text, values) {
      if (text.includes("ranking.settings")) return { rows: [{ s: { mix: { page: 10 } } }] } as never;
      if (text.includes("ranking.vocabulary")) return { rows: [{ v: { areas: [], tags: [], categories: [], subcategories: [] } }] } as never;
      if (text.includes("ranking.feed")) calls.push({ text, body: JSON.parse(String(values?.[2])) });
      if (text.includes("ranking.search")) calls.push({ text, body: JSON.parse(String(values?.[1])) });
      return { rows: [] } as never;
    },
  };
  return { db, calls };
}

const AREA = "00000000-0000-4000-8000-0000000000a1";

describe("feeds and the area (ps25)", () => {
  it("sends area_id when an area is asked for", async () => {
    const { db, calls } = fakeDb();
    await createRanking({ db }).feed(null, "nearby", { areaId: AREA });
    expect(calls[0]!.body.area_id).toBe(AREA);
  });
  it("sends no area at all when none is asked for (today's behaviour)", async () => {
    const { db, calls } = fakeDb();
    await createRanking({ db }).feed(null, "for_you", {});
    expect("area_id" in calls[0]!.body).toBe(false);
  });
});

describe("search and the event window (ps25)", () => {
  it("sends no `from` by default, so the SQL uses the start-time rule", async () => {
    const { db, calls } = fakeDb();
    await createRanking({ db, now: () => new Date("2027-02-05T16:00:00Z") }).search(null, { kinds: ["event"] });
    expect((calls[0]!.body.filters as Record<string, unknown>).from).toBeUndefined();
  });
  it("passes an explicit range on unchanged", async () => {
    const { db, calls } = fakeDb();
    await createRanking({ db }).search(null, { kinds: ["event"], filters: { from: "2027-02-05T10:00:00Z", to: "2027-02-06T10:00:00Z" } });
    const f = calls[0]!.body.filters as Record<string, unknown>;
    expect(f.from).toBe("2027-02-05T10:00:00.000Z");
    expect(f.to).toBe("2027-02-06T10:00:00.000Z");
  });
});
