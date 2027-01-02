/**
 * pt4: the friends' test, end to end on the throw-away database. A tester with a live code opens a place
 * that looks real: they can save it and plan it, and nothing they do reaches it. The same steps at a
 * made-up venue work. Every name, number and link here is made up; the "real" ones only look real.
 */
import { randomUUID } from "node:crypto";
import { TEST_NO_BOOKING } from "@tonightly/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
// First: the app loads its modules in the order the servers do.
import { caller, fakePhone, nairobi, ownWebsite, seedEvent, testEnv, tomorrowEvening, type Caller, type TestEnv } from "../helpers";
import { fakePhone as reserved } from "../../../../packages/fixtures/src/phones";
import { mayRemind, venueVerdicts } from "../../src/lib/venue-guard";
import { createTesterCode } from "../../src/modules/auth/testers";
import { workerNotifier } from "../../src/modules/system/notify";
import { Worker } from "../../src/worker/worker";
import { MockPush } from "../../src/modules/whatsapp/notify-lib";
import { call, ok, planStatus } from "../contract/bookings-self-helpers";

let env: TestEnv;
let me: Caller & { userId: string };
let real: string;
let made: string;
let realEvent: string;

const PHONE = "+254712345678";
const SITE = "https://realvenue.co.ke";

async function place(name: string, phone: string | null, site: string | null): Promise<string> {
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, subcategory, location, city_id, listing_status, price_per_head_minor, currency, booking_method,
                               phone, whatsapp, website, instagram, description)
    values (${name}, 'drinks', 'Rooftop bar', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography,
            ${await nairobi(env)}, 'live', 180000, 'KES', 'whatsapp', ${phone}, ${phone}, ${site}, 'thevenue', ${`Tables on ${phone}.`}) returning id`;
  return p!.id;
}

async function tester() {
  const phone = fakePhone();
  const code = await createTesterCode(env.deps, { label: "Group A", phone, endsOn: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10), actor: null });
  const c = caller(env);
  const s = await c.client.call("otpVerify", { body: { phone, code: code.code, deviceId: "device-abc-1", platform: "ios" } });
  c.token = s.accessToken;
  return Object.assign(c, { userId: s.user.id });
}

/** A plan of mine, locked on a place. */
async function lockedOn(placeId: string) {
  const t = tomorrowEvening();
  const { plan } = await me.client.call("createPlan", { body: { occasion: "dinner", preset: "simple", options: [placeId], ...t } });
  const [pitch] = await env.admin.sql<{ id: string }[]>`select id from public.pitches where plan_id = ${plan.id}`;
  await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${pitch!.id} where id = ${plan.id}`;
  return { planId: plan.id, slot: t.proposedWindow.start };
}

