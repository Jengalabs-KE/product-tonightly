/**
 * Review round 1: one test per finding, each the reviewer's failing case.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Db, codeOf, expectOk } from "./harness.ts";

const db = new Db();
beforeAll(() => db.open());
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

const R = "A reason for the test";
const status = async (table: string, id: string) =>
  (await db.one<{ listing_status: string }>(`select listing_status from public.${table} where id = $1`, [id])).listing_status;

async function takedown(opts: { legal?: boolean; channel?: string; scope?: string } = {}): Promise<string> {
  const r = await db.one<{ id: string }>(`insert into public.takedown_requests (channel, scope, legal_notice, due_at)
    values ($1, $2, $3, now()) returning id`, [opts.channel ?? "email", opts.scope ?? "item", opts.legal ?? false]);
  return r.id;
}

describe("B1: appeals", () => {
  async function staffSuspension(): Promise<string> {
    const r = await db.one<{ id: string }>(`insert into public.reports (reporter_id, target_table, target_id, reason)
      values ($1, 'users', $2, 'abuse') returning id`, [db.world.users.member, db.world.users.curator2]);
    expectOk(await db.act("founder", "report.decide", { reportId: r.id, seen: await db.seen(r.id), action: "suspend", reason: "Leaked data" }));
    return r.id;
  }

  it("a report nobody appealed cannot be 'judged'", async () => {
    const rep = await staffSuspension();
    expect(codeOf(await db.act("moderator", "report.appeal", { reportId: rep, outcome: "overturned", reason: R }))).toBe("conflict");
    expect((await db.one<{ status: string }>(`select status from public.users where id = $1`, [db.world.users.curator2])).status).toBe("suspended");
    const open = await db.one<{ id: string }>(`insert into public.reports (reporter_id, target_table, target_id, reason)
      values ($1, 'users', $2, 'spam') returning id`, [db.world.users.curator2, db.world.users.member]);
    expect(codeOf(await db.act("moderator", "report.appeal", { reportId: open.id, outcome: "upheld", reason: R }))).toBe("conflict");
  });

  it("only the founder overturns a decision on a staff account, even on appeal", async () => {
    const rep = await staffSuspension();
    await db.q(`update public.reports set appeal_state = 'requested' where id = $1`, [rep]);
    expect(codeOf(await db.act("moderator", "report.appeal", { reportId: rep, outcome: "overturned", reason: R }))).toBe("forbidden");
  });
});

describe("M1 and M2: takedowns hold their listings", () => {
  it("a curator cannot put a listing an open takedown hid back live, and a moderator cannot restore it from a report", async () => {
    const t = await takedown();
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }] }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "hide" }));
    expect(codeOf(await db.act("curator", "listing.status", { table: "places", id: db.world.place, status: "live", reason: R }))).toBe("conflict");
    const rep = await db.one<{ id: string }>(`insert into public.reports (reporter_id, target_table, target_id, reason)
      values ($1, 'places', $2, 'wrong') returning id`, [db.world.users.member, db.world.place]);
    expect(codeOf(await db.act("moderator", "report.decide", { reportId: rep.id, seen: await db.seen(rep.id), action: "restore", reason: R }))).toBe("conflict");
    expect(await status("places", db.world.place)).toBe("hidden");
  });

  it("a removal is final for everyone but the founder", async () => {
    const t = await takedown();
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }] }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "remove", reason: R }));
    expect(codeOf(await db.act("curator", "listing.status", { table: "places", id: db.world.place, status: "live", reason: R }))).toBe("forbidden");
    expectOk(await db.act("founder", "listing.status", { table: "places", id: db.world.place, status: "live", reason: "Wrong place removed" }));
  });

  it("rejecting or correcting a hidden request shows the listing again (a real business stays listed)", async () => {
    const t = await takedown();
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }] }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "hide" }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "reject", reason: "A real, open bar" }));
    expect(await status("places", db.world.place)).toBe("live");

    const t2 = await takedown();
    expectOk(await db.act("curator", "takedown.targets", { requestId: t2, targets: [{ table: "events", id: db.world.event }] }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t2, action: "hide" }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t2, action: "correct", reason: "Phone fixed" }));
    expect(await status("events", db.world.event)).toBe("live");
  });

  it("does not show a listing another open request still covers", async () => {
    const [a, b] = [await takedown(), await takedown()];
    for (const t of [a, b]) {
      expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }] }));
    }
    expectOk(await db.act("curator", "takedown.act", { requestId: a, action: "hide" }));
    expectOk(await db.act("curator", "takedown.act", { requestId: a, action: "reject", reason: "Not theirs" }));
    expect(await status("places", db.world.place)).toBe("hidden");
  });

  it("after a hide, listings can be added (and are hidden at once) and dropped", async () => {
    const t = await takedown();
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }] }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "hide" }));
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [] }));
    expect(await status("places", db.world.place)).toBe("live");
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }, { table: "places", id: db.world.place2 }] }));
    expect(await status("places", db.world.place2)).toBe("hidden");
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "reject", reason: "Not theirs" }));
    expect(await status("places", db.world.place2)).toBe("live");
  });
});

describe("M3: the founder's requests", () => {
  for (const [label, opts] of [["a legal notice", { legal: true }], ["a platform's legal channel", { channel: "legal" }], ["a whole-source request", { scope: "source" }]] as const) {
    it(`a curator may hide and escalate ${label}, but only the founder closes it`, async () => {
      const t = await takedown(opts);
      expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }] }));
      expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "hide" }));
      for (const action of ["correct", "remove", "reject"]) {
        expect(codeOf(await db.act("curator", "takedown.act", { requestId: t, action, reason: R })), action).toBe("forbidden");
      }
      expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "escalate", reason: "Founder today" }));
      expectOk(await db.act("founder", "takedown.act", { requestId: t, action: "remove", reason: R }));
    });
  }
});

describe("M4: remove does what plan/03 11.3 says", () => {
  it("drops the outside values, ratings, photos and sightings; our own checks stay", async () => {
    expectOk(await db.act("curator", "place.edit", { placeId: db.world.place, changes: { description: "Our own words" } }));
    await db.q(`update public.places set embedding = null where id = $1`, [db.world.place]);
    await db.q(`insert into public.place_ratings_external (place_id, source_id, rating, rating_count, as_of) values ($1, $2, 4.2, 100, current_date)`, [db.world.place, db.world.vendor]);
    await db.q(`insert into public.event_sources (event_id, source_id, url) values ($1, $2, 'https://x.example.test/e')`, [db.world.event, db.world.page]);
    const t = await takedown();
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }, { table: "events", id: db.world.event }] }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "remove", reason: R }));
    const left = await db.q<{ key: string }>(`select s.key from public.place_field_values v join public.sources s on s.id = v.source_id where v.place_id = $1`, [db.world.place]);
    expect(left.every((r) => r.key === "staff")).toBe(true);
    expect(left.length).toBeGreaterThan(0);
    expect(await db.q(`select 1 from public.place_ratings_external where place_id = $1`, [db.world.place])).toHaveLength(0);
    expect(await db.q(`select 1 from public.event_sources where event_id = $1`, [db.world.event])).toHaveLength(0);
    expect(await status("places", db.world.place)).toBe("removed");
    expect(await db.q(`select 1 from public.warehouse_tombstones where target_id = $1 and reason = 'takedown'`, [db.world.place])).toHaveLength(1);
  });

  it("an opt-out lands on the discovery service's list too", async () => {
    expectOk(await db.act("curator", "optout.add", { pattern: "Promoter-Page.example.test", scope: "domain", reason: R }));
    expect(await db.q(`select kind from public.discovery_optouts where value = 'promoter-page.example.test'`)).toEqual([{ kind: "domains" }]);
  });
});

describe("M5: the bookings desk and the Plan", () => {
  async function plan(): Promise<string> {
    return (await db.one<{ id: string }>(`insert into public.plans (organiser_id, city_id, link_code, status) values ($1, $2, $3, 'booking') returning id`,
      [db.world.users.member, db.world.nairobi, `fx${randomUUID().slice(0, 8)}`])).id;
  }
  async function booking(planId: string, state: string, hardStopH = 4): Promise<{ id: string; v: number }> {
    const b = await db.one<{ id: string; state_version: number }>(
      `insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, acceptable_window, party_size, code, hard_stop_at)
       values ($1, $2, $3, 1, 'whatsapp', $4, now() + interval '6 hours', tstzrange(now() + interval '5 hours', now() + interval '7 hours'), 4, $5,
               now() + make_interval(hours => $6)) returning id, state_version`,
      [planId, db.world.place, db.world.users.member, state, `TNL-${randomUUID().slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`, hardStopH]);
    return { id: b.id, v: b.state_version };
  }
  const slotOf = async (id: string) =>
    new Date((await db.one<{ requested_slot: Date }>(`select requested_slot from public.bookings where id = $1`, [id])).requested_slot).toISOString();

  it("never confirms two tables for one Plan", async () => {
    const p = await plan();
    const a = await booking(p, "human_review");
    const b = await booking(p, "no_reply");
    expectOk(await db.act("ops", "booking.resolve", { bookingId: a.id, outcome: "confirm", expectedVersion: a.v, slot: await slotOf(a.id), note: "Clear yes" }));
    expect(codeOf(await db.act("ops", "booking.resolve", { bookingId: b.id, outcome: "confirm", expectedVersion: b.v, slot: await slotOf(b.id), note: "Also yes" }))).toBe("conflict");
    expectOk(await db.act("ops", "booking.resolve", { bookingId: b.id, outcome: "decline", expectedVersion: b.v, note: "Not needed now" }));
  });

  it("refuses a confirmation past the hard stop", async () => {
    const b = await booking(await plan(), "human_review", -1);
    expect(codeOf(await db.act("ops", "booking.resolve", { bookingId: b.id, outcome: "confirm", expectedVersion: b.v, slot: await slotOf(b.id), note: "Late yes" }))).toBe("conflict");
  });

  it("the organiser's question is kept in the hand-off, not on the booking event friends can read (pxagent)", async () => {
    const b = await booking(await plan(), "human_review");
    expectOk(await db.act("ops", "booking.resolve", { bookingId: b.id, outcome: "needs_info", expectedVersion: b.v, note: "Is a high chair needed?" }));
    const e = await db.one<{ detail: Record<string, unknown> }>(`select detail from public.booking_events where booking_id = $1`, [b.id]);
    expect(e.detail).toEqual({ outcome: "needs_info" });
    const h = await db.one<{ question: string }>(`select question from public.booking_handoffs where booking_id = $1`, [b.id]);
    expect(h.question).toBe("Is a high chair needed?");
  });
});

describe("M6: views need an active account and, outside local runs, a second factor", () => {
  it("a suspended curator reads nothing", async () => {
    await db.queueItem({ kind: "event", fields: { title: "x", category: "nightlife", starts_at: new Date().toISOString(), venue_text: "y" } });
    expect((await db.asUser("curator", `select 1 from public.admin_queue`)).length).toBeGreaterThan(0);
    expect(await db.asUser("suspended", `select 1 from public.admin_queue`)).toEqual([]);
    for (const v of ["admin_quality_by_area", "admin_source_stats"]) expect(await db.asUser("suspended", `select 1 from public.${v}`)).toEqual([]);
  });

  it("with the second factor required, an aal1 token reads nothing and an aal2 token reads", async () => {
    await db.q(`update public.app_config set value = 'true' where scope = 'global' and key = 'admin.require_aal2'`);
    await db.queueItem({ kind: "event", fields: { title: "x", category: "nightlife", starts_at: new Date().toISOString(), venue_text: "y" } });
    expect(await db.asUser("curator", `select 1 from public.admin_queue`, [], "aal1")).toEqual([]);
    expect((await db.asUser("curator", `select 1 from public.admin_queue`, [], "aal2")).length).toBeGreaterThan(0);
    await db.q(`delete from public.app_config where scope = 'global' and key = 'admin.require_aal2'`);
    expect(await db.asUser("ops", `select 1 from public.admin_quality_by_area limit 1`, [], "aal1")).toEqual([]);
  });
});

describe("M7, M8 and minors", () => {
  it("the founder can remove roles from a suspended account", async () => {
    expectOk(await db.act("founder", "staff.set", { userId: db.world.users.suspended, role: "curator", grant: false }));
  });

  it("a malformed date from a writer does not break the queue", async () => {
    await db.queueItem({ kind: "event", fields: { title: "Bad date", category: "nightlife", starts_at: "2026-12-05 from 8pm", venue_text: "y" } });
    const rows = await db.asUser<{ starts_at: string }>("curator", `select starts_at from public.admin_queue`);
    expect(rows.some((r) => r.starts_at === "2026-12-05 from 8pm")).toBe(true);
  });

  it("an item another curator took is theirs for 30 minutes", async () => {
    const { item } = await db.queueItem({ kind: "event", fields: { title: "Taken", category: "nightlife", starts_at: new Date(Date.now() + 86_400_000).toISOString(), venue_text: "y" } });
    expectOk(await db.act("curator", "queue.take", { itemId: item }));
    expect(codeOf(await db.act("curator2", "queue.decide", { itemId: item, decision: "publish" }))).toBe("conflict");
    expectOk(await db.act("curator2", "queue.take", { itemId: item }));
    expectOk(await db.act("curator2", "queue.decide", { itemId: item, decision: "publish" }));
  });

  it("edit and publish can supply a place's missing name", async () => {
    const { item } = await db.queueItem({ kind: "place", fields: { category: "food", lat: -1.26, lng: 36.8, locality: "Westlands" } });
    expect(codeOf(await db.act("curator", "queue.decide", { itemId: item, decision: "publish" }))).toBe("invalid");
    const r = expectOk(await db.act("curator", "queue.decide", { itemId: item, decision: "edit_publish", edits: { name: "Named by the curator" } }));
    const p = await db.one<{ name: string; locality: string }>(`select name, locality from public.places where id = $1`, [(r.record as { id: string }).id]);
    expect(p).toEqual({ name: "Named by the curator", locality: "Westlands" });
  });

  it("switches are public settings for a market that exists", async () => {
    expect(codeOf(await db.act("founder", "switch.set", { scope: "city:atlantis", key: "vendor_sources", on: false, reason: R }))).toBe("not_found");
    expectOk(await db.act("founder", "switch.set", { scope: "city:nairobi", key: "vendor_sources", on: false, reason: R }));
    expect((await db.one<{ is_public: boolean }>(`select is_public from public.app_config where scope = 'city:nairobi' and key = 'vendor_sources'`)).is_public).toBe(true);
  });
});

describe("review round 2", () => {
  it("M1: an escalated legal notice keeps what it hid; only the founder closes it", async () => {
    const t = await takedown({ legal: true });
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }] }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "hide" }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "escalate", reason: "Founder today" }));
    expect(codeOf(await db.act("curator", "takedown.targets", { requestId: t, targets: [] }))).toBe("forbidden");
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }, { table: "places", id: db.world.place2 }] }));
    expect(await status("places", db.world.place2)).toBe("hidden");
    expect(codeOf(await db.act("curator", "listing.status", { table: "places", id: db.world.place, status: "live", reason: R }))).toBe("conflict");
    const plain = await takedown();
    expectOk(await db.act("curator", "takedown.act", { requestId: plain, action: "escalate", reason: "Not sure" }));
    expect(codeOf(await db.act("curator", "takedown.act", { requestId: plain, action: "reject", reason: R }))).toBe("forbidden");
  });

  it("M2: merges and splits respect takedowns", async () => {
    const m = expectOk(await db.act("curator", "merge.create", { kind: "place", keptId: db.world.place, mergedId: db.world.place2, reason: R }));
    const t = await takedown();
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place2 }] }));
    // A split waits until the takedown is decided (round 3): the merged record stays hidden.
    expect(codeOf(await db.act("curator", "merge.undo", { mergeId: m.merge_id, reason: R }))).toBe("conflict");
    expect(await status("places", db.world.place2)).toBe("hidden");
    const t2 = await takedown();
    expectOk(await db.act("curator", "takedown.targets", { requestId: t2, targets: [{ table: "events", id: db.world.event }] }));
    const ev2 = (await db.one<{ id: string }>(`insert into public.events (title, category, starts_at, venue_text, listing_status, label, status)
      values ('Other', 'nightlife', now() + interval '2 days', 'Somewhere', 'live', 'found', 'scheduled') returning id`)).id;
    expect(codeOf(await db.act("curator", "merge.create", { kind: "event", keptId: ev2, mergedId: db.world.event, reason: R }))).toBe("conflict");
  });

  it("M3: removal leaves no history or outside event text, keeps the outside IDs as links, and nothing is merged back in", async () => {
    await db.q(`update public.events set description = 'Vendor words', organiser_name = 'Vendor org' where id = $1`, [db.world.event]);
    await db.q(`insert into public.place_external_ids (place_id, system, external_id) values ($1, 'osm', 'node/rm-1')`, [db.world.place]);
    const t = await takedown();
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }, { table: "events", id: db.world.event }] }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "remove", reason: R }));
    expect(await db.q(`select 1 from public.places_history where row_id = $1`, [db.world.place])).toHaveLength(0);
    expect(await db.q(`select 1 from public.events_history where row_id = $1`, [db.world.event])).toHaveLength(0);
    expect(await db.q(`select 1 from public.place_external_ids where place_id = $1`, [db.world.place])).toHaveLength(1);
    expect(await db.one(`select description, organiser_name from public.events where id = $1`, [db.world.event])).toEqual({ description: null, organiser_name: null });
    // ps2013 (G9): a candidate matched to a removed listing is not stored at all.
    expect(await db.q(`insert into public.candidates (kind, fields, source_id, match_id, decision) values ('place', '{"name":"x"}', $1, $2, 'queued') returning id`,
      [db.world.vendor, db.world.place])).toHaveLength(0);
    // One that arrives unmatched is stored, but a curator still cannot merge it into the removed place.
    const { item, candidate } = await db.queueItem({ kind: "place", source: db.world.vendor, fields: { name: "x", category: "food", phone: "+254700000777" } });
    expect(codeOf(await db.act("curator", "queue.decide", { itemId: item, decision: "merge", mergeInto: db.world.place }))).toBe("conflict");
    expect(await db.q(`select 1 from public.place_field_values where place_id = $1 and value = to_jsonb('+254700000777'::text)`, [db.world.place])).toHaveLength(0);
    expect(await db.one(`select match_id, decision from public.candidates where id = $1`, [candidate])).toEqual({ match_id: null, decision: "queued" });
  });

  it("M4: no confirmation while another attempt of the Plan is still open", async () => {
    const p = (await db.one<{ id: string }>(`insert into public.plans (organiser_id, city_id, link_code, status) values ($1, $2, $3, 'booking') returning id`,
      [db.world.users.member, db.world.nairobi, `fx${randomUUID().slice(0, 8)}`])).id;
    const mk = async (state: string) => db.one<{ id: string; state_version: number; requested_slot: Date }>(
      `insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code, hard_stop_at)
       values ($1, $2, $3, 1, 'whatsapp', $4, now() + interval '6 hours', 4, $5, now() + interval '4 hours') returning id, state_version, requested_slot`,
      [p, db.world.place, db.world.users.member, state, `TNL-${randomUUID().slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`]);
    const a = await mk("no_reply");
    await mk("human_review");
    expect(codeOf(await db.act("ops", "booking.resolve", { bookingId: a.id, outcome: "confirm", expectedVersion: a.state_version, slot: new Date(a.requested_slot).toISOString(), note: "Rang back, yes" }))).toBe("conflict");
  });

  it("M5: a suspended staff token, or one without the second factor, reads no staff table at all", async () => {
    await db.queueItem({ kind: "event", fields: { title: "x", category: "nightlife", starts_at: new Date().toISOString(), venue_text: "y" } });
    // Its own takedown row, so the test does not lean on rows already in a shared database (CI starts empty).
    await takedown();
    for (const t of ["verification_queue", "candidates", "takedown_requests", "audit_log"]) {
      expect(await db.asUser("suspended", `select 1 from public.${t} limit 1`), t).toEqual([]);
    }
    await db.q(`delete from public.app_config where scope = 'global' and key = 'admin.require_aal2'`);
    for (const t of ["verification_queue", "candidates", "takedown_requests"]) {
      expect(await db.asUser("curator", `select 1 from public.${t} limit 1`, [], "aal1"), t).toEqual([]);
      expect((await db.asUser("curator", `select 1 from public.${t} limit 1`, [], "aal2")).length, t).toBe(1);
    }
  });
});

describe("review round 3", () => {
  it("M5: a sign-in token without the aal claim (the API's own tokens) reads no staff table", async () => {
    await db.queueItem({ kind: "event", fields: { title: "x", category: "nightlife", starts_at: new Date().toISOString(), venue_text: "y" } });
    await db.q(`delete from public.app_config where scope = 'global' and key = 'admin.require_aal2'`);
    for (const t of ["verification_queue", "candidates", "admin_queue", "places_history"]) {
      expect(await db.asUser("curator", `select 1 from public.${t} limit 1`, [], null, "tonightly-api"), t).toEqual([]);
    }
    expect((await db.asUser("curator", `select 1 from public.verification_queue limit 1`, [], "aal2", "http://127.0.0.1:54421/auth/v1")).length).toBe(1);
  });

  it("N1: a removed place is not filled again or brought back by the next bulk load", async () => {
    await db.q(`select set_config('tonightly.source', 'overture', true)`);
    const p = await db.one<{ id: string }>(`insert into public.places (name, category, location, listing_status, source_ids, phone)
      values ('Loaded venue', 'food', extensions.st_setsrid(extensions.st_makepoint(36.8, -1.26), 4326)::extensions.geography, 'live',
              '{"overture": "b21-probe-ov-1"}', '+254700000321') returning id`);
    await db.q(`select set_config('tonightly.source', '', true)`);
    const t = await takedown();
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: p.id }] }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "remove", reason: R }));
    // The Overture loader's upsert (services/ingest load.py), same key.
    await db.q(`select set_config('tonightly.source', 'overture', true)`);
    await db.q(`insert into public.places (name, category, location, source_ids, phone)
      values ('Loaded venue', 'food', extensions.st_setsrid(extensions.st_makepoint(36.8, -1.26), 4326)::extensions.geography,
              '{"overture": "b21-probe-ov-1"}', '+254700000321')
      on conflict ((source_ids ->> 'overture')) where source_ids ? 'overture' do update set phone = excluded.phone, name = excluded.name`);
    await db.q(`select set_config('tonightly.source', '', true)`);
    const rows = await db.q<{ listing_status: string; phone: string | null }>(`select listing_status, phone from public.places where source_ids ->> 'overture' = 'b21-probe-ov-1'`);
    expect(rows).toEqual([{ listing_status: "removed", phone: null }]);
    // A job or a report cannot bring it back either; the founder can.
    await db.q(`update public.places set listing_status = 'live' where id = $1`, [p.id]);
    expect(await status("places", p.id)).toBe("removed");
  });

  it("N2: a takedown on a merged-away record covers the record it was merged into; no split while held", async () => {
    const m = expectOk(await db.act("curator", "merge.create", { kind: "place", keptId: db.world.place, mergedId: db.world.place2, reason: R }));
    const t = await takedown();
    const r = expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place2 }] }));
    expect(r.targets).toContainEqual({ table: "places", id: db.world.place });
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "hide" }));
    expect(await status("places", db.world.place)).toBe("hidden");
    expect(codeOf(await db.act("curator", "merge.undo", { mergeId: m.merge_id, reason: R }))).toBe("conflict");
  });

  it("N3: hiding an escalated request keeps it the founder's", async () => {
    const t = await takedown();
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }] }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "escalate", reason: "Platform: a search company asked" }));
    expectOk(await db.act("curator2", "takedown.act", { requestId: t, action: "hide" }));
    expect((await db.one<{ state: string }>(`select state from public.takedown_requests where id = $1`, [t])).state).toBe("escalated");
    expect(codeOf(await db.act("curator2", "takedown.act", { requestId: t, action: "reject", reason: R }))).toBe("forbidden");
    expect(await status("places", db.world.place)).toBe("hidden");
  });

  it("minors: nothing is published onto a held place, and nothing merges with a removed record", async () => {
    const t = await takedown();
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }] }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "hide" }));
    const { item } = await db.queueItem({ kind: "event", fields: { title: "At a held place", category: "nightlife", starts_at: new Date(Date.now() + 86_400_000).toISOString(), place_id: db.world.place } });
    expect(codeOf(await db.act("curator", "queue.decide", { itemId: item, decision: "publish" }))).toBe("conflict");
    expectOk(await db.act("curator", "listing.status", { table: "events", id: db.world.event, status: "removed", reason: "Fake event" }));
    const ev2 = (await db.one<{ id: string }>(`insert into public.events (title, category, starts_at, venue_text, listing_status, label, status)
      values ('Other', 'nightlife', now() + interval '2 days', 'Somewhere', 'live', 'found', 'scheduled') returning id`)).id;
    expect(codeOf(await db.act("curator", "merge.create", { kind: "event", keptId: db.world.event, mergedId: ev2, reason: R }))).toBe("conflict");
  });
});

describe("round 3 check", () => {
  it("a bulk load cannot add raw facts, values or sightings to a removed listing", async () => {
    const t = await takedown();
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }, { table: "events", id: db.world.event }] }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "remove", reason: R }));
    await db.q(`insert into public.place_sources (place_id, source, source_id, licence, raw_facts) values ($1, 'overture', 'b21-rm-x', 'CDLA', '{"y": 2}')`, [db.world.place]);
    await db.q(`insert into public.place_field_values (place_id, field, value, source_id, licence_class) values ($1, 'phone', '"+254700000999"', $2, 'vendor')`, [db.world.place, db.world.vendor]);
    await db.q(`insert into public.event_sources (event_id, source_id, url) values ($1, $2, 'https://again.example.test')`, [db.world.event, db.world.page]);
    expect(await db.q(`select 1 from public.place_sources where place_id = $1`, [db.world.place])).toHaveLength(0);
    expect(await db.q(`select 1 from public.place_field_values v join public.sources s on s.id = v.source_id where v.place_id = $1 and s.key <> 'staff'`, [db.world.place])).toHaveLength(0);
    expect(await db.q(`select 1 from public.event_sources where event_id = $1`, [db.world.event])).toHaveLength(0);
    expect(codeOf(await db.act("curator", "place.edit", { placeId: db.world.place, changes: { phone: "+254700000111" } }))).toBe("conflict");
  });

  it("takedowns and splits follow merge chains (A into B into C)", async () => {
    const a = db.world.place2;
    const b = db.world.place;
    const c = await db.placeFrom(db.world.vendor, "Third record (fixture)", "food", -1.27, 36.81);
    const m1 = expectOk(await db.act("curator", "merge.create", { kind: "place", keptId: b, mergedId: a, reason: R }));
    expectOk(await db.act("curator", "merge.create", { kind: "place", keptId: c, mergedId: b, reason: R }));
    const t = await takedown();
    const r = expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: a }] }));
    for (const id of [a, b, c]) expect(r.targets).toContainEqual({ table: "places", id });
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "hide" }));
    expect(await status("places", c)).toBe("hidden");
    expect(codeOf(await db.act("curator", "merge.undo", { mergeId: m1.merge_id, reason: R }))).toBe("conflict");
  });
});
