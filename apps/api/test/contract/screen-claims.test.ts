/**
 * What the API tells the screens (docs/quality/SCREEN-CLAIMS-2026-12-22.md): U2, U3, U6, U8, U10, U23, U24.
 * Needs the test database. Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { STALE_LIMITS } from "@tonightly/contracts";
import { OPEN_LATE, caller, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { HOURS_CHECK_MS as ENGINE_LIMIT } from "../../../../packages/ranking/src/engine/suggest";
import { HOURS_CHECK_MS as TILLY_LIMIT } from "../../../../services/agents/src/finder/explore";
import { hoursFrom } from "../../src/modules/ask/catalog";
import { loadPlanState, openingAround } from "../../src/modules/plans/engine";
import { jobHandlers } from "../../src/worker/handlers";
import { Worker } from "../../src/worker/worker";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

it("one 7-day limit everywhere: the shared rule, the engine and Tilly", () => {
  expect(ENGINE_LIMIT).toBe(STALE_LIMITS.placeMs);
  expect(TILLY_LIMIT).toBe(STALE_LIMITS.placeMs);
});

describe("a day the place says it is closed (U6)", () => {
  const hours = { "4": ["17:00-23:00"], special: [{ date: "2026-12-25", ranges: [], note: "Closed" }] }; // Fridays
  const window = (day: string) => ({ start: Date.parse(`${day}T16:00:00Z`), end: Date.parse(`${day}T18:00:00Z`) });
  it("is closed for a plan that night, and open the Friday before", () => {
    const open = (day: string) => (openingAround(hours, "Africa/Nairobi", window(day)) ?? []).some((r) => r.start < window(day).end && r.end > window(day).start);
    expect(open("2026-12-18")).toBe(true);
    expect(open("2026-12-25")).toBe(false);
  });
  it("reaches Tilly with its date", () => {
    expect(hoursFrom(hours)).toContainEqual(expect.objectContaining({ date: "2026-12-25", closed: true }));
  });
});

/** A Plan for tomorrow evening with one suggestion. */
async function planWith(target: { placeId: string } | { eventId: string }, over: object = {}) {
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), ...over } });
  await org.client.call("createPitch", { params: { planId: plan.id }, body: target });
  const read = async () => (await org.client.call("listPitches", { params: { planId: plan.id } })).pitches[0]!;
  return { org, plan, read };
}

describe("a suggestion's warnings are worked out when it is read", () => {
  it("hours: checked today says nothing, 8 days ago or never is 'not confirmed', a new closed day is 'closed' (U8)", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const set = (days: number | null) => env.admin.sql`update public.places set last_verified = ${days === null ? null : new Date(Date.now() - days * 86_400_000)} where id = ${placeId!}`;
    await set(0);
    const p = await planWith({ placeId: placeId! });
    expect((await p.read()).flags).not.toContain("opening hours not confirmed");
    for (const days of [8, null]) {
      await set(days);
      expect((await p.read()).flags).toContain("opening hours not confirmed");
    }
    await set(0);
    await env.admin.sql`update public.places set hours = ${env.admin.sql.json({ ...OPEN_LATE, special: [{ date: tomorrowEvening().planDate, ranges: [] }] })} where id = ${placeId!}`;
    expect((await p.read()).flags).toContain("closed for part of the time");
  });

  it("an event cancelled, postponed or sold out after it was suggested says so first (U2)", async () => {
    const eventId = await seedEvent(env, (await seedPlaces(env, 1))[0]!);
    const p = await planWith({ eventId });
    expect((await p.read()).target?.eventStatus).toBe("scheduled");
    for (const [status, word] of [["cancelled", "Cancelled"], ["postponed", "Postponed"], ["sold_out", "Sold out"]] as const) {
      await env.admin.sql`update public.events set status = ${status} where id = ${eventId}`;
      const got = await p.read();
      expect(got.target?.eventStatus).toBe(status);
      expect(got.flags[0]).toBe(word);
    }
  });
});

