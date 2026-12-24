import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { confirmedBooking, expectError, follow, grantLocation, quick, takesEnv, weightOf, type TakesEnv } from "./helpers";

let env: TakesEnv;
beforeAll(async () => {
  env = await takesEnv();
});
afterAll(async () => {
  await env.close();
});

describe("posting a Take", () => {
  it("posts a quick Take that everyone can read, with its criteria, tags and photos", async () => {
    const me = await env.person();
    const place = await env.place({ category: "food" });
    const { take } = await me.api.call("createTake", {
      body: {
        placeId: place, overall: 4.5, criteria: { food: 5, service: 4, vibe: 3.5, value: 4, authenticity: 5 },
        text: "Tender nyama choma and quick service.", tags: ["live-music"], photos: [{ path: `${me.userId}/plate-1.jpg`, dishTag: "Nyama choma" }],
      },
    });
    expect(take).toMatchObject({ overall: 4.5, mine: true, status: "live", verification: { level: "v0", badge: null }, tags: ["live-music"] });
    expect(take.photos).toEqual([expect.objectContaining({ path: `${me.userId}/plate-1.jpg`, dishTag: "Nyama choma" })]);
    const seen = await env.anon.call("getTake", { params: { takeId: take.id } });
    expect(seen.take).toMatchObject({ id: take.id, mine: false, author: { id: me.userId } });
    const list = await env.anon.call("listPlaceTakes", { params: { placeId: place } });
    expect(list.takes.map((t) => t.id)).toEqual([take.id]);
  });

  it("uses the criteria for the venue type and half steps only", async () => {
    const me = await env.person();
    const bar = await env.place({ category: "drinks" });
    const crit = await env.anon.call("getCriteria", { query: { placeId: bar } });
    expect(crit.criteria.map((c) => c.key)).toEqual(["drinks", "service", "vibe", "value"]);
    const e = await expectError(me.api.call("createTake", quick(bar, 4, { criteria: { food: 4 } })), 400);
    expect(e.message).toMatch(/criteria/);
    await expectError(me.api.call("createTake", quick(bar, 4.25)), 400);
    await expectError(me.api.call("createTake", quick(bar, 0.5)), 400);
    const { take } = await me.api.call("createTake", quick(bar, 3.5, { criteria: { drinks: 4.5, value: 3 } }));
    expect(take.criteria).toEqual({ drinks: 4.5, value: 3 });
  });

  it("refuses unknown shared tags and photos outside the author's own folder", async () => {
    const me = await env.person();
    const place = await env.place();
    await expectError(me.api.call("createTake", quick(place, 4, { tags: ["not-a-real-tag"] })), 400);
    await expectError(me.api.call("createTake", quick(place, 4, { photos: [{ path: `${randomUUID()}/x.jpg` }] })), 400);
    await expectError(me.api.call("createTake", quick(place, 4, { photos: [{ path: `${me.userId}/../x.jpg` }] })), 400);
  });

  it("web guests cannot post Takes", async () => {
    const { signIn } = await import("../../../../test/helpers");
    const g = await signIn(env, { guest: "Wanja" });
    const { takesClient } = await import("./helpers");
    await expectError(takesClient(env, { token: g.token }).call("createTake", quick(await env.place())), 403, "guest_not_allowed");
  });
});

