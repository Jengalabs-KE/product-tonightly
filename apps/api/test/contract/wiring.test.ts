/**
 * B42 step 1 contract tests: search, feeds, saves, follows and the Takes mount, each against the
 * real local test database through the built app. For every route: a 200 for a valid call, a 4xx for
 * a bad one; saves and follows refuse a caller who is not signed in.
 */
import { FEED_NAMES } from "@tonightly/contracts";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FEEDS } from "../../../../packages/ranking/src/types";
import { caller, expectApiError, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
let placeId: string;
let placeName: string;
const HERE = { lat: -1.2201, lng: 36.8801 };

beforeAll(async () => {
  env = await testEnv();
  // One made-up place at a spot no other test uses, so "nearby" has a known answer.
  [placeId] = (await seedPlaces(env, 1)) as [string];
  placeName = `Wiring Grill ${randomUUID().slice(0, 6)}`;
  await env.admin.sql`update public.places set name = ${placeName},
    location = extensions.st_setsrid(extensions.st_makepoint(${HERE.lng}, ${HERE.lat}), 4326)::extensions.geography where id = ${placeId}`;
});
afterAll(async () => env.close());

async function status(p: Promise<Response>): Promise<number> {
  return (await p).status;
}

describe("search (GET /search)", () => {
  it("finds a live place by its name, signed out and signed in", async () => {
    const r = await caller(env).client.call("search", { query: { q: placeName, ...HERE } });
    expect(r.results.some((x) => x.kind === "place" && x.id === placeId)).toBe(true);
    expect(r.understood.text.length).toBeGreaterThan(0);
    const me = await signIn(env);
    const mine = await me.client.call("search", { query: { q: placeName } });
    expect(mine.results.map((x) => x.id)).toContain(placeId);
  });

  it("takes chips and filters as comma lists", async () => {
    const r = await caller(env).client.call("search", { query: { kinds: "place", categories: "food", ...HERE, radiusKm: 1, limit: 10 } });
    expect(r.results.every((x) => x.kind === "place")).toBe(true);
    expect(r.results.map((x) => x.id)).toContain(placeId);
    const events = await caller(env).client.call("search", { query: { kinds: "event", q: placeName } });
    expect(events.results.every((x) => x.kind === "event")).toBe(true);
  });

  it("refuses a bad query with 400", async () => {
    const c = caller(env).client;
    await expectApiError(c.call("search", { query: { lat: 1 } }), 400); // lat without lng
    await expectApiError(c.call("search", { query: { kinds: "venue" } }), 400);
    await expectApiError(c.call("search", { query: { limit: 500 } }), 400);
    await expectApiError(c.call("search", { query: { q: "x".repeat(200) } }), 400);
    await expectApiError(c.call("search", { query: { from: "2026-12-05T10:00:00Z", to: "2026-12-04T10:00:00Z" } }), 400);
    expect(await status(caller(env).raw("GET", "/search?nonsense=1"))).toBe(400);
  });

  it("a Plan search needs a signed-in member of that Plan", async () => {
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const r = await a.client.call("search", { query: { q: placeName, planId: plan.id } });
    expect(r.results.map((x) => x.id)).toContain(placeId);
    await expectApiError(caller(env).client.call("search", { query: { planId: plan.id } }), 401);
    const stranger = await signIn(env);
    await expectApiError(stranger.client.call("search", { query: { planId: plan.id } }), 404);
    await expectApiError(stranger.client.call("search", { query: { planId: randomUUID() } }), 404);
  });
});

describe("feeds (GET /feeds/:feed)", () => {
  it("the contract's feed list is B25's", () => {
    expect([...FEED_NAMES]).toEqual([...FEEDS]);
  });

  it("every feed answers 200, signed out and signed in", async () => {
    const me = await signIn(env);
    for (const feed of FEED_NAMES) {
      const anon = await caller(env).client.call("getFeed", { params: { feed }, query: { ...HERE } });
      expect(anon.feed).toBe(feed);
      expect(anon.page).toBe(0);
      const mine = await me.client.call("getFeed", { params: { feed }, query: { ...HERE, page: 0 } });
      expect(mine.feed).toBe(feed);
    }
  });

  it("Nearby holds the place next to you; Events tonight holds a live event tonight", async () => {
    const near = await caller(env).client.call("getFeed", { params: { feed: "nearby" }, query: { ...HERE, radiusKm: 1, pageSize: 50 } });
    expect(near.items.map((i) => i.id)).toContain(placeId);
    const eventId = await seedEvent(env, placeId);
    // An event leaves feeds the moment it starts (ps25), so it starts shortly, not already. Two minutes, not an hour:
    // "tonight" ends at 05:00 Nairobi, so only a run from 04:58 to 05:00 falls outside it.
    await env.admin.sql`update public.events set starts_at = now() + interval '2 minutes', ends_at = now() + interval '4 hours' where id = ${eventId}`;
    const tonight = await caller(env).client.call("getFeed", { params: { feed: "events_tonight" }, query: { ...HERE, pageSize: 50 } });
    expect(tonight.items.map((i) => i.id)).toContain(eventId);
    await env.admin.sql`update public.events set starts_at = now() - interval '10 minutes' where id = ${eventId}`;
    const later = await caller(env).client.call("getFeed", { params: { feed: "events_tonight" }, query: { ...HERE, pageSize: 50 } });
    expect(later.items.map((i) => i.id)).not.toContain(eventId);
  });

  it("refuses an unknown feed or a bad query with 400; a Plan feed needs a member", async () => {
    expect(await status(caller(env).raw("GET", "/feeds/everything"))).toBe(400);
    await expectApiError(caller(env).client.call("getFeed", { params: { feed: "nearby" }, query: { page: -1 } }), 400);
    await expectApiError(caller(env).client.call("getFeed", { params: { feed: "nearby" }, query: { lng: 36.8 } }), 400);
    await expectApiError(caller(env).client.call("getFeed", { params: { feed: "collections" }, query: { collectionId: "nope" } }), 400);
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening() } });
    const ok = await a.client.call("getFeed", { params: { feed: "events_tonight" }, query: { planId: plan.id } });
    expect(ok.feed).toBe("events_tonight");
    await expectApiError(caller(env).client.call("getFeed", { params: { feed: "for_you" }, query: { planId: plan.id } }), 401);
    await expectApiError((await signIn(env)).client.call("getFeed", { params: { feed: "for_you" }, query: { planId: plan.id } }), 404);
  });
});

