import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Db, codeOf, expectOk, fixtures, pxrepMigrations } from "./harness.ts";

const db = new Db();
beforeAll(() => db.open());
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

describe("places, merges and splits (X2)", () => {
  it("a staff edit beats the vendor's value; the venue's own answer still beats ours", async () => {
    expectOk(await db.act("curator", "place.edit", { placeId: db.world.place, changes: { phone: "+254700000123", lat: -1.27, lng: 36.81 }, reason: "Called the venue" }));
    expect((await db.one<{ phone: string }>(`select phone from public.places where id = $1`, [db.world.place])).phone).toBe("+254700000123");
    const venueSrc = (await db.one<{ id: string }>(`select id from public.sources where key = 'venue'`)).id;
    await db.q(`insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence)
                values ($1, 'phone', '"+254700000456"', $2, 'venue', 1)`, [db.world.place, venueSrc]);
    await db.q(`select private.recompute_place_fields($1)`, [db.world.place]);
    expect((await db.one<{ phone: string }>(`select phone from public.places where id = $1`, [db.world.place])).phone).toBe("+254700000456");
    const log = await db.audit("admin.place.edit", db.world.place);
    expect(log[0]!.detail).toMatchObject({ reason: "Called the venue", staff_role: "curator" });
  });

  it("refuses unknown fields, wrong types and emptying a value", async () => {
    expect(codeOf(await db.act("curator", "place.edit", { placeId: db.world.place, changes: { claimed_by: randomUUID() } }))).toBe("invalid");
    expect(codeOf(await db.act("curator", "place.edit", { placeId: db.world.place, changes: { price_band: "lots" } }))).toBe("invalid");
    expect(codeOf(await db.act("curator", "place.edit", { placeId: db.world.place, changes: { website: null } }))).toBe("invalid");
    expect(codeOf(await db.act("curator", "place.edit", { placeId: db.world.place, changes: { lat: 1 } }))).toBe("invalid");
    expect(codeOf(await db.act("curator", "place.edit", { placeId: randomUUID(), changes: { website: "https://x.example.test" } }))).toBe("not_found");
  });

  it("merge hides the duplicate and moves its outside IDs; the split puts everything back", async () => {
    await db.q(`insert into public.place_external_ids (place_id, system, external_id) values ($1, 'osm', 'node/fixture-1')`, [db.world.place2]);
    const m = expectOk(await db.act("curator", "merge.create", { kind: "place", keptId: db.world.place, mergedId: db.world.place2, reason: "Same venue" }));
    expect((await db.one<{ listing_status: string }>(`select listing_status from public.places where id = $1`, [db.world.place2])).listing_status).toBe("hidden");
    expect((await db.one<{ place_id: string }>(`select place_id from public.place_external_ids where external_id = 'node/fixture-1'`)).place_id).toBe(db.world.place);
    expect(codeOf(await db.act("curator", "merge.create", { kind: "place", keptId: db.world.place, mergedId: db.world.place2, reason: "Again" }))).toBe("conflict");
    expect(codeOf(await db.act("curator", "merge.create", { kind: "place", keptId: db.world.place2, mergedId: db.world.place, reason: "Backwards" }))).toBe("conflict");
    expectOk(await db.act("curator2", "merge.undo", { mergeId: m.merge_id, reason: "Two venues on one street" }));
    expect((await db.one<{ listing_status: string }>(`select listing_status from public.places where id = $1`, [db.world.place2])).listing_status).toBe("live");
    expect((await db.one<{ place_id: string }>(`select place_id from public.place_external_ids where external_id = 'node/fixture-1'`)).place_id).toBe(db.world.place2);
    expect(codeOf(await db.act("curator", "merge.undo", { mergeId: m.merge_id, reason: "Again" }))).toBe("conflict");
  });

  it("hide, restore and remove a listing; removal leaves a warehouse tombstone", async () => {
    expect(codeOf(await db.act("curator", "listing.status", { table: "places", id: db.world.place, status: "hidden" }))).toBe("invalid");
    expectOk(await db.act("curator", "listing.status", { table: "places", id: db.world.place, status: "hidden", reason: "Checking" }));
    expect(codeOf(await db.act("curator", "listing.status", { table: "places", id: db.world.place, status: "hidden", reason: "Again" }))).toBe("conflict");
    expectOk(await db.act("curator", "listing.status", { table: "events", id: db.world.event, status: "removed", reason: "Fake event" }));
    expect(await db.q(`select 1 from public.warehouse_tombstones where target_id = $1 and kind = 'event'`, [db.world.event])).toHaveLength(1);
  });
});

