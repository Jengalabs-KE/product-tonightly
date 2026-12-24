/**
 * Trending now (pltrend): GET /trending, the staff queue, one-tap publish and the hourly job run on
 * demand. Each test uses its own made-up city, so other tests' activity never shows in its lists.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function city(): Promise<string> {
  const slug = `test-trend-${randomUUID().slice(0, 8)}`;
  const [c] = await env.admin.sql<{ id: string }[]>`
    insert into public.cities (slug, name, country, time_zone, currency) values (${slug}, 'Test Trend City', 'KE', 'Africa/Nairobi', 'KES') returning id`;
  return c!.id;
}

async function place(cityId: string, category = "food"): Promise<string> {
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, location, city_id, listing_status, currency)
    values (${`Test Trend Spot ${randomUUID().slice(0, 6)}`}, ${category},
            extensions.st_setsrid(extensions.st_makepoint(36.8, -1.27), 4326)::extensions.geography, ${cityId}, 'live', 'KES')
    returning id`;
  return p!.id;
}

async function event(cityId: string, placeId: string): Promise<string> {
  const [e] = await env.admin.sql<{ id: string }[]>`
    insert into public.events (title, category, starts_at, ends_at, city_id, listing_status, label, place_id)
    values (${`Test Trend Night ${randomUUID().slice(0, 6)}`}, 'events', now() + interval '1 day', now() + interval '1 day 5 hours',
            ${cityId}, 'live', 'found', ${placeId})
    returning id`;
  return e!.id;
}

/** Real activity from `n` signed-in people in the last hours: a save and a ticket or menu tap each. */
async function activity(target: { placeId?: string; eventId?: string }, n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    const p = await signIn(env);
    const at = new Date(Date.now() - (2 + i) * 3_600_000);
    await env.admin.sql`insert into public.saves (user_id, place_id, event_id, created_at)
                         values (${p.userId}, ${target.placeId ?? null}, ${target.eventId ?? null}, ${at})`;
    await env.admin.sql`insert into pseudo.pseudonym_keys (user_id) values (${p.userId}) on conflict do nothing`;
    await env.admin.sql`insert into public.events_raw (pseudo_user_id, name, occurred_at, place_id, event_id, properties)
                         select pseudo_id, ${target.eventId ? "ticket_link_tapped" : "outbound_link_tapped"}, ${at},
                                ${target.placeId ?? null}, ${target.eventId ?? null}, '{}'::jsonb
                           from pseudo.pseudonym_keys where user_id = ${p.userId}`;
  }
}

async function staff(role: "curator" | "ops" | "moderator") {
  const s = await signIn(env);
  await env.admin.sql`insert into public.staff_roles (user_id, role) values (${s.userId}, ${role})`;
  return s;
}