describe("saves (/me/saves)", () => {
  it("save, list and delete: 200 for a valid call", async () => {
    const me = await signIn(env);
    const { save } = await me.client.call("createSave", { body: { placeId } });
    expect(save.placeId).toBe(placeId);
    expect((await me.client.call("listSaves")).saves.map((s) => s.id)).toEqual([save.id]);
    expect(await me.client.call("deleteSave", { params: { saveId: save.id } })).toEqual({ ok: true });
    expect((await me.client.call("listSaves")).saves).toEqual([]);
  });

  it("refuses bad calls with 4xx", async () => {
    const me = await signIn(env);
    await expectApiError(me.client.call("createSave", { body: {} as never }), 400);
    await expectApiError(me.client.call("createSave", { body: { placeId: "not-a-uuid" } }), 400);
    await expectApiError(me.client.call("createSave", { body: { placeId: randomUUID() } }), 404);
    await expectApiError(me.client.call("deleteSave", { params: { saveId: randomUUID() } }), 404);
    await expectApiError(me.client.call("deleteSave", { params: { saveId: "x" } }), 400);
  });

  it("refuses a caller with no signed-in user (401) and a web guest (403)", async () => {
    const anon = caller(env);
    expect(await status(anon.raw("GET", "/me/saves"))).toBe(401);
    expect(await status(anon.raw("PUT", "/me/saves", { placeId }))).toBe(401);
    expect(await status(anon.raw("DELETE", `/me/saves/${randomUUID()}`))).toBe(401);
    await expectApiError(anon.client.call("listSaves"), 401, "unauthorised");
    expect(await status(caller(env, { token: "not-a-token" }).raw("GET", "/me/saves"))).toBe(401);
    const guest = await signIn(env, { guest: "Guest" });
    await expectApiError(guest.client.call("createSave", { body: { placeId } }), 403, "guest_not_allowed");
  });
});