describe("events and the recurring table (X3)", () => {
  it("marks an event cancelled; the history row names the staff member", async () => {
    expectOk(await db.act("curator", "event.edit", { eventId: db.world.event, changes: { status: "cancelled" }, reason: "Organiser posted" }));
    expect((await db.one<{ status: string }>(`select status from public.events where id = $1`, [db.world.event])).status).toBe("cancelled");
    const h = await db.q<{ changed_by: string }>(`select changed_by from public.events_history where row_id = $1 order by valid_to desc limit 1`, [db.world.event]);
    expect(h[0]?.changed_by).toBe(db.world.users.curator);
    expect(codeOf(await db.act("curator", "event.edit", { eventId: db.world.event, changes: { status: "gone" } }))).toBe("invalid");
    expect(codeOf(await db.act("curator", "event.edit", { eventId: db.world.event, changes: { title: null } }))).toBe("invalid");
  });

  it("creates and edits a recurring series", async () => {
    const series = fixtures.tables.event_series?.[0];
    const s = expectOk(await db.act("curator", "series.save", {
      seriesId: null, fields: { title: series?.title ?? "Monthly market", usual_month: 3, recurrence_rule: "FREQ=MONTHLY;BYDAY=1SA" },
    }));
    expectOk(await db.act("curator", "series.save", { seriesId: s.id, fields: { next_window_start: "2027-03-06", next_window_end: "2027-03-07" } }));
    expect(codeOf(await db.act("curator", "series.save", { seriesId: s.id, fields: { next_window_start: "2027-03-08", next_window_end: "2027-03-07" } }))).toBe("invalid");
    expect(codeOf(await db.act("curator", "series.save", { seriesId: null, fields: {} }))).toBe("invalid");
  });
});

describe("venue claims (X4)", () => {
  it("verifying an app claim makes the claimant venue staff and marks the place claimed; one verified claim per place", async () => {
    const owner = db.world.users.member;
    const c1 = await db.one<{ id: string }>(`insert into public.venue_claims (place_id, user_id, method, terms_version, channel)
      values ($1, $2, 'code', 'v1', 'app') returning id`, [db.world.place, owner]);
    expectOk(await db.act("curator", "claim.decide", { claimId: c1.id, decision: "verify", checkedAnotherWay: true, reason: "Phoned the venue" }));
    expect(await db.q(`select role from public.venue_staff where place_id = $1 and user_id = $2`, [db.world.place, owner])).toEqual([{ role: "owner" }]);
    expect((await db.one<{ is_claimed: boolean }>(`select is_claimed from public.places where id = $1`, [db.world.place])).is_claimed).toBe(true);
    expect(codeOf(await db.act("curator", "claim.decide", { claimId: c1.id, decision: "verify" }))).toBe("conflict");
    const c2 = await db.one<{ id: string }>(`insert into public.venue_claims (place_id, user_id, method, terms_version, channel)
      values ($1, $2, 'documents', 'v1', 'app') returning id`, [db.world.place, db.world.users.curator2]);
    expect(codeOf(await db.act("curator", "claim.decide", { claimId: c2.id, decision: "verify" }))).toBe("conflict");
    expect(codeOf(await db.act("curator", "claim.decide", { claimId: c2.id, decision: "reject" }))).toBe("invalid");
    expectOk(await db.act("curator", "claim.decide", { claimId: c2.id, decision: "reject", reason: "Documents do not match" }));
  });

  it("a site claim needs the place picked before it can be verified", async () => {
    const c = await db.one<{ id: string }>(`insert into public.venue_claims (channel, venue_name, area, claimant_name, role, contact_type, consent_version, venue_link)
      values ('site', 'Fixture Grill', 'Westlands', 'Test Owner', 'owner', 'email', 'v1', 'https://grill.example.test') returning id`);
    expect(codeOf(await db.act("curator", "claim.decide", { claimId: c.id, decision: "verify" }))).toBe("invalid");
    expectOk(await db.act("curator", "claim.decide", { claimId: c.id, decision: "verify", placeId: db.world.place2 }));
    expect((await db.one<{ place_id: string; status: string }>(`select place_id, status from public.venue_claims where id = $1`, [c.id])))
      .toEqual({ place_id: db.world.place2, status: "verified" });
  });
});