describe("who is going (pf20-fix2)", () => {
  it("the plan always carries the count of members and guests who are in, as a number only", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const p = await planWith({ placeId: placeId! });
    const read = async () => (await p.org.client.call("getPlan", { params: { planId: p.plan.id } })).plan;
    expect((await read()).coming?.count).toBe(1);
    for (const name of ["Made-up One", "Made-up Two", "Made-up Three", "Made-up Four"]) {
      await env.admin.sql`insert into public.plan_guests (plan_id, first_name, kind, state, join_approved) values (${p.plan.id}, ${name}, 'named', 'in', true)`;
    }
    const got = await read();
    expect(got.coming?.count).toBe(5);
    expect(got.seats ?? null).toBeNull(); // no seat limit: the count is sent all the same
    expect(got.members).toHaveLength(1);
    expect(JSON.stringify(got)).not.toContain("Made-up One");
  });
});

it("the reply to 'suggest this' carries the event's warning at once (pf20 finding 8)", async () => {
  const eventId = await seedEvent(env, (await seedPlaces(env, 1))[0]!);
  await env.admin.sql`update public.events set status = 'sold_out' where id = ${eventId}`;
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  const { pitch } = await org.client.call("createPitch", { params: { planId: plan.id }, body: { eventId } });
  expect(pitch.flags[0]).toBe("Sold out");
});

