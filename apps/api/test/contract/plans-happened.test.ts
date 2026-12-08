/**
 * The end of a night (plan/12 1.3, T11): "We're here" and "Yes, we went" move a decided Plan to
 * `happened` and write the member's visit, with or without a booking. Made-up people and places only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { markHappened } from "../../src/modules/plans/happened";
import { expectApiError, seedEvent, testEnv, type TestEnv } from "../helpers";
import { lockedPlan, logCount, mountG4, ok, planStatus, record, refused, type Crew, type Person } from "./bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
  mountG4(env);
});
afterAll(async () => env.close());

/** A locked Plan with its place decided, on a night that started two days ago. */
async function night(opts: { decided?: boolean } = {}): Promise<Crew> {
  const c = await lockedPlan(env);
  await env.admin.sql`update public.plans set agreed_window = tstzrange(now() - interval '2 days', now() - interval '2 days' + interval '2 hours')
                       where id = ${c.planId}`;
  if (opts.decided !== false) await decide(c, { placeId: c.placeId });
  return c;
}

async function decide(c: Crew, what: { placeId?: string; eventId?: string }) {
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.pitches (plan_id, place_id, event_id, pitched_by)
    values (${c.planId}, ${what.placeId ?? null}, ${what.eventId ?? null}, ${c.org.userId}) returning id`;
  await env.admin.sql`update public.plans set decided_pitch_id = ${p!.id} where id = ${c.planId}`;
}

const here = (who: Person, planId: string) => who.client.call("nightHere", { params: { planId } });
const went = (who: Person, planId: string, answer: boolean) => who.client.call("nightWent", { params: { planId }, body: { went: answer } });

const visits = (planId: string) => env.admin.sql<{ userId: string; placeId: string | null; eventId: string | null; evidence: string; shared: boolean; onTheNight: boolean }[]>`
  select v.user_id, v.place_id, v.event_id, v.evidence, v.shared,
         v.visit_date = (lower(p.agreed_window) at time zone 'Africa/Nairobi')::date as on_the_night
    from public.visits v join public.plans p on p.id = v.plan_id where v.plan_id = ${planId} order by v.created_at, v.id`;

const addExpiry = (planId: string) => env.admin.sql`
  insert into public.job_timers (kind, target_id, due_at, expected_version) values ('plan_expire', ${planId}, now() + interval '1 day', 1)`;

async function pending(targetId: string, kind: string): Promise<number> {
  const [r] = await env.admin.sql<{ n: number }[]>`
    select count(*)::int as n from public.job_timers where target_id = ${targetId} and kind = ${kind} and fired_at is null`;
  return r!.n;
}

const version = async (planId: string) =>
  (await env.admin.sql<{ v: number }[]>`select state_version as v from public.plans where id = ${planId}`)[0]!.v;

describe("We're here", () => {
  it.each(["locked", "booking", "booked"])("on a %s Plan with no booking: happened, one visit, no expiry timer left", async (status) => {
    const c = await night();
    await env.admin.sql`update public.plans set status = ${status} where id = ${c.planId}`;
    await addExpiry(c.planId);
    const before = await version(c.planId);
    const view = await here(c.member, c.planId);
    expect(view.me.hereAt).not.toBeNull();
    expect(await planStatus(env, c.planId)).toBe("happened");
    expect(await version(c.planId)).toBe(before + 1);
    expect(await visits(c.planId)).toEqual([
      { userId: c.member.userId, placeId: c.placeId, eventId: null, evidence: "self", shared: false, onTheNight: true },
    ]);
    expect(await pending(c.planId, "plan_expire")).toBe(0);
  });

  it("a second tap writes no second row; another member's tap writes their own", async () => {
    const c = await night();
    await here(c.member, c.planId);
    const after = await version(c.planId);
    await here(c.member, c.planId);
    expect(await visits(c.planId)).toHaveLength(1);
    await here(c.org, c.planId);
    expect((await visits(c.planId)).map((v) => v.userId).sort()).toEqual([c.member.userId, c.org.userId].sort());
    expect(await version(c.planId)).toBe(after); // the night ends once
  });

  it("taps at the same moment all succeed and write one row each", async () => {
    const c = await night();
    await Promise.all([here(c.member, c.planId), here(c.org, c.planId), here(c.member, c.planId), went(c.org, c.planId, true)]);
    expect(await planStatus(env, c.planId)).toBe("happened");
    expect((await visits(c.planId)).map((v) => v.userId).sort()).toEqual([c.member.userId, c.org.userId].sort());
  });

  it("an event Plan writes the event; a Plan with nothing decided happens with no row", async () => {
    const e = await night({ decided: false });
    const eventId = await seedEvent(env, e.placeId);
    await decide(e, { eventId });
    await here(e.member, e.planId);
    expect(await visits(e.planId)).toMatchObject([{ placeId: null, eventId }]);

    const n = await night({ decided: false });
    await here(n.member, n.planId);
    expect(await planStatus(env, n.planId)).toBe("happened");
    expect(await visits(n.planId)).toEqual([]);
  });

  it("before the table time the visit is never dated after today", async () => {
    const c = await lockedPlan(env); // tomorrow evening
    await decide(c, { placeId: c.placeId });
    await here(c.member, c.planId);
    const [v] = await env.admin.sql<{ today: boolean }[]>`
      select visit_date = (now() at time zone 'Africa/Nairobi')::date as today from public.visits where plan_id = ${c.planId}`;
    expect(v!.today).toBe(true);
  });
});

describe("Did you go?", () => {
  it("Yes the next morning does the same as We're here", async () => {
    const c = await night();
    await addExpiry(c.planId);
    await went(c.member, c.planId, true);
    expect(await planStatus(env, c.planId)).toBe("happened");
    expect(await visits(c.planId)).toEqual([
      { userId: c.member.userId, placeId: c.placeId, eventId: null, evidence: "self", shared: false, onTheNight: true },
    ]);
    expect(await pending(c.planId, "plan_expire")).toBe(0);
    await went(c.member, c.planId, true);
    await here(c.member, c.planId);
    expect(await visits(c.planId)).toHaveLength(1);
  });

  it("No changes neither the Plan nor visits", async () => {
    const c = await night();
    await addExpiry(c.planId);
    const before = await version(c.planId);
    await went(c.member, c.planId, false);
    expect(await planStatus(env, c.planId)).toBe("locked");
    expect(await version(c.planId)).toBe(before);
    expect(await visits(c.planId)).toEqual([]);
    expect(await pending(c.planId, "plan_expire")).toBe(1);
  });
});

describe("a Plan that is not decided", () => {
  it.each(["voting", "cancelled", "expired"])("a %s Plan refuses both routes and changes nothing", async (status) => {
    const c = await night();
    await env.admin.sql`update public.plans set status = ${status} where id = ${c.planId}`;
    await expectApiError(here(c.member, c.planId), 409);
    await expectApiError(went(c.member, c.planId, true), 409);
    expect(await planStatus(env, c.planId)).toBe(status);
    expect(await visits(c.planId)).toEqual([]);
  });
});

describe("bookings when the night ends", () => {
  it.each(["here", "went"])("an unanswered self-route booking is closed as completed, user_reported (%s)", async (tap) => {
    const c = await night();
    const r = await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { route: "message" }), 201);
    const id = r.booking.id as string;
    expect(await pending(id, "booking_selfcheck")).toBeGreaterThan(0);
    await (tap === "here" ? here(c.member, c.planId) : went(c.member, c.planId, true));
    const [b] = await env.admin.sql<{ state: string; confirmedBy: string; sameSlot: boolean; arrivedAt: Date | null }[]>`
      select state, confirmed_by, confirmed_slot = requested_slot as same_slot, arrived_at from public.bookings where id = ${id}`;
    expect(b).toEqual({ state: "completed", confirmedBy: "user_reported", sameSlot: true, arrivedAt: null });
    expect(await pending(id, "booking_selfcheck")).toBe(0);
    expect(await logCount(env, id)).toBe(2);
    expect(await planStatus(env, c.planId)).toBe("happened");
    expect(await visits(c.planId)).toMatchObject([{ evidence: "self" }]);
  });

  it("a confirmed table is left as it is; the closed Plan then takes no check-in", async () => {
    const c = await night();
    const r = await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { saidYes: true }), 201);
    const id = r.booking.id as string;
    await here(c.member, c.planId);
    const [b] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${id}`;
    expect(b!.state).toBe("confirmed");
    expect(await logCount(env, id)).toBe(1);
    // Main's check-in guard: a finished Plan takes none (plan_closed), so the table stays confirmed.
    await refused(c.org, "POST", `/plans/${c.planId}/bookings/${id}/check-in`, 409, "plan_closed");
    expect((await visits(c.planId)).map((v) => [v.userId, v.evidence])).toEqual([[c.member.userId, "self"]]);
  });

  it("a booking check-in on a locked Plan ends it with a booking visit; a later tap by another member adds a self row", async () => {
    const c = await night();
    const r = await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { saidYes: true }), 201);
    const id = r.booking.id as string;
    // The check-in window is 60 minutes before the table time to 4 hours after it.
    await env.admin.sql`update public.bookings set requested_slot = now(), confirmed_slot = now() where id = ${id}`;
    await addExpiry(c.planId);
    await ok(c.member, "POST", `/plans/${c.planId}/bookings/${id}/check-in`);
    expect(await planStatus(env, c.planId)).toBe("happened");
    expect(await pending(c.planId, "plan_expire")).toBe(0);
    await here(c.org, c.planId);
    expect((await visits(c.planId)).map((v) => [v.userId, v.evidence])).toEqual([[c.member.userId, "booking"], [c.org.userId, "self"]]);
  });
});

describe("a person with no account", () => {
  it("ends the night with no visit row; a member's tap later writes theirs", async () => {
    const c = await night();
    const r = await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { route: "call" }), 201);
    await env.deps.db.service(null, (tx) => markHappened(tx, { planId: c.planId, userId: null, evidence: "self" }));
    expect(await planStatus(env, c.planId)).toBe("happened");
    expect(await visits(c.planId)).toEqual([]);
    const [b] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${r.booking.id}`;
    expect(b!.state).toBe("completed");
    await here(c.member, c.planId);
    expect(await visits(c.planId)).toMatchObject([{ userId: c.member.userId }]);
  });
});
