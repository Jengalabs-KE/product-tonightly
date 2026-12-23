/**
 * G4 standing approvals: limits for group size, spend a head and time window. Inside every limit a
 * booking goes through without asking; outside any one the organiser is asked. Only the organiser
 * sets, stops or approves. Also the gate for G2's hold approvals (plan/12 2.4).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { stopStandingApprovals, useStandingApproval } from "../../src/modules/approvals/gate";
import { testEnv, type TestEnv } from "../helpers";
import { lockedPlan, logCount, ok, planStatus, record, refused, testCode, type Crew } from "./bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const sa = (c: Crew) => `/plans/${c.planId}/standing-approval`;
const hours = (iso: string, h: number) => new Date(Date.parse(iso) + h * 3600_000).toISOString();

/** Limits: up to 6 people, KES 2,500 a head, table between an hour before and two hours after the slot. */
function limits(c: Crew, over: Record<string, unknown> = {}) {
  return { maxPartySize: 6, maxSpendPerHeadMinor: 250_000, currency: "KES", earliest: hours(c.slot, -1), latest: hours(c.slot, 2), ...over };
}

async function withLimits(over: Record<string, unknown> | ((c: Crew) => Record<string, unknown>) = {}) {
  const c = await lockedPlan(env, { priceMinor: 200_000 });
  const r = await ok(c.org, "PUT", sa(c), limits(c, typeof over === "function" ? over(c) : over));
  return { c, standingId: r.standingApproval.id as string };
}

describe("standing approvals: inside the limits a booking goes through", () => {
  it("inside every limit: booked without asking, and the log names the standing approval", async () => {
    const { c, standingId } = await withLimits();
    const r = await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { partySize: 6, saidYes: true }), 201);
    expect(r.booking).toMatchObject({ state: "confirmed", approvalNeeded: null, insideStandingApproval: true, label: "Confirmed by you" });
    expect(await planStatus(env, c.planId)).toBe("booked");
    const [row] = await env.admin.sql<{ detail: { standingApprovalId: string } }[]>`select detail from public.booking_events where booking_id = ${r.booking.id}`;
    expect(row!.detail.standingApprovalId).toBe(standingId);
  });

  it("members read the limits; the organiser's Stop ends them", async () => {
    const { c } = await withLimits();
    const read = await ok(c.member, "GET", sa(c));
    expect(read.standingApproval).toMatchObject({ maxPartySize: 6, maxSpendPerHeadMinor: 250_000, currency: "KES" });
    await ok(c.org, "DELETE", sa(c));
    expect((await ok(c.member, "GET", sa(c))).standingApproval).toBeNull();
    // With no standing approval the organiser's own tap is the approval: a booking of 12 goes through.
    const r = await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { partySize: 12, saidYes: true }), 201);
    expect(r.booking).toMatchObject({ state: "confirmed", approvalNeeded: null, insideStandingApproval: false });
  });

  it("a new tap replaces the live one; the old one is kept, stopped", async () => {
    const { c, standingId } = await withLimits();
    const r = await ok(c.org, "PUT", sa(c), limits(c, { maxPartySize: 10 }));
    expect(r.standingApproval.id).not.toBe(standingId);
    const rows = await env.admin.sql<{ id: string; stopped: boolean }[]>`
      select id, stopped_at is not null as stopped from public.booking_standing_approvals where plan_id = ${c.planId} order by created_at`;
    expect(rows.map((x) => x.stopped)).toEqual([true, false]);
  });
});

