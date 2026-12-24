/**
 * pwfix-pause: when staff pause everything, the booking agent, a venue or a city, the booking agent really
 * stops and says so. On the throw-away database, through the real routes and worker. Made-up places only.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deliverDemo, fireAgentTimer } from "../../src/modules/bookings/agent/jobs";
import { nairobi, testEnv, type TestEnv } from "../helpers";
import { lift, pause } from "../pause";
import { call, lockedPlan, ok, planStatus, refused, type Crew } from "../contract/bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());
beforeEach(async () => {
  await env.admin.sql`delete from public.rate_limits`;
  // The agent writes to venues from 09:00 to 21:00 Nairobi only: at other hours `Date` moves back to 12:00 there.
  const real = new Date();
  const hour = (real.getUTCHours() + 3) % 24;
  if (hour < 10 || hour >= 19) vi.useFakeTimers({ toFake: ["Date"], now: new Date(real.getTime() - ((hour - 12 + 24) % 24) * 3600_000) });
});
afterEach(async () => {
  vi.useRealTimers();
  await lift(env);
});

type Script = "confirms" | "counter" | "silent";
async function demoVenue(script: Script): Promise<string> {
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, subcategory, location, city_id, listing_status, price_per_head_minor, currency, booking_method)
    values (${`Test Rooftop ${randomUUID().slice(0, 6)} (demo)`}, 'drinks', 'Rooftop bar', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography,
            ${await nairobi(env)}, 'live', 180000, 'KES', 'whatsapp') returning id`;
  await env.admin.sql`insert into public.demo_venues (place_id, script, added_by) values (${p!.id}, ${script}, 'script')`;
  return p!.id;
}

const base = (planId: string) => `/plans/${planId}/tilly-booking`;
const request = (c: Crew, placeId: string) => ({ placeId, slot: c.slot, partySize: 4, tableName: "Testname" });
const get = async (c: Crew) => (await ok(c.org, "GET", base(c.planId))).booking;
const draft = async (c: Crew, placeId: string) => (await ok(c.org, "POST", base(c.planId), request(c, placeId), 201)).booking;
const tap = async (c: Crew, action: string, bookingId: string, details: unknown): Promise<string> =>
  (await ok(c.org, "POST", "/approvals", { action, targetTable: "bookings", targetId: bookingId, details }, 201)).approval.id;

async function sent(script: Script): Promise<{ c: Crew; id: string; placeId: string }> {
  const c = await lockedPlan(env);
  const placeId = await demoVenue(script);
  const d = await draft(c, placeId);
  await ok(c.org, "POST", `${base(c.planId)}/${d.id}/send`, { approvalId: await tap(c, "booking_send", d.id, d.approvalDetails.booking_send) });
  return { c, id: d.id, placeId };
}

interface Timer { id: string; kind: string; payload: { held?: boolean; delivery?: { kind: string }; kind?: string } }
const timers = (id: string) => env.admin.sql<Timer[]>`select id, kind, payload from public.job_timers
  where target_id = ${id} and fired_at is null and kind in ('booking_agent', 'demo_venue_delivery') order by due_at, created_at`;

/** Runs one timer as the worker does: marked as fired, then its job. */
async function fire(id: string, t: Timer): Promise<Record<string, unknown>> {
  return env.deps.db.service(null, async (tx) => {
    await tx`update public.job_timers set fired_at = now() where id = ${t.id}`;
    return (t.kind === "booking_agent" ? fireAgentTimer : deliverDemo)(tx, id, t.id);
  });
}
/** Fires timers in order until one is `kind` and gives `action`, or `max` have run. Returns every action. */
async function fireUntil(id: string, done: (r: Record<string, unknown>) => boolean | Promise<boolean>, max = 20): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  for (let i = 0; i < max; i++) {
    const [t] = await timers(id);
    if (!t) break;
    out.push(await fire(id, t));
    if (await done(out.at(-1)!)) break;
  }
  return out;
}
const outbound = async (id: string) =>
  (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.booking_messages where booking_id = ${id} and direction = 'outbound'`)[0]!.n;

const PAUSES: [string, (placeId: string) => Promise<void>, RegExp][] = [
  ["everything", () => pause(env, "all"), /^Booking with Tilly is off for now\./],
  ["the booking agent", () => pause(env, "agent", "booking"), /^Booking with Tilly is off for now\./],
  ["the venue", (placeId) => pause(env, "venue", placeId), /^Tilly can't message this venue for now\./],
  ["the city", () => pause(env, "city", "nairobi"), /^Booking with Tilly is off in this city for now\./],
];

describe("staff pause the booking agent", () => {
  it.each(PAUSES)("%s: no new request is prepared, and one tap sends nothing; lifted, it works again", async (_what, on, line) => {
    const c = await lockedPlan(env);
    const placeId = await demoVenue("confirms");
    const d = await draft(c, placeId);
    const approvalId = await tap(c, "booking_send", d.id, d.approvalDetails.booking_send);
    await on(placeId);

    const send = await call(c.org, "POST", `${base(c.planId)}/${d.id}/send`, { approvalId });
    expect(send.status).toBe(409);
    expect(send.json.error.message).toMatch(line);
    expect(send.json.error.message).not.toContain("Made-up reason");
    const again = await call(c.org, "POST", base(c.planId), request(c, placeId));
    expect(again.status).toBe(409);
    expect(again.json.error.message).toMatch(line);
    expect(await outbound(d.id)).toBe(0);
    expect((await get(c)).id).toBe(d.id);

    await lift(env);
    const fresh = await get(c);
    await ok(c.org, "POST", `${base(c.planId)}/${d.id}/send`, { approvalId: await tap(c, "booking_send", d.id, fresh.approvalDetails.booking_send) });
    await fireUntil(d.id, async () => (await get(c)).state === "confirmed");
    expect((await get(c)).state).toBe("confirmed");
  });

  it.each([["everything", "all", null], ["the booking agent", "agent", "booking"], ["the city", "city", "nairobi"]] as const)(
    "%s: Tilly suggests no table and says why", async (_what, scope, target) => {
      const c = await lockedPlan(env);
      await demoVenue("confirms");
      await pause(env, scope, target);
      const s = await ok(c.org, "POST", "/tilly/booking/suggest", { text: "a table tomorrow at 7:30pm", planId: c.planId });
      expect(s).toMatchObject({ picks: [], draft: null, reply: expect.stringMatching(/off (in this city )?for now/) });
      await lift(env);
      expect((await ok(c.org, "POST", "/tilly/booking/suggest", { text: "a table tomorrow at 7:30pm", planId: c.planId })).picks.length).toBeGreaterThan(0);
    });

  it("another agent's pause does not stop bookings", async () => {
    await pause(env, "agent", "finder");
    const { c, id } = await sent("confirms");
    await fireUntil(id, async () => (await get(c)).state === "confirmed");
    expect((await get(c)).state).toBe("confirmed");
  });

  it("the follow-up to a quiet venue waits, and goes once the pause is lifted", async () => {
    const { c, id } = await sent("silent");
    await pause(env, "agent", "booking");
    const before = await outbound(id);
    const ran = await fireUntil(id, (r) => r.action === "paused");
    expect(ran.at(-1)).toEqual({ action: "paused" });
    expect(await outbound(id)).toBe(before);
    expect((await timers(id)).length).toBeGreaterThan(0);
    await lift(env);
    await fireUntil(id, async () => (await outbound(id)) > before);
    expect(await outbound(id)).toBe(before + 1);
    expect((await get(c)).state).toBe("followed_up");
  });

  it("a venue's yes is kept but not acted on; the desk is asked; it is read once, after the pause", async () => {
    const { c, id } = await sent("confirms");
    await pause(env, "all");
    const ran = await fireUntil(id, (r) => r.action === "paused");
    expect(ran.at(-1)).toEqual({ action: "paused" });
    expect((await get(c)).state).not.toBe("confirmed");
    expect(await planStatus(env, c.planId)).not.toBe("booked");
    const kept = () => env.admin.sql<{ body: string }[]>`select body from public.booking_messages where booking_id = ${id} and direction = 'inbound'`;
    expect(await kept()).toHaveLength(1);
    const [desk] = await env.admin.sql<{ askedAt: Date | null }[]>`select asked_at from public.booking_handoffs where booking_id = ${id}`;
    expect(desk?.askedAt).toBeTruthy();
    // Asked again while still paused: nothing is stored or logged twice.
    const held = (await timers(id)).find((t) => t.payload.held)!;
    expect(await fire(id, held)).toEqual({ action: "paused" });
    expect(await kept()).toHaveLength(1);
    const logged = await env.admin.sql`select 1 from public.booking_events where booking_id = ${id} and detail ->> 'what' = 'venue_reply_paused'`;
    expect(logged).toHaveLength(1);

    await lift(env);
    await fire(id, (await timers(id)).find((t) => t.payload.held)!);
    expect((await get(c)).state).toBe("confirmed");
    expect(await planStatus(env, c.planId)).toBe("booked");
    expect(await kept()).toHaveLength(1);
  });

  it("a venue's STOP is obeyed at once, paused or not", async () => {
    const { c, id } = await sent("confirms");
    await pause(env, "all");
    await env.admin.sql`update public.job_timers set payload = jsonb_set(payload, '{delivery,text}', '"STOP"')
      where target_id = ${id} and fired_at is null and payload #>> '{delivery,kind}' = 'reply'`;
    const ran = await fireUntil(id, async () => (await env.admin.sql`select 1 from public.booking_messages where booking_id = ${id} and direction = 'inbound'`).length > 0);
    expect(ran.at(-1)!.action).not.toBe("paused");
    expect((await get(c)).status.final).toBe(true);
    expect(await planStatus(env, c.planId)).toBe("locked");
  });

  it("the other time a venue offered can't be taken while paused; the organiser can still withdraw", async () => {
    const { c, id } = await sent("counter");
    await fireUntil(id, async () => (await get(c)).state === "counter_offered");
    const b = await get(c);
    const approvalId = await tap(c, "counter_accept", id, b.approvalDetails.counter_accept);
    const before = await outbound(id);
    await pause(env, "agent", "booking");
    const r = await call(c.org, "POST", `${base(c.planId)}/${id}/counter`, { accept: true, approvalId });
    expect(r.status).toBe(409);
    expect(r.json.error.message).toMatch(/off for now/);
    expect((await get(c)).state).toBe("counter_offered");
    expect((await ok(c.org, "POST", `${base(c.planId)}/${id}/withdraw`)).booking.state).toBe("withdrawn");
    expect(await outbound(id)).toBe(before);
    expect(await planStatus(env, c.planId)).toBe("locked");
    await refused(c.org, "POST", `${base(c.planId)}/${id}/counter`, 409, "conflict", { accept: true, approvalId });
  });
});

