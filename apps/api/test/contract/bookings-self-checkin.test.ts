/**
 * Check-in rules (plan/12 T11, K20; review round 2, minors 2 and 3):
 * only a person who is In on the Plan, only inside the table's window (from 60 minutes before the
 * table time to 4 hours after it), and never on a closed Plan (cancelled, expired or happened).
 * Made-up people and places only. Times are set from the database clock side of the test: the
 * booking is recorded, then its table time is moved to the offset under test.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { testEnv, type TestEnv } from "../helpers";
import { lockedPlan, logCount, ok, planStatus, record, refused, mountG4, type Crew } from "./bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
  mountG4(env);
});
afterAll(async () => env.close());

const base = (planId: string) => `/plans/${planId}/bookings`;
const MIN = 60_000;

/** Records a self booking, then sets its table time to `offsetMin` minutes from now (negative: already started). */
async function bookAt(c: Crew, offsetMin: number, kind: "confirmed" | "unanswered"): Promise<string> {
  const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, kind === "confirmed" ? { saidYes: true } : { route: "message" }), 201);
  const id = r.booking.id as string;
  const at = new Date(Date.now() + offsetMin * MIN);
  await env.admin.sql`update public.bookings set requested_slot = ${at}, confirmed_slot = case when confirmed_slot is null then null else ${at}::timestamptz end where id = ${id}`;
  return id;
}

/** Nothing changed: not arrived, still the same state, one log row for a booking recorded once. */
async function untouched(c: Crew, id: string, state: string, plan: string) {
  const [b] = await env.admin.sql<{ state: string; arrivedAt: Date | null }[]>`select state, arrived_at from public.bookings where id = ${id}`;
  expect(b).toMatchObject({ state, arrivedAt: null });
  expect(await logCount(env, id)).toBe(1);
  expect(await planStatus(env, c.planId)).toBe(plan);
}

describe("check-in: who may", () => {
  it("a member who is In checks in (normal check-in still works)", async () => {
    const c = await lockedPlan(env);
    const id = await bookAt(c, 10, "confirmed");
    const x = await ok(c.member, "POST", `${base(c.planId)}/${id}/check-in`);
    expect(x.booking).toMatchObject({ state: "completed", label: "Checked in" });
    expect(x.booking.arrivedAt).not.toBeNull();
    expect(await planStatus(env, c.planId)).toBe("happened");
    expect(await logCount(env, id)).toBe(2);
  });

  it("the organiser is In and checks in too", async () => {
    const c = await lockedPlan(env);
    const id = await bookAt(c, 0, "confirmed");
    await ok(c.org, "POST", `${base(c.planId)}/${id}/check-in`);
    expect(await planStatus(env, c.planId)).toBe("happened");
  });

  it.each(["maybe", "out", "invited"] as const)("a member whose answer is %s is refused (403), nothing changes", async (answer) => {
    const c = await lockedPlan(env);
    const id = await bookAt(c, 0, "confirmed");
    await env.admin.sql`update public.plan_members set state = ${answer} where plan_id = ${c.planId} and user_id = ${c.member.userId}`;
    await refused(c.member, "POST", `${base(c.planId)}/${id}/check-in`, 403, "forbidden");
    await untouched(c, id, "confirmed", "booked");
    // Someone who is In still can.
    await ok(c.org, "POST", `${base(c.planId)}/${id}/check-in`);
  });

  it("a person not In is refused on an unanswered booking too", async () => {
    const c = await lockedPlan(env);
    const id = await bookAt(c, 0, "unanswered");
    await env.admin.sql`update public.plan_members set state = 'out' where plan_id = ${c.planId} and user_id = ${c.member.userId}`;
    await refused(c.member, "POST", `${base(c.planId)}/${id}/check-in`, 403, "forbidden");
    await untouched(c, id, "handed_off", "booking");
  });

  it("a member the organiser has not approved yet, and a stranger, still learn nothing (404)", async () => {
    const c = await lockedPlan(env);
    const id = await bookAt(c, 0, "confirmed");
    await env.admin.sql`update public.plan_members set join_approved = false where plan_id = ${c.planId} and user_id = ${c.member.userId}`;
    await refused(c.member, "POST", `${base(c.planId)}/${id}/check-in`, 404, "not_found");
    await refused(c.outsider, "POST", `${base(c.planId)}/${id}/check-in`, 404, "not_found");
    await untouched(c, id, "confirmed", "booked");
  });
});

