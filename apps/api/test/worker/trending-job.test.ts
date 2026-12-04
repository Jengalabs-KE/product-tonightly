/**
 * Trending now (pltrend), review round 1.
 *
 * Finding 1: the hourly job. The schedule row from the migration becomes a job, the worker's handler
 * of the same kind runs it, a run is stored and a trending item waits in the admin queue.
 *
 * Finding 3: ticket and menu taps. A real `track()` call (packages/analytics) with the event's or
 * place's ID goes through `private.track_events` into `events_raw`, and `ranking.trending_inputs`
 * counts it as a link-out. The same tap without the ID is counted nowhere (the bug that was fixed).
 *
 * Each test uses its own made-up city, so other tests' activity never shows in its lists.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
// B32's package, read from source (the API reads packages/ranking the same way).
import { createAnalytics, type Analytics, type TrackBatchResponse } from "../../../../packages/analytics/src/index";
import { TRENDING_JOB } from "../../src/modules/places/trending";
import { jobHandlers } from "../../src/worker/handlers";
import { Worker } from "../../src/worker/worker";
import { caller, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());
beforeEach(async () => {
  // A quiet queue, and no schedule due but the one a test makes due.
  await env.admin.sql`delete from public.jobs`;
  await env.admin.sql`update public.job_schedules set next_run_at = now() + interval '1 day'`;
});

async function city(): Promise<string> {
  const slug = `test-trendjob-${randomUUID().slice(0, 8)}`;
  const [c] = await env.admin.sql<{ id: string }[]>`
    insert into public.cities (slug, name, country, time_zone, currency) values (${slug}, 'Test Trend Job City', 'KE', 'Africa/Nairobi', 'KES') returning id`;
  return c!.id;
}

async function place(cityId: string): Promise<string> {
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, location, city_id, listing_status, currency)
    values (${`Test Trend Job Bar ${randomUUID().slice(0, 6)}`}, 'drinks',
            extensions.st_setsrid(extensions.st_makepoint(36.8, -1.27), 4326)::extensions.geography, ${cityId}, 'live', 'KES')
    returning id`;
  return p!.id;
}

async function event(cityId: string, placeId: string): Promise<string> {
  const [e] = await env.admin.sql<{ id: string }[]>`
    insert into public.events (title, category, starts_at, ends_at, city_id, listing_status, label, place_id)
    values (${`Test Trend Job Night ${randomUUID().slice(0, 6)}`}, 'events', now() + interval '1 day', now() + interval '1 day 5 hours',
            ${cityId}, 'live', 'found', ${placeId})
    returning id`;
  return e!.id;
}

/**
 * The app's `track()` for one signed-in person, wired as `POST /v1/events` is specified
 * (packages/analytics/src/contract.ts): each batch goes to `private.track_events(<account>, <events>,
 * 'client')` with the service key. The clock is set back so the taps fall inside a finished hour.
 */
function trackerFor(userId: string, hoursAgo: number): Analytics {
  return createAnalytics({
    platform: "ios",
    strict: true,
    flushIntervalMs: 0,
    now: () => new Date(Date.now() - hoursAgo * 3_600_000),
    transport: {
      send: async (batch) => {
        const [row] = await env.deps.db.service(null, (tx) => tx<{ r: TrackBatchResponse }[]>`
          select private.track_events(${userId}::uuid, ${tx.json(batch.events as never)}, 'client') as r`);
        return row!.r;
      },
    },
  });
}

/** What the hourly job would read for one item: its counts per signal. */
async function counts(kind: "place" | "event", id: string): Promise<Record<string, number>> {
  const [row] = await env.admin.sql<{ inputs: { observations: { kind: string; id: string; signal: string; count: number }[] } }[]>`
    select ranking.trending_inputs(date_trunc('hour', now())) as inputs`;
  const out: Record<string, number> = {};
  for (const o of row!.inputs.observations) if (o.kind === kind && o.id === id) out[o.signal] = (out[o.signal] ?? 0) + o.count;
  return out;
}

const trendingRuns = async (): Promise<number> =>
  (await env.admin.sql<{ runs: number }[]>`select coalesce(sum(runs), 0)::int as runs from ranking.trending_runs`)[0]!.runs;

