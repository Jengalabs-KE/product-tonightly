/**
 * G4 self routes: record, "Did they say yes?", cancel, check-in, the booking log and the desk queue.
 * Each "Done when" line of the brief has a test here or in approvals-standing.test.ts.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { selfCheck } from "../../src/modules/plans/timers";
import { signIn, testEnv, type TestEnv } from "../helpers";
import { lockedPlan, logCount, ok, planStatus, record, refused, sentCounts, testCode } from "./bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const base = (planId: string) => `/plans/${planId}/bookings`;

describe("record a self booking", () => {
  it("the organiser records a booking they made by phone; the plan shows Booked", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { saidYes: true, tableName: "Test" }), 201);
    expect(r.booking).toMatchObject({ route: "call", state: "confirmed", label: "Confirmed by you", partySize: 4, approvalNeeded: null });
    expect(r.booking.code).toMatch(/^TNL-[A-Z0-9]{6}$/);
    expect(r.booking.confirmedSlot).toBe(new Date(c.slot).toISOString());
    expect(await planStatus(env, c.planId)).toBe("booked");
    const view = await c.member.client.call("getPlan", { params: { planId: c.planId } });
    expect(view.plan.status).toBe("booked");
    expect(await logCount(env, r.booking.id)).toBe(1);
    // Members read the booking and its log.
    const read = await ok(c.member, "GET", base(c.planId));
    expect(read.booking.id).toBe(r.booking.id);
    // pwfix9: the member confirmed nothing, so is told who did. The organiser still reads "by you".
    expect(read.booking.label).toMatch(/^Confirmed by (?!you$).+/);
    expect((await ok(c.org, "GET", base(c.planId))).booking.label).toBe("Confirmed by you");
    expect(read.log).toHaveLength(1);
    expect(read.log[0]).toMatchObject({ fromState: null, toState: "confirmed", cause: "user", what: "recorded" });
  });

  it("a walk-in is booked at once, labelled Walk-in", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "walk_in" }), 201);
    expect(r.booking).toMatchObject({ route: "walk_in", state: "confirmed", label: "Walk-in" });
    expect(await planStatus(env, c.planId)).toBe("booked");
  });

  it("a message not yet answered is handed off: the plan is booking and the K12 checks are set", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "message" }), 201);
    expect(r.booking).toMatchObject({ route: "message", state: "handed_off", label: "Not confirmed yet" });
    expect(await planStatus(env, c.planId)).toBe("booking");
    const timers = await env.admin.sql<{ dueAt: Date }[]>`select due_at from public.job_timers
      where target_id = ${r.booking.id} and kind = 'booking_selfcheck' and fired_at is null order by due_at`;
    expect(timers.length).toBeGreaterThanOrEqual(1);
    expect(timers.length).toBeLessThanOrEqual(2);
    expect(Math.abs(timers[0]!.dueAt.getTime() - (Date.now() + 45 * 60_000))).toBeLessThan(60_000);
  });

  it("each K12 check, when due, asks the organiser once and changes nothing", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "message" }), 201);
    const sent = () => env.admin.sql<{ userId: string; placeId: string }[]>`
      select user_id, payload ->> 'placeId' as place_id from public.notifications
       where type = 'plan_self_check' and payload ->> 'planId' = ${c.planId}`;
    const [checks] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.job_timers
      where target_id = ${r.booking.id} and kind = 'booking_selfcheck' and fired_at is null`;
    expect(checks!.n).toBe(2);
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where target_id = ${r.booking.id}`;
    await env.worker.tick();
    const rows = await sent();
    expect(rows).toEqual([1, 2].map(() => ({ userId: c.org.userId, placeId: c.placeId })));
    // The same job again sends nothing more.
    const [t] = await env.admin.sql<{ id: string; expectedVersion: number }[]>`
      select id, expected_version from public.job_timers where target_id = ${r.booking.id} limit 1`;
    const again = await env.deps.db.service(null, (tx) => selfCheck(tx, r.booking.id, t!.id, t!.expectedVersion));
    expect(again).toEqual({ action: "already_sent" });
    expect(await sent()).toHaveLength(2);
    const [b] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${r.booking.id}`;
    expect(b!.state).toBe("handed_off");
    expect(await planStatus(env, c.planId)).toBe("booking");
  });

  it("a K12 check sends nothing once the venue has answered, the table time has passed or the booking has moved on", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "message" }), 201);
    const [v] = await env.admin.sql<{ stateVersion: number }[]>`select state_version from public.bookings where id = ${r.booking.id}`;
    const run = (version = v!.stateVersion) => env.deps.db.service(null, (tx) => selfCheck(tx, r.booking.id, randomUUID(), version));
    expect(await run(v!.stateVersion - 1)).toEqual({ action: "stale" });
    await env.admin.sql`update public.bookings set requested_slot = now() - interval '1 minute' where id = ${r.booking.id}`;
    expect(await run()).toEqual({ action: "table_passed" });
    await env.admin.sql`update public.bookings set state = 'declined' where id = ${r.booking.id}`;
    expect(await run()).toMatchObject({ action: "not_applicable" });
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.notifications
      where type = 'plan_self_check' and payload ->> 'planId' = ${c.planId}`;
    expect(n!.n).toBe(0);
  });

  it("refuses a second self booking while one is live, and a booking before the plan is locked", async () => {
    const c = await lockedPlan(env);
    await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "message" }), 201);
    await refused(c.org, "POST", `${base(c.planId)}/self`, 409, "conflict", record(c));
    const d = await lockedPlan(env);
    await env.admin.sql`update public.plans set status = 'voting' where id = ${d.planId}`;
    await refused(d.org, "POST", `${base(d.planId)}/self`, 409, "conflict", record(d));
    // A booked plan needs its table cancelled first.
    const e = await lockedPlan(env);
    await ok(e.org, "POST", `${base(e.planId)}/self`, record(e, { saidYes: true }), 201);
    await refused(e.org, "POST", `${base(e.planId)}/self`, 409, "conflict", record(e));
  });

  it("a self-route tap during an agent attempt withdraws it first, with a log row", async () => {
    const c = await lockedPlan(env);
    const [agent] = await env.admin.sql<{ id: string }[]>`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code)
      values (${c.planId}, ${c.placeId}, ${c.org.userId}, 1, 'whatsapp', 'sent', ${c.slot}, 4, ${testCode()}) returning id`;
    await env.admin.sql`update public.plans set status = 'booking' where id = ${c.planId}`;
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { saidYes: true }), 201);
    expect(r.withdrewBookingId).toBe(agent!.id);
    const [a] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${agent!.id}`;
    expect(a!.state).toBe("withdrawn");
    expect(await logCount(env, agent!.id)).toBe(1);
    // The agent's booking is not the self route's to cancel.
    await refused(c.org, "POST", `${base(c.planId)}/${agent!.id}/cancel`, 409, "conflict");
  });

  it("checks the body: party size, the table time, an unknown place", async () => {
    const c = await lockedPlan(env);
    await refused(c.org, "POST", `${base(c.planId)}/self`, 400, "bad_request", record(c, { partySize: 41 }));
    await refused(c.org, "POST", `${base(c.planId)}/self`, 400, "bad_request", record(c, { slot: "2020-01-01T19:00:00Z" }));
    await refused(c.org, "POST", `${base(c.planId)}/self`, 400, "bad_request", record(c, { route: "carrier_pigeon" }));
    await refused(c.org, "POST", `${base(c.planId)}/self`, 404, "not_found", record(c, { placeId: "00000000-0000-4000-8000-00000000dead" }));
  });
});

describe("Did they say yes?", () => {
  async function handedOff() {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "call" }), 201);
    return { c, id: r.booking.id as string };
  }

  it("yes: confirmed by you, the plan is Booked, the K12 checks stop", async () => {
    const { c, id } = await handedOff();
    const r = await ok(c.org, "POST", `${base(c.planId)}/${id}/answer`, { answer: "yes" });
    expect(r.booking).toMatchObject({ state: "confirmed", label: "Confirmed by you" });
    expect(await planStatus(env, c.planId)).toBe("booked");
    expect(await logCount(env, id)).toBe(2);
    const [t] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.job_timers where target_id = ${id} and fired_at is null`;
    expect(t!.n).toBe(0);
  });

  it("no: the booking is declined and the plan goes back to choosing (locked, no live booking)", async () => {
    const { c, id } = await handedOff();
    const r = await ok(c.org, "POST", `${base(c.planId)}/${id}/answer`, { answer: "no" });
    expect(r.booking).toMatchObject({ state: "declined", label: "They said no" });
    expect(await planStatus(env, c.planId)).toBe("locked");
    expect(await logCount(env, id)).toBe(2);
    // The next place can be booked straight away.
    await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "walk_in" }), 201);
  });

  it("another time: accepting the venue's time confirms at that time", async () => {
    const { c, id } = await handedOff();
    const later = new Date(Date.parse(c.slot) + 3600_000).toISOString();
    const r = await ok(c.org, "POST", `${base(c.planId)}/${id}/answer`, { answer: "another_time", slot: later });
    expect(r.booking).toMatchObject({ state: "confirmed", slot: later, confirmedSlot: later, label: "Confirmed by you" });
    expect(await planStatus(env, c.planId)).toBe("booked");
    expect(await logCount(env, id)).toBe(2);
  });

  it("an answer is taken once; another time needs its time", async () => {
    const { c, id } = await handedOff();
    await refused(c.org, "POST", `${base(c.planId)}/${id}/answer`, 400, "bad_request", { answer: "another_time" });
    await ok(c.org, "POST", `${base(c.planId)}/${id}/answer`, { answer: "yes" });
    await refused(c.org, "POST", `${base(c.planId)}/${id}/answer`, 409, "conflict", { answer: "no" });
    expect(await logCount(env, id)).toBe(2);
  });
});

describe("cancel", () => {
  it("gives the text to send, sends nothing, writes one log row and puts the plan back to locked", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { saidYes: true, partySize: 6, tableName: "Test" }), 201);
    const before = await sentCounts(env);
    const x = await ok(c.org, "POST", `${base(c.planId)}/${r.booking.id}/cancel`);
    expect(x.booking).toMatchObject({ state: "cancelled_by_user", label: "Cancelled" });
    expect(x.messageToSend).toMatch(/^Hi, we no longer need the table for 6 on .+ at \d{1,2}:\d{2}(am|pm)\. Name: Test\. Ref TNL-[A-Z0-9]{6}\. Sorry, and thank you\.$/);
    // Nothing goes to the venue. The people Going and Maybe are told the table went (ps34 T37).
    const [alerts] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.notifications where type = 'plan_changed' and payload ->> 'planId' = ${c.planId}
         and payload ->> 'bookingState' = 'cancelled_by_user'`;
    expect(alerts!.n).toBeGreaterThan(0);
    const after = await sentCounts(env);
    expect({ ...after, notifications: after.notifications! - alerts!.n }).toEqual(before);
    expect(await logCount(env, r.booking.id)).toBe(2);
    expect(await planStatus(env, c.planId)).toBe("locked");
    await refused(c.org, "POST", `${base(c.planId)}/${r.booking.id}/cancel`, 409, "conflict");
    expect(await logCount(env, r.booking.id)).toBe(2);
  });

  it("a walk-in cancel has no text to send", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "walk_in" }), 201);
    const x = await ok(c.org, "POST", `${base(c.planId)}/${r.booking.id}/cancel`);
    expect(x.messageToSend).toBeNull();
  });
});

describe("check-in", () => {
  it("ends the night with a visit row for the member who checked in, evidence booking", async () => {
    const c = await lockedPlan(env);
    const [p] = await env.admin.sql<{ id: string }[]>`
      insert into public.pitches (plan_id, place_id, pitched_by) values (${c.planId}, ${c.placeId}, ${c.org.userId}) returning id`;
    await env.admin.sql`update public.plans set decided_pitch_id = ${p!.id} where id = ${c.planId}`;
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { saidYes: true }), 201);
    await env.admin.sql`update public.bookings set requested_slot = now(), confirmed_slot = now() where id = ${r.booking.id}`;
    await ok(c.member, "POST", `${base(c.planId)}/${r.booking.id}/check-in`);
    expect(await planStatus(env, c.planId)).toBe("happened");
    const rows = await env.admin.sql<{ userId: string; placeId: string; evidence: string; shared: boolean }[]>`
      select user_id, place_id, evidence, shared from public.visits where plan_id = ${c.planId}`;
    expect(rows).toEqual([{ userId: c.member.userId, placeId: c.placeId, evidence: "booking", shared: false }]);
  });

  it("marks the booking arrived once; a second check-in is refused; the plan has happened", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { saidYes: true }), 201);
    await env.admin.sql`update public.bookings set requested_slot = now(), confirmed_slot = now() where id = ${r.booking.id}`;
    // Any member who is in may check in, not only the organiser.
    const x = await ok(c.member, "POST", `${base(c.planId)}/${r.booking.id}/check-in`);
    expect(x.booking).toMatchObject({ state: "completed", label: "Checked in" });
    expect(x.booking.arrivedAt).not.toBeNull();
    expect(await planStatus(env, c.planId)).toBe("happened");
    await refused(c.org, "POST", `${base(c.planId)}/${r.booking.id}/check-in`, 409, "conflict");
    await refused(c.member, "POST", `${base(c.planId)}/${r.booking.id}/check-in`, 409, "conflict");
    expect(await logCount(env, r.booking.id)).toBe(2);
    // Arrived is kept: cancel is refused, and the database will not move arrived_at.
    await refused(c.org, "POST", `${base(c.planId)}/${r.booking.id}/cancel`, 409, "conflict");
    await expect(env.admin.sql`update public.bookings set arrived_at = now() + interval '1 hour' where id = ${r.booking.id}`).rejects.toThrow(/already checked in/);
  });

  it("a self booking nobody answered can still be checked in: it ends as completed, user_reported", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "message" }), 201);
    expect(r.booking.state).toBe("handed_off");
    await env.admin.sql`update public.bookings set requested_slot = now() where id = ${r.booking.id}`;
    const x = await ok(c.member, "POST", `${base(c.planId)}/${r.booking.id}/check-in`);
    expect(x.booking).toMatchObject({ state: "completed", label: "Checked in" });
    expect(x.booking.arrivedAt).not.toBeNull();
    const [row] = await env.admin.sql<{ confirmedBy: string; confirmedSlot: Date; requestedSlot: Date }[]>`
      select confirmed_by, confirmed_slot, requested_slot from public.bookings where id = ${r.booking.id}`;
    expect(row!.confirmedBy).toBe("user_reported");
    expect(row!.confirmedSlot.getTime()).toBe(row!.requestedSlot.getTime());
    const [open] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.job_timers where target_id = ${r.booking.id} and kind = 'booking_selfcheck' and fired_at is null`;
    expect(open!.n).toBe(0);
    expect(await planStatus(env, c.planId)).toBe("happened");
    expect(await logCount(env, r.booking.id)).toBe(2);
  });

  it("a draft waiting for the organiser's OK and an ended booking cannot be checked in", async () => {
    const c = await lockedPlan(env, { priceMinor: 200_000 });
    await ok(c.org, "PUT", `/plans/${c.planId}/standing-approval`, {
      maxPartySize: 2, maxSpendPerHeadMinor: 250_000, currency: "KES",
      earliest: new Date(Date.parse(c.slot) - 3600_000).toISOString(), latest: new Date(Date.parse(c.slot) + 7200_000).toISOString() });
    const d = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { saidYes: true }), 201);
    expect(d.booking.state).toBe("draft");
    await refused(c.org, "POST", `${base(c.planId)}/${d.booking.id}/check-in`, 409, "conflict");
    expect(await logCount(env, d.booking.id)).toBe(1);

    const e = await lockedPlan(env);
    const r = await ok(e.org, "POST", `${base(e.planId)}/self`, record(e, { route: "message" }), 201);
    await ok(e.org, "POST", `${base(e.planId)}/${r.booking.id}/cancel`);
    await refused(e.org, "POST", `${base(e.planId)}/${r.booking.id}/check-in`, 409, "conflict");
  });
});

describe("the booking log", () => {
  it("every change writes exactly one row; a row cannot be changed or deleted", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "message" }), 201);
    const id = r.booking.id as string;
    expect(await logCount(env, id)).toBe(1);
    await ok(c.org, "POST", `${base(c.planId)}/${id}/answer`, { answer: "yes" });
    expect(await logCount(env, id)).toBe(2);
    await env.admin.sql`update public.bookings set requested_slot = now(), confirmed_slot = now() where id = ${id}`;
    await ok(c.member, "POST", `${base(c.planId)}/${id}/check-in`);
    expect(await logCount(env, id)).toBe(3);
    const rows = await env.admin.sql<{ fromState: string | null; toState: string; detail: { what: string; by: string } }[]>`
      select from_state, to_state, detail from public.booking_events where booking_id = ${id} order by seq`;
    expect(rows.map((x) => [x.fromState, x.toState, x.detail.what])).toEqual([
      [null, "handed_off", "recorded"],
      ["handed_off", "confirmed", "said_yes"],
      ["confirmed", "completed", "checked_in"],
    ]);
    expect(rows[0]!.detail.by).toBe(c.org.userId);
    expect(rows[2]!.detail.by).toBe(c.member.userId);
    // Append-only: not even the migration owner or the service key can change or delete a row.
    await expect(env.admin.sql`update public.booking_events set to_state = 'declined' where booking_id = ${id}`).rejects.toThrow();
    await expect(env.admin.sql`delete from public.booking_events where booking_id = ${id}`).rejects.toThrow();
    await expect(env.admin.sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      await tx`update public.booking_events set detail = '{}'::jsonb where booking_id = ${id}`;
    })).rejects.toThrow();
    await expect(env.admin.sql.begin(async (tx) => {
      await tx.unsafe("set local role service_role");
      await tx`delete from public.booking_events where booking_id = ${id}`;
    })).rejects.toThrow();
    expect(await logCount(env, id)).toBe(3);
  });

  it("people outside the plan cannot read it", async () => {
    const c = await lockedPlan(env);
    await ok(c.org, "POST", `${base(c.planId)}/self`, record(c), 201);
    await refused(c.outsider, "GET", base(c.planId), 404, "not_found");
    await refused(c.guest, "GET", base(c.planId), 403, "guest_not_allowed");
  });
});

describe("who may book", () => {
  it("a web guest, a member who is not the organiser and an outsider are each refused on every booking route", async () => {
    const c = await lockedPlan(env);
    const live = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { route: "message" }), 201);
    const id = live.booking.id as string;
    const writes: [string, string, unknown?][] = [
      ["POST", `${base(c.planId)}/self`, record(c)],
      ["POST", `${base(c.planId)}/${id}/answer`, { answer: "yes" }],
      ["POST", `${base(c.planId)}/${id}/approve`],
      ["POST", `${base(c.planId)}/${id}/cancel`],
      ["POST", `/plans/${c.planId}/desk-requests`, { kind: "hold", placeId: c.placeId, slot: c.slot, partySize: 4 }],
    ];
    for (const [m, p, b] of writes) {
      await refused(c.guest, m, p, 403, "guest_not_allowed", b);
      await refused(c.member, m, p, 403, "forbidden", b);
      await refused(c.outsider, m, p, 404, "not_found", b);
    }
    // Check-in: guests and outsiders too.
    await refused(c.guest, "POST", `${base(c.planId)}/${id}/check-in`, 403, "guest_not_allowed");
    await refused(c.outsider, "POST", `${base(c.planId)}/${id}/check-in`, 404, "not_found");
    // Nothing changed: still one booking with one log row, still handed off.
    expect(await logCount(env, id)).toBe(1);
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.bookings where plan_id = ${c.planId}`;
    expect(n!.n).toBe(1);
    expect(await planStatus(env, c.planId)).toBe("booking");
  });

  it("no token, a forged token and a signed-out session are refused", async () => {
    const c = await lockedPlan(env);
    const res = await env.app.request(`http://api.test${base(c.planId)}/self`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(record(c)),
    });
    expect(res.status).toBe(401);
    const forged = await env.app.request(`http://api.test${base(c.planId)}/self`, {
      method: "POST", headers: { "content-type": "application/json", authorization: "Bearer not.a.token" }, body: JSON.stringify(record(c)),
    });
    expect(forged.status).toBe(401);
    const x = await signIn(env);
    await x.client.call("signOut");
    await refused(x, "POST", `${base(c.planId)}/self`, 401, "session_ended", record(c));
  });
});

describe("the desk route", () => {
  it("a hold request lands in the desk queue with its asked time and a 15-minute alarm, and sends nothing", async () => {
    const c = await lockedPlan(env);
    await env.admin.sql`update public.plans set status = 'voting' where id = ${c.planId}`;
    const before = await sentCounts(env);
    const r = await ok(c.org, "POST", `/plans/${c.planId}/desk-requests`,
      { kind: "hold", placeId: c.placeId, slot: c.slot, partySize: 6, note: "Window table if they can" }, 201);
    expect(r.nothingSent).toBe(true);
    expect(r.deskRequest).toMatchObject({ kind: "hold", status: "open", partySize: 6, bookingId: null });
    expect(Date.parse(r.deskRequest.alarmAt) - Date.parse(r.deskRequest.askedAt)).toBe(15 * 60_000);
    expect(Math.abs(Date.parse(r.deskRequest.askedAt) - Date.now())).toBeLessThan(60_000);
    expect(await sentCounts(env)).toEqual(before);
    // A second tap does not queue the desk twice.
    await refused(c.org, "POST", `/plans/${c.planId}/desk-requests`, 409, "conflict", { kind: "hold", placeId: c.placeId, slot: c.slot, partySize: 6 });
    // The desk sees it, soonest alarm first. Only ops and the founder.
    const ops = await signIn(env);
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${ops.userId}, 'ops')`;
    const q = await ok(ops, "GET", "/desk/requests");
    expect(q.requests.some((d: { id: string }) => d.id === r.deskRequest.id)).toBe(true);
    await refused(c.org, "GET", "/desk/requests", 403, "forbidden");
  });

  it("a change request names the live booking, lands with its alarm and sends nothing", async () => {
    const c = await lockedPlan(env);
    const b = await ok(c.org, "POST", `${base(c.planId)}/self`, record(c, { saidYes: true }), 201);
    await refused(c.org, "POST", `/plans/${c.planId}/desk-requests`, 400, "bad_request", { kind: "change", placeId: c.placeId, slot: c.slot, partySize: 8 });
    const before = await sentCounts(env);
    const r = await ok(c.org, "POST", `/plans/${c.planId}/desk-requests`,
      { kind: "change", bookingId: b.booking.id, placeId: c.placeId, slot: c.slot, partySize: 8 }, 201);
    expect(r.deskRequest).toMatchObject({ kind: "change", bookingId: b.booking.id, status: "open" });
    expect(Date.parse(r.deskRequest.alarmAt) - Date.parse(r.deskRequest.askedAt)).toBe(15 * 60_000);
    expect(await sentCounts(env)).toEqual(before);
    // The booking itself is unchanged until the desk handles it: no log row for a request.
    expect(await logCount(env, b.booking.id)).toBe(1);
  });

  it("the asked time and the alarm come from the database clock and cannot be changed", async () => {
    const c = await lockedPlan(env);
    const r = await ok(c.org, "POST", `/plans/${c.planId}/desk-requests`, { kind: "hold", placeId: c.placeId, slot: c.slot, partySize: 2 }, 201);
    await expect(env.admin.sql`update public.booking_desk_requests set alarm_at = alarm_at + interval '1 hour' where id = ${r.deskRequest.id}`).rejects.toThrow();
  });
});
