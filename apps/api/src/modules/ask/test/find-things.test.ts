/**
 * `DbCatalog.findThings` on the test database: the seam where `ranking.explore()` goes (pex30, pex35).
 *
 * It needs the database, so it runs on the server. From apps/api:
 * `npx vitest run --config src/modules/ask/vitest.config.ts src/modules/ask/test/find-things.test.ts`
 * Every place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ExploreReplySchema, ExploreRequestSchema } from "../../../../../../services/agents/src/finder/explore";
import { addTag, askEnv, member, seedDay, seedEvent, seedTagged, type AskEnv } from "./helpers";
import { tomorrowEvening } from "../../../../test/helpers";

let env: AskEnv;
let ids: string[];

// Tomorrow, so the test reads the same at any hour: the made-up places open 10:00 to 02:00 every day.
const request = (over: Record<string, unknown> = {}) =>
  ExploreRequestSchema.parse({ window: "tomorrow", where: { areas: ["westlands"] }, kinds: ["place"], categories: ["pex44_terrace"], source: "tilly", limit: 8, ...over });

/** A made-up plan for this occasion. */
async function planFor(occasion: "dinner" | "night_out"): Promise<string> {
  const m = await member(env);
  const { plan } = await m.client.call("createPlan", { body: { occasion, ...tomorrowEvening() } });
  return plan.id;
}