describe("the hourly Trending job (finding 1)", () => {
  it("has a schedule row, every hour, under the same kind name as the worker's handler", async () => {
    const rows = await env.admin.sql<{ name: string; kind: string; hourly: boolean; enabled: boolean }[]>`
      select name, kind, every = interval '1 hour' as hourly, enabled from public.job_schedules where name = 'trending_hourly'`;
    expect(rows).toEqual([{ name: "trending_hourly", kind: TRENDING_JOB, hourly: true, enabled: true }]);
    expect(TRENDING_JOB).toBe("ranking.trending_hourly");
    expect(typeof jobHandlers[rows[0]!.kind]).toBe("function");
  });

  it("a due schedule runs the job: a run is stored and a trending place waits in the queue with its reasons", async () => {
    const c = await city();
    const bar = await place(c);
    // Real activity only: five people save the place, and tap its website through track().
    for (let i = 0; i < 5; i++) {
      const p = await signIn(env);
      await env.admin.sql`insert into public.saves (user_id, place_id, created_at) values (${p.userId}, ${bar}, ${new Date(Date.now() - (2 + i) * 3_600_000)})`;
      const analytics = trackerFor(p.userId, 2 + i);
      analytics.track("outbound_link_tapped", { kind: "venue_site", affiliate: false }, { placeId: bar });
      expect(await analytics.flush()).toMatchObject({ accepted: 1, rejected: 0 });
    }
    const before = await trendingRuns();
    await env.admin.sql`update public.job_schedules set next_run_at = now() - interval '1 minute' where name = 'trending_hourly'`;

    // The worker as it runs in production: its own handler table.
    const r = await new Worker(env.deps).tick();
    expect(r.schedules).toBe(1);
    const job = r.jobs.find((j) => j.kind === TRENDING_JOB);
    expect(job?.outcome).toBe("done");

    const [stored] = await env.admin.sql<{ result: { hour: string; items: number; queued: number } }[]>`select result from public.jobs where id = ${job!.id}`;
    const hour = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000);
    // A test that starts in the last second of an hour may score either hour.
    expect([hour.getTime(), hour.getTime() - 3_600_000]).toContain(new Date(stored!.result.hour).getTime());
    expect(stored!.result.items).toBeGreaterThanOrEqual(1);
    expect(stored!.result.queued).toBeGreaterThanOrEqual(1);
    expect(await trendingRuns()).toBe(before + 1);
    const [run] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from ranking.trending_runs where hour = ${stored!.result.hour}`;
    expect(run!.n).toBe(1);

    const queue = await env.admin.sql<{ itemId: string; status: string; why: string; reasonText: string }[]>`
      select item_id, status, why, reason_text from ranking.trending_entries where city_id = ${c}`;
    expect(queue).toEqual([{ itemId: bar, status: "waiting", why: "entered", reasonText: "New on the list at #1 · 5 ticket or menu taps, 5 saves" }]);
    // Waiting is not published: the app still shows nothing.
    expect((await caller(env).client.call("getTrending", { query: { cityId: c, kind: "place" } })).items).toEqual([]);

    // The schedule moved on an hour.
    const [next] = await env.admin.sql<{ mins: number }[]>`
      select (extract(epoch from (next_run_at - now())) / 60)::int as mins from public.job_schedules where name = 'trending_hourly'`;
    expect(next!.mins).toBeGreaterThanOrEqual(58);
    expect(next!.mins).toBeLessThanOrEqual(60);
  });

  it("a cold start: the job runs, stores the run, shows an empty list and queues nothing", async () => {
    const c = await city();
    await place(c);
    const before = await trendingRuns();
    const result = await jobHandlers[TRENDING_JOB]!(env.deps, { id: 0, kind: TRENDING_JOB, payload: {}, attempts: 1, maxAttempts: 3 });
    expect(typeof result.hour).toBe("string");
    expect(await trendingRuns()).toBe(before + 1);
    expect(await env.admin.sql`select 1 from ranking.trending_entries where city_id = ${c}`).toHaveLength(0);
    expect(await env.admin.sql`select 1 from ranking.trending_lists where city_id = ${c}`).toHaveLength(0);
    expect(await caller(env).client.call("getTrending", { query: { cityId: c, kind: "place" } })).toEqual({ kind: "place", cityId: c, items: [] });
    expect((await caller(env).client.call("getTrending", { query: { cityId: c, kind: "event" } })).items).toEqual([]);
  });

  it("running the same hour twice queues nothing twice", async () => {
    const c = await city();
    const bar = await place(c);
    for (let i = 0; i < 5; i++) {
      const p = await signIn(env);
      const at = new Date(Date.now() - (2 + i) * 3_600_000);
      await env.admin.sql`insert into public.saves (user_id, place_id, created_at) values (${p.userId}, ${bar}, ${at})`;
      const analytics = trackerFor(p.userId, 2 + i);
      analytics.track("outbound_link_tapped", { kind: "menu", affiliate: false }, { placeId: bar });
      await analytics.flush();
    }
    const at = new Date().toISOString();
    const job = { id: 0, kind: TRENDING_JOB, payload: { at }, attempts: 1, maxAttempts: 3 };
    await jobHandlers[TRENDING_JOB]!(env.deps, job);
    const again = await jobHandlers[TRENDING_JOB]!(env.deps, job);
    expect(again.queued).toBe(0);
    expect(await env.admin.sql`select 1 from ranking.trending_entries where city_id = ${c}`).toHaveLength(1);
  });
});

describe("ticket and menu taps count as signals (finding 3)", () => {
  it("a ticket tap tracked with the event's ID reaches events_raw and is counted as a link-out for that event", async () => {
    const c = await city();
    const night = await event(c, await place(c));
    for (let i = 0; i < 3; i++) {
      const p = await signIn(env);
      const analytics = trackerFor(p.userId, 2);
      // What EventScreen sends on "Get tickets": both events, each with the event's ID.
      analytics.track("ticket_link_tapped", { affiliate: false }, { eventId: night });
      analytics.track("outbound_link_tapped", { kind: "ticket", affiliate: false }, { eventId: night });
      expect(await analytics.flush()).toMatchObject({ accepted: 2, rejected: 0 });
    }
    const rows = await env.admin.sql<{ name: string; n: number }[]>`
      select name, count(*)::int as n from public.events_raw where event_id = ${night} group by name order by name`;
    expect(rows).toEqual([{ name: "outbound_link_tapped", n: 3 }, { name: "ticket_link_tapped", n: 3 }]);
    // One per person and day, however many taps: three people, three link-outs.
    expect(await counts("event", night)).toEqual({ link_out: 3 });
  });

  it("a menu or website tap tracked with the place's ID is counted as a link-out for that place", async () => {
    const c = await city();
    const bar = await place(c);
    const kinds = ["menu", "venue_site", "directions", "phone_call"] as const;
    for (const kind of kinds) {
      const p = await signIn(env);
      const analytics = trackerFor(p.userId, 3);
      analytics.track("outbound_link_tapped", { kind, affiliate: false }, { placeId: bar });
      expect(await analytics.flush()).toMatchObject({ accepted: 1, rejected: 0 });
    }
    expect(await counts("place", bar)).toEqual({ link_out: kinds.length });
  });

  it("the same taps without the ID are stored but counted for no item (why the screens must send it)", async () => {
    const c = await city();
    const bar = await place(c);
    const night = await event(c, bar);
    const p = await signIn(env);
    const analytics = trackerFor(p.userId, 2);
    analytics.track("ticket_link_tapped", { affiliate: false });
    analytics.track("outbound_link_tapped", { kind: "menu", affiliate: false });
    expect(await analytics.flush()).toMatchObject({ accepted: 2, rejected: 0 });
    expect(await counts("event", night)).toEqual({});
    expect(await counts("place", bar)).toEqual({});
  });

  it("a signed-out visitor's tap, and a tap on an item that does not exist, count for nothing", async () => {
    const c = await city();
    const bar = await place(c);
    const [row] = await env.deps.db.service(null, (tx) => tx<{ r: TrackBatchResponse }[]>`
      select private.track_events(null, ${tx.json([
        { id: randomUUID(), name: "outbound_link_tapped", occurred_at: new Date(Date.now() - 2 * 3_600_000).toISOString(), platform: "web",
          properties: { kind: "menu", affiliate: false }, place_id: bar },
      ] as never)}, 'client') as r`);
    expect(row!.r.accepted).toBe(1);
    expect(await counts("place", bar)).toEqual({});
    const p = await signIn(env);
    const analytics = trackerFor(p.userId, 2);
    analytics.track("outbound_link_tapped", { kind: "menu", affiliate: false }, { placeId: randomUUID() });
    expect(await analytics.flush()).toMatchObject({ accepted: 1 });
    expect(await counts("place", bar)).toEqual({});
  });
});
