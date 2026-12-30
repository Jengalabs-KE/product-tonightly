/**
 * B22 done criterion: the simulator plays a whole Plan, through the API, the WhatsApp worker and
 * the real database. An organiser in the app, two friends who only use WhatsApp, a venue that
 * claims its page and opts in from its own WhatsApp, a booking sent only after the organiser's
 * tap, STOP, a poster, and a worker restart in the middle.
 */
import { lift, pause } from "../../../../test/pause";
import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enqueueWhatsapp } from "../jobs";
import { encodePayload } from "../lib";
import { api, cityZone, signIn, tomorrowIn, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";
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

describe("a whole Plan on WhatsApp", () => {
  it("join, vote, lock, It's on, venue claim and opt-in, booking with the tap, STOP, poster, restart", async () => {
    const [{ t0 }] = [...(await e.admin.sql<{ t0: Date }[]>`select now() as t0`)] as [{ t0: Date }];
    // --- An organiser makes a Plan in the app with two pitches. ---------------------------------
    const saffron = await venueWithNumber(e);
    const mercato = await venueWithNumber(e);
    const org = await signIn(e);
    await org.client.call("updateMe", { body: { firstName: "Wanjiru" } });
    // A set hour on the city's own clock, when the places (open from 10:00) are open.
    const evening = tomorrowIn(await cityZone(e), "19:30", "22:00");
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...evening } });
    const x = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: saffron.placeId } });
    const y = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: mercato.placeId } });

    // --- Two friends join from the share link's WhatsApp message. -------------------------------
    const amani = waNumber();
    const brian = waNumber();
    await e.say(amani, `JOIN ${plan.linkCode}`, { name: "Amani Demo" });
    await e.say(brian, `JOIN ${plan.linkCode}`, { name: "Brian Demo" });
    expect(e.lastTo(amani)?.text).toContain("Hi Amani, you're in the Dinner plan");
    expect(e.lastTo(amani)?.text).toContain("Reply STOP");
    const members = await e.admin.sql<{ kind: string; joinedVia: string; firstName: string | null }[]>`
      select u.kind, m.joined_via, u.first_name from public.plan_members m join public.users u on u.id = m.user_id
       where m.plan_id = ${plan.id} and m.role = 'member' order by u.first_name`;
    expect(members).toEqual([
      { kind: "guest", joinedVia: "whatsapp", firstName: "Amani" },
      { kind: "guest", joinedVia: "whatsapp", firstName: "Brian" },
    ]);
    // Their numbers are sealed in the database, never plain.
    const contacts = await e.admin.sql<{ phoneEnc: Buffer; userId: string | null }[]>`select phone_enc, user_id from public.whatsapp_contacts`;
    expect(contacts.length).toBeGreaterThanOrEqual(2);
    for (const c of contacts) if (c.phoneEnc) expect(c.phoneEnc.toString("latin1")).not.toContain(amani);
    expect(contacts.filter((c) => c.userId).length).toBeGreaterThanOrEqual(2);

    // --- Votes: the friends tap In / Pass on WhatsApp, the organiser votes in the app. ----------
    const vote = (pitchId: string, v: "in" | "maybe" | "pass") => encodePayload({ action: "vote", planId: plan.id, pitchId, vote: v });
    await e.tap(amani, vote(x.pitch.id, "in"));
    expect(e.lastTo(amani)?.text).toMatch(/in/i);
    await e.tap(amani, vote(y.pitch.id, "pass"));
    await e.tap(brian, vote(x.pitch.id, "in"));
    await e.tap(brian, vote(y.pitch.id, "maybe"));
    const votes = await e.admin.sql<{ via: string }[]>`select via from public.votes where plan_id = ${plan.id}`;
    expect(votes).toHaveLength(4);
    expect(votes.every((v) => v.via === "whatsapp")).toBe(true);
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "love" } });
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: y.pitch.id }, body: { value: "pass" } });

    // Everyone voted on everything: B09's worker locks the Plan with the Huddle engine.
    await e.worker.tick();
    const { result } = await org.client.call("getResult", { params: { planId: plan.id } });
    expect(result.lockedHow).toBe("all_voted");
    expect(result.winningPitchId).toBe(x.pitch.id);

    // --- It's on, on WhatsApp, to everyone still in. --------------------------------------------
    await queue({ name: "its_on", planId: plan.id });
    await e.drain();
    expect(e.lastTo(amani)?.template).toBe("its_on");
    expect(e.lastTo(brian)?.template).toBe("its_on");
    // A vote after the lock is refused politely.
    await e.tap(brian, vote(y.pitch.id, "in"));
    expect(e.lastTo(brian)?.text).toContain("Voting has closed");

    // --- The winning venue claims its page from its own WhatsApp and opts in to bookings. -------
    const manager = await signIn(e);
    const claim = await api(manager, "POST", "/venue-claims", { placeId: saffron.placeId, method: "code", role: "manager", termsVersion: VENUE_TERMS_VERSION, whatsappBookings: true });
    expect(claim.status).toBe(201);
    expect(claim.json.whatsappCode.numberEndsWith).toBe(saffron.digits.slice(-4));
    expect(claim.json.whatsappCode.link).toContain(`wa.me/15550100099?text=CLAIM%20${claim.json.whatsappCode.code}`);
    // Someone else's phone with the code: refused.
    await e.say(amani, `CLAIM ${claim.json.whatsappCode.code}`, { venueLine: true });
    expect(e.lastTo(amani)?.text).toContain("isn't the WhatsApp number on its listing");
    // The venue's own number: verified and opted in.
    await e.say(saffron.digits, `CLAIM ${claim.json.whatsappCode.code}`, { venueLine: true });
    expect(e.lastTo(saffron.digits)?.text).toContain("is confirmed");
    expect(e.lastTo(saffron.digits)?.from).toBe("100000000000009");
    const [vc] = await e.admin.sql<{ status: string }[]>`select status from public.venue_claims where id = ${claim.json.claim.id}`;
    expect(vc!.status).toBe("verified");
    const [staff] = await e.admin.sql<{ role: string }[]>`select role from public.venue_staff where place_id = ${saffron.placeId} and user_id = ${manager.userId}`;
    expect(staff!.role).toBe("manager");
    const [opt] = await e.admin.sql<{ how: string; optedOutAt: Date | null; evidenceRef: string; whatsappNumber: string }[]>`
      select how, opted_out_at, evidence_ref, whatsapp_number from public.venue_messaging_optins where place_id = ${saffron.placeId}`;
    expect(opt).toMatchObject({ how: "claim_flow", optedOutAt: null, whatsappNumber: `+${saffron.digits}` });
    expect(opt!.evidenceRef).toContain(claim.json.claim.id);

    // --- A booking: nothing goes out until the organiser taps Send request. ---------------------
    const w = evening.proposedWindow;
    const slot = new Date(Date.parse(w.start) + 30 * 60_000);
    const [b] = await e.admin.sql<{ id: string }[]>`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, acceptable_window, party_size, table_name, code)
      values (${plan.id}, ${saffron.placeId}, ${org.userId}, 1, 'whatsapp', 'draft', ${slot}, tstzrange(${w.start}::timestamptz, ${w.end}::timestamptz, '[)'),
              3, 'Wanjiru', ${`TNL-${randomUUID().slice(0, 6).toUpperCase()}`})
      returning id`;
    const details = { placeId: saffron.placeId, requestedSlot: slot.toISOString(), windowStart: new Date(w.start).toISOString(), windowEnd: new Date(w.end).toISOString(), partySize: 3, tableName: "Wanjiru", notes: null };
    // Without a tap: refused, nothing sent to the venue.
    const before = e.graph.to(saffron.digits).length;
    await queue({ name: "booking_request", bookingId: b!.id, approvalId: "00000000-0000-4000-8000-000000000000" });
    const refused = await e.drain();
    expect(refused.at(-1)?.outcome).toBe("done");
    expect(e.graph.to(saffron.digits).length).toBe(before);
    // With a tap on different details (6 people, not 3): refused too.
    const wrong = await org.client.call("createApproval", { body: { action: "booking_send", targetTable: "bookings", targetId: b!.id, details: { ...details, partySize: 6 } } });
    await queue({ name: "booking_request", bookingId: b!.id, approvalId: wrong.approval.id });
    await e.drain();
    expect(e.graph.to(saffron.digits).length).toBe(before);
    // The organiser's tap on exactly what is sent: the request goes from the venue number.
    const tap = await org.client.call("createApproval", { body: { action: "booking_send", targetTable: "bookings", targetId: b!.id, details } });
    // Staff pause booking: nothing goes, and the tap is not spent. Lifted, the same tap sends it.
    await pause(e, "venue", saffron.placeId);
    await queue({ name: "booking_request", bookingId: b!.id, approvalId: tap.approval.id });
    await e.drain();
    expect(e.graph.to(saffron.digits).length).toBe(before);
    await lift(e);
    await queue({ name: "booking_request", bookingId: b!.id, approvalId: tap.approval.id });
    await e.drain();
    const req = e.lastTo(saffron.digits)!;
    expect(req.template).toBe("venue_booking_request");
    expect(req.from).toBe("100000000000009");
    // The same tap cannot be used twice.
    await queue({ name: "booking_request", bookingId: b!.id, approvalId: tap.approval.id });
    await e.drain();
    expect(e.graph.to(saffron.digits).filter((m) => (m.body as { template?: { name: string } }).template?.name === "venue_booking_request")).toHaveLength(1);

    // --- The worker restarts mid-booking: the state comes back from the database. ---------------
    await e.restart();
    await e.tapTemplate(saffron.digits, `v1:bk:${b!.id}:yes`, req.messageId, { venueLine: true });
    const [thread] = await e.admin.sql<{ state: string }[]>`select state from public.whatsapp_booking_threads where booking_ref = ${b!.id}`;
    expect(thread!.state).toBe("confirmed");
    expect(e.lastTo(amani)?.template).toBe("booking_confirmed");
    const events = await e.admin.sql<{ type: string }[]>`select type from public.whatsapp_agent_events where booking_ref = ${b!.id} order by id`;
    expect(events.map((x) => x.type)).toEqual(["request_sent", "venue_confirmed"]);

    // --- Delivery status from Meta updates the stored message. ----------------------------------
    const confirmedMsg = e.lastTo(amani)!;
    await e.deliver(e.inbound.useNumber(e.wa.gateway.phoneNumberId).status(confirmedMsg.messageId, amani, "delivered", new Date()));
    await e.drain();
    const [delivered] = await e.admin.sql<{ status: string; templateName: string; costMicroUsd: number }[]>`
      select status, template_name, cost_micro_usd from public.whatsapp_messages where wa_message_id = ${confirmedMsg.messageId}`;
    expect(delivered).toMatchObject({ status: "delivered", templateName: "booking_confirmed" });

    // --- Brian sends STOP: recorded at once, on his account too, and nothing more reaches him. ---
    await e.say(brian, "please stop messaging me");
    expect(e.lastTo(brian)?.text).toMatch(/won't|stop/i);
    const stopped = e.graph.to(brian).length;
    const [brianUser] = await e.admin.sql<{ userId: string }[]>`
      select m.user_id from public.plan_members m join public.users u on u.id = m.user_id where m.plan_id = ${plan.id} and u.first_name = 'Brian'`;
    const [consent] = await e.admin.sql<{ granted: boolean; surface: string }[]>`
      select granted, surface from public.consents where user_id = ${brianUser!.userId} and type = 'whatsapp_reminders' order by at desc limit 1`;
    expect(consent).toEqual({ granted: false, surface: "whatsapp" });
    await e.restart();
    await queue({ name: "plan_reminder", planId: plan.id });
    await e.drain();
    expect(e.graph.to(brian).length).toBe(stopped);
    expect(e.lastTo(amani)?.template).toBe("plan_reminder");

    // --- Amani forwards a poster; after her yes it goes to event_submissions. -------------------
    // A made-up JPEG: the right first bytes, then random ones.
    const posterBytes = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(randomUUID().repeat(4))]);
    const posterHash = createHash("sha256").update(posterBytes).digest("hex");
    e.graph.addMedia("media-poster-1", posterBytes, "image/jpeg");
    e.inbound.useNumber(e.wa.gateway.phoneNumberId);
    await e.deliver(e.inbound.image(amani, "media-poster-1", new Date(), { caption: "Amapiano night Sat, call 0700 000 000", forwarded: true }));
    await e.drain();
    await e.tap(amani, encodePayload({ action: "poster", answer: "yes" }));
    const [sub] = await e.admin.sql<{ channel: string; posterPath: string; consentReusePoster: boolean; payload: { caption: string } }[]>`
      select channel, poster_path, consent_reuse_poster, payload from public.event_submissions where channel = 'whatsapp' and payload ->> 'sha256' = ${posterHash}`;
    expect(sub).toMatchObject({ channel: "whatsapp", consentReusePoster: true });
    expect(sub!.payload.caption).not.toContain("0700 000 000");
    expect(sub!.posterPath).toBe(`posters/${posterHash}.jpg`);
    expect(e.lastTo(amani)?.text).toContain("Thanks");

    // --- The cost meter feeds budget_days. --------------------------------------------------------
    const [budget] = await e.admin.sql<{ capMicroUsd: number; breakerState: string }[]>`
      select cap_micro_usd, breaker_state from public.budget_days where service = 'whatsapp' order by day desc limit 1`;
    expect(budget).toMatchObject({ capMicroUsd: 5_000_000, breakerState: "ok" });

    // --- Nothing the WhatsApp worker queued failed. -----------------------------------------------
    const [failed] = await e.admin.sql<{ n: number }[]>`select count(*)::int as n from public.jobs where kind like 'whatsapp.%' and state = 'failed' and created_at >= ${t0}`;
    expect(failed!.n).toBe(0);
  });

  // The hour this test was red at: its time of day fell before the places open. No winner is right then.
  it("a Plan for 08:30, before the places open, locks with no winner and nothing says It's on", async () => {
    const saffron = await venueWithNumber(e);
    const org = await signIn(e);
    const early = tomorrowIn(await cityZone(e), "08:30", "09:30");
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...early } });
    const x = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: saffron.placeId } });
    const amani = waNumber();
    await e.say(amani, `JOIN ${plan.linkCode}`, { name: "Amani Demo" });
    await e.tap(amani, encodePayload({ action: "vote", planId: plan.id, pitchId: x.pitch.id, vote: "in" }));
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "love" } });
    await e.worker.tick();

    const { result } = await org.client.call("getResult", { params: { planId: plan.id } });
    expect(result.lockedHow).toBe("all_voted");
    expect(result.winningPitchId).toBeNull();
    await queue({ name: "its_on", planId: plan.id });
    await e.drain();
    expect(e.graph.to(amani).filter((m) => (m.body as { template?: { name: string } }).template?.name === "its_on")).toHaveLength(0);
  });
});