describe("limits", () => {
  it("allows 5 Takes a day, deleted ones counted, then says when to try again", async () => {
    const me = await env.person();
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push((await me.api.call("createTake", quick(await env.place()))).take.id);
    await me.api.call("deleteTake", { params: { takeId: ids[0]! } });
    const e = await expectError(me.api.call("createTake", quick(await env.place())), 429, "rate_limited");
    expect(e.retryAfterSeconds).toBeGreaterThan(86_000);
    // A day later the oldest no longer counts.
    await env.admin.sql`update public.takes set created_at = now() - interval '25 hours' where id = ${ids[0]!}`;
    await me.api.call("createTake", quick(await env.place()));
  });

  it("allows one Take per place per 30 days; edits are fine", async () => {
    const me = await env.person();
    const place = await env.place();
    const { take } = await me.api.call("createTake", quick(place, 3));
    const e = await expectError(me.api.call("createTake", quick(place, 5)), 409, "conflict");
    expect(e.message).toMatch(/Edit that one/);
    const edited = await me.api.call("updateTake", { params: { takeId: take.id }, body: { overall: 5, text: "Better the second time." } });
    expect(edited.take).toMatchObject({ overall: 5, text: "Better the second time." });
    expect(edited.take.editedAt).not.toBeNull();
    // An older Take no longer counts.
    await env.admin.sql`update public.takes set created_at = now() - interval '31 days' where id = ${take.id}`;
    await me.api.call("createTake", quick(place, 5));
  });

  it("lets the person post again after Undo or Delete, and still stops a second live one", async () => {
    const me = await env.person();
    const place = await env.place();
    const { take } = await me.api.call("createTake", quick(place, 3));
    await me.api.call("deleteTake", { params: { takeId: take.id } });
    await me.api.call("createTake", quick(place, 5));
    const e = await expectError(me.api.call("createTake", quick(place, 4)), 409, "conflict");
    expect(e.message).toMatch(/Edit that one/);
  });

  it("does not let delete-and-post get round a hidden Take", async () => {
    const me = await env.person();
    const place = await env.place();
    const { take } = await me.api.call("createTake", quick(place, 1, { text: "Ring 0712 000 222 for tables" }));
    expect(take.status).toBe("hidden_pending");
    await me.api.call("deleteTake", { params: { takeId: take.id } });
    const e = await expectError(me.api.call("createTake", quick(place, 1)), 409, "conflict");
    expect(e.message).toMatch(/was hidden/);
    expect(e.message).not.toMatch(/Edit that one/);
    await env.admin.sql`update public.takes set created_at = now() - interval '31 days' where id = ${take.id}`;
    await me.api.call("createTake", quick(place, 1));
  });

  it("does not let delete-and-post get round a report that is still open", async () => {
    const me = await env.person();
    const reader = await env.person();
    const mo = await env.staff("moderator");
    const place = await env.place();
    const { take } = await me.api.call("createTake", quick(place, 1, { text: "The waiter was rude to us." }));
    const { report } = await reader.api.call("createReport", { body: { targetType: "take", targetId: take.id, reason: "fake" } });
    await me.api.call("deleteTake", { params: { takeId: take.id } });
    const e = await expectError(me.api.call("createTake", quick(place, 1)), 409, "conflict");
    expect(e.message).toBe("Our team is still checking your last Take here.");
    await env.admin.sql`update public.reports set status = 'reviewing' where id = ${report.id}`;
    await expectError(me.api.call("createTake", quick(place, 1)), 409, "conflict");
    // Once the team has closed the report, the plain Undo rule applies again.
    await mo.api.call("staffDecideReport", { params: { reportId: report.id }, body: { version: await env.seen(report.id), action: "dismiss", reason: "Item gone" } });
    await me.api.call("createTake", quick(place, 1));
  });

  it("lets the person post again when only the system filed a report on the deleted Take", async () => {
    const me = await env.person();
    const place = await env.place();
    const { take } = await me.api.call("createTake", quick(place, 2, { isSafetyReport: true }));
    const [filed] = await env.admin.sql`select source, status from public.reports where target_table = 'takes' and target_id = ${take.id}`;
    expect(filed).toMatchObject({ source: "auto", status: "open" });
    await me.api.call("deleteTake", { params: { takeId: take.id } });
    await me.api.call("createTake", quick(place, 2));
  });

  it("counts an event the same way, and only once it has started", async () => {
    const me = await env.person();
    const venue = await env.place({ category: "nightlife" });
    const later = await env.event(venue, 5);
    await expectError(me.api.call("createTake", { body: { eventId: later, overall: 4 } }), 409);
    const started = await env.event(venue, -1);
    const crit = await env.anon.call("getCriteria", { query: { eventId: started } });
    expect(crit.set).toBe("event");
    const { take } = await me.api.call("createTake", { body: { eventId: started, overall: 4, criteria: { performance: 5, crowd: 4 } } });
    expect(take.target).toEqual({ kind: "event", eventId: started });
    await expectError(me.api.call("createTake", { body: { eventId: started, overall: 2 } }), 409);
    const list = await env.anon.call("listEventTakes", { params: { eventId: started } });
    expect(list.takes).toHaveLength(1);
  });
});

