/**
 * The two majors of pu2: every path that shows an event or a place, not only the ones Tilly and search use.
 * The source is switched with a plain update of `public.sources`, as the console does it, so the database's
 * own triggers run. Every name and place here is made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, nairobi, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { lockedPlan, ok, record, refused } from "./bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function source(): Promise<string> {
  const key = `pu2paths-${randomUUID().slice(0, 8)}`;
  const [s] = await env.admin.sql<{ id: string }[]>`
    insert into public.sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class)
    values (${key}, 'site', ${`Made-up ${key}`}, ${`https://x.example.test/${key}`}, 2, 0.5, 'public_page')
    returning id`;
  return s!.id;
}
const pause = (id: string, paused = true) => env.admin.sql`update public.sources set paused = ${paused} where id = ${id}`;
const found = (eventId: string, sourceId: string) =>
  env.admin.sql`insert into public.event_sources (event_id, source_id, url) values (${eventId}, ${sourceId}, ${`https://x.example.test/${randomUUID()}`})`;
const statusOf = async (table: "events" | "places", id: string) =>
  (await env.admin.sql<{ s: string }[]>`select listing_status as s from ${env.admin.sql(`public.${table}`)} where id = ${id}`)[0]!.s;

/** A place whose name only this source gave. */
async function placeFrom(sourceId: string): Promise<string> {
  const [p] = await seedPlaces(env, 1);
  await env.admin.sql`
    insert into public.place_field_values (place_id, field, value, source_id, fetched_at, licence_class)
    select id, 'name', to_jsonb(name), ${sourceId}, now(), 'public_page' from public.places where id = ${p!}`;
  return p!;
}

