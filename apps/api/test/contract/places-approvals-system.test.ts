/** Contract tests: places and events, approvals and the tool gate, health and version, errors. */
import { CONTRACT_VERSION } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { useApproval } from "../../src/modules/approvals/gate";
import { caller, expectApiError, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

describe("places and events", () => {
  it("search by name, category and distance; signed out works too", async () => {
    const [p1, p2] = await seedPlaces(env, 2);
    // A spot no other seeded place uses (seeded places start from the same point).
    await env.admin.sql`update public.places set location = extensions.st_setsrid(extensions.st_makepoint(36.9012, -1.2101), 4326)::extensions.geography where id = ${p1!}`;
    const [row] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${p1!}`;
    const visitor = caller(env);
    const byName = await visitor.client.call("searchPlaces", { query: { q: row!.name.slice(-6) } });
    expect(byName.places[0]!.id).toBe(p1);
    const near = await visitor.client.call("searchPlaces", { query: { near: { lat: -1.2101, lng: 36.9012 } as never, radiusM: 500, category: "food" } });
    expect(near.places.some((p) => p.id === p1)).toBe(true);
    expect(near.places.every((p) => p.distanceM !== null && p.distanceM <= 500)).toBe(true);
    expect(near.places.some((p) => p.id === p2)).toBe(false);
    await expectApiError(visitor.client.call("searchPlaces", { query: { near: "nowhere" as never } }), 400);
  });

  it("a live place has its credits; a hidden one is not found", async () => {
    const [p1] = await seedPlaces(env, 1);
    await env.admin.sql`insert into public.place_sources (place_id, source, source_id, licence, attribution)
                         values (${p1!}, 'overture', ${"test-" + p1}, 'CDLA-Permissive-2.0', 'Overture Maps Foundation')`;
    const a = await signIn(env);
    const { place } = await a.client.call("getPlace", { params: { placeId: p1! } });
    expect(place).toMatchObject({ id: p1, category: "food", currency: "KES", isClaimed: false, bookingMethod: "whatsapp" });
    expect(place.credits).toEqual([{ source: "overture", licence: "CDLA-Permissive-2.0", attribution: "Overture Maps Foundation" }]);
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${p1!}`;
    await expectApiError(caller(env).client.call("getPlace", { params: { placeId: p1! } }), 404);
  });

  it("a google_maps_web source row gives no credit, signed in or out", async () => {
    const [p1, p2] = await seedPlaces(env, 2);
    const gmaps = (id: string) => env.admin.sql`insert into public.place_sources (place_id, source, source_id, licence, attribution)
                         values (${id}, 'google_maps_web', ${"test-" + id}, 'Google Maps public page (terms not cleared)', 'Google Maps')`;
    // The source starts paused and refuses new rows; the database is shared, so pause it again after.
    await env.admin.sql`update public.sources set paused = false where key = 'google_maps_web'`;
    try {
      await gmaps(p1!);
      await env.admin.sql`insert into public.place_sources (place_id, source, source_id, licence, attribution)
                           values (${p1!}, 'overture', ${"test-" + p1}, 'CDLA-Permissive-2.0', 'Overture Maps Foundation')`;
      await gmaps(p2!);
      const overtureOnly = [{ source: "overture", licence: "CDLA-Permissive-2.0", attribution: "Overture Maps Foundation" }];
      const signedIn = await signIn(env);
      expect((await signedIn.client.call("getPlace", { params: { placeId: p1! } })).place.credits).toEqual(overtureOnly);
      expect((await caller(env).client.call("getPlace", { params: { placeId: p1! } })).place.credits).toEqual(overtureOnly);
      expect((await caller(env).client.call("getPlace", { params: { placeId: p2! } })).place.credits).toEqual([]);
      expect((await signedIn.client.call("getPlace", { params: { placeId: p2! } })).place.credits).toEqual([]);
    } finally {
      await env.admin.sql`update public.sources set paused = true where key = 'google_maps_web'`;
    }
  });

  it("events in a range, and one event", async () => {
    const [p1] = await seedPlaces(env, 1);
    const e1 = await seedEvent(env, p1!);
    await env.admin.sql`update public.events set organiser_name = 'Made-up Events (fixture)' where id = ${e1}`;
    const list = await caller(env).client.call("listEvents", { query: { placeId: p1! } });
    expect(list.events.map((e) => e.id)).toEqual([e1]);
    // pwalk9 M6: the list names the organiser, as the event page and search do.
    expect(list.events[0]!.organiserName).toBe("Made-up Events (fixture)");
    const { event } = await caller(env).client.call("getEvent", { params: { eventId: e1 } });
    expect(event).toMatchObject({ id: e1, label: "verified", placeId: p1, timeZone: "Africa/Nairobi" });
    await expectApiError(caller(env).client.call("getEvent", { params: { eventId: p1! } }), 404);
  });
});

describe("approvals and the tool gate", () => {
  it("the organiser's tap is recorded with the hash of what they saw; the gate spends it once", async () => {
    const a = await signIn(env);
    const b = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const details = { venue: "Test Grill", date: "2026-12-04", time: "19:30", partySize: 4 };
    await expectApiError(b.client.call("createApproval", { body: { action: "venue_message", targetTable: "plans", targetId: plan.id, details } }), 404);
    await expectApiError(a.client.call("createApproval", { body: { action: "payment_start", targetTable: "plans", targetId: plan.id, details } }), 400);
    await expectApiError(a.client.call("createApproval", { body: { action: "venue_message", targetTable: "plans", targetId: plan.id, details: {} } }), 400);
    // The expiry is made by the database's now(), so compare it with the database's own clock, read just
    // before and just after the call. The runner's clock may differ from the database's.
    const dbNow = async () => (await env.admin.sql<{ t: Date }[]>`select clock_timestamp() as t`)[0]!.t.getTime();
    const before = await dbNow();
    const { approval } = await a.client.call("createApproval", { body: { action: "venue_message", targetTable: "plans", targetId: plan.id, details } });
    const after = await dbNow();
    expect(approval.detailsHash).toMatch(/^[0-9a-f]{64}$/);
    const expires = Date.parse(approval.expiresAt);
    expect(expires).toBeGreaterThanOrEqual(before + 30 * 60_000);
    expect(expires).toBeLessThanOrEqual(after + 30 * 60_000);

    const gate = (over: Partial<Parameters<typeof useApproval>[1]>) =>
      env.deps.db.service(null, (tx) => useApproval(tx, { approvalId: approval.id, userId: a.userId, action: "venue_message", targetTable: "plans", targetId: plan.id, details, ...over }));
    expect(await gate({ details: { ...details, partySize: 5 } })).toEqual({ ok: false, reason: "refused" });
    expect(await gate({ userId: b.userId })).toEqual({ ok: false, reason: "refused" });
    expect(await gate({ approvalId: null })).toEqual({ ok: false, reason: "no_approval" });
    expect(await gate({})).toEqual({ ok: true });
    expect(await gate({})).toEqual({ ok: false, reason: "refused" });
    const [log] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.audit_log where action = 'approval.refused' and target_id = ${plan.id}`;
    expect(log!.n).toBe(4);
  });
});

describe("system", () => {
  it("health and version", async () => {
    await env.worker.heartbeat();
    const h = await caller(env).client.call("health");
    expect(h).toMatchObject({ ok: true, database: "ok" });
    expect(h.workerSeenAt).not.toBeNull();
    const v = await caller(env).client.call("version");
    expect(v).toMatchObject({ name: "tonightly-api", contract: CONTRACT_VERSION, engine: expect.stringContaining("huddle-engine") });
  });

  it("errors always have the contract's shape", async () => {
    const c = caller(env);
    const r404 = await c.raw("GET", "/nope");
    expect(r404.status).toBe(404);
    expect(((await r404.json()) as { error: { code: string } }).error.code).toBe("not_found");
    const bad = await env.app.request("http://api.test/auth/otp/start", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": c.ip }, body: "{not json" });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { error: { code: string } }).error.code).toBe("bad_request");
    const big = await c.raw("POST", "/auth/otp/start", { phone: "+254000100001", pad: "x".repeat(70_000) });
    expect(big.status).toBe(413);
    const badId = await c.raw("GET", "/places/not-a-uuid");
    expect(badId.status).toBe(400);
    expect(((await badId.json()) as { error: { issues: { path: string }[] } }).error.issues[0]!.path).toBe("params.placeId");
    const pre = await env.app.request("http://api.test/me", { method: "OPTIONS", headers: { origin: "http://127.0.0.1:5180", "access-control-request-method": "GET" } });
    expect(pre.headers.get("access-control-allow-origin")).toBe("http://127.0.0.1:5180");
    const evil = await env.app.request("http://api.test/health", { headers: { origin: "https://evil.example", "x-forwarded-for": c.ip } });
    expect(evil.headers.get("access-control-allow-origin")).toBeNull();
    expect(evil.headers.get("cache-control")).toBe("no-store");
  });
});