describe("owners and staff cannot review their own venue", () => {
  it("refuses venue staff, the claimant and a verified claim; and competitors within 1 km", async () => {
    const owner = await env.person();
    const manager = await env.person();
    const claimant = await env.person();
    const own = await env.place({ category: "food", lat: -1.265, lng: 36.8, claimedBy: owner.userId });
    await env.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${own}, ${manager.userId}, 'manager')`;
    const other = await env.place({ category: "food", lat: -1.2, lng: 36.9 });
    await env.admin.sql`insert into public.venue_claims (place_id, user_id, method, status, terms_version)
                        values (${other}, ${claimant.userId}, 'code', 'verified', 'v1')`;
    await expectError(owner.api.call("createTake", quick(own)), 403, "forbidden");
    await expectError(manager.api.call("createTake", quick(own)), 403, "forbidden");
    await expectError(claimant.api.call("createTake", quick(other)), 403, "forbidden");
    // A restaurant 500 m away competes; a bar there does not; a restaurant 5 km away does not.
    const nearRestaurant = await env.place({ category: "food", lat: -1.2695, lng: 36.8 });
    const nearBar = await env.place({ category: "drinks", lat: -1.2695, lng: 36.8 });
    const farRestaurant = await env.place({ category: "food", lat: -1.31, lng: 36.8 });
    const e = await expectError(manager.api.call("createTake", quick(nearRestaurant)), 403);
    expect(e.message).toMatch(/competing/);
    await manager.api.call("createTake", quick(nearBar));
    await manager.api.call("createTake", quick(farRestaurant));
  });

  it("refuses the venue's staff on an event at their venue", async () => {
    const owner = await env.person();
    const venue = await env.place({ category: "nightlife", claimedBy: owner.userId });
    const ev = await env.event(venue, -2);
    await expectError(owner.api.call("createTake", { body: { eventId: ev, overall: 5 } }), 403);
  });
});

describe("verification and weights", () => {
  it("weighs unverified 1x, location 2x, booking 3x", async () => {
    const me = await env.person();
    const a = await env.place();
    const t0 = (await me.api.call("createTake", quick(a))).take;
    expect(t0.verification.level).toBe("v0");
    expect(await weightOf(env, t0.id)).toBe(1);

    const b = await env.place({ hours: null });
    await grantLocation(env, me.userId);
    const [lat, lng] = (await env.admin.sql<{ lat: number; lng: number }[]>`
      select extensions.st_y(location::extensions.geometry) as lat, extensions.st_x(location::extensions.geometry) as lng
        from public.places where id = ${b}`).map((r) => [r.lat, r.lng])[0]!;
    const chk = await me.api.call("createLocationCheck", { body: { placeId: b, location: { lat: lat!, lng: lng! }, accuracyM: 15 } });
    expect(chk.check).toMatchObject({ passed: true, why: null });
    const t1 = (await me.api.call("createTake", quick(b))).take;
    expect(t1.verification).toEqual({ level: "v1", badge: "Visited" });
    expect(await weightOf(env, t1.id)).toBe(2);

    const c = await env.place();
    await confirmedBooking(env, c, me.userId);
    const t2 = (await me.api.call("createTake", quick(c))).take;
    expect(t2.verification).toEqual({ level: "v2", badge: "Booked with Plansy" });
    expect(await weightOf(env, t2.id)).toBe(3);
    const [ev] = await env.admin.sql<{ e: Record<string, string> }[]>`select verification_evidence as e from public.takes where id = ${t2.id}`;
    expect(Object.keys(ev!.e)).toEqual(["booking_id"]);
  });

  it("gives no booking badge for a booking only the user said was confirmed, or a cancelled one", async () => {
    const me = await env.person();
    const p = await env.place();
    await confirmedBooking(env, p, me.userId, { confirmedBy: "user_reported" });
    const q = await env.place();
    await confirmedBooking(env, q, me.userId, { state: "cancelled_by_venue" });
    expect((await me.api.call("createTake", quick(p))).take.verification.level).toBe("v0");
    expect((await me.api.call("createTake", quick(q))).take.verification.level).toBe("v0");
  });

  it("counts a plan member's booking for everyone who went", async () => {
    const organiser = await env.person();
    const friend = await env.person();
    const place = await env.place();
    const [plan] = await env.admin.sql<{ id: string }[]>`
      insert into public.plans (organiser_id, occasion, plan_date, proposed_window)
      values (${organiser.userId}, 'dinner', current_date - 1, tstzrange(now() - interval '26 hours', now() - interval '22 hours'))
      returning id`;
    const maybe = await env.person();
    const late = await env.person();
    const lateAnswer = await env.person();
    await env.admin.sql`insert into public.plan_members (plan_id, user_id, state, created_at, answered_at) values
      (${plan!.id}, ${friend.userId}, 'in', now() - interval '30 hours', now() - interval '29 hours'),
      (${plan!.id}, ${maybe.userId}, 'maybe', now() - interval '30 hours', now() - interval '29 hours'),
      (${plan!.id}, ${late.userId}, 'in', now(), now()),
      (${plan!.id}, ${lateAnswer.userId}, 'in', now() - interval '30 hours', now())`;
    const b = await confirmedBooking(env, place, organiser.userId);
    await env.admin.sql`update public.bookings set plan_id = ${plan!.id}, party_size = 2 where id = ${b}`;
    const { take } = await friend.api.call("createTake", quick(place, 4, { planId: plan!.id }));
    expect(take.verification.level).toBe("v2");
    // "Maybe" is not "went"; joining after the booked time is not going either.
    expect((await maybe.api.call("createTake", quick(place, 4))).take.verification.level).toBe("v0");
    expect((await late.api.call("createTake", quick(place, 4))).take.verification.level).toBe("v0");
    // Invited in time but said "in" only after the night: not going either.
    expect((await lateAnswer.api.call("createTake", quick(place, 4))).take.verification.level).toBe("v0");
    // Two seats: the organiser's Take is the second and last one the booking backs.
    expect((await organiser.api.call("createTake", quick(place, 4))).take.verification.level).toBe("v2");
    const third = await env.person();
    await env.admin.sql`insert into public.plan_members (plan_id, user_id, state, created_at, answered_at) values (${plan!.id}, ${third.userId}, 'in', now() - interval '30 hours', now() - interval '29 hours')`;
    expect((await third.api.call("createTake", quick(place, 4))).take.verification.level).toBe("v0");
  });

  it("gives no booking badge before the booked time", async () => {
    const me = await env.person();
    const p = await env.place();
    await confirmedBooking(env, p, me.userId, { hoursAgo: -0.5 });
    expect((await me.api.call("createTake", quick(p))).take.verification.level).toBe("v0");
  });

  it("weighs a new account little for 30 days; the stored weight never shows the author's trust", async () => {
    const fresh = await env.person({ ageDays: 3 });
    const t = (await fresh.api.call("createTake", quick(await env.place()))).take;
    expect(await weightOf(env, t.id)).toBe(0.25);
    const shady = await env.person({ trust: 0.1 });
    const s = (await shady.api.call("createTake", quick(await env.place()))).take;
    const trusted = await env.person({ trust: 0.95 });
    const u = (await trusted.api.call("createTake", quick(await env.place()))).take;
    expect([await weightOf(env, s.id), await weightOf(env, u.id)]).toEqual([1, 1]);
    // It still shows: no hidden section for low-trust Takes.
    expect((await env.anon.call("getTake", { params: { takeId: s.id } })).take.status).toBe("live");
  });

  it("lifts the level on edit when a booking is confirmed later, never lowers it", async () => {
    const me = await env.person();
    const place = await env.place();
    const { take } = await me.api.call("createTake", quick(place));
    await confirmedBooking(env, place, me.userId, { hoursAgo: 2 });
    const edited = await me.api.call("updateTake", { params: { takeId: take.id }, body: { text: "Booked again, still good." } });
    expect(edited.take.verification.level).toBe("v2");
    expect(await weightOf(env, take.id)).toBe(3);
  });
});

describe("location checks", () => {
  it("needs the location consent, and keeps only the result", async () => {
    const me = await env.person();
    const place = await env.place({ lat: -1.25, lng: 36.8, hours: { "0": ["00:00-00:00"], "1": ["00:00-00:00"], "2": ["00:00-00:00"], "3": ["00:00-00:00"], "4": ["00:00-00:00"], "5": ["00:00-00:00"], "6": ["00:00-00:00"] } });
    await expectError(me.api.call("createLocationCheck", { body: { placeId: place, location: { lat: -1.25, lng: 36.8 }, accuracyM: 10 } }), 403, "consent_needed");
    await grantLocation(env, me.userId);
    const far = await me.api.call("createLocationCheck", { body: { placeId: place, location: { lat: -1.3, lng: 36.8 }, accuracyM: 10 } });
    expect(far.check).toMatchObject({ passed: false, why: "too_far", validUntil: null });
    const vague = await me.api.call("createLocationCheck", { body: { placeId: place, location: { lat: -1.25, lng: 36.8 }, accuracyM: 900 } });
    expect(vague.check.why).toBe("inaccurate");
    expect(far.check.id).toBeNull();
    const near = await me.api.call("createLocationCheck", { body: { placeId: place, location: { lat: -1.2502, lng: 36.8001 }, accuracyM: 10 } });
    expect(near.check.passed).toBe(true);
    // Failed checks are not kept.
    expect(await env.admin.sql`select passed from public.take_location_checks where user_id = ${me.userId}`).toEqual([{ passed: true }]);
    // Withdrawing the consent stops a passed check from counting.
    await env.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface) values (${me.userId}, 'location', false, 'v1', 'test')`;
    expect((await me.api.call("createTake", quick(place))).take.verification.level).toBe("v0");
    const cols = await env.admin.sql<{ c: string }[]>`
      select column_name as c from information_schema.columns where table_schema = 'public' and table_name = 'take_location_checks'`;
    expect(cols.map((c) => c.c).sort()).toEqual(["checked_at", "created_at", "hours_known", "id", "passed", "place_id", "updated_at", "user_id"]);
  });

  it("counts for an event only inside the event's own window", async () => {
    const me = await env.person();
    await grantLocation(env, me.userId);
    const venue = await env.place({ category: "nightlife" });
    const ev = await env.event(venue, -1);
    await env.admin.sql`insert into public.take_location_checks (user_id, place_id, passed, checked_at)
                        values (${me.userId}, ${venue}, true, now() - interval '5 days')`;
    expect((await me.api.call("createTake", { body: { eventId: ev, overall: 4 } })).take.verification.level).toBe("v0");
    const ev2 = await env.event(venue, -2);
    await env.admin.sql`insert into public.take_location_checks (user_id, place_id, passed, checked_at)
                        values (${me.userId}, ${venue}, true, now() - interval '30 minutes')`;
    const t = (await me.api.call("createTake", { body: { eventId: ev2, overall: 4 } })).take;
    expect(t.verification.level).toBe("v1");
    const [ev3] = await env.admin.sql<{ e: Record<string, string> }[]>`select verification_evidence as e from public.takes where id = ${t.id}`;
    expect(ev3!.e).toEqual({ location_check: "pass" });
  });

  it("fails while the venue is closed, by hours checked in the last 7 days", async () => {
    const me = await env.person();
    await grantLocation(env, me.userId);
    const closed = await env.place({ lat: -1.25, lng: 36.81, hours: { "0": ["03:00-03:01"] }, verifiedDaysAgo: 2 });
    const r = await me.api.call("createLocationCheck", { body: { placeId: closed, location: { lat: -1.25, lng: 36.81 }, accuracyM: 5 } });
    expect(r.check).toMatchObject({ passed: false, why: "closed" });
  });

  it("does not turn a visit away on hours older than 7 days, or never checked", async () => {
    const me = await env.person();
    await grantLocation(env, me.userId);
    for (const verifiedDaysAgo of [8, undefined]) {
      const old = await env.place({ lat: -1.26, lng: 36.82, hours: { "0": ["03:00-03:01"] }, verifiedDaysAgo });
      const r = await me.api.call("createLocationCheck", { body: { placeId: old, location: { lat: -1.26, lng: 36.82 }, accuracyM: 5 } });
      expect(r.check).toMatchObject({ passed: true, why: null });
    }
  });
});

