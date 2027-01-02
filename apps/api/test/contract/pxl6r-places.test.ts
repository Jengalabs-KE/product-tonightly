/**
 * pxl6r: (1) a web address nobody opened is shown nowhere: not on the place page, not as a link-out, not in a plan, also
 * not in one that was saved before; (2) a place the reader's rule hid is in no list, and what already holds it still
 * opens and says its name. Made-up places only.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, nairobi, ownWebsite, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const IP = "203.0.113.61";
const SITE = "https://unchecked.example/home";
const tap = (path: string) => env.app.request(path, { headers: { "x-forwarded-for": IP } });
const source = (id: string, url: string) => env.admin.sql`update public.places set website = ${url} where id = ${id}`;

describe("a web address nobody checked", () => {
  it("is not on the place page; staff's mark shows it, and a new address takes the mark away", async () => {
    const [id] = await seedPlaces(env, 1);
    const shown = async () => (await caller(env).client.call("getPlace", { params: { placeId: id! } })).place.website;
    await source(id!, SITE);
    expect(await shown()).toBeNull();
    await ownWebsite(env, id!, SITE);
    expect(await shown()).toBe(SITE);
    await source(id!, "https://taken-over.example/");
    expect(await shown()).toBeNull();
    await source(id!, SITE); // the old address comes back: it has to be looked at again
    expect(await shown()).toBeNull();
    expect((await env.admin.sql`select website from public.places where id = ${id!}`)[0]).toEqual({ website: SITE }); // kept for the reader
  });

  it("is shown as before when the venue or staff typed it", async () => {
    for (const key of ["venue", "staff"]) {
      const [id] = await seedPlaces(env, 1);
      await source(id!, SITE);
      await env.admin.sql`
        insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence)
        select ${id!}, 'website', to_jsonb('https://own.example/'::text), id, licence_class, 1 from public.sources where key = ${key}`;
      await env.admin.sql`select private.recompute_place_fields(${id!}, '{}', false)`;
      expect((await caller(env).client.call("getPlace", { params: { placeId: id! } })).place.website).toBe("https://own.example/");
    }
  });

  it("is no link-out, from the place or from an event there", async () => {
    const [id] = await seedPlaces(env, 1);
    const gig = await seedEvent(env, id!);
    await source(id!, SITE);
    for (const path of [`/out/place/${id}/venue_site`, `/out/event/${gig}/venue_site`]) {
      const r = await tap(path);
      expect([path, r.status, r.headers.get("location")]).toEqual([path, 404, null]);
    }
    await ownWebsite(env, id!, SITE);
    for (const path of [`/out/place/${id}/venue_site`, `/out/event/${gig}/venue_site`]) expect((await tap(path)).headers.get("location")).toBe(SITE);
  });

  it("is not the credit link of a plan's card, and goes from a plan that was saved with one", async () => {
    const org = await signIn(env);
    const [a] = await seedPlaces(env, 1);
    await source(a!, SITE);
    const t = tomorrowEvening();
    const make = async () => (await org.client.call("createPlan", {
      body: { occasion: "birthday", request: { planDate: t.planDate, window: t.proposedWindow, headCount: 2, cards: [{ placeId: a! }] } },
    })).plan;
    const url = (p: { request?: { cards: { sources: { url: string }[] }[] } | null }) => p.request!.cards[0]!.sources[0]!.url;
    expect(url(await make())).toBe(`/places/${a}`);

    await ownWebsite(env, a!, SITE);
    const old = await make();
    expect(url(old)).toBe(SITE);
    // As a plan from before this piece: the link is in the saved row, and nobody vouches for it (any more).
    await env.admin.sql`delete from public.place_website_checks where place_id = ${a!}`;
    const again = (await org.client.call("getPlan", { params: { planId: old.id } })).plan;
    expect(url(again)).toBe(`/places/${a}`);
    expect(again.request!.cards[0]).toMatchObject({ placeId: a, name: old.request!.cards[0]!.name });
    expect(JSON.stringify(again)).not.toContain("unchecked.example");
  });

  it("is in no list and no search answer", async () => {
    const [id] = await seedPlaces(env, 1);
    await source(id!, SITE);
    const [row] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${id!}`;
    const city = await nairobi(env);
    const places = await caller(env).client.call("searchPlaces", { query: { cityId: city, q: row!.name } });
    expect(places.places.map((p) => p.id)).toContain(id);
    const byWord = await caller(env).client.call("searchPlaces", { query: { cityId: city, q: "unchecked.example" } });
    expect(byWord.places.map((p) => p.id)).not.toContain(id);
    const found = await caller(env).client.call("search", { query: { q: row!.name } });
    expect(JSON.stringify([places, byWord, found])).not.toContain("unchecked.example");
  });
});

describe("a place the rule hid", () => {
  const hide = (id: string) => env.admin.sql`select private.place_rule_hide(${id}, 'home_name', 'court', ${`test-${randomUUID()}`})`;

  it("is in no list, not even Everyday; its owner still finds it", async () => {
    const [id] = await seedPlaces(env, 1);
    const [row] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${id!}`;
    const city = await nairobi(env);
    const ids = async (q: object) => (await caller(env).client.call("searchPlaces", { query: { cityId: city, q: row!.name, ...q } })).places.map((p) => p.id);
    expect(await ids({})).toContain(id);
    await hide(id!);
    expect(await ids({})).not.toContain(id);
    expect(await ids({ category: "other" })).not.toContain(id);
    expect(await ids({ scope: "all" })).toContain(id);
    for (const categories of [undefined, "other"]) {
      const r = await caller(env).client.call("search", { query: { q: row!.name, ...(categories ? { categories } : {}) } as never });
      expect(JSON.stringify(r)).not.toContain(id);
    }
  });

  it("still opens, and a plan, a pitch and a save that hold it still say its name", async () => {
    const org = await signIn(env);
    const [id, other] = await seedPlaces(env, 2);
    const [row] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${id!}`;
    const t = tomorrowEvening();
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "birthday", request: { planDate: t.planDate, window: t.proposedWindow, headCount: 2, cards: [{ placeId: id! }, { placeId: other! }] } },
    });
    await org.client.call("createSave", { body: { placeId: id! } });
    await hide(id!);

    expect((await caller(env).client.call("getPlace", { params: { placeId: id! } })).place.name).toBe(row!.name);
    const read = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan;
    expect(read.request!.cards.map((c) => c.name)).toContain(row!.name);
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    expect(JSON.stringify(pitches.find((p) => p.placeId === id))).toContain(row!.name);
    expect((await org.client.call("listSaves", { query: {} })).saves.map((s) => s.placeId)).toContain(id);
  });
});