/** Asks Tilly for a table at `placeId`, taps Send, and runs the booking's timers in order. What left, and what was refused? */
async function tillySends(placeId: string, beforeSend?: () => Promise<unknown>) {
  const { planId, slot } = await lockedOn(placeId);
  const { booking } = await ok(me, "POST", `/plans/${planId}/tilly-booking`, { placeId, slot, partySize: 4, tableName: "Testname" }, 201);
  const { approval } = await ok(me, "POST", "/approvals", { action: "booking_send", targetTable: "bookings", targetId: booking.id, details: booking.approvalDetails.booking_send }, 201);
  await beforeSend?.();
  await ok(me, "POST", `/plans/${planId}/tilly-booking/${booking.id}/send`, { approvalId: approval.id });
  for (let i = 0; i < 3; i++) {
    const due = await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second'
      where id = (select id from public.job_timers where target_id = ${booking.id} and fired_at is null
        and kind in ('booking_agent', 'demo_venue_delivery') order by due_at, created_at limit 1) returning id`;
    if (!due.length) break;
    await new Worker(env.deps).tick();
  }
  const [r] = await env.admin.sql<{ sent: number; refused: number }[]>`
    select (select count(*)::int from public.booking_messages where booking_id = ${booking.id} and direction = 'outbound') as sent,
           (select count(*)::int from public.agent_actions where target_id = ${booking.id} and refusal_reason = 'not a made-up venue') as refused`;
  return r!;
}

const day = (n: number) => new Date(Date.now() + 3 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  env = await testEnv({ testerCodes: true });
  me = await tester();
  real = await place(`Real Looking Grill ${randomUUID().slice(0, 6)}`, PHONE, SITE);
  made = await place(`Made Up Rooftop ${randomUUID().slice(0, 6)} (demo)`, reserved("venue", 41), "https://made-up.example");
  await env.admin.sql`insert into public.demo_venues (place_id, script, added_by) values (${made}, 'confirms', 'script')`;
  // Both addresses are checked (pxl6r), so what hides the real one below is the guard.
  await ownWebsite(env, real, SITE);
  await ownWebsite(env, made, "https://made-up.example");
  realEvent = await seedEvent(env, real);
  await env.admin.sql`update public.events set ticket_url = ${`https://tickets.co.ke/e/${randomUUID()}`}, status = 'sold_out' where id = ${realEvent}`;
});
afterAll(() => env.close());
beforeEach(async () => {
  await env.admin.sql`delete from public.rate_limits`;
  // One person holds at most 2 tables: each test starts with none.
  await env.admin.sql`update public.bookings set state = 'withdrawn' where requested_by = ${me.userId}`;
});

async function refusedPlainly(method: string, path: string, body?: unknown) {
  const r = await call(me, method, path, body);
  expect(r.status, `${method} ${path} -> ${JSON.stringify(r.json)}`).toBe(409);
  expect(r.json.error.message).toBe(TEST_NO_BOOKING);
}

describe("a place that looks real", () => {
  it("shows no number, site, social page or booking way, and says why", async () => {
    const { place: p } = await me.client.call("getPlace", { params: { placeId: real } });
    expect(p).toMatchObject({ phone: null, whatsapp: null, website: null, instagram: null, bookingMethod: null, bookingNote: TEST_NO_BOOKING, description: "Tables on [hidden in this test]." });
    const { event } = await me.client.call("getEvent", { params: { eventId: realEvent } });
    expect(event).toMatchObject({ ticketUrl: null, bookingNote: TEST_NO_BOOKING });
    // Signed out, and in search, it is the same.
    for (const path of [`/places/${real}`, `/places?q=Real%20Looking`, `/events/${realEvent}`, `/places/${real}/ratings`, `/places/${real}/buzz`]) {
      const res = await caller(env).raw("GET", path);
      expect(res.status, path).toBe(200);
      expect(await res.text(), path).not.toMatch(/712345678|realvenue|tickets\.co\.ke|wa\.me|thevenue/);
    }
  });

  it("can still be saved and planned", async () => {
    await me.client.call("createSave", { body: { placeId: real } });
    const { planId } = await lockedOn(real);
    expect(await planStatus(env, planId)).toBe("locked");
  });

  it("cannot be booked: by call, message, walk-in, the desk, or Tilly", async () => {
    const { planId, slot } = await lockedOn(real);
    for (const route of ["call", "message", "walk_in"])
      await refusedPlainly("POST", `/plans/${planId}/bookings/self`, { route, placeId: real, slot, partySize: 4, saidYes: route === "call" });
    await refusedPlainly("POST", `/plans/${planId}/desk-requests`, { kind: "hold", placeId: real, slot, partySize: 4 });
    const tilly = await call(me, "POST", `/plans/${planId}/tilly-booking`, { placeId: real, slot, partySize: 4, tableName: "Testname" });
    expect(tilly.status).toBe(404);
    const [n] = await env.admin.sql<{ n: number }[]>`select (select count(*) from public.bookings where plan_id = ${planId})::int
      + (select count(*) from public.booking_desk_requests where plan_id = ${planId})::int as n`;
    expect(n!.n).toBe(0);
  });

  it("takes no alert for a freed table or ticket", async () => {
    await refusedPlainly("POST", "/me/freed-alerts", { kind: "table", placeId: real, day: day(2), from: "19:00", to: "21:00", partySize: 4 });
    await refusedPlainly("POST", "/me/freed-alerts", { kind: "ticket", eventId: realEvent });
  });

  it("is not linked to: its site and tickets are refused, a map is fine", async () => {
    await refusedPlainly("GET", `/out/place/${real}/venue_site`);
    await refusedPlainly("GET", `/out/event/${realEvent}/ticket`);
    expect((await me.raw("GET", `/out/place/${real}/venue_site`)).headers.get("location")).toBeNull();
    const map = await me.raw("GET", `/out/place/${real}/directions`);
    expect(map.status).toBe(302);
    expect(map.headers.get("location")).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=-1\.26,36\.8$/);
  });

  it("gets no message text from a booking made before the test", async () => {
    const { planId, slot } = await lockedOn(real);
    const [b] = await env.admin.sql<{ id: string }[]>`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code, confirmed_by, confirmed_slot)
      values (${planId}, ${real}, ${me.userId}, 1, 'call_self', 'confirmed', ${slot}, 4, ${`TNL-${randomUUID().slice(0, 6).toUpperCase()}`}, 'user_reported', ${slot}) returning id`;
    await env.admin.sql`update public.plans set status = 'booked' where id = ${planId}`;
    const t = tomorrowEvening();
    const later = (iso: string) => new Date(Date.parse(iso) + 86_400_000).toISOString();
    const move = await ok(me, "POST", `/plans/${planId}/move`, { planDate: later(`${t.planDate}T00:00:00Z`).slice(0, 10), proposedWindow: { start: later(t.proposedWindow.start), end: later(t.proposedWindow.end) } });
    expect(move).toMatchObject({ moved: false, messageToSend: null });
    expect((await ok(me, "POST", `/plans/${planId}/bookings/${b!.id}/cancel`)).messageToSend).toBeNull();
  });

  it("no reminder asks the organiser to call it", async () => {
    const { planId } = await lockedOn(real);
    const push = new MockPush();
    const [n] = await env.admin.sql<{ id: string }[]>`insert into public.notifications (user_id, type, payload)
      values (${me.userId}, 'plan_rsvp_prompt', ${env.admin.sql.json({ planId })}) returning id`;
    await workerNotifier(env.deps, push).drain(100, { userId: me.userId });
    const [row] = await env.admin.sql<{ state: string; reason: string }[]>`select state, suppression_reason as reason from public.notifications where id = ${n!.id}`;
    expect(row).toMatchObject({ state: "suppressed", reason: "stale" });
    const other = (await lockedOn(made)).planId;
    await env.deps.db.service(null, async (tx) => {
      expect(await mayRemind(env.deps, tx, { type: "plan_rsvp_prompt", payload: { planId } })).toBe(false);
      expect(await mayRemind(env.deps, tx, { type: "freed_up", payload: { placeId: real } })).toBe(false);
      expect(await mayRemind(env.deps, tx, { type: "plan_rsvp_prompt", payload: { planId: other } })).toBe(true);
      expect(await mayRemind(env.deps, tx, { type: "plan_reminder", payload: { planId } })).toBe(true);
    });
  });
});

describe("a made-up venue", () => {
  it("keeps its reserved contacts and can be booked, moved and cancelled", async () => {
    const { place: p } = await me.client.call("getPlace", { params: { placeId: made } });
    expect(p).toMatchObject({ phone: reserved("venue", 41), whatsapp: reserved("venue", 41), website: "https://made-up.example", instagram: null, bookingMethod: "whatsapp" });
    expect(p.bookingNote ?? null).toBeNull();
    const { planId, slot } = await lockedOn(made);
    const { booking } = await ok(me, "POST", `/plans/${planId}/bookings/self`, { route: "message", placeId: made, slot, partySize: 4 }, 201);
    const t = tomorrowEvening();
    const later = (iso: string) => new Date(Date.parse(iso) + 86_400_000).toISOString();
    const move = await ok(me, "POST", `/plans/${planId}/move`, { planDate: later(`${t.planDate}T00:00:00Z`).slice(0, 10), proposedWindow: { start: later(t.proposedWindow.start), end: later(t.proposedWindow.end) } });
    expect(move.messageToSend).toMatch(/^Hi, can we move our table/);
    expect((await ok(me, "POST", `/plans/${planId}/bookings/${booking.id}/cancel`)).messageToSend).toMatch(/^Hi, we no longer need/);
    expect((await me.raw("GET", `/out/place/${made}/venue_site`)).headers.get("location")).toBe("https://made-up.example/");
  });

  it("with no contact at all can be booked by hand and by Tilly", async () => {
    const bare = await place(`Bare Rooftop ${randomUUID().slice(0, 6)} (demo)`, null, null);
    await env.admin.sql`insert into public.demo_venues (place_id, script, added_by) values (${bare}, 'confirms', 'script')`;
    const { planId, slot } = await lockedOn(bare);
    await ok(me, "POST", `/plans/${planId}/bookings/self`, { route: "call", placeId: bare, slot, partySize: 4 }, 201);
    expect(await tillySends(bare)).toEqual({ sent: 1, refused: 0 });
  });

  it("with a contact that is not reserved is treated as real, by the agent too", async () => {
    const odd = await place(`Odd Rooftop ${randomUUID().slice(0, 6)} (demo)`, PHONE, "https://made-up.example");
    await env.admin.sql`insert into public.demo_venues (place_id, script, added_by) values (${odd}, 'confirms', 'script')`;
    expect((await me.client.call("getPlace", { params: { placeId: odd } })).place).toMatchObject({ phone: null, whatsapp: null, bookingNote: TEST_NO_BOOKING });
    const { planId, slot } = await lockedOn(odd);
    await refusedPlainly("POST", `/plans/${planId}/bookings/self`, { route: "call", placeId: odd, slot, partySize: 4 });
    // Tilly neither offers it nor drafts a request there.
    await refusedPlainly("POST", `/plans/${planId}/tilly-booking`, { placeId: odd, slot, partySize: 4, tableName: "Testname" });
    const offered = (await ok(me, "GET", "/tilly/booking/places")).places.map((p: { placeId: string }) => p.placeId);
    expect(offered).toContain(made);
    expect(offered).not.toContain(odd);
    // Its number changes after the draft: the agent's own send still refuses.
    await env.admin.sql`update public.places set phone = ${reserved("venue", 44)}, whatsapp = ${reserved("venue", 44)} where id = ${odd}`;
    const r = await tillySends(odd, () => env.admin.sql`update public.places set phone = ${PHONE} where id = ${odd}`);
    expect(r.sent).toBe(0);
    expect(r.refused).toBeGreaterThan(0);
  });

  it("must be on the list and carry the name", async () => {
    const named = await place(`Only Named ${randomUUID().slice(0, 6)} (demo)`, reserved("venue", 42), "https://x.example");
    const renamed = await place(`Renamed ${randomUUID().slice(0, 6)} (demo)`, reserved("venue", 43), "https://x.example");
    await env.admin.sql`insert into public.demo_venues (place_id, script, added_by) values (${renamed}, 'confirms', 'script')`;
    await env.admin.sql`update public.places set name = 'Renamed Grill' where id = ${renamed}`;
    const v = await env.deps.db.service(null, (tx) => venueVerdicts(tx, [named, renamed, made, real]));
    expect([named, renamed, made, real].map((id) => v.get(id))).toEqual([false, false, true, false]);
    await env.admin.sql`delete from public.demo_venues where place_id = ${renamed}`;
  });
});

it("with the tester setting off nothing changes", async () => {
  const off = await testEnv();
  await ownWebsite(off, real, SITE);
  try {
    const { place: p } = await caller(off).client.call("getPlace", { params: { placeId: real } });
    expect(p).toMatchObject({ phone: PHONE, website: SITE, bookingMethod: "whatsapp" });
    expect(p.bookingNote).toBeUndefined();
  } finally {
    await off.close();
  }
});