describe("follows", () => {
  it("follow, list both ways and unfollow: 200 for a valid call", async () => {
    const a = await signIn(env);
    const b = await signIn(env);
    expect(await b.client.call("follow", { params: { userId: a.userId } })).toEqual({ following: true });
    expect((await b.client.call("listFollowing")).users.map((u) => u.id)).toEqual([a.userId]);
    expect((await a.client.call("listFollowers")).users.map((u) => u.id)).toEqual([b.userId]);
    expect(await b.client.call("unfollow", { params: { userId: a.userId } })).toEqual({ following: false });
  });

  it("refuses bad calls with 4xx", async () => {
    const a = await signIn(env);
    await expectApiError(a.client.call("follow", { params: { userId: a.userId } }), 400);
    await expectApiError(a.client.call("follow", { params: { userId: randomUUID() } }), 404);
    await expectApiError(a.client.call("follow", { params: { userId: "nobody" } }), 400);
    await expectApiError(a.client.call("unfollow", { params: { userId: "nobody" } }), 400);
  });

  it("refuses a caller with no signed-in user (401)", async () => {
    const anon = caller(env);
    const someone = randomUUID();
    expect(await status(anon.raw("POST", `/users/${someone}/follow`))).toBe(401);
    expect(await status(anon.raw("DELETE", `/users/${someone}/follow`))).toBe(401);
    expect(await status(anon.raw("GET", "/me/following"))).toBe(401);
    expect(await status(anon.raw("GET", "/me/followers"))).toBe(401);
    await expectApiError(anon.client.call("listFollowing"), 401, "unauthorised");
  });
});

describe("Takes mounted on the API (B30's routes)", () => {
  it("post a Take, read it, list it, rate the place: 200s", async () => {
    const me = await signIn(env);
    const r = await me.raw("POST", "/takes", { placeId, overall: 4, criteria: { food: 4.5 } });
    expect(r.status).toBe(201);
    const { take } = (await r.json()) as { take: { id: string } };
    const one = await caller(env).raw("GET", `/takes/${take.id}`);
    expect(one.status).toBe(200);
    expect(((await one.json()) as { take: { id: string } }).take.id).toBe(take.id);
    const list = await caller(env).raw("GET", `/places/${placeId}/takes`);
    expect(list.status).toBe(200);
    expect(((await list.json()) as { takes: { id: string }[] }).takes.map((t) => t.id)).toContain(take.id);
    expect((await caller(env).raw("GET", `/places/${placeId}/ratings`)).status).toBe(200);
    expect((await caller(env).raw("GET", `/criteria?placeId=${placeId}`)).status).toBe(200);
    expect((await caller(env).raw("GET", "/tags")).status).toBe(200);
    expect((await me.raw("GET", "/me/takes")).status).toBe(200);
  });

  it("refuses bad calls with 4xx, and a write with no signed-in user with 401", async () => {
    const me = await signIn(env);
    expect((await me.raw("POST", "/takes", { overall: 4 })).status).toBe(400);
    expect((await me.raw("POST", "/takes", { placeId, overall: 9 })).status).toBe(400);
    expect((await caller(env).raw("GET", `/takes/${randomUUID()}`)).status).toBe(404);
    expect((await caller(env).raw("GET", "/takes/x")).status).toBe(400);
    expect((await caller(env).raw("GET", "/criteria")).status).toBe(400);
    expect((await caller(env).raw("POST", "/takes", { placeId, overall: 4 })).status).toBe(401);
    expect((await caller(env).raw("GET", "/me/takes")).status).toBe(401);
  });
});