describe("standing approvals: outside any limit the organiser is asked", () => {
  async function outside(over: Record<string, unknown>, expected: string[], lim: Parameters<typeof withLimits>[0] = {}) {
    const { c } = await withLimits(lim);
    const r = await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { saidYes: true, ...over }), 201);
    expect(r.booking).toMatchObject({ state: "draft", label: "Waiting for your OK", approvalNeeded: { reasons: expected }, insideStandingApproval: false });
    expect(await planStatus(env, c.planId)).toBe("locked");
    expect(await logCount(env, r.booking.id)).toBe(1);
    return { c, id: r.booking.id as string };
  }

  it("group size over the limit asks the organiser; their OK books it", async () => {
    const { c, id } = await outside({ partySize: 7 }, ["party_size"]);
    await refused(c.org, "POST", `/plans/${c.planId}/bookings/${id}/answer`, 409, "conflict", { answer: "yes" });
    const r = await ok(c.org, "POST", `/plans/${c.planId}/bookings/${id}/approve`);
    expect(r.booking).toMatchObject({ state: "confirmed", label: "Confirmed by you", approvalNeeded: null });
    expect(await planStatus(env, c.planId)).toBe("booked");
    expect(await logCount(env, id)).toBe(2);
    // Approved once: a second OK is refused.
    await refused(c.org, "POST", `/plans/${c.planId}/bookings/${id}/approve`, 409, "conflict");
  });

  it("spend a head over the limit asks the organiser", async () => {
    await outside({ spendPerHeadMinor: 300_000, currency: "KES" }, ["spend_per_head"]);
  });

  it("spend a head that nobody knows asks the organiser (a place with no price, or another currency)", async () => {
    await outside({ spendPerHeadMinor: 100_000, currency: "USD" }, ["spend_unknown"]);
  });

  it("a table time outside the window asks the organiser", async () => {
    // Counted from the slot, not from the clock: the window never covers it, whatever time the test runs.
    await outside({}, ["time_window"], (c) => ({ earliest: hours(c.slot, 10), latest: hours(c.slot, 12) }));
  });

  it("several limits at once are all named", async () => {
    await outside({ partySize: 9, spendPerHeadMinor: 900_000 }, ["party_size", "spend_per_head"]);
  });

  it("'another time' outside the window waits for the organiser's OK, inside it confirms", async () => {
    const { c } = await withLimits();
    const r = await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { route: "call" }), 201);
    expect(r.booking).toMatchObject({ state: "handed_off", insideStandingApproval: true });
    const tooLate = hours(c.slot, 3);
    const x = await ok(c.org, "POST", `/plans/${c.planId}/bookings/${r.booking.id}/answer`, { answer: "another_time", slot: tooLate });
    expect(x.booking).toMatchObject({ state: "counter_offered", slot: tooLate, approvalNeeded: { reasons: ["time_window"] } });
    expect(await planStatus(env, c.planId)).toBe("booking");
    const y = await ok(c.org, "POST", `/plans/${c.planId}/bookings/${r.booking.id}/approve`);
    expect(y.booking).toMatchObject({ state: "confirmed", confirmedSlot: tooLate });
    expect(await logCount(env, r.booking.id)).toBe(3);
  });

  it("a handed-off booking outside the limits waits; the OK hands it off and starts the K12 checks", async () => {
    const { c } = await withLimits();
    const r = await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { route: "message", partySize: 8 }), 201);
    expect(r.booking.state).toBe("draft");
    const y = await ok(c.org, "POST", `/plans/${c.planId}/bookings/${r.booking.id}/approve`);
    expect(y.booking).toMatchObject({ state: "handed_off", label: "Not confirmed yet" });
    expect(await planStatus(env, c.planId)).toBe("booking");
  });
});