describe("ratings", () => {
  it("shows New on Plansy under 5 Takes, then the weighted number with counts and spread", async () => {
    const place = await env.place();
    const people = await Promise.all([1, 2, 3, 4, 5].map(() => env.person()));
    const scores = [5, 4, 4, 3, 2];
    for (let i = 0; i < 4; i++) await people[i]!.api.call("createTake", quick(place, scores[i]!));
    const early = await env.anon.call("getPlaceRatings", { params: { placeId: place } });
    expect(early.tonightly).toMatchObject({ state: "new", label: "New on Plansy", rating: null, count: 4, criteria: [] });
    const [st] = await env.admin.sql<{ r: number | null }[]>`select tonightly_rating as r from public.place_stats where place_id = ${place}`;
    expect(st!.r).toBeNull();

    // The fifth is backed by a booking: it counts 3x.
    await confirmedBooking(env, place, people[4]!.userId);
    await people[4]!.api.call("createTake", quick(place, scores[4]!));
    const r = await env.anon.call("getPlaceRatings", { params: { placeId: place } });
    // (5 + 4 + 4 + 3 + 2*3) / 7 = 3.14
    expect(r.tonightly).toMatchObject({ state: "rated", rating: 3.1, count: 5, label: "3.1 from 5 Takes", verifiedShare: 0.2 });
    expect(r.tonightly.byLevel).toEqual({ v0: 4, v1: 0, v2: 1, v3: 0 });
    expect(r.tonightly.spread).toEqual({ "1": 0, "2": 1, "3": 1, "4": 2, "5": 1 });
    expect(r.friends).toBeNull();
    expect(r.removedForRules).toBeNull();
    expect(r.howRatingsWork).toMatch(/never mixed/);

    // A signed-in viewer who follows two of the authors gets a Friends row.
    const viewer = await env.person();
    await follow(env, viewer.userId, people[0]!.userId);
    await follow(env, viewer.userId, people[3]!.userId);
    const mine = await viewer.api.call("getPlaceRatings", { params: { placeId: place } });
    expect(mine.friends).toEqual({ rating: 4, count: 2 });
    const net = await viewer.api.call("listPlaceTakes", { params: { placeId: place }, query: { view: "network" } });
    expect(net.takes).toHaveLength(2);
    await expectError(env.anon.call("listPlaceTakes", { params: { placeId: place }, query: { view: "network" } }), 401);
  });

  it("leaves authors under the trust line out of the number, and counts low trust for less", async () => {
    const place = await env.place();
    const ok = await Promise.all([1, 2, 3, 4, 5].map(() => env.person()));
    for (const p of ok) await p.api.call("createTake", quick(place, 4));
    const bad = await env.person({ trust: 0.05 });
    await bad.api.call("createTake", quick(place, 1));
    const r = await env.anon.call("getPlaceRatings", { params: { placeId: place } });
    expect(r.tonightly.rating).toBe(4);
    expect(r.tonightly.count).toBe(6);
    // Trust 0.25 counts half: (5 x 4 + 0.5 x 1) / 5.5 = 3.73
    const low = await env.person({ trust: 0.25 });
    await low.api.call("createTake", quick(place, 1));
    const r2 = await env.anon.call("getPlaceRatings", { params: { placeId: place } });
    expect(r2.tonightly.rating).toBe(3.7);
  });

  it("lists tags from Takes on the place page and drops them when the Takes go", async () => {
    const me = await env.person();
    const place = await env.place();
    const { take } = await me.api.call("createTake", quick(place, 4, { tags: ["rooftop"] }));
    const rows = await env.admin.sql`select 1 from public.place_tags pt join public.tags t on t.id = pt.tag_id
                                     where pt.place_id = ${place} and t.slug = 'rooftop' and pt.origin = 'takes'`;
    expect(rows).toHaveLength(1);
    await me.api.call("deleteTake", { params: { takeId: take.id } });
    const gone = await env.admin.sql`select 1 from public.place_tags where place_id = ${place} and origin = 'takes'`;
    expect(gone).toHaveLength(0);
  });
});