beforeAll(async () => {
  env = await askEnv({ liveWeb: false, noModelKey: true });
  ids = await seedTagged(env, { area: "Westlands", tag: "pex44-terrace", category: "food", n: 3 });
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

  it("reads the category and the words: food gives food, not drinks", async () => {
    const food = await seedTagged(env, { area: "Westlands", tag: "pex44-mixed", category: "food", n: 2 });
    await seedTagged(env, { area: "Westlands", tag: "pex44-mixed", category: "drinks", n: 2 });
    const reply = await env.rt.catalog.findThings(request({ categories: ["food", "pex44_mixed"] }));
    expect(reply.cards.map((c) => c.id).sort()).toEqual([...food].sort());
  });

  it("keeps to the event window: an event ten days out is not in 'tonight' or 'tomorrow'", async () => {
    const [venue] = await seedTagged(env, { area: "Westlands", tag: "pex44-evt", category: "events", n: 1 });
    const soon = await seedEvent(env, { tag: "pex44-evt", placeId: venue!, daysOut: 1 });
    const far = await seedEvent(env, { tag: "pex44-evt", placeId: venue!, daysOut: 10 });
    for (const window of ["tonight", "tomorrow"] as const) {
      const reply = await env.rt.catalog.findThings(request({ window, kinds: ["event"], categories: ["pex44_evt"] }));
      const got = reply.cards.map((c) => c.id);
      expect(got).not.toContain(far);
      if (window === "tomorrow") expect(got).toContain(soon);
    }
  });

  it("bars come only when asked for: by the words, or by what the plan is for", async () => {
    const food = await seedTagged(env, { area: "Westlands", tag: "pxa-first", category: "food", n: 2 });
    const bars = await seedTagged(env, { area: "Westlands", tag: "pxa-first", category: "drinks", n: 3 });
    const ask = async (over: Record<string, unknown>) => (await env.rt.catalog.findThings(request(over))).cards.map((c) => c.id).sort();
    expect(await ask({ categories: ["pxa_first"] })).toEqual([...food].sort());
    expect(await ask({ categories: ["drinks", "pxa_first"] })).toEqual([...bars].sort());
    expect(await ask({ categories: ["pxa_first"], for: { plan: await planFor("night_out") } })).toEqual([...food, ...bars].sort());
    expect(await ask({ categories: ["pxa_first"], for: { plan: await planFor("dinner") } })).toEqual([...food].sort());
  });

  it("a no-alcohol Ask over 12 bars and 3 restaurants gives the 3 restaurants, and counts the bars", async () => {
    const food = await seedTagged(env, { area: "Westlands", tag: "pex44-dry", category: "food", n: 3 });
    await seedTagged(env, { area: "Westlands", tag: "pex44-dry", category: "drinks", n: 12 });
    const limits = { diet: [], allergies: [], noAlcohol: true };
    const reply = await env.rt.catalog.findThings(request({ categories: ["drinks", "food", "pex44_dry"] }), { limits });
    expect(reply.cards.map((c) => c.id).sort()).toEqual([...food].sort());
    expect(reply.leftOut.hard_limit).toBe(12);
    expect(reply.empty).toBeUndefined();
  });

  it("an under-18 person at drinks venues does not use up the cards", async () => {
    const food = await seedTagged(env, { area: "Westlands", tag: "pex44-teen", category: "food", n: 2 });
    await seedTagged(env, { area: "Westlands", tag: "pex44-teen", category: "drinks", n: 10 });
    const limits = { diet: [], allergies: [], noAlcohol: false, ageYears: 16 };
    const reply = await env.rt.catalog.findThings(request({ categories: ["pex44_teen"] }), { limits });
    expect(reply.cards.map((c) => c.id).sort()).toEqual([...food].sort());
  });

  it("sold-out and postponed events do not use up the cards", async () => {
    const [venue] = await seedTagged(env, { area: "Westlands", tag: "pex44-evt2", category: "events", n: 1 });
    for (let i = 0; i < 6; i++) await seedEvent(env, { tag: "pex44-evt2", placeId: venue!, daysOut: 1, status: i % 2 ? "sold_out" : "postponed" });
    const good = [await seedEvent(env, { tag: "pex44-evt2", placeId: venue!, daysOut: 1 }), await seedEvent(env, { tag: "pex44-evt2", placeId: venue!, daysOut: 1 })];
    const limits = { diet: [], allergies: [], noAlcohol: false };
    const reply = await env.rt.catalog.findThings(request({ window: "tomorrow", kinds: ["event"], categories: ["pex44_evt2"] }), { limits });
    expect(reply.cards.map((c) => c.id).sort()).toEqual([...good].sort());
  });

  it("with kids: 3 family places among 45 others come back, and the same for outdoors", async () => {
    // 45 other places in the same area and the same words, none for kids and none outdoors.
    await seedTagged(env, { area: "Westlands", tag: "pex44-crowd", category: "food", n: 45 });
    const kids = await seedTagged(env, { area: "Westlands", tag: "pex44-kidsy", category: "family", n: 3 });
    const kidsReply = await env.rt.catalog.findThings(request({ categories: [], filters: { kids: true } }));
    expect(kidsReply.cards.map((c) => c.id).sort()).toEqual([...kids].sort());

    await seedTagged(env, { area: "Westlands", tag: "pex44-crowd2", category: "food", n: 45 });
    const out = await seedTagged(env, { area: "Westlands", tag: "garden", category: "food", n: 3 });
    const outReply = await env.rt.catalog.findThings(request({ categories: ["food"], filters: { setting: "outdoor" } }));
    expect(outReply.cards.map((c) => c.id).sort()).toEqual([...out].sort());
  });

  it("a word with kids still finds every place the word finds that is kid-friendly, among 45 others", async () => {
    const match = await seedTagged(env, { area: "Westlands", tag: "pex44-choma", category: "food", n: 3 });
    await addTag(env, match, "kids");
    const crowd = await seedTagged(env, { area: "Westlands", tag: "pex44-kidcrowd", category: "food", n: 45 });
    await addTag(env, crowd, "kids");
    const alone = await env.rt.catalog.findThings(request({ categories: ["pex44_choma"], limit: 8 }));
    expect(alone.cards.map((c) => c.id).sort()).toEqual([...match].sort());
    const reply = await env.rt.catalog.findThings(request({ categories: ["pex44_choma"], filters: { kids: true } }));
    expect(reply.cards.map((c) => c.id).sort()).toEqual([...match].sort());
  });

  it("a word with outdoors still finds every place the word finds that is outdoor, among 45 others", async () => {
    const match = await seedTagged(env, { area: "Westlands", tag: "pex44-nyama", category: "food", n: 3 });
    await addTag(env, match, "garden");
    const crowd = await seedTagged(env, { area: "Westlands", tag: "pex44-gardencrowd", category: "food", n: 45 });
    await addTag(env, crowd, "garden");
    const reply = await env.rt.catalog.findThings(request({ categories: ["pex44_nyama"], filters: { setting: "outdoor" } }));
    expect(reply.cards.map((c) => c.id).sort()).toEqual([...match].sort());
  });

  it("a word with kids and outdoors together finds the places that are both", async () => {
    const match = await seedTagged(env, { area: "Westlands", tag: "pex44-both", category: "food", n: 3 });
    await addTag(env, match, "kids");
    await addTag(env, match, "garden");
    const crowd = await seedTagged(env, { area: "Westlands", tag: "pex44-bothcrowd", category: "food", n: 45 });
    await addTag(env, crowd, "kids");
    const reply = await env.rt.catalog.findThings(request({ categories: ["pex44_both"], filters: { kids: true, setting: "outdoor" } }));
    expect(reply.cards.map((c) => c.id).sort()).toEqual([...match].sort());
  });

  it("the Explore day for a 00:47 Nairobi clock is still the day before", () => {
    // 21:47 UTC on 4 Dec is 00:47 on 5 Dec in Nairobi; Explore's day starts at 05:00, so "today" is 4 Dec.
    const night = new Date("2026-12-04T21:47:00Z");
    expect(seedDay(night, 0)).toEqual([2026, 12, 4]);
    expect(seedDay(night, 1)).toEqual([2026, 12, 5]);
    expect(seedDay(new Date("2026-12-05T02:00:00Z"), 1)).toEqual([2026, 12, 6]);
  });

  it("refuses a request that carries free text", async () => {
    await expect(env.rt.catalog.findThings({ ...request(), q: "rooftop bar" } as never)).rejects.toThrow();
  });

  // ps39: ordering through the engine must not bring back what an area advisory (ps30) hides.
  it("hides an area on an advisory date, and a place in it does not come back (ps39)", async () => {
    const [y, m, d] = seedDay(new Date(), 1);
    const day = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const hidden = await seedTagged(env, { area: "Westlands", tag: "pex44-adv", category: "drinks", n: 2 });
    const [advisory] = await env.admin.sql<{ id: string }[]>`
      insert into public.area_advisories (area_id, first_day, last_day, level, message)
      select p.area_id, ${day}::date, ${day}::date, 'hide', 'Made-up test advisory for this area.' from public.places p where p.id = ${hidden[0]!}
      returning id`;
    try {
      const reply = await env.rt.catalog.findThings(request({ categories: ["pex44_adv"] }));
      expect(reply.cards).toEqual([]);
    } finally {
      await env.admin.sql`delete from public.area_advisories where id = ${advisory!.id}`;
    }
  });

  it("drops an event that has already started (ps39 fix1)", async () => {
    const [venue] = await seedTagged(env, { area: "Westlands", tag: "pex44-live", category: "events", n: 1 });
    const [ev] = await env.admin.sql<{ id: string }[]>`
      insert into public.events (title, category, subcategories, starts_at, ends_at, city_id, place_id, listing_status, label, status, confidence, last_checked)
      select 'Made-up started night', 'events', ${["pex44_live"]}, now() - interval '1 hour', now() + interval '2 hours', p.city_id, p.id, 'live', 'verified', 'scheduled', 0.9, now()
        from public.places p where p.id = ${venue!}
      returning id`;
    const reply = await env.rt.catalog.findThings(request({ window: "tonight", kinds: ["event"], categories: ["pex44_live"] }));
    expect(reply.cards.map((c) => c.id)).not.toContain(ev!.id);
  });
});