describe("check-in: the time window (60 minutes before the table to 4 hours after)", () => {
  it.each(["confirmed", "unanswered"] as const)("before the window is refused on a %s booking: 2 hours and 61 minutes early", async (kind) => {
    for (const early of [121, 61, 24 * 60 * 5]) {
      const c = await lockedPlan(env);
      const id = await bookAt(c, early, kind);
      await refused(c.member, "POST", `${base(c.planId)}/${id}/check-in`, 409, "conflict");
      await untouched(c, id, kind === "confirmed" ? "confirmed" : "handed_off", kind === "confirmed" ? "booked" : "booking");
    }
  });

  it("an early check-in on an unanswered booking leaves the organiser's answer and cancel open", async () => {
    const c = await lockedPlan(env);
    const id = await bookAt(c, 5 * 24 * 60, "unanswered");
    await refused(c.member, "POST", `${base(c.planId)}/${id}/check-in`, 409, "conflict");
    const x = await ok(c.org, "POST", `${base(c.planId)}/${id}/answer`, { answer: "no" });
    expect(x.booking.state).toBe("declined");
  });

  it("just inside the opening edge works (59 minutes early), confirmed and unanswered", async () => {
    for (const kind of ["confirmed", "unanswered"] as const) {
      const c = await lockedPlan(env);
      const id = await bookAt(c, 59, kind);
      const x = await ok(c.member, "POST", `${base(c.planId)}/${id}/check-in`);
      expect(x.booking.state).toBe("completed");
    }
  });

  it("after the window is refused: 4 hours and 1 minute, and a day, late", async () => {
    for (const kind of ["confirmed", "unanswered"] as const) {
      for (const late of [-241, -24 * 60]) {
        const c = await lockedPlan(env);
        const id = await bookAt(c, late, kind);
        await refused(c.member, "POST", `${base(c.planId)}/${id}/check-in`, 409, "conflict");
        await untouched(c, id, kind === "confirmed" ? "confirmed" : "handed_off", kind === "confirmed" ? "booked" : "booking");
      }
    }
  });

  it("just inside the closing edge works (3 hours 59 minutes late)", async () => {
    const c = await lockedPlan(env);
    const id = await bookAt(c, -239, "confirmed");
    const x = await ok(c.member, "POST", `${base(c.planId)}/${id}/check-in`);
    expect(x.booking.state).toBe("completed");
  });

  it("the window follows the confirmed time when the venue offered another time", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "message" }), 201);
    const id = r.booking.id as string;
    // The venue offered 3 hours from now, and the organiser accepted it (this sets both times to it).
    await ok(c.org, "POST", `${base(c.planId)}/${id}/answer`, { answer: "another_time", slot: new Date(Date.now() + 180 * MIN).toISOString() });
    // Now make the two times differ: the requested time is inside the window, the confirmed time is not.
    // Only a route that reads the confirmed time first refuses.
    await env.admin.sql`update public.bookings set requested_slot = now() + interval '10 minutes' where id = ${id}`;
    const [b] = await env.admin.sql<{ differ: boolean }[]>`select confirmed_slot <> requested_slot as differ from public.bookings where id = ${id}`;
    expect(b!.differ).toBe(true);
    await refused(c.member, "POST", `${base(c.planId)}/${id}/check-in`, 409, "conflict");
    // And the other way round: confirmed time inside the window, requested time far away, is allowed.
    await env.admin.sql`update public.bookings set requested_slot = now() + interval '3 hours', confirmed_slot = now() + interval '10 minutes' where id = ${id}`;
    const x = await ok(c.member, "POST", `${base(c.planId)}/${id}/check-in`);
    expect(x.booking.state).toBe("completed");
  });
});

describe("check-in: a closed plan", () => {
  it.each(["cancelled", "expired", "happened"] as const)("a %s plan takes no check-in (409 plan_closed), the booking stays as it was", async (status) => {
    const c = await lockedPlan(env);
    const id = await bookAt(c, 0, "unanswered");
    await env.admin.sql`update public.plans set status = ${status} where id = ${c.planId}`;
    await refused(c.member, "POST", `${base(c.planId)}/${id}/check-in`, 409, "plan_closed");
    await refused(c.org, "POST", `${base(c.planId)}/${id}/check-in`, 409, "plan_closed");
    await untouched(c, id, "handed_off", status);
  });

  it("a confirmed table on a closed plan is refused too", async () => {
    const c = await lockedPlan(env);
    const id = await bookAt(c, 0, "confirmed");
    await env.admin.sql`update public.plans set status = 'cancelled' where id = ${c.planId}`;
    await refused(c.member, "POST", `${base(c.planId)}/${id}/check-in`, 409, "plan_closed");
    await untouched(c, id, "confirmed", "cancelled");
  });

  it("after the organiser cancels the plan through the API, a member's check-in is refused (probe P2)", async () => {
    const c = await lockedPlan(env);
    const id = await bookAt(c, 0, "unanswered");
    await c.org.client.call("cancelPlan", { params: { planId: c.planId } });
    expect(await planStatus(env, c.planId)).toBe("cancelled");
    await refused(c.member, "POST", `${base(c.planId)}/${id}/check-in`, 409, "plan_closed");
    const [b] = await env.admin.sql<{ state: string; confirmedBy: string | null }[]>`select state, confirmed_by from public.bookings where id = ${id}`;
    expect(b).toMatchObject({ state: "handed_off", confirmedBy: null });
    expect(await planStatus(env, c.planId)).toBe("cancelled");
  });

  it("a second check-in still says already checked in (409 conflict), as before", async () => {
    const c = await lockedPlan(env);
    const id = await bookAt(c, 0, "confirmed");
    await ok(c.member, "POST", `${base(c.planId)}/${id}/check-in`);
    expect(await planStatus(env, c.planId)).toBe("happened");
    await refused(c.org, "POST", `${base(c.planId)}/${id}/check-in`, 409, "conflict");
  });
});