describe("moderation (X5)", () => {
  async function takeReport(): Promise<{ take: string; report: string }> {
    const take = await db.one<{ id: string }>(`insert into public.takes (place_id, author_id, overall, body, status)
      values ($1, $2, 2, 'Slow service and cold food.', 'live') returning id`, [db.world.place, db.world.users.member]);
    const report = await db.one<{ id: string }>(`insert into public.reports (reporter_id, target_table, target_id, reason)
      values ($1, 'takes', $2, 'harassment') returning id`, [db.world.users.curator2, take.id]);
    return { take: take.id, report: report.id };
  }

  it("hides a Take, records the moderation action, and a second moderator can overturn on appeal", async () => {
    const { take, report } = await takeReport();
    expectOk(await db.act("moderator", "report.decide", { reportId: report, seen: await db.seen(report), action: "hide", reason: "Checking the wording" }));
    expect((await db.one<{ status: string }>(`select status from public.takes where id = $1`, [take])).status).toBe("hidden_pending");
    expect(await db.q(`select action, staff_id from public.moderation_actions where target_id = $1`, [take]))
      .toEqual([{ action: "hide", staff_id: db.world.users.moderator }]);
    expect(codeOf(await db.act("moderator", "report.decide", { reportId: report, seen: await db.seen(report), action: "remove", reason: "Again" }))).toBe("conflict");
    await db.q(`update public.reports set appeal_state = 'requested' where id = $1`, [report]);
    expect(codeOf(await db.act("moderator", "report.appeal", { reportId: report, outcome: "overturned", reason: "Own case" }))).toBe("forbidden");
    expectOk(await db.act("moderator2", "report.appeal", { reportId: report, outcome: "overturned", reason: "Honest negative review" }));
    expect((await db.one<{ status: string }>(`select status from public.takes where id = $1`, [take])).status).toBe("live");
  });

  it("suspends an account, but only the founder can suspend staff", async () => {
    const r1 = await db.one<{ id: string }>(`insert into public.reports (reporter_id, target_table, target_id, reason) values ($1, 'users', $2, 'spam') returning id`,
      [db.world.users.curator2, db.world.users.member]);
    expectOk(await db.act("moderator", "report.decide", { reportId: r1.id, seen: await db.seen(r1.id), action: "suspend", reason: "Spam links" }));
    expect((await db.one<{ status: string }>(`select status from public.users where id = $1`, [db.world.users.member])).status).toBe("suspended");
    const r2 = await db.one<{ id: string }>(`insert into public.reports (reporter_id, target_table, target_id, reason) values ($1, 'users', $2, 'spam') returning id`,
      [db.world.users.member, db.world.users.curator]);
    expect(codeOf(await db.act("moderator", "report.decide", { reportId: r2.id, seen: await db.seen(r2.id), action: "suspend", reason: "Spam links" }))).toBe("forbidden");
    expect(codeOf(await db.act("moderator", "report.decide", { reportId: r2.id, seen: await db.seen(r2.id), action: "remove", reason: "Wrong action" }))).toBe("invalid");
  });
});

describe("pxrep: reports about people's safety", () => {
  it("refuses a decision on a version staff did not have, or without one, and changes nothing", async () => {
    const r = await db.one<{ id: string }>(`insert into public.reports (reporter_id, target_table, target_id, reason) values ($1, 'places', $2, 'wrong_hours') returning id`,
      [db.world.users.member, db.world.place]);
    const decide = (seen?: string) => db.act("moderator", "report.decide", { reportId: r.id, action: "hide", reason: "Checked", ...(seen ? { seen } : {}) });
    const old = await decide("2026-12-01T10:00:00.123456+00:00");
    expect(old).toMatchObject({ ok: false, error: { code: "conflict", message: expect.stringContaining("changed since you opened it") } });
    expect(codeOf(await decide())).toBe("conflict");
    expect(await db.one(`select r.status, p.listing_status from public.reports r join public.places p on p.id = r.target_id where r.id = $1`, [r.id]))
      .toEqual({ status: "open", listing_status: "live" });
    expectOk(await decide(await db.seen(r.id)));
  });

  it("gives open party reports saved before this a category and due times, and leaves decided ones", async () => {
    const plans: string[] = [];
    for (const [reason, status] of [["safety: Drinks are being spiked", "open"], ["harassment", "reviewing"], ["spam: x", "open"], ["other", "open"], ["safety", "dismissed"]]) {
      plans.push((await db.one<{ id: string }>(`insert into public.reports (reporter_id, target_table, target_id, reason, status, created_at)
        values ($1, 'party_details', gen_random_uuid(), $2, $3, now() - interval '3 days') returning id`, [db.world.users.member, reason, status])).id);
    }
    for (const sql of pxrepMigrations()) await db.q(sql);
    const rows = await db.q(`select category, extract(epoch from due_by - created_at)::int / 3600 as due, extract(epoch from first_look_by - created_at)::int / 3600 as first
      from public.reports where id = any($1::uuid[]) order by array_position($1::uuid[], id)`, [plans]);
    expect(rows).toEqual([
      { category: "safety", due: 24, first: null }, { category: "harm", due: 24, first: 1 }, { category: "spam", due: 48, first: null },
      { category: "other", due: 48, first: null }, { category: null, due: null, first: null },
    ]);
  });
});