describe("outside ratings (plan/19 row 2.7)", () => {
  const VENDOR = "vendor.ps207";
  const sql = () => env.admin.sql;

  /** A live place in Kenya with a vendor rating, six excerpts and, if asked, a stored Google place ID. */
  async function outsidePlace(opts: { googleId?: string } = {}) {
    const place = await env.place();
    await sql()`update public.places set country = 'KE' where id = ${place}`;
    await sql()`insert into public.sources (key, type, name, url_or_handle, licence_class)
                values (${VENDOR}, 'vendor', 'Test vendor (ps207)', 'vendor.ps207.example', 'vendor') on conflict (key) do nothing`;
    const [s] = await sql()<{ id: string }[]>`select id from public.sources where key = ${VENDOR}`;
    await sql()`insert into public.place_ratings_external (place_id, source_id, rating, rating_count, as_of)
                values (${place}, ${s!.id}, 4.4, 1210, '2026-11-12')`;
    await sql()`insert into public.place_review_excerpts (place_id, source_id, body, rating, review_date, market)
                select ${place}::uuid, ${s!.id}::uuid, 'Test excerpt ' || n, 4, date '2026-11-01' + n, 'KE' from generate_series(1, 6) n`;
    if (opts.googleId) {
      await sql()`insert into public.place_external_ids (place_id, system, external_id) values (${place}, 'google', ${opts.googleId})`;
    }
    return place;
  }
  const googleId = () => `ChIJps207${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const setFlag = (scope: string, key: string, on: boolean) =>
    sql()`insert into public.app_config (scope, key, value) values (${scope}, ${key}, ${sql().json(on)})
          on conflict (scope, key) do update set value = excluded.value`;
  const ratings = (place: string) => env.anon.call("getPlaceRatings", { params: { placeId: place } });

  /** Runs `fn` with vendor data switched on, then puts every switch back as it was. */
  async function withVendorOn(fn: () => Promise<void>, text = false) {
    const before = await sql()<{ scope: string; key: string; value: unknown }[]>`
      select scope, key, value from public.app_config
       where (scope = 'global' and key = 'vendor_sources') or (scope = 'country:KE' and key = 'vendor_review_text')`;
    try {
      await setFlag("global", "vendor_sources", true);
      await setFlag("country:KE", "vendor_review_text", text);
      await fn();
    } finally {
      for (const b of before) {
        await sql()`update public.app_config set value = ${sql().json(b.value as never)} where scope = ${b.scope} and key = ${b.key}`;
      }
      await sql()`update public.sources set paused = false where key = ${VENDOR}`;
      await sql()`update public.sources set paused = false, opted_out = false where key = 'google'`;
    }
  }

  it("switches off (the default): no outside number or text, and the Google Maps link from a stored Google place ID", async () => {
    const id = googleId();
    const place = await outsidePlace({ googleId: id });
    const r = await ratings(place);
    expect(r.outside).toBeNull();
    expect(r.reviewsLink).toEqual({
      text: "Read reviews on Google Maps",
      source: "Google Maps",
      url: expect.stringMatching(new RegExp(`^https://www\\.google\\.com/maps/search/\\?api=1&query=.+&query_place_id=${id}$`)),
    });
    expect(JSON.stringify(r)).not.toMatch(/Test excerpt|1210|4\.4/);
  });

  it("no Google place ID stored: no link; a vendor or fixture ID is never sent to Google", async () => {
    const place = await outsidePlace();
    await sql()`insert into public.place_external_ids (place_id, system, external_id) values (${place}, ${VENDOR}, ${googleId()})`;
    await sql()`insert into public.place_external_ids (place_id, system, external_id) values (${place}, 'fixture-vendor', ${`fxv-${randomUUID().slice(0, 8)}`})`;
    const r = await ratings(place);
    expect(r.outside).toBeNull();
    expect(r.reviewsLink).toBeNull();
  });

  it("vendor data on, review text off: the number with its source, but no excerpts", async () => {
    const id = googleId();
    const place = await outsidePlace({ googleId: id });
    await withVendorOn(async () => {
      const r = await ratings(place);
      expect(r.outside).toMatchObject({ source: VENDOR, label: "Google", via: "third-party data", rating: 4.4, count: 1210, checkedOn: "2026-11-12", excerpts: [] });
      expect(r.outside!.moreUrl).toContain(`query_place_id=${id}`);
    });
  });

  it("review text on: at most five credited excerpts, never a reviewer's name", async () => {
    const place = await outsidePlace();
    await withVendorOn(async () => {
      const r = await ratings(place);
      expect(r.outside!.excerpts).toHaveLength(5);
      expect(r.outside!.excerpts[0]).toEqual({ author: "A Google Maps reviewer", text: "Test excerpt 6", rating: 4, date: "2026-11-07" });
      expect(Object.keys(r.outside!.excerpts[0]!).sort()).toEqual(["author", "date", "rating", "text"]);
      // No stored Google place ID: the row carries no Google link built from the vendor's ID.
      expect(r.outside!.moreUrl).toBeNull();
    }, true);
  });

  it("a paused source gives neither a number nor a link", async () => {
    const place = await outsidePlace({ googleId: googleId() });
    await withVendorOn(async () => {
      await sql()`update public.sources set paused = true where key = ${VENDOR}`;
      await sql()`update public.sources set paused = true where key = 'google'`;
      const r = await ratings(place);
      expect(r.outside).toBeNull();
      expect(r.reviewsLink).toBeNull();
      await sql()`update public.sources set paused = false where key = 'google'`;
      await sql()`update public.sources set opted_out = true where key = 'google'`;
      expect((await ratings(place)).reviewsLink).toBeNull();
    });
  });

  it("outside numbers never change the Takes or Friends numbers", async () => {
    const place = await outsidePlace();
    const people = await Promise.all([1, 2, 3, 4, 5].map(() => env.person()));
    for (const p of people) await p.api.call("createTake", quick(place, 2));
    const viewer = await env.person();
    await follow(env, viewer.userId, people[0]!.userId);
    const off = await viewer.api.call("getPlaceRatings", { params: { placeId: place } });
    await withVendorOn(async () => {
      const on = await viewer.api.call("getPlaceRatings", { params: { placeId: place } });
      expect(on.outside!.rating).toBe(4.4);
      expect(on.tonightly).toEqual(off.tonightly);
      expect(on.tonightly.rating).toBe(2);
      expect(on.friends).toEqual({ rating: 2, count: 1 });
      expect(on.friends).toEqual(off.friends);
    }, true);
  });
});