describe("who may approve", () => {
  it("a web guest, a member who is not the organiser and an outsider can never set, stop or approve", async () => {
    const { c } = await withLimits();
    const waiting = await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { partySize: 9, saidYes: true }), 201);
    const id = waiting.booking.id as string;
    for (const [m, p, b] of [
      ["PUT", sa(c), limits(c, { maxPartySize: 40 })],
      ["DELETE", sa(c), undefined],
      ["POST", `/plans/${c.planId}/bookings/${id}/approve`, undefined],
    ] as [string, string, unknown][]) {
      await refused(c.guest, m, p, 403, "guest_not_allowed", b);
      await refused(c.member, m, p, 403, "forbidden", b);
      await refused(c.outsider, m, p, 404, "not_found", b);
    }
    await refused(c.outsider, "GET", sa(c), 404, "not_found");
    await refused(c.guest, "GET", sa(c), 403, "guest_not_allowed");
    // Nothing moved: the limits are the organiser's, the booking still waits.
    expect((await ok(c.org, "GET", sa(c))).standingApproval.maxPartySize).toBe(6);
    const [b] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${id}`;
    expect(b!.state).toBe("draft");
    expect(await logCount(env, id)).toBe(1);
  });

  it("the old tap system refuses the same people: POST /approvals for this booking", async () => {
    const { c } = await withLimits();
    const b = await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { saidYes: true }), 201);
    const body = { action: "booking_cancel", targetTable: "bookings", targetId: b.booking.id, details: { code: b.booking.code } };
    for (const who of [c.guest, c.member, c.outsider]) await refused(who, "POST", "/approvals", 404, "not_found", body);
  });

  it("the database refuses limits set by anyone but the organiser, and any change but Stop", async () => {
    const { c, standingId } = await withLimits();
    const insert = (by: string) => env.admin.sql.begin(async (tx) => {
      await tx`select set_config('tonightly.actor', ${by}, true)`;
      await tx`insert into public.booking_standing_approvals (plan_id, set_by, max_party_size, max_spend_per_head_minor, currency, earliest, latest)
               values (${c.planId}, ${by}, 40, 0, 'KES', now(), now() + interval '1 hour')`;
    });
    await expect(insert(c.member.userId)).rejects.toThrow(/only the organiser/);
    await expect(insert(c.guest.userId)).rejects.toThrow(/only the organiser/);
    await expect(insert(c.outsider.userId)).rejects.toThrow(/only the organiser/);
    await expect(env.admin.sql`update public.booking_standing_approvals set max_party_size = 40 where id = ${standingId}`).rejects.toThrow(/only be stopped/);
    await expect(env.admin.sql`delete from public.booking_standing_approvals where id = ${standingId}`).rejects.toThrow();
  });

  it("limits are checked: a window over 24 hours, the end before the start, a past window", async () => {
    const c = await lockedPlan(env);
    await refused(c.org, "PUT", sa(c), 400, "bad_request", limits(c, { latest: hours(c.slot, 30) }));
    await refused(c.org, "PUT", sa(c), 400, "bad_request", limits(c, { latest: hours(c.slot, -2) }));
    await refused(c.org, "PUT", sa(c), 400, "bad_request", limits(c, { earliest: "2020-01-01T18:00:00Z", latest: "2020-01-01T20:00:00Z" }));
    await refused(c.org, "PUT", sa(c), 400, "bad_request", limits(c, { maxPartySize: 0 }));
  });
});

describe("the gate for G2's hold approvals (plan/12 2.4)", () => {
  it("hold_confirm: N + 1 passes once, N + 2 is refused, a member who is not the organiser is refused, Stop ends it", async () => {
    const c = await lockedPlan(env);
    const slot = new Date(Date.parse(c.slot));
    const [hold] = await env.admin.sql<{ id: string }[]>`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code, intent, confirm_by)
      values (${c.planId}, ${c.placeId}, ${c.org.userId}, 1, 'whatsapp', 'held', ${slot}, 6, ${testCode()}, 'hold', ${new Date(slot.getTime() - 3 * 3600_000)})
      returning id`;
    const tap = async (headCount: number) => {
      const [a] = await env.admin.sql.begin(async (tx) => {
        await tx`select set_config('tonightly.actor', ${c.org.userId}, true)`;
        return tx<{ id: string }[]>`insert into public.user_approvals (user_id, action, target_table, target_id, details, details_hash, expires_at)
          values (${c.org.userId}, 'hold_confirm', 'bookings', ${hold!.id}, ${tx.json({ place_id: c.placeId, slot: slot.toISOString(), head_count: headCount })}, '',
                  ${new Date(slot.getTime() - 3 * 3600_000)}) returning id`;
      });
      return a!.id;
    };
    const send = (approvalId: string, userId: string, headCount: number) => env.deps.db.service(userId, (tx) =>
      useStandingApproval(tx, { approvalId, userId, action: "hold_confirm", bookingId: hold!.id, details: { place_id: c.placeId, slot: slot.toISOString(), head_count: headCount } }));

    const a1 = await tap(6);
    expect(await send(a1, c.org.userId, 8)).toEqual({ ok: false, reason: "refused" });
    expect(await send(a1, c.member.userId, 7)).toEqual({ ok: false, reason: "refused" });
    expect(await send(a1, c.org.userId, 7)).toEqual({ ok: true });
    expect(await send(a1, c.org.userId, 7)).toEqual({ ok: false, reason: "refused" });
    expect(await env.deps.db.service(c.org.userId, (tx) => useStandingApproval(tx, { approvalId: null, userId: c.org.userId, action: "hold_confirm", bookingId: hold!.id, details: {} })))
      .toEqual({ ok: false, reason: "no_approval" });

    const a2 = await tap(6);
    expect(await env.deps.db.service(c.org.userId, (tx) => stopStandingApprovals(tx, c.org.userId, hold!.id))).toBe(1);
    expect(await send(a2, c.org.userId, 6)).toEqual({ ok: false, reason: "refused" });
    const [refusals] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.audit_log where action = 'approval.refused' and target_id = ${hold!.id}`;
    expect(refusals!.n).toBe(5);
  });
});