describe("the guest link", () => {
  it("shows the winner's own area, and a called-off event's status (U2, U10)", async () => {
    const [near, far] = await seedPlaces(env, 2);
    await env.admin.sql`update public.places set locality = 'Made-up Near' where id = ${near!}`;
    const eventId = await seedEvent(env, far!);
    const p = await planWith({ placeId: near! }, { preset: "simple" });
    await p.org.client.call("createPitch", { params: { planId: p.plan.id }, body: { eventId } });
    const { pitches } = await p.org.client.call("listPitches", { params: { planId: p.plan.id } });
    const win = pitches.find((x) => x.eventId === eventId)!;
    await env.admin.sql`update public.events set status = 'cancelled' where id = ${eventId}`;
    const card = () => caller(env).client.call("getGuestPlan", { params: { linkCode: p.plan.linkCode! } });
    expect((await card()).options.find((o) => o.pitchId === win.id)?.meta).toMatch(/^Cancelled/);
    await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${win.id} where id = ${p.plan.id}`;
    const c = await card();
    expect(c.winner?.meta).toMatch(/^Cancelled/);
    expect(c.winner?.eventStatus).toBe("cancelled");
    expect(c.area).toBeNull(); // the event's venue has no known area: never the other option's
    await env.admin.sql`update public.places set locality = 'Made-up Far' where id = ${far!}`;
    expect((await card()).area).toBe("Made-up Far");
  });
});

it("saved places on Today carry their warnings and last check (U3)", async () => {
  const me = await signIn(env);
  const [placeId] = await seedPlaces(env, 1);
  await env.admin.sql`update public.places set hours = null, last_verified = '2026-12-01T09:00:00Z' where id = ${placeId!}`;
  await env.admin.sql`insert into public.saves (user_id, place_id) values (${me.userId}, ${placeId!})`;
  await env.admin.sql`insert into public.taste_profiles (user_id) values (${me.userId})`;
  await me.client.call("recordConsent", { body: { type: "personalisation", granted: true, wordingVersion: "v1", surface: "settings" } });
  const r = await me.client.call("getToday", { query: { city: "nairobi" } });
  const card = r.rows.find((x) => x.key === "want_to_go")?.cards.find((c) => c.id === placeId);
  expect(card).toMatchObject({ flags: ["hours_unknown"], checkedAt: "2026-12-01T09:00:00.000Z" });
});

describe("turning personalised picks off (U23)", () => {
  const taste = async (userId: string) => (await env.admin.sql<{ categoryWeights: object; topTags: string[]; v: boolean; personalisation: boolean }[]>`
    select category_weights, top_tags, taste_vector is not null as v, personalisation from public.taste_profiles where user_id = ${userId}`)[0]!;
  it("deletes what we worked out about the person's taste; no answer yet, or a yes, keeps it", async () => {
    const me = await signIn(env);
    const vector = `[${Array.from({ length: 1024 }, () => 0.1).join(",")}]`;
    await env.admin.sql`insert into public.taste_profiles (user_id, category_weights, top_tags, taste_vector, source)
      values (${me.userId}, ${env.admin.sql.json({ food: 1 })}, '{rooftop}', ${vector}::extensions.vector, 'learned')`;
    expect(await taste(me.userId)).toMatchObject({ categoryWeights: { food: 1 }, topTags: ["rooftop"], v: true });
    const say = (granted: boolean) => me.client.call("recordConsent", { body: { type: "personalisation", granted, wordingVersion: "v1", surface: "settings" } });
    await say(true);
    expect(await taste(me.userId)).toMatchObject({ categoryWeights: { food: 1 }, topTags: ["rooftop"], v: true, personalisation: true });
    await say(false);
    // The "no" takes the whole row away (consents/switch.ts), so nothing worked out is left.
    expect(await taste(me.userId)).toBeUndefined();
  });
});

it("visit checks older than 7 days are deleted by the worker's own nightly run (U24)", async () => {
  const me = await signIn(env);
  const [placeId] = await seedPlaces(env, 1);
  await env.admin.sql`insert into public.take_location_checks (user_id, place_id, passed, checked_at) values
    (${me.userId}, ${placeId!}, true, now() - interval '8 days'), (${me.userId}, ${placeId!}, true, now() - interval '6 days')`;
  const rows = await env.admin.sql<{ kind: string; dailyAt: string; enabled: boolean }[]>`select kind, daily_at::text, enabled from public.job_schedules where name = 'takes_nightly'`;
  expect(rows).toEqual([{ kind: "takes.nightly", dailyAt: "03:30:00", enabled: true }]);
  expect(typeof jobHandlers["takes.nightly"]).toBe("function");
  await env.admin.sql`delete from public.jobs`;
  await env.admin.sql`update public.job_schedules set next_run_at = now() + interval '1 day'`;
  await env.admin.sql`update public.job_schedules set next_run_at = now() - interval '1 second' where name = 'takes_nightly'`;
  const r = await new Worker(env.deps).tick();
  expect(r.jobs.find((j) => j.kind === "takes.nightly")?.outcome).toBe("done");
  expect(await env.admin.sql`select 1 from public.take_location_checks where user_id = ${me.userId}`).toHaveLength(1);
});

describe("easy to book, budgets and prices on a plan (U38, U39, U40)", () => {
  it("counts an event as easy to book only when it is on and has a ticket link", async () => {
    const eventId = await seedEvent(env, (await seedPlaces(env, 1))[0]!);
    const p = await planWith({ eventId });
    const bookability = async () =>
      (await env.deps.db.service(null, (tx) => loadPlanState(tx, p.plan.id, { placesFor: [eventId] }))).places!.find((x) => x.id === eventId)!.bookability;
    expect(await bookability()).toBe("unknown");
    await env.admin.sql`update public.events set ticket_url = ${`https://tickets.example/${eventId}`} where id = ${eventId}`;
    expect(await bookability()).toBe("instant");
    await env.admin.sql`update public.events set status = 'sold_out' where id = ${eventId}`;
    expect(await bookability()).toBe("unknown");
  });

  it("sends the date the suggestion's event was checked, so the card can say it", async () => {
    const eventId = await seedEvent(env, (await seedPlaces(env, 1))[0]!);
    const p = await planWith({ eventId });
    await env.admin.sql`update public.events set last_checked = null where id = ${eventId}`;
    expect((await p.read()).target?.checkedAt).toBeNull();
    await env.admin.sql`update public.events set last_checked = '2026-12-03T09:00:00Z' where id = ${eventId}`;
    expect((await p.read()).target?.checkedAt).toBe("2026-12-03T09:00:00.000Z");
  });
});