describe("idecide-phone: private details in a reported guest suggestion", () => {
  const TEXT = "Call Testname on 0700 000 001";
  async function reported(reason: string): Promise<string> {
    const r = await db.one<{ id: string }>(`insert into public.reports (reporter_id, target_table, target_id, reason) values ($1, 'plan_guest_words', gen_random_uuid(), $2) returning id`, [db.world.users.member, reason]);
    await db.q(`insert into public.plan_guest_word_reports (report_id, plan_id, guest_id, text, written_at) values ($1, gen_random_uuid(), gen_random_uuid(), $2, now())`, [r.id, TEXT]);
    return r.id;
  }
  const words = async (id: string) => (await db.one<{ text: string | null }>(`select text from public.plan_guest_word_reports where report_id = $1`, [id])).text;

  it("closing the report takes the words out; a report for another reason keeps them until staff take them out", async () => {
    const [phone, rude] = [await reported("personal_data"), await reported("hate")];
    for (const id of [phone, rude]) expectOk(await db.act("moderator", "report.decide", { reportId: id, seen: await db.seen(id), action: "warn", reason: "Checked" }));
    expect([await words(phone), await words(rude)]).toEqual([null, TEXT]);
    expect(codeOf(await db.act("curator", "report.removeWords", { reportId: rude, reason: "Asked" }))).toBe("forbidden");
    expectOk(await db.act("moderator", "report.removeWords", { reportId: rude, reason: "The person asked" }));
    expect(await words(rude)).toBeNull();
    expect(codeOf(await db.act("moderator", "report.removeWords", { reportId: rude, reason: "The person asked" }))).toBe("conflict");
  });
});