describe("Trending now", () => {
  it("a cold start shows an empty Trending list, never made-up items", async () => {
    const c = await city();
    await place(c);
    const ops = await staff("ops");
    await ops.client.call("staffTrendingRefresh", {});
    const visitor = caller(env);
    expect(await visitor.client.call("getTrending", { query: { cityId: c, kind: "place" } })).toEqual({ kind: "place", cityId: c, items: [] });
    expect((await visitor.client.call("getTrending", { query: { cityId: c, kind: "event" } })).items).toEqual([]);
    const queue = await ops.client.call("staffTrendingQueue", { query: { cityId: c } });
    expect(queue.entries).toEqual([]);
  });

  it("a trending place waits in the queue with its reasons, and shows only once a curator publishes it", async () => {
    const c = await city();
    const spot = await place(c);
    await activity({ placeId: spot }, 5);
    const ops = await staff("ops");
    const run = await ops.client.call("staffTrendingRefresh", {});
    expect(run.queued).toBeGreaterThanOrEqual(1);

    const curator = await staff("curator");
    const { entries } = await curator.client.call("staffTrendingQueue", { query: { cityId: c } });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ kind: "place", itemId: spot, rank: 1, why: "entered", status: "waiting", onList: true, decidedHow: null });
    expect(entries[0]!.reasonText).toBe("New on the list at #1 · 5 ticket or menu taps, 5 saves");
    expect(entries[0]!.title).toMatch(/^Test Trend Spot/);

    // Not before a person publishes it.
    expect((await caller(env).client.call("getTrending", { query: { cityId: c, kind: "place" } })).items).toEqual([]);

    // Someone without a staff role, and a moderator, cannot see or decide the queue.
    const person = await signIn(env);
    await expectApiError(person.client.call("staffTrendingQueue", { query: { cityId: c } }), 403);
    const mod = await staff("moderator");
    await expectApiError(mod.client.call("staffTrendingDecide", { params: { entryId: entries[0]!.id }, body: { decision: "publish" } }), 403);

    const done = await curator.client.call("staffTrendingDecide", { params: { entryId: entries[0]!.id }, body: { decision: "publish" } });
    expect(done).toEqual({ id: entries[0]!.id, status: "published" });
    const feed = await caller(env).client.call("getTrending", { query: { cityId: c, kind: "place" } });
    expect(feed.items).toHaveLength(1);
    // The list comes with the hour it was counted, so a screen can say how old it is.
    expect(Date.now() - Date.parse(feed.countedAt!)).toBeLessThan(2 * 3_600_000);
    expect(feed.items[0]).toMatchObject({ kind: "place", rank: 1, isNew: false, event: null, place: { id: spot, category: "food" } });
    expect(feed.items[0]!.reasons).toEqual([{ signal: "link_out", count: 5 }, { signal: "save", count: 5 }]);

    // Deciding twice is refused; a take-down needs a reason; then the item leaves the feed.
    await expectApiError(curator.client.call("staffTrendingDecide", { params: { entryId: entries[0]!.id }, body: { decision: "publish" } }), 409);
    await expectApiError(curator.client.call("staffTrendingDecide", { params: { entryId: entries[0]!.id }, body: { decision: "withdraw" } }), 400);
    await curator.client.call("staffTrendingDecide", { params: { entryId: entries[0]!.id }, body: { decision: "withdraw", reason: "Venue asked" } });
    expect((await caller(env).client.call("getTrending", { query: { cityId: c, kind: "place" } })).items).toEqual([]);
  });

  it("a published bar stays off the list: bars are not a default suggestion", async () => {
    const c = await city();
    await activity({ placeId: await place(c, "drinks") }, 5);
    const grill = await place(c);
    await activity({ placeId: grill }, 5);
    const ops = await staff("ops");
    const curator = await staff("curator");
    await ops.client.call("staffTrendingRefresh", {});
    const { entries } = await curator.client.call("staffTrendingQueue", { query: { cityId: c } });
    expect(entries).toHaveLength(2);
    for (const e of entries) await curator.client.call("staffTrendingDecide", { params: { entryId: e.id }, body: { decision: "publish" } });
    const feed = await caller(env).client.call("getTrending", { query: { cityId: c, kind: "place" } });
    expect(feed.items.map((i) => i.place?.id)).toEqual([grill]);
  });

  it("a published event shows in the event list, and leaves it when the listing is cancelled", async () => {
    const c = await city();
    const night = await event(c, await place(c));
    await activity({ eventId: night }, 5);
    const ops = await staff("ops");
    await ops.client.call("staffTrendingRefresh", {});
    const { entries } = await ops.client.call("staffTrendingQueue", { query: { cityId: c } });
    expect(entries.map((e) => [e.kind, e.itemId])).toEqual([["event", night]]);
    await ops.client.call("staffTrendingDecide", { params: { entryId: entries[0]!.id }, body: { decision: "publish" } });
    const feed = await caller(env).client.call("getTrending", { query: { cityId: c, kind: "event" } });
    expect(feed.items.map((i) => i.event?.id)).toEqual([night]);
    expect((await caller(env).client.call("getTrending", { query: { cityId: c, kind: "place" } })).items).toEqual([]);
    await env.admin.sql`update public.events set status = 'cancelled' where id = ${night}`;
    expect((await caller(env).client.call("getTrending", { query: { cityId: c, kind: "event" } })).items).toEqual([]);
  });

  it("asks for a city and a kind, and only staff may run the job", async () => {
    await expectApiError(caller(env).client.call("getTrending", { query: { cityId: "nope", kind: "place" } as never }), 400);
    await expectApiError(caller(env).client.call("getTrending", { query: { city: "atlantis", kind: "place" } }), 404);
    // With no city named, the launch city (Nairobi).
    const nbo = await caller(env).client.call("getTrending", { query: { kind: "place" } });
    const [n] = await env.admin.sql<{ id: string }[]>`select id from public.cities where slug = 'nairobi'`;
    expect(nbo.cityId).toBe(n!.id);
    await expectApiError(caller(env).client.call("getTrending", { query: { cityId: randomUUID(), kind: "party" } as never }), 400);
    const curator = await staff("curator");
    await expectApiError(curator.client.call("staffTrendingRefresh", {}), 403);
    await expectApiError(curator.client.call("staffTrendingDecide", { params: { entryId: randomUUID() }, body: { decision: "publish" } }), 404);
  });
});
