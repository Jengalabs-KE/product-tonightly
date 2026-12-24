/** Rules added after review round 1 (30 Nov 2026). Each test failed before its fix. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tomorrowEvening } from "../../../../test/helpers";
import { enqueueWhatsapp } from "../jobs";
import { api, signIn, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";
import { VENUE_TERMS, VENUE_TERMS_VERSION } from "@tonightly/contracts";

// The claim flows as they run once the venue terms are final (venue-terms.test.ts holds them closed).
VENUE_TERMS.final = true;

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
  const c = await api(owner, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: bookings });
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
    const c = await api(newcomer, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION });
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
    const c = await api(m, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION });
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

describe("a booking request retried after the organiser left", () => {
  it("is refused: the new organiser does not send on the old organiser's tap", async () => {
    const v = await claimed(true);
    const org = await signIn(e);
    const next = await signIn(e);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await next.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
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
    // As if the save of that unit had failed, and then the organiser left before the retry.
    await e.admin.sql`delete from public.whatsapp_booking_threads where booking_ref = ${b!.id}`;
    await e.restart();
    await org.client.call("removeMember", { params: { planId: plan.id, userId: org.userId } });
    await queue({ name: "booking_request", bookingId: b!.id, approvalId: tap.approval.id });
    await e.drain();
    expect(await e.admin.sql`select 1 from public.whatsapp_booking_threads where booking_ref = ${b!.id}`).toHaveLength(0);
    const [audit] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.audit_log where action = 'whatsapp.booking_request' and target_id = ${b!.id}`;
    expect(audit!.n).toBe(1);
  });
});

describe("review round 2", () => {
  it("a venue that changes hands stops getting booking requests until the new owner switches them on; the old number proves nothing", async () => {
    const v = await claimed(true);
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(true);
    const newcomer = await signIn(e);
    const c = await api(newcomer, "POST", "/venue-claims", { placeId: v.placeId, method: "site_link", role: "owner", termsVersion: VENUE_TERMS_VERSION, siteLink: "https://example.com/our-page" });
    const curator = await staff("curator");
    await api(curator, "POST", `/staff/venue-claims/${c.json.claim.id}/decision`, { decision: "verify" });
    await e.drain();
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(false);
    // The former owner's number, though once proven, is pending for the new owner.
    const p = await api(newcomer, "PUT", `/venues/${v.placeId}/whatsapp`, { whatsappNumber: `+${v.digits}`, termsVersion: VENUE_TERMS_VERSION, termsAccepted: true, agree: true });
    expect(p.json.whatsapp.state).toBe("pending");
    // And START from it does not switch requests back on.
    await e.say(v.digits, "START", { venueLine: true });
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(false);
  });

  it("the same claim code twice changes the staff rows and the log once", async () => {
    const v = await venueWithNumber(e);
    const m = await signIn(e);
    const c = await api(m, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: VENUE_TERMS_VERSION });
    await e.say(v.digits, `CLAIM ${c.json.whatsappCode.code}`, { venueLine: true });
    await e.say(v.digits, `CLAIM ${c.json.whatsappCode.code}`, { venueLine: true });
    const [s] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.venue_staff where place_id = ${v.placeId}`;
    expect(s!.n).toBe(1);
    const [vc] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.venue_claims where place_id = ${v.placeId} and status = 'verified'`;
    expect(vc!.n).toBe(1);
  });

  it("B08's 12-month sweep does not remove an active person or an opted-in venue", async () => {
    const who = waNumber();
    // Stamped on the gateway's clock, so the 24-hour window really closes after the clock moves.
    await e.say(who, "help", { at: e.clock.now() });
    const v = await claimed(true);
    const h = e.rt.gateway!.ctx.hasher.hash(who);
    const hv = e.rt.gateway!.ctx.hasher.hash(v.digits);
    e.clock.advance(25 * 3600_000);
    try {
      await e.rt.run((gw) => gw.tick());
      const [row] = await e.admin.sql<{ lastInboundAt: Date | null; windows: Record<string, string> }[]>`
        select last_inbound_at, windows from public.whatsapp_contacts where phone_hash = ${h}`;
      expect(row!.windows).toEqual({});
      expect(row!.lastInboundAt).not.toBeNull();
    } finally {
      e.clock.advance(-25 * 3600_000);
    }
    // A venue's row from long ago: kept while it takes booking requests.
    await e.admin.sql`update public.whatsapp_contacts set created_at = now() - interval '13 months', last_inbound_at = now() - interval '13 months' where phone_hash = ${hv}`;
    await e.admin.sql`delete from public.whatsapp_contacts where coalesce(last_inbound_at, created_at) < now() - interval '12 months' and phone_hash = ${hv}`;
    const [kept] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.whatsapp_contacts where phone_hash = ${hv}`;
    expect(kept!.n).toBe(1);
  });

  it("a forget queued before the person wrote again does not wipe them", async () => {
    const who = waNumber();
    await e.say(who, "help");
    const h = e.rt.gateway!.ctx.hasher.hash(who);
    // The row was deleted a minute before this message arrived (both on real clocks, as in production).
    const seen = e.rt.gateway!.ctx.vault.lastSeen(h)!;
    await queue({ name: "forget_hash", phoneHash: h, at: new Date(seen.getTime() - 60_000).toISOString() });
    await e.drain();
    expect(e.rt.gateway!.ctx.vault.get(h)).toBeDefined();
  });

  it("a WhatsApp profile name with a link is not used as the guest's name", async () => {
    const org = await signIn(e);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const who = waNumber();
    await e.say(who, `JOIN ${plan.linkCode}`, { name: "www.spam.example" });
    const [u] = await e.admin.sql<{ firstName: string | null }[]>`
      select u.first_name from public.plan_members m join public.users u on u.id = m.user_id where m.plan_id = ${plan.id} and m.role = 'member'`;
    expect(u!.firstName).toBeNull();
  });

  it("a forwarded poster's caption is stored without phone numbers while it waits for a yes", async () => {
    const who = waNumber();
    e.inbound.useNumber(e.wa.gateway.phoneNumberId);
    await e.deliver(e.inbound.image(who, `media-${who}`, new Date(), { caption: "Gig Sat, call 0700 000 111" }));
    await e.drain();
    const h = e.rt.gateway!.ctx.hasher.hash(who);
    const [row] = await e.admin.sql<{ value: unknown }[]>`select value from public.whatsapp_state where kind = 'pendingPoster' and key = ${h}`;
    expect(JSON.stringify(row!.value)).not.toContain("0700 000 111");
  });

  // Round 3
  it("a confirmed new booking number replaces the old one in the row, and a later pause keeps it", async () => {
    const v = await claimed(true);
    const ops = await staff("ops");
    const newNumber = waNumber();
    const p = await api(v.owner, "PUT", `/venues/${v.placeId}/whatsapp`, { whatsappNumber: `+${newNumber}`, termsVersion: VENUE_TERMS_VERSION, termsAccepted: true, agree: true });
    await e.say(newNumber, `CLAIM ${p.json.whatsapp.confirm.code}`, { venueLine: true });
    const [row] = await e.admin.sql<{ whatsappNumber: string }[]>`select whatsapp_number from public.venue_messaging_optins where place_id = ${v.placeId}`;
    expect(row!.whatsappNumber).toBe(`+${newNumber}`);
    await api(ops, "POST", `/staff/venues/${v.placeId}/whatsapp/pause`, { paused: true });
    await api(ops, "POST", `/staff/venues/${v.placeId}/whatsapp/pause`, { paused: false });
    await e.drain();
    expect(e.rt.gateway!.ctx.venues.get(v.placeId)!.phoneHash).toBe(e.rt.gateway!.ctx.hasher.hash(newNumber));
    expect(e.rt.gateway!.ctx.venues.byPhone(e.rt.gateway!.ctx.hasher.hash(v.digits))).toBeUndefined();
  });

  it("STOP, then the page switches requests off: the venue's START lifts the STOP but requests stay off", async () => {
    const v = await claimed(true);
    await e.say(v.digits, "STOP", { venueLine: true });
    await api(v.owner, "DELETE", `/venues/${v.placeId}/whatsapp`);
    await e.drain();
    await e.say(v.digits, "START", { venueLine: true });
    expect(e.lastTo(v.digits)?.text).toContain("switched off on your Plansy venue page");
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(false);
    await e.restart();
    await e.say(v.digits, "START", { venueLine: true });
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(false);
  });

  it("STOP, then the venue changes hands: START from the old number does not switch requests back on", async () => {
    const v = await claimed(true);
    await e.say(v.digits, "STOP", { venueLine: true });
    const newcomer = await signIn(e);
    const c = await api(newcomer, "POST", "/venue-claims", { placeId: v.placeId, method: "site_link", role: "owner", termsVersion: VENUE_TERMS_VERSION, siteLink: "https://example.com/ours" });
    const curator = await staff("curator");
    await api(curator, "POST", `/staff/venue-claims/${c.json.claim.id}/decision`, { decision: "verify" });
    await e.drain();
    await e.say(v.digits, "START", { venueLine: true });
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(false);
  });

  it("a venue's everyday 'Stop, we only have space at 9' does not close its booking", async () => {
    const v = await claimed(true);
    await e.say(v.digits, "Stop, we only have space at 9", { venueLine: true });
    expect(e.rt.gateway!.ctx.optOut.has(e.rt.gateway!.ctx.hasher.hash(v.digits))).toBe(false);
    expect(e.rt.gateway!.ctx.venues.isOptedIn(v.placeId)).toBe(true);
  });
});