describe("takedowns (X6)", () => {
  async function request(legal = false): Promise<string> {
    const r = await db.one<{ id: string }>(`insert into public.takedown_requests (channel, scope, legal_notice, due_at)
      values ($1, 'item', $2, now()) returning id`, [legal ? "legal" : "email", legal]);
    return r.id;
  }

  it("hide first, then remove: listings change, the clock is kept, an opt-out is added, then the reply", async () => {
    const t = await request();
    expect(codeOf(await db.act("curator", "takedown.act", { requestId: t, action: "hide" }))).toBe("invalid"); // no targets yet
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "events", id: db.world.event }, "https://tickets.example.test/x"] }));
    const h = expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "hide" }));
    expect(h).toMatchObject({ state: "hidden", listings_changed: 1 });
    expect((await db.one<{ listing_status: string }>(`select listing_status from public.events where id = $1`, [db.world.event])).listing_status).toBe("hidden");
    expect(codeOf(await db.act("curator", "takedown.replySent", { requestId: t }))).toBe("conflict");
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "remove", reason: "The organiser asked", optoutPattern: "Tickets.Example.Test", optoutScope: "domain" }));
    const row = await db.one<{ state: string; hidden_at: string | null; decided_by: string }>(
      `select state, hidden_at, decided_by from public.takedown_requests where id = $1`, [t]);
    expect(row.state).toBe("removed");
    expect(row.hidden_at).not.toBeNull();
    expect(row.decided_by).toBe(db.world.users.curator);
    expect(await db.q(`select scope from public.source_optouts where pattern = 'tickets.example.test'`)).toEqual([{ scope: "domain" }]);
    expect(codeOf(await db.act("curator", "takedown.act", { requestId: t, action: "correct", reason: "Already closed" }))).toBe("conflict");
    expectOk(await db.act("curator", "takedown.replySent", { requestId: t }));
    expect(codeOf(await db.act("curator", "takedown.replySent", { requestId: t }))).toBe("conflict");
    const log = await db.audit("admin.takedown.remove", t);
    expect(log[0]!.detail).toHaveProperty("hours_since_received");
  });

  it("a legal notice is rejected only by the founder, and never without a reason", async () => {
    const t = await request(true);
    expect(codeOf(await db.act("curator", "takedown.act", { requestId: t, action: "reject", reason: "Listing is accurate" }))).toBe("forbidden");
    expect(codeOf(await db.act("founder", "takedown.act", { requestId: t, action: "reject" }))).toBe("invalid");
    expectOk(await db.act("founder", "takedown.act", { requestId: t, action: "reject", reason: "Lawyer says the facts are fine" }));
  });

  it("a thing to do can be a target; saving the same list again keeps it; reject shows it again (pex20)", async () => {
    const a = (await db.one<{ id: string }>(
      `insert into public.activities (city_id, area_id, title, kind, point, listing_status)
       select p.city_id, p.area_id, 'Test console walk', 'outdoors', p.location, 'live' from public.places p where p.id = $1 returning id`,
      [db.world.place],
    )).id;
    const t = await request();
    const targets = [{ table: "activities", id: a }];
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "hide" }));
    expect((await db.one<{ s: string }>(`select listing_status || ':' || review_reason as s from public.activities where id = $1`, [a])).s).toBe("hidden:takedown");
    // The picker sends the saved list back as it is: it must not be refused once the card is hidden.
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "reject", reason: "The business is real" }));
    expect((await db.one<{ listing_status: string }>(`select listing_status from public.activities where id = $1`, [a])).listing_status).toBe("live");
  });

  it("targets must be real listings; escalation needs a reason", async () => {
    const t = await request();
    expect(codeOf(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "events", id: randomUUID() }] }))).toBe("not_found");
    expect(codeOf(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "users", id: db.world.users.member }] }))).toBe("invalid");
    expect(codeOf(await db.act("curator", "takedown.act", { requestId: t, action: "escalate" }))).toBe("invalid");
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "escalate", reason: "Platform notice" }));
  });
});

describe("agent pauses (X7)", () => {
  it("ops pause an agent, a venue or a city; only the founder lifts the pause on everything", async () => {
    const a = expectOk(await db.act("ops", "pause.set", { scope: "agent", target: "booking", reason: "Venue replies misread" }));
    expect(codeOf(await db.act("ops", "pause.set", { scope: "agent", target: "everything", reason: "Typo" }))).toBe("invalid");
    expect(codeOf(await db.act("ops", "pause.set", { scope: "venue", target: randomUUID(), reason: "Unknown venue" }))).toBe("not_found");
    expectOk(await db.act("ops", "pause.set", { scope: "city", target: "nairobi", reason: "Storm night" }));
    const all = expectOk(await db.act("ops", "pause.set", { scope: "all", reason: "Incident" }));
    expect(codeOf(await db.act("ops", "pause.lift", { pauseId: all.id, reason: "Fixed" }))).toBe("forbidden");
    expectOk(await db.act("founder", "pause.lift", { pauseId: all.id, reason: "Fixed" }));
    expectOk(await db.act("ops", "pause.lift", { pauseId: a.id, reason: "Reader fixed" }));
    expect(codeOf(await db.act("ops", "pause.lift", { pauseId: a.id, reason: "Again" }))).toBe("conflict");
  });
});