describe("privacy and visibility", () => {
  it("follows the author's privacy setting and blocks", async () => {
    const author = await env.person();
    const viewer = await env.person();
    const place = await env.place();
    const { take } = await author.api.call("createTake", quick(place));
    await env.admin.sql`insert into public.user_profiles (user_id, privacy)
                        values (${author.userId}, '{"visits":"friends","takes":"friends","plans":"friends","hide_from_search":false}')
                        on conflict (user_id) do update set privacy = excluded.privacy`;
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    expect((await env.anon.call("listUserTakes", { params: { userId: author.userId } })).takes).toHaveLength(0);
    await follow(env, viewer.userId, author.userId, true);
    expect((await viewer.api.call("getTake", { params: { takeId: take.id } })).take.id).toBe(take.id);
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${author.userId}, ${viewer.userId})`;
    await expectError(viewer.api.call("getTake", { params: { takeId: take.id } }), 404);
    // The author always sees their own.
    expect((await author.api.call("listMyTakes")).takes.map((t) => t.id)).toContain(take.id);
    // Staff on the app routes see what everyone sees: privacy settings and blocks hold for them.
    const mod = await env.staff("moderator");
    await expectError(mod.api.call("getTake", { params: { takeId: take.id } }), 404);
    expect((await mod.api.call("listPlaceTakes", { params: { placeId: place } })).takes).toHaveLength(0);
    await follow(env, mod.userId, author.userId);
    expect((await mod.api.call("getPlaceRatings", { params: { placeId: place } })).friends).toBeNull();
  });

  it("shows a former user's Take without a name", async () => {
    const author = await env.person();
    const { take } = await author.api.call("createTake", quick(await env.place()));
    await env.admin.sql`update public.takes set author_id = null, former_user = true where id = ${take.id}`;
    const seen = await env.anon.call("getTake", { params: { takeId: take.id } });
    expect(seen.take).toMatchObject({ author: null, formerUser: true });
  });

  it("deletes the draft (and its voice note) when the Take is posted", async () => {
    const me = await env.person();
    const [d] = await env.admin.sql<{ id: string }[]>`
      insert into public.take_drafts (author_id, draft_text, audio_path) values (${me.userId}, 'draft', ${`${me.userId}/note.m4a`}) returning id`;
    await me.api.call("createTake", quick(await env.place(), 4, { draftId: d!.id }));
    expect(await env.admin.sql`select 1 from public.take_drafts where id = ${d!.id}`).toHaveLength(0);
    expect(await env.admin.sql`select 1 from public.storage_deletions where path = ${`${me.userId}/note.m4a`}`).toHaveLength(1);
  });

  it("pages the lists", async () => {
    const place = await env.place();
    const people = await Promise.all([1, 2, 3].map(() => env.person()));
    for (const p of people) await p.api.call("createTake", quick(place));
    const first = await env.anon.call("listPlaceTakes", { params: { placeId: place }, query: { limit: 2 } });
    expect(first.takes).toHaveLength(2);
    const second = await env.anon.call("listPlaceTakes", { params: { placeId: place }, query: { limit: 2, before: first.nextBefore! } });
    expect(second.takes).toHaveLength(1);
    expect(second.nextBefore).toBeNull();
  });
});

describe("phone numbers are hidden until checked", () => {
  it("hides a Take with a phone number, tells the author, and brings it back when the number goes", async () => {
    const me = await env.person();
    const place = await env.place();
    const { take } = await me.api.call("createTake", quick(place, 2, { text: "Manager was rude, call him on 0712 345 678" }));
    expect(take.status).toBe("hidden_pending");
    await expectError(env.anon.call("getTake", { params: { takeId: take.id } }), 404);
    const n = await me.api.call("listMyNotices");
    expect(n.notices[0]).toMatchObject({ targetType: "take", targetId: take.id, auto: true, action: "hide", appeal: { state: "none", canAppeal: true } });
    expect(n.notices[0]!.message).toMatch(/phone number/);
    const fixed = await me.api.call("updateTake", { params: { takeId: take.id }, body: { text: "Manager was rude." } });
    expect(fixed.take.status).toBe("live");
    expect((await me.api.call("listMyNotices")).notices[0]!.appeal.state).toBe("closed");
    const open = await env.admin.sql`select 1 from public.reports where target_id = ${take.id} and status in ('open', 'reviewing')`;
    expect(open).toHaveLength(0);
  });

  it("lists the shared tags for the composer", async () => {
    const tags = await env.anon.call("listTags");
    const all = tags.groups.flatMap((g) => g.tags.map((t) => t.slug));
    expect(all).toContain("live-music");
  });
});
