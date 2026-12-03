/**
 * `DbCatalog.findThings` on the test database: the seam where `ranking.explore()` goes (pex30, pex35).
 *
 * It needs the database, so it runs on the server. From apps/api:
 * `npx vitest run --config src/modules/ask/vitest.config.ts src/modules/ask/test/find-things.test.ts`
 * Every place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ExploreReplySchema, ExploreRequestSchema } from "../../../../../../services/agents/src/finder/explore";
import { askEnv, seedTagged, type AskEnv } from "./helpers";

let env: AskEnv;
let ids: string[];

// Tomorrow, so the test reads the same at any hour: the made-up places open 10:00 to 02:00 every day.
const request = (over: Record<string, unknown> = {}) =>
  ExploreRequestSchema.parse({ window: "tomorrow", where: { areas: ["westlands"] }, kinds: ["place"], categories: ["pex44_rooftop"], source: "tilly", limit: 8, ...over });

beforeAll(async () => {
  env = await askEnv({ liveWeb: false, noModelKey: true });
  ids = await seedTagged(env, { area: "Westlands", tag: "pex44-rooftop", category: "drinks", n: 3 });
});
afterAll(async () => {
  await env?.close();
});

describe("find_things on our own places and events", () => {
  it("is wired into the Ask runtime as the catalog, not the fixture list", () => {
    expect(env.rt.tilly.tools.things).toBe(env.rt.catalog);
  });

  it("answers the one Explore request with place cards that carry their sources", async () => {
    const reply = await env.rt.catalog.findThings(request());
    expect(ExploreReplySchema.safeParse(reply).success).toBe(true);
    expect(reply.window.timeZone).toBe("Africa/Nairobi");
    expect(reply.window.label).toMatch(/^Tomorrow, /);
    expect(reply.personalised).toBe(false);
    expect(reply.cards.map((c) => c.id).sort()).toEqual([...ids].sort());
    for (const c of reply.cards) {
      expect(c.kind).toBe("place");
      expect(c.sources.length).toBeGreaterThan(0);
      expect(c.reasons).toEqual([]);
      expect(c).not.toHaveProperty("score");
    }
  });

  it("gives Tilly at most 8 cards", async () => {
    await seedTagged(env, { area: "Westlands", tag: "pex44-many", category: "food", n: 10 });
    const reply = await env.rt.catalog.findThings(request({ categories: ["pex44_many"] }));
    expect(reply.cards).toHaveLength(8);
  });

  it("keeps to the area asked for", async () => {
    const reply = await env.rt.catalog.findThings(request({ where: { areas: ["karen"] } }));
    expect(reply.cards).toEqual([]);
    expect(reply.empty?.closest.map((c) => c.id).sort()).toEqual([...ids].sort());
    expect(reply.empty?.sentence).toMatch(/^I couldn't find/);
  });

  it("drops a place that costs more than the price asked for", async () => {
    const dear = await seedTagged(env, { area: "Westlands", tag: "pex44-dear", category: "food", n: 2, priceKes: 6000 });
    const all = await env.rt.catalog.findThings(request({ categories: ["pex44_dear"] }));
    expect(all.cards.map((c) => c.id).sort()).toEqual([...dear].sort());
    const capped = await env.rt.catalog.findThings(request({ categories: ["pex44_dear"], filters: { pricePerHeadMax: 2000 } }));
    expect(capped.cards).toEqual([]);
  });

  it("has no things to do yet: asking for them alone finds nothing, and says so", async () => {
    const reply = await env.rt.catalog.findThings(request({ kinds: ["activity"] }));
    expect(reply.cards).toEqual([]);
    expect(reply.empty).toBeDefined();
  });

  it("refuses a request that carries free text", async () => {
    await expect(env.rt.catalog.findThings({ ...request(), q: "rooftop bar" } as never)).rejects.toThrow();
  });
});