describe("bookings desk (X8)", () => {
  async function booking(state: string, windowSql: string | null): Promise<{ id: string; version: number }> {
    const plan = await db.one<{ id: string }>(`insert into public.plans (organiser_id, city_id, link_code, status)
      values ($1, $2, $3, 'booking') returning id`, [db.world.users.member, db.world.nairobi, `fx${randomUUID().slice(0, 8)}`]);
    const b = await db.one<{ id: string; state_version: number }>(
      `insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, acceptable_window, party_size, code)
       values ($1, $2, $3, 1, 'whatsapp', $4, now() + interval '6 hours', ${windowSql ?? "null"}, 6, $5) returning id, state_version`,
      [plan.id, db.world.place, db.world.users.member, state, `TNL-${randomUUID().slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`]);
    return { id: b.id, version: b.state_version };
  }

  it("confirms a human-review booking at the time the organiser asked for, version-checked, with a staff booking event", async () => {
    const b = await booking("human_review", "tstzrange(now() + interval '5 hours', now() + interval '7 hours')");
    const slot = new Date((await db.one<{ requested_slot: Date }>(`select requested_slot from public.bookings where id = $1`, [b.id])).requested_slot).toISOString();
    // Another time, even inside the window, is the organiser's choice (plan/03 8.5).
    const other = new Date(new Date(slot).getTime() + 30 * 60_000).toISOString();
    expect(codeOf(await db.act("ops", "booking.resolve", { bookingId: b.id, outcome: "confirm", expectedVersion: b.version, slot: other, note: "Called them" }))).toBe("invalid");
    expect(codeOf(await db.act("ops", "booking.resolve", { bookingId: b.id, outcome: "confirm", expectedVersion: b.version + 1, slot, note: "Called them" }))).toBe("conflict");
    const late = new Date(Date.now() + 9 * 3_600_000).toISOString();
    expect(codeOf(await db.act("ops", "booking.resolve", { bookingId: b.id, outcome: "confirm", expectedVersion: b.version, slot: late, note: "Called them" }))).toBe("invalid");
    const r = expectOk(await db.act("ops", "booking.resolve", { bookingId: b.id, outcome: "confirm", expectedVersion: b.version, slot, note: "Called the venue, clear yes" }));
    expect(r.state).toBe("confirmed");
    expect(await db.one(`select state, confirmed_by from public.bookings where id = $1`, [b.id])).toEqual({ state: "confirmed", confirmed_by: "human" });
    expect(await db.q(`select from_state, to_state, cause from public.booking_events where booking_id = $1`, [b.id]))
      .toEqual([{ from_state: "human_review", to_state: "confirmed", cause: "staff" }]);
    expect(codeOf(await db.act("ops", "booking.resolve", { bookingId: b.id, outcome: "decline", expectedVersion: b.version + 1, note: "Again" }))).toBe("conflict");
  });

  it("the desk cannot touch a draft or a finished booking, and curators cannot use the desk", async () => {
    const d = await booking("draft", null);
    expect(codeOf(await db.act("ops", "booking.resolve", { bookingId: d.id, outcome: "decline", expectedVersion: d.version, note: "Venue is full" }))).toBe("conflict");
    expect(codeOf(await db.act("curator", "booking.resolve", { bookingId: d.id, outcome: "decline", expectedVersion: d.version, note: "Venue is full" }))).toBe("forbidden");
  });
});