/** The plan's vote picked this place: only the winner keeps it once its source is off. */
async function chose(planId: string, placeId: string, userId: string): Promise<void> {
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.pitches (plan_id, place_id, pitched_by, status) values (${planId}, ${placeId}, ${userId}, 'active') returning id`;
  await env.admin.sql`update public.plans set decided_pitch_id = ${p!.id} where id = ${planId}`;
}

const HERE = { lat: -1.2201, lng: 36.8801 };

/** A live event at a made-up place by HERE, found by a new source, starting in two minutes. */
async function eventFrom(): Promise<{ sourceId: string; eventId: string; venueId: string }> {
  const sourceId = await source();
  const [venueId] = await seedPlaces(env, 1);
  await env.admin.sql`update public.places set location = extensions.st_setsrid(extensions.st_makepoint(${HERE.lng}, ${HERE.lat}), 4326)::extensions.geography where id = ${venueId!}`;
  const eventId = await seedEvent(env, venueId!);
  await env.admin.sql`update public.events set starts_at = now() + interval '2 minutes', ends_at = now() + interval '4 hours' where id = ${eventId}`;
  await found(eventId, sourceId);
  return { sourceId, eventId, venueId: venueId! };
}

const tonight = async () =>
  (await caller(env).client.call("getFeed", { params: { feed: "events_tonight" }, query: { ...HERE, pageSize: 50 } })).items.map((i) => i.id);

describe("an event only a paused source found", () => {
  it("leaves the Explore feed and comes back with the source", async () => {
    const { sourceId, eventId } = await eventFrom();
    expect(await tonight()).toContain(eventId);
    await pause(sourceId);
    expect(await tonight()).not.toContain(eventId);
    await pause(sourceId, false);
    expect(await tonight()).toContain(eventId);
  });

  it("cannot start a plan from its card, and takes no ticket alert", async () => {
    const { sourceId, eventId } = await eventFrom();
    await pause(sourceId);
    const me = await signIn(env);
    const [area] = await env.admin.sql<{ id: string }[]>`select id from public.areas where city_id = ${await nairobi(env)} order by name limit 1`;
    const t = tomorrowEvening();
    const request = { planDate: t.planDate, window: t.proposedWindow, areaId: area!.id, budgetPerHeadMinor: 200_000, currency: "KES", headCount: 4, cards: [{ eventId }] };
    await expectApiError(me.client.call("createPlan", { body: { occasion: "dinner", request } }), 409);
    await expectApiError(me.client.call("createFreedAlert", { body: { kind: "ticket", eventId } }), 404);
  });

  it("is hidden when its only live source row goes, and shown when a live source finds it", async () => {
    const { sourceId, eventId } = await eventFrom();
    const other = await source();
    await found(eventId, other);
    await pause(sourceId);
    expect(await statusOf("events", eventId)).toBe("live");
    await env.admin.sql`delete from public.event_sources where event_id = ${eventId} and source_id = ${other}`;
    expect(await statusOf("events", eventId)).toBe("hidden");
    await found(eventId, other);
    expect(await statusOf("events", eventId)).toBe("live");
  });

  it("is hidden and counted by a purge of its source, and stays hidden when the source is switched on", async () => {
    const { sourceId, eventId } = await eventFrom();
    const [r] = await env.admin.sql<{ report: { events_hidden: number } }[]>`select private.purge_source(${sourceId}::uuid) as report`;
    expect(r!.report.events_hidden).toBe(1);
    await pause(sourceId, false);
    expect(await statusOf("events", eventId)).toBe("hidden");
  });

  it("stays hidden through the switch if something else hid it first", async () => {
    const { sourceId, eventId } = await eventFrom();
    await env.admin.sql`update public.events set listing_status = 'hidden' where id = ${eventId}`;
    await pause(sourceId);
    await pause(sourceId, false);
    expect(await statusOf("events", eventId)).toBe("hidden");
  });
});

describe("a switched-off place, for a member of the plan that keeps it", () => {
  /** A member whose running plan chose a place whose source then gets paused. */
  async function keptPlace() {
    const sourceId = await source();
    const placeId = await placeFrom(sourceId);
    await env.admin.sql`update public.places set location = extensions.st_setsrid(extensions.st_makepoint(36.9222, -1.2302), 4326)::extensions.geography where id = ${placeId}`;
    const member = await signIn(env);
    const { plan } = await member.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await chose(plan.id, placeId, member.userId);
    await pause(sourceId);
    return { member, placeId, planId: plan.id };
  }

  it("is still open on its own page, but is not on the map or in the map's counts", async () => {
    const { member, placeId } = await keptPlace();
    expect((await member.client.call("getPlace", { params: { placeId } })).place.id).toBe(placeId);
    // The apps draw the map straight from these two database functions, as the signed-in person.
    const [r] = await env.deps.db.asUser(member.userId, (tx) => tx<{ pins: { id: string }[]; n: number }[]>`
      select public.places_pins(36.9220, -1.2304, 36.9224, -1.2300) as pins,
             (select coalesce(sum(count), 0)::int from public.place_category_counts(36.9220, -1.2304, 36.9224, -1.2300)) as n`);
    expect(r!.pins.map((p) => p.id)).not.toContain(placeId);
    expect(r!.n).toBe(0);
  });

  it("cannot be booked or looked up for another plan", async () => {
    const { placeId } = await keptPlace();
    const c = await lockedPlan(env);
    await refused(c.org, "POST", `/plans/${c.planId}/bookings/self`, 404, undefined, record(c, { placeId }));
    await refused(c.org, "GET", `/plans/${c.planId}/bookings/trust?placeId=${placeId}`, 404);
  });

  it("can still be booked by the plan that chose it before the switch", async () => {
    const sourceId = await source();
    const placeId = await placeFrom(sourceId);
    const c = await lockedPlan(env);
    await chose(c.planId, placeId, c.org.userId);
    await pause(sourceId);
    await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { placeId }), 201);
  });
});

describe("a source already paused when the migration is applied", () => {
  it("has its places and events hidden by the backfill", async () => {
    const { sourceId, eventId } = await eventFrom();
    const placeId = await placeFrom(sourceId);
    // Switched off without the triggers, as a source paused before this migration was.
    await env.admin.sql.begin(async (tx) => {
      await tx`alter table public.sources disable trigger sources_pu2_switched`;
      await tx`update public.sources set paused = true where id = ${sourceId}`;
      await tx`alter table public.sources enable trigger sources_pu2_switched`;
    });
    expect(await statusOf("events", eventId)).toBe("live");
    await env.admin.sql`select private.pu2_backfill()`;
    expect(await statusOf("events", eventId)).toBe("hidden");
    expect(await statusOf("places", placeId)).toBe("hidden");
  });
});

describe("a plan still voting, when a place's source is paused", () => {
  it("shows the place as no longer listed to members, who cannot vote for it", async () => {
    const sourceId = await source();
    const placeId = await placeFrom(sourceId);
    const member = await signIn(env);
    const { plan } = await member.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const [p] = await env.admin.sql<{ id: string }[]>`
      insert into public.pitches (plan_id, place_id, pitched_by, status) values (${plan.id}, ${placeId}, ${member.userId}, 'active') returning id`;
    await pause(sourceId);
    const list = await member.client.call("listPitches", { params: { planId: plan.id } });
    expect(list.pitches.find((x) => x.id === p!.id)!.target).toBeNull();
    await expectApiError(member.client.call("getPlace", { params: { placeId } }), 404);
    await expectApiError(member.client.call("castVote", { params: { planId: plan.id, pitchId: p!.id }, body: { value: "in", via: "list" } }), 404);
  });
});

describe("two people switching two sources at once", () => {
  /** Runs the first switch, starts the second, and commits the first only after the second had time to run. */
  async function atOnce(first: [string, boolean], second: [string, boolean]): Promise<void> {
    const a = await env.admin.sql.reserve();
    const b = await env.admin.sql.reserve();
    try {
      await a`begin`;
      await a`update public.sources set paused = ${first[1]} where id = ${first[0]}`;
      await b`begin`;
      const other = b`update public.sources set paused = ${second[1]} where id = ${second[0]}`.then(() => b`commit`);
      await new Promise((r) => setTimeout(r, 500));
      await a`commit`;
      await other;
    } finally {
      a.release();
      b.release();
    }
  }

  async function twoSources(): Promise<{ one: string; two: string; eventId: string }> {
    const { sourceId: one, eventId } = await eventFrom();
    const two = await source();
    await found(eventId, two);
    return { one, two, eventId };
  }

  it("both paused: the event is hidden", async () => {
    const { one, two, eventId } = await twoSources();
    await atOnce([one, true], [two, true]);
    expect(await statusOf("events", eventId)).toBe("hidden");
    expect(await tonight()).not.toContain(eventId);
  });

  it("one resumed while the other is paused: the event stays listed", async () => {
    const { one, two, eventId } = await twoSources();
    await pause(two);
    await atOnce([two, false], [one, true]);
    expect(await statusOf("events", eventId)).toBe("live");
  });
});
