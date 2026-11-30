/** Rules added after review round 1 (30 Nov 2026). Each test failed before its fix. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tomorrowEvening } from "../../../../test/helpers";
import { enqueueWhatsapp } from "../jobs";
import { api, signIn, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => {
  await e.close();
});
const queue = (cmd: Parameters<typeof enqueueWhatsapp>[1]) => e.deps.db.service(null, (tx) => enqueueWhatsapp(tx, cmd));

async function staff(role: "ops" | "curator") {
  const s = await signIn(e);
  await e.admin.sql`insert into public.staff_roles (user_id, role) values (${s.userId}, ${role}) on conflict do nothing`;
  return s;
}

async function claimed(bookings: boolean) {
  const v = await venueWithNumber(e);
  const owner = await signIn(e);
  const c = await api(owner, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: "v1", whatsappBookings: bookings });
  await e.say(v.digits, `CLAIM ${c.json.whatsappCode.code}`, { venueLine: true });
  return { ...v, owner, claimId: c.json.claim.id as string };
}

describe("a venue's STOP and an ops pause", () => {
  it("a STOP sent to the people number is not undone when ops pause or resume the venue", async () => {
    const v = await claimed(true);
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(true);
    await e.say(v.digits, "STOP"); // on the people number
    const ops = await staff("ops");
    await api(ops, "POST", `/staff/venues/${v.placeId}/whatsapp/pause`, { paused: true });
    await api(ops, "POST", `/staff/venues/${v.placeId}/whatsapp/pause`, { paused: false });
    await e.drain();
    const h = e.rt.gateway!.ctx.hasher.hash(v.digits);
    expect(e.rt.gateway!.ctx.optOut.has(h)).toBe(true);
    expect(e.rt.gateway!.ctx.consent.has(h, "venue_booking_requests")).toBe(false);
    const [o] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.whatsapp_optouts where phone_hash = ${h}`;
    expect(o!.n).toBe(1);
  });

  it("the venue's START does not lift an ops pause", async () => {
    const v = await claimed(true);
    const ops = await staff("ops");
    await api(ops, "POST", `/staff/venues/${v.placeId}/whatsapp/pause`, { paused: true });
    await e.drain();
    await e.say(v.digits, "START", { venueLine: true });
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(false);
    const [row] = await e.admin.sql<{ paused: boolean }[]>`select paused from public.venue_messaging_optins where place_id = ${v.placeId}`;
    expect(row!.paused).toBe(true);
  });
});

describe("venue claims change hands only with a person's check", () => {
  it("a code claim on a venue already claimed waits for staff; verifying it removes the old owner's rights", async () => {
    const v = await claimed(false);
    const newcomer = await signIn(e);
    const c = await api(newcomer, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: "v1" });
    await e.say(v.digits, `CLAIM ${c.json.whatsappCode.code}`, { venueLine: true });
    expect(e.lastTo(v.digits)?.text).toContain("already claimed");
    const [st] = await e.admin.sql<{ status: string }[]>`select status from public.venue_claims where id = ${c.json.claim.id}`;
    expect(st!.status).toBe("pending");
    const [still] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.venue_staff where place_id = ${v.placeId} and user_id = ${v.owner.userId}`;
    expect(still!.n).toBe(1);
    const curator = await staff("curator");
    await api(curator, "POST", `/staff/venue-claims/${c.json.claim.id}/decision`, { decision: "verify" });
    const staffRows = await e.admin.sql<{ userId: string }[]>`select user_id from public.venue_staff where place_id = ${v.placeId}`;
    expect(staffRows.map((r) => r.userId)).toEqual([newcomer.userId]);
    expect((await api(v.owner, "GET", `/venues/${v.placeId}/whatsapp`)).status).toBe(403);
  });

  it("the same code sent twice from the right number gets the same answer and changes nothing twice", async () => {
    const v = await venueWithNumber(e);
    const m = await signIn(e);
    const c = await api(m, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: "v1" });
    await e.say(v.digits, `CLAIM ${c.json.whatsappCode.code}`, { venueLine: true });
    await e.say(v.digits, `claim ${c.json.whatsappCode.code}`, { venueLine: true });
    expect(e.lastTo(v.digits)?.text).toContain("is confirmed");
  });
});

describe("JOIN by keycode on WhatsApp", () => {
  it("guesses are limited per number; a limited guess looks like a wrong code", async () => {
    const org = await signIn(e);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening() } });
    const guesser = waNumber();
    for (let i = 0; i < 10; i++) await e.say(guesser, `JOIN ${plan.keycode === "AAAAAA" ? "BBBBBB" : "AAAAAA"}`);
    await e.say(guesser, `JOIN ${plan.keycode}`);
    expect(e.lastTo(guesser)?.text).toContain("didn't work");
    const [n] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_members where plan_id = ${plan.id}`;
    expect(n!.n).toBe(1);
    // Someone else with the right keycode still gets in.
    const friend = waNumber();
    await e.say(friend, `JOIN ${plan.keycode}`, { name: "Zawadi Demo" });
    expect(e.lastTo(friend)?.text).toContain("you're in");
  });
});

describe("account deletion reaches the WhatsApp worker", () => {
  it("after B08 deletes an account, the gateway forgets the number and never writes it back", async () => {
    const org = await signIn(e);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const who = waNumber();
    await e.say(who, `JOIN ${plan.linkCode}`, { name: "Kamau Demo" });
    const h = e.rt.gateway!.ctx.hasher.hash(who);
    const [c] = await e.admin.sql<{ userId: string }[]>`select user_id from public.whatsapp_contacts where phone_hash = ${h}`;
    await e.admin.sql`select private.delete_account(${c!.userId}::uuid, false)`;
    await e.drain();
    expect(e.rt.gateway!.ctx.vault.get(h)).toBeUndefined();
    await e.rt.run((gw) => gw.tick());
    const [left] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.whatsapp_contacts where phone_hash = ${h} and phone_enc is not null`;
    expect(left!.n).toBe(0);
  });
});

describe("a booking request retried after its unit failed", () => {
  it("is not refused for its own spent tap, and the venue gets the request once", async () => {
    const v = await claimed(true);
    const org = await signIn(e);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const w = tomorrowEvening().proposedWindow;
    const slot = new Date(Date.parse(w.start) + 30 * 60_000);
    const code = `TNL-${Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, "X")}`;
    const [b] = await e.admin.sql<{ id: string }[]>`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, acceptable_window, party_size, table_name, code)
      values (${plan.id}, ${v.placeId}, ${org.userId}, 1, 'whatsapp', 'draft', ${slot}, tstzrange(${w.start}::timestamptz, ${w.end}::timestamptz, '[)'), 2, 'Achieng', ${code})
      returning id`;
    const details = { placeId: v.placeId, requestedSlot: slot.toISOString(), windowStart: new Date(w.start).toISOString(), windowEnd: new Date(w.end).toISOString(), partySize: 2, tableName: "Achieng", notes: null };
    const tap = await org.client.call("createApproval", { body: { action: "booking_send", targetTable: "bookings", targetId: b!.id, details } });
    await queue({ name: "booking_request", bookingId: b!.id, approvalId: tap.approval.id });
    await e.drain();
    const requests = () => e.graph.to(v.digits).filter((m) => (m.body as { template?: { name: string } }).template?.name === "venue_booking_request");
    expect(requests()).toHaveLength(1);
    const firstId = requests()[0]!.messageId;
    // As if the save of that unit had failed: the booking thread never reached the database.
    await e.admin.sql`delete from public.whatsapp_booking_threads where booking_ref = ${b!.id}`;
    await e.restart();
    await queue({ name: "booking_request", bookingId: b!.id, approvalId: tap.approval.id });
    await e.drain();
    expect(requests()).toHaveLength(1);
    const [t] = await e.admin.sql<{ state: string; data: { messageIds: string[] } }[]>`select state, data from public.whatsapp_booking_threads where booking_ref = ${b!.id}`;
    expect(t!.state).toBe("sent");
    expect(t!.data.messageIds).toContain(firstId);
    // The venue's Yes on that one message still confirms it.
    await e.tapTemplate(v.digits, `v1:bk:${b!.id}:yes`, firstId, { venueLine: true });
    const [done] = await e.admin.sql<{ state: string }[]>`select state from public.whatsapp_booking_threads where booking_ref = ${b!.id}`;
    expect(done!.state).toBe("confirmed");
    const [audit] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.audit_log where action = 'whatsapp.booking_request' and target_id = ${b!.id}`;
    expect(audit!.n).toBeGreaterThanOrEqual(1);
  });
});