describe("bookings desk: taking over from the booking agent (pf25)", () => {
  async function agentBooking(): Promise<{ plan: string; id: string; version: number }> {
    const plan = await db.one<{ id: string }>(`insert into public.plans (organiser_id, city_id, link_code, status)
      values ($1, $2, $3, 'booking') returning id`, [db.world.users.member, db.world.nairobi, `fx${randomUUID().slice(0, 8)}`]);
    const venue = await db.placeFrom(db.world.vendor, `Made-up Desk Room ${randomUUID().slice(0, 6)} (demo)`, "drinks", -1.26, 36.8);
    await db.q(`insert into public.demo_venues (place_id, script, added_by) values ($1, 'silent', 'script')`, [venue]);
    const b = await db.one<{ id: string; state_version: number }>(
      `insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code, demo, agent_memory)
       values ($1, $2, $3, 1, 'whatsapp', 'waiting', now() + interval '6 hours', 4, $4, true, $5) returning id, state_version`,
      [plan.id, venue, db.world.users.member, `TNL-${randomUUID().slice(0, 6).toUpperCase()}`,
        JSON.stringify({ state: "waiting", version: 3, timerSeq: 2, timers: [], pendingSends: [] })]);
    return { plan: plan.id, id: b.id, version: b.state_version };
  }
  const holderOf = async (id: string) => (await db.q<{ holder: string | null }>(`select holder from public.booking_handoffs where booking_id = $1`, [id]))[0]?.holder ?? null;

  it("ops takes it, it is logged and audited, only staff can read who has it, and a second person is refused", async () => {
    const b = await agentBooking();
    expect(codeOf(await db.act("curator", "booking.takeOver", { bookingId: b.id, expectedVersion: b.version }))).toBe("forbidden");
    expectOk(await db.act("ops", "booking.takeOver", { bookingId: b.id, expectedVersion: b.version }));
    expect(await holderOf(b.id)).toBe(db.world.users.ops);
    expect(await db.audit("admin.booking.take_over", b.id)).toHaveLength(1);
    expect(await db.asUser("ops", `select holder from public.booking_handoffs where booking_id = $1`, [b.id])).toHaveLength(1);
    expect(await db.asUser("member", `select holder from public.booking_handoffs where booking_id = $1`, [b.id])).toHaveLength(0);
    // The second person: on a stale page, then on a fresh one.
    expect(codeOf(await db.act("founder", "booking.takeOver", { bookingId: b.id, expectedVersion: b.version }))).toBe("conflict");
    expect(codeOf(await db.act("founder", "booking.takeOver", { bookingId: b.id, expectedVersion: b.version + 1 }))).toBe("conflict");
    expect(codeOf(await db.act("founder", "booking.resolve", { bookingId: b.id, outcome: "decline", expectedVersion: b.version + 1, note: "Full" }))).toBe("conflict");
    // A founder may put it back when the holder is away.
    expectOk(await db.act("founder", "booking.release", { bookingId: b.id, expectedVersion: b.version + 1 }));
    expect(await holderOf(b.id)).toBeNull();
    expectOk(await db.act("founder", "booking.takeOver", { bookingId: b.id, expectedVersion: b.version + 2 }));
    expect(await holderOf(b.id)).toBe(db.world.users.founder);
  });

  it("there is nothing to take over without the agent, or on a cancelled plan", async () => {
    const b = await agentBooking();
    await db.q(`update public.plans set status = 'cancelled' where id = $1`, [b.plan]);
    expect(codeOf(await db.act("ops", "booking.takeOver", { bookingId: b.id, expectedVersion: b.version }))).toBe("conflict");
    expect(await holderOf(b.id)).toBeNull();
    const c = await agentBooking();
    await db.q(`update public.bookings set agent_memory = null where id = $1`, [c.id]);
    expect(codeOf(await db.act("ops", "booking.takeOver", { bookingId: c.id, expectedVersion: c.version }))).toBe("conflict");
  });
});

describe("cost caps (X10)", () => {
  it("the founder moves today's cap and the breaker follows; others cannot", async () => {
    const day = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
    await db.q(`insert into public.budget_days (day, service, spend_micro_usd, cap_micro_usd, breaker_state) values ($1, 'test_model', 5000000, 5000000, 'tripped')
                on conflict (day, service) do update set spend_micro_usd = 5000000, cap_micro_usd = 5000000, breaker_state = 'tripped'`, [day]);
    expect(codeOf(await db.act("ops", "budget.cap", { day, service: "test_model", capMicroUsd: 8_000_000, reason: "Launch night" }))).toBe("forbidden");
    const r = expectOk(await db.act("founder", "budget.cap", { day, service: "test_model", capMicroUsd: 10_000_000, reason: "Launch night" }));
    expect(r.breaker_state).toBe("ok");
    expect(codeOf(await db.act("founder", "budget.cap", { day: "2020-01-01", service: "test_model", capMicroUsd: 1, reason: "Past" }))).toBe("invalid");
  });
});