/** A request tapped at 07:00 Nairobi, before the agent's sending hours: it waits for 9am. */
async function waitingForNine(): Promise<{ c: Crew; id: string; placeId: string }> {
  const now = new Date();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(now.getTime() - ((((now.getUTCHours() + 3) % 24) - 7 + 24) % 24) * 3600_000) });
  const r = await sent("confirms");
  expect((await get(r.c)).state).toBe("approved");
  return r;
}
const nineAm = async (id: string) => (await timers(id)).find((t) => t.payload.kind === "queued_send")!;
const told = async (id: string) =>
  (await env.admin.sql<{ h: string }[]>`select payload ->> 'handoff' as h from public.notifications where payload ->> 'bookingId' = ${id} order by created_at, id`).map((r) => r.h);
/** Runs a timer as if it were this hour in Nairobi, then goes back (a sign-in lasts minutes, so taps stay at 07:00). */
async function fireAt(hour: number, day: number, id: string, t: Timer): Promise<Record<string, unknown>> {
  const at7 = new Date();
  vi.setSystemTime(new Date(at7.getTime() + (hour - 7 + 24 * day) * 3600_000));
  try {
    return await fire(id, t);
  } finally {
    vi.setSystemTime(at7);
  }
}

describe("a request waiting for 9am when the pause starts", () => {
  it.each(PAUSES)("%s: it is held, the organiser hears why, and it goes once the pause is lifted", async (_what, on, line) => {
    const { c, id, placeId } = await waitingForNine();
    await on(placeId);
    expect(await fireAt(9, 0, id, await nineAm(id))).toEqual({ action: "paused" });
    expect(await fireAt(9, 0, id, await nineAm(id))).toEqual({ action: "paused" }); // asked again: told once
    expect(await outbound(id)).toBe(0);
    expect(await told(id)).toEqual(["not_sent_yet"]);
    const b = await get(c);
    expect(b.state).toBe("approved");
    expect(b.status.headline).toBe("Your request has not gone out yet");
    expect(b.status.detail).toMatch(line);
    expect(b.status.detail).not.toContain("Made-up reason");
    expect(b.status.actions).toEqual(["call_yourself", "withdraw"]);

    await lift(env);
    await fireAt(9, 0, id, await nineAm(id));
    expect(await outbound(id)).toBe(1);
    await fireUntil(id, async () => (await get(c)).state === "confirmed");
    expect((await get(c)).state).toBe("confirmed");
  });

  it("lifted at night, it still waits for 9am", async () => {
    const { c, id } = await waitingForNine();
    await pause(env, "all");
    await fireAt(9, 0, id, await nineAm(id));
    await lift(env);
    await fireAt(23, 0, id, await nineAm(id));
    expect(await outbound(id)).toBe(0);
    expect((await get(c)).state).toBe("approved");
    await fireAt(9, 1, id, await nineAm(id));
    expect(await outbound(id)).toBe(1);
  });

  it("lifted too late to ask: it ends as not sent, and the organiser is told", async () => {
    const { c, id } = await waitingForNine();
    await pause(env, "all");
    await fireAt(9, 0, id, await nineAm(id));
    await lift(env);
    const hoursToTable = Math.floor((new Date(c.slot).getTime() - Date.now()) / 3600_000);
    await fireAt(7 + hoursToTable - 1, 0, id, await nineAm(id));
    const b = await get(c);
    expect(b.state).toBe("send_failed");
    expect(b.status.headline).toBe("Your request was not sent");
    expect(await told(id)).toEqual(["not_sent_yet", "not_sent"]);
    expect(await outbound(id)).toBe(0);
  });

  it("never lifted: it ends two hours before the table, and nobody says the venue was asked", async () => {
    const { c, id } = await waitingForNine();
    await pause(env, "all");
    await fireAt(9, 0, id, await nineAm(id));
    await fire(id, (await timers(id)).find((t) => t.payload.kind === "hard_stop")!);
    const b = await get(c);
    expect(b.state).toBe("expired");
    expect(b.status.headline).toBe("Your request did not go out in time");
    expect(b.status.detail).toBe("The venue never got it. Call them, or walk in.");
    expect(await told(id)).toEqual(["not_sent_yet", "not_sent"]);
    expect(await outbound(id)).toBe(0);
    expect(await planStatus(env, c.planId)).toBe("locked");
  });
});