describe("sources, opt-outs and switches (X11)", () => {
  it("anyone on the hub can pause a source; only the founder turns it back on or changes market switches", async () => {
    expectOk(await db.act("curator", "source.update", { sourceId: db.world.vendor, changes: { paused: true, risk_tier: 4 }, reason: "Vendor terms changed" }));
    expect(codeOf(await db.act("ops", "source.update", { sourceId: db.world.vendor, changes: { paused: false }, reason: "Back" }))).toBe("forbidden");
    expect(codeOf(await db.act("curator", "source.update", { sourceId: db.world.vendor, changes: { market_switches: { KE: true } }, reason: "Market rule" }))).toBe("forbidden");
    expectOk(await db.act("founder", "source.update", { sourceId: db.world.vendor, changes: { paused: false }, reason: "Terms fine" }));
    expect(codeOf(await db.act("curator", "source.update", { sourceId: db.world.vendor, changes: { risk_tier: 9 }, reason: "Wrong tier" }))).toBe("invalid");
    const staff = (await db.one<{ id: string }>(`select id from public.sources where key = 'staff'`)).id;
    expect(codeOf(await db.act("founder", "source.update", { sourceId: staff, changes: { paused: true }, reason: "No" }))).toBe("invalid");
  });

  it("curator_cannot_change_own_market (ps209): own markets are the founder's, with a reason of 10+ characters", async () => {
    const own = (
      await db.one<{ id: string }>(
        `insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, paused, market_switches)
         values ('own.web.admintest', 'own', 'Test own web pages', 'https://web.example#own.web.admintest', 'own_collected', 4, true, '{}')
         returning id`,
      )
    ).id;
    await db.q(`insert into public.own_sources (source_id, platform, kinds, credit_label) values ($1, 'web', '{places}', 'Test web pages')`, [own]);
    expect(codeOf(await db.act("curator", "source.update", { sourceId: own, changes: { market_switches: { KE: true } }, reason: "Kenya on please" }))).toBe("forbidden");
    expect(codeOf(await db.act("founder", "source.update", { sourceId: own, changes: { market_switches: { KE: true } }, reason: "Kenya" }))).toBe("conflict");
    expectOk(await db.act("founder", "source.update", { sourceId: own, changes: { market_switches: { KE: true } }, reason: "Kenya on for the made-up test" }));
    const d = await db.q<{ action: string }>(`select action from public.source_decisions where source_id = $1`, [own]);
    expect(d.map((r) => r.action)).toEqual(["market"]);
    expect(codeOf(await db.act("curator", "own.takedown", { sourceId: own, kind: "place", itemId: db.world.place, reason: "Venue asked" }))).not.toBe("forbidden");
  });

  it("the founder's kill switch purges a source and logs the report", async () => {
    expect(codeOf(await db.act("ops", "source.purge", { sourceId: db.world.vendor, reason: "Platform notice" }))).toBe("forbidden");
    const report = expectOk(await db.act("founder", "source.purge", { sourceId: db.world.vendor, reason: "Platform notice" }));
    expect(report).toBeTypeOf("object");
    expect((await db.one<{ paused: boolean }>(`select paused from public.sources where id = $1`, [db.world.vendor])).paused).toBe(true);
    expect(await db.audit("admin.source.purge", db.world.vendor)).toHaveLength(1);
  });

  it("adds an opt-out once; the review-text switch per market is the founder's", async () => {
    expectOk(await db.act("curator", "optout.add", { pattern: "never-read-me.example.test", scope: "domain", reason: "Venue asked" }));
    expect(codeOf(await db.act("curator", "optout.add", { pattern: "NEVER-READ-ME.example.test", scope: "domain", reason: "Twice" }))).toBe("conflict");
    expect(codeOf(await db.act("curator", "switch.set", { scope: "country:KE", key: "vendor_review_text", on: true, reason: "Beta" }))).toBe("forbidden");
    const before = (await db.one<{ value: unknown }>(`select value from public.app_config where scope = 'country:KE' and key = 'vendor_review_text'`)).value;
    expectOk(await db.act("founder", "switch.set", { scope: "country:KE", key: "vendor_review_text", on: before !== true, reason: "Closed beta" }));
    expect(codeOf(await db.act("founder", "switch.set", { scope: "country:KE", key: "vendor_review_text", on: before !== true, reason: "Again" }))).toBe("conflict");
    expect(codeOf(await db.act("founder", "switch.set", { scope: "country:KE", key: "stk_push", on: true, reason: "Not here" }))).toBe("invalid");
  });
});

describe("staff roles", () => {
  it("the founder grants and removes roles; the last founder stays", async () => {
    expect(codeOf(await db.act("ops", "staff.set", { userId: db.world.users.member, role: "curator", grant: true }))).toBe("forbidden");
    expectOk(await db.act("founder", "staff.set", { userId: db.world.users.member, role: "curator", grant: true }));
    expect(codeOf(await db.act("founder", "staff.set", { userId: db.world.users.member, role: "curator", grant: true }))).toBe("conflict");
    expectOk(await db.act("founder", "staff.set", { userId: db.world.users.member, role: "curator", grant: false }));
    // Inside this test's savepoint only: leave one founder, then try to remove them.
    await db.q(`delete from public.staff_roles where role = 'founder' and user_id <> $1`, [db.world.users.founder]);
    expect(codeOf(await db.act("founder", "staff.set", { userId: db.world.users.founder, role: "founder", grant: false }))).toBe("conflict");
  });
});
