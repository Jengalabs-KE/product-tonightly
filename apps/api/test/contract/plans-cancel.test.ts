/**
 * Contract tests: cancel (T12), "Re-open the vote" (T10) and "keep or cancel?" (2.7) on a group-loop
 * Plan (plan/12 G3). Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nudgePlan } from "../../src/modules/plans/lock";
import { expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { ok, refused, sentCounts, testCode } from "./bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

/** A group-loop Plan for tomorrow evening with two places and friends who joined by the link. */
async function loopPlan(opts: { friends?: number } = {}) {
  const places = await seedPlaces(env, 2);
  const org = await signIn(env);
  const t = tomorrowEvening();
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...t, preset: "simple", options: places } });
  const friends: Who[] = [];
  for (let i = 0; i < (opts.friends ?? 1); i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    friends.push(f);
  }
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  return { org, friends, plan, places, pitches, planId: plan.id, slot: t.proposedWindow.start };
}

type Loop = Awaited<ReturnType<typeof loopPlan>>;

/** A friend picks the first place and the organiser locks on it. */
async function lockedLoop(opts: { friends?: number } = {}): Promise<Loop> {
  const p = await loopPlan(opts);
  const picker = p.friends[0] ?? p.org;
  await picker.client.call("castVote", { params: { planId: p.planId, pitchId: p.pitches[0]!.id }, body: { value: "in" } });
  await p.org.client.call("lockPlan", { params: { planId: p.planId } });
  return p;
}

/** The organiser records a booking of their own: `saidYes` false leaves the Plan `booking`, true `booked`. */
async function book(p: Loop, over: Record<string, unknown> = {}) {
  const body = { route: "call", placeId: p.places[0]!, slot: p.slot, partySize: 4, saidYes: false, ...over };
  return (await ok(p.org, "POST", `/plans/${p.planId}/bookings/self`, body, 201)).booking as { id: string; code: string; state: string };
}

const status = async (planId: string) =>
  (await env.admin.sql<{ status: string }[]>`select status from public.plans where id = ${planId}`)[0]!.status;

const pending = (planId: string) => env.admin.sql<{ kind: string; due: Date }[]>`
  select kind, due_at as due from public.job_timers
   where fired_at is null and (target_id = ${planId} or target_id in (select id from public.bookings where plan_id = ${planId}))
   order by kind`;

const changes = (planId: string, what: string) => env.admin.sql<{ summary: string }[]>`
  select summary from public.plan_changes where plan_id = ${planId} and what = ${what}`;

const lines = (planId: string, kind: string) => env.admin.sql`
  select 1 from public.plan_messages where plan_id = ${planId} and kind = ${kind}`;

const cancel = (who: Who, planId: string) => who.client.call("cancelPlan", { params: { planId } });
const reopen = (who: Who, planId: string, body: { deadline?: string } = {}) =>
  who.client.call("reopenPlan", { params: { planId }, body });

async function addTimer(planId: string, kind: string) {
  await env.admin.sql`insert into public.job_timers (kind, target_id, due_at) values (${kind}, ${planId}, now() + interval '1 day')`;
}

describe("cancel (T12)", () => {
  it("from an open plan: cancelled, no timer left, one change logged, and nothing to send", async () => {
    const p = await loopPlan();
    // ps34 T34: one or two reminders, as the time of day leaves room for them before the cutoff.
    const kinds = (await pending(p.planId)).map((t) => t.kind);
    expect(kinds.filter((k) => k !== "plan_nudge")).toEqual(["plan_deadline", "plan_lock_confirm"]);
    expect(kinds.filter((k) => k === "plan_nudge").length).toBeGreaterThanOrEqual(1);
    expect(kinds.filter((k) => k === "plan_nudge").length).toBeLessThanOrEqual(2);
    // Kinds other parts add are stopped too: the list is not fixed.
    await addTimer(p.planId, "plan_expire");
    await addTimer(p.planId, "walkin_offer");
    const r = await cancel(p.org, p.planId);
    expect(r.plan.status).toBe("cancelled");
    expect(r.toSend).toEqual([]);
    expect(await pending(p.planId)).toEqual([]);
    expect(await changes(p.planId, "cancel")).toHaveLength(1);
    await expectApiError(cancel(p.org, p.planId), 409, "plan_closed");
    expect(await changes(p.planId, "cancel")).toHaveLength(1);
  });

  it("from locked: no timer left pending", async () => {
    const p = await lockedLoop();
    await addTimer(p.planId, "plan_rsvp_by");
    await addTimer(p.planId, "plan_expire");
    expect((await cancel(p.org, p.planId)).plan.status).toBe("cancelled");
    expect(await pending(p.planId)).toEqual([]);
    expect(await changes(p.planId, "cancel")).toHaveLength(1);
  });

  it("from booking and booked: gives the text, ends the booking with a log row, sends nothing to the venue", async () => {
    for (const saidYes of [false, true]) {
      const p = await lockedLoop();
      const b = await book(p, { saidYes });
      expect(await status(p.planId)).toBe(saidYes ? "booked" : "booking");
      if (!saidYes) expect((await pending(p.planId)).map((t) => t.kind)).toContain("booking_selfcheck");
      const before = await sentCounts(env);

      const r = await cancel(p.org, p.planId);
      expect(r.plan.status).toBe("cancelled");
      expect(r.toSend).toHaveLength(1);
      expect(r.toSend![0]).toMatchObject({ bookingId: b.id, placeId: p.places[0] });
      expect(r.toSend![0]!.messageToSend).toContain(`Ref ${b.code}`);
      expect(r.toSend![0]!.messageToSend).toContain("no longer need the table for 4");
      expect(await pending(p.planId)).toEqual([]);

      const [row] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${b.id}`;
      expect(row!.state).toBe("cancelled_by_user");
      const log = await env.admin.sql<{ what: string }[]>`
        select detail ->> 'what' as what from public.booking_events where booking_id = ${b.id} and to_state = 'cancelled_by_user'`;
      expect(log.map((l) => l.what)).toEqual(["cancelled"]);

      // Only the friend's "called off" notice: nothing to or about the venue.
      const after = await sentCounts(env);
      expect(after.booking_messages).toBe(before.booking_messages);
      expect(after.agent_actions).toBe(before.agent_actions);
      expect(after.job_timers).toBe(before.job_timers);
      expect(after.notifications! - before.notifications!).toBe(1);
      expect(await changes(p.planId, "cancel")).toHaveLength(1);
    }
  });

  it("a walk-in gives no text", async () => {
    const p = await lockedLoop();
    const b = await book(p, { route: "walk_in" });
    const r = await cancel(p.org, p.planId);
    expect(r.plan.status).toBe("cancelled");
    expect(r.toSend).toEqual([]);
    const [row] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${b.id}`;
    expect(row!.state).toBe("cancelled_by_user");
  });

  it("a booking still waiting for the organiser's OK is ended too, on a locked plan", async () => {
    const p = await lockedLoop();
    const b = await book(p);
    await env.admin.sql`update public.bookings set state = 'draft', awaiting_approval = 'handed_off', approval_reasons = '{party_size}'
                         where id = ${b.id}`;
    await env.admin.sql`update public.plans set status = 'locked' where id = ${p.planId}`;
    await expectApiError(reopen(p.org, p.planId), 409, "plan_closed");
    const r = await cancel(p.org, p.planId);
    expect(r.toSend).toHaveLength(1);
    const [row] = await env.admin.sql<{ state: string; waiting: string | null }[]>`
      select state, awaiting_approval as waiting from public.bookings where id = ${b.id}`;
    expect(row).toEqual({ state: "cancelled_by_user", waiting: null });
  });

  it("an agent booking refuses (it goes through the booking sheet) and nothing changes", async () => {
    const p = await lockedLoop();
    await env.admin.sql`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code)
      values (${p.planId}, ${p.places[0]!}, ${p.org.userId}, 1, 'whatsapp', 'sent', ${p.slot}, 4, ${testCode()})`;
    await env.admin.sql`update public.plans set status = 'booking' where id = ${p.planId}`;
    await addTimer(p.planId, "plan_expire");
    const snap = async () => ({
      plan: (await env.admin.sql`select status, state_version from public.plans where id = ${p.planId}`)[0],
      bookings: await env.admin.sql`select state, state_version from public.bookings where plan_id = ${p.planId}`,
      timers: await pending(p.planId),
      changes: await changes(p.planId, "cancel"),
      lines: await lines(p.planId, "cancelled"),
      sent: await sentCounts(env),
    });
    const before = await snap();
    const e = await expectApiError(cancel(p.org, p.planId), 409, "conflict");
    expect(e.message).toContain("goes through the booking sheet");
    expect(await snap()).toEqual(before);
    // Also from locked: re-open refuses while the assistant holds the booking.
    await env.admin.sql`update public.plans set status = 'locked' where id = ${p.planId}`;
    expect((await expectApiError(reopen(p.org, p.planId), 409, "conflict")).message).toContain("booking sheet");
  });

  it("a checked-in plan and the end states refuse; only the organiser can cancel or re-open", async () => {
    const p = await lockedLoop();
    const friend = p.friends[0]!;
    await expectApiError(cancel(friend, p.planId), 403);
    await expectApiError(reopen(friend, p.planId), 403);
    const stranger = await signIn(env);
    await expectApiError(cancel(stranger, p.planId), 404);

    const b = await book(p, { saidYes: true });
    // Check-in opens an hour before the table: bring tomorrow's table to now.
    await env.admin.sql`update public.bookings set requested_slot = now(), confirmed_slot = now() where id = ${b.id}`;
    await ok(p.org, "POST", `/plans/${p.planId}/bookings/${b.id}/check-in`);
    expect(await status(p.planId)).toBe("happened");
    await expectApiError(cancel(p.org, p.planId), 409, "plan_closed");
    // Checked in, whatever the plan row says.
    await env.admin.sql`update public.plans set status = 'booked' where id = ${p.planId}`;
    await expectApiError(cancel(p.org, p.planId), 409, "plan_closed");
    for (const end of ["happened", "expired", "cancelled"]) {
      const q = await lockedLoop({ friends: 0 });
      await env.admin.sql`update public.plans set status = ${end} where id = ${q.planId}`;
      await expectApiError(cancel(q.org, q.planId), 409, "plan_closed");
      await expectApiError(reopen(q.org, q.planId), 409, "plan_closed");
      expect(await changes(q.planId, "cancel")).toEqual([]);
    }
  });

  it("an older (non-loop) plan is cancelled as before: no texts, no change log", async () => {
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const r = await cancel(org, plan.id);
    expect(r.plan.status).toBe("cancelled");
    expect(r).not.toHaveProperty("toSend");
    expect(await changes(plan.id, "cancel")).toEqual([]);
  });
});

describe("keep or cancel? (2.7)", () => {
  const out = (who: Who, planId: string) => who.client.call("setMyState", { params: { planId }, body: { state: "out" } });

  it("asks once when everyone but the organiser is out, and the plan stays live", async () => {
    const p = await lockedLoop({ friends: 2 });
    const [b, c] = p.friends;
    await out(b!, p.planId);
    expect(await lines(p.planId, "keep_or_cancel")).toHaveLength(0);
    const before = await sentCounts(env);
    await out(c!, p.planId);
    expect(await lines(p.planId, "keep_or_cancel")).toHaveLength(1);
    expect((await sentCounts(env)).notifications).toBe(before.notifications);
    await out(c!, p.planId);
    await c!.client.call("setMyState", { params: { planId: p.planId }, body: { state: "in" } });
    await out(c!, p.planId);
    expect(await lines(p.planId, "keep_or_cancel")).toHaveLength(1);
    expect(await status(p.planId)).toBe("locked");
    const { messages } = await p.org.client.call("listMessages", { params: { planId: p.planId }, query: {} });
    expect(messages.some((m) => m.kind === "keep_or_cancel" && m.authorKind === "system")).toBe(true);
  });

  it("asks again only after someone new joined and is out too", async () => {
    const p = await loopPlan();
    await out(p.friends[0]!, p.planId);
    const late = await signIn(env);
    await late.client.call("joinPlan", { body: { linkCode: p.plan.linkCode! } });
    expect(await lines(p.planId, "keep_or_cancel")).toHaveLength(1);
    await out(late, p.planId);
    expect(await lines(p.planId, "keep_or_cancel")).toHaveLength(2);
  });

  it("\"can't\" on the time question counts as out; an organiser alone is never asked", async () => {
    const p = await loopPlan();
    await p.friends[0]!.client.call("putAvailability", { params: { planId: p.planId }, body: { answer: "cant" } });
    expect(await lines(p.planId, "keep_or_cancel")).toHaveLength(1);
    expect(await status(p.planId)).toBe("voting");
    const alone = await loopPlan({ friends: 0 });
    await out(alone.org, alone.planId);
    expect(await lines(alone.planId, "keep_or_cancel")).toHaveLength(0);
  });

  it("a guest who is not out stops the question; an older plan never asks", async () => {
    const p = await loopPlan();
    await env.admin.sql`insert into public.plan_guests (plan_id, kind, first_name, state) values (${p.planId}, 'named', 'Test Guest', 'in')`;
    await out(p.friends[0]!, p.planId);
    expect(await lines(p.planId, "keep_or_cancel")).toHaveLength(0);

    const org = await signIn(env);
    const f = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await out(f, plan.id);
    expect(await lines(plan.id, "keep_or_cancel")).toHaveLength(0);
  });
});

describe("re-open the vote (T10)", () => {
  it("from locked: open again, new future K1 and K2, no lock reason or decided place, a logged change", async () => {
    const p = await lockedLoop();
    await addTimer(p.planId, "walkin_offer");
    const lockRows = (await changes(p.planId, "lock")).length;
    const { plan } = await reopen(p.org, p.planId);
    expect(plan.status).toBe("voting");
    expect(plan.loop).toMatchObject({ lockReason: null, decidedPitchId: null });
    const cutoff = Date.parse(plan.loop!.cutoff!);
    expect(cutoff).toBeGreaterThan(Date.now() + 60_000);
    expect(cutoff).toBeLessThanOrEqual(Date.parse(p.slot));
    expect(plan.deadline).toBe(plan.loop!.cutoff);
    const timers = (await pending(p.planId)).filter((t) => t.kind !== "plan_nudge"); // ps34 T34 reminders aside
    expect(timers.map((t) => t.kind)).toEqual(["plan_deadline", "plan_lock_confirm"]);
    expect(timers[0]!.due.getTime()).toBe(cutoff);
    expect(timers[1]!.due.getTime()).toBe(Date.parse(plan.loop!.lockAt!));
    expect(await changes(p.planId, "lock")).toHaveLength(lockRows + 1);
    expect(await lines(p.planId, "reopened")).toHaveLength(1);
    await expectApiError(p.org.client.call("getResult", { params: { planId: p.planId } }), 404);
    // A second re-open has nothing to open.
    await expectApiError(reopen(p.org, p.planId), 409, "plan_closed");
  });

  it("keeps the votes, and a new vote does not lock the plan", async () => {
    const p = await lockedLoop({ friends: 2 });
    const [b, c] = p.friends;
    await reopen(p.org, p.planId);
    expect((await b!.client.call("myVotes", { params: { planId: p.planId } })).votes).toHaveLength(1);
    await c!.client.call("castVote", { params: { planId: p.planId, pitchId: p.pitches[0]!.id }, body: { value: "in" } });
    await p.org.client.call("castVote", { params: { planId: p.planId, pitchId: p.pitches[0]!.id }, body: { value: "in" } });
    await env.worker.tick();
    expect(await status(p.planId)).toBe("voting");
    // And the new K2 locks it again on the leader.
    await env.admin.sql`update public.plans set deadline = now() - interval '20 minutes',
                          settings = settings || '{"custom_deadline": true}'::jsonb where id = ${p.planId}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second'
                         where target_id = ${p.planId} and kind = 'plan_lock_confirm' and fired_at is null`;
    await env.worker.tick();
    expect(await status(p.planId)).toBe("locked");
  });

  it("an old cutoff in the past is never kept; the organiser's own new one is used", async () => {
    const p = await lockedLoop();
    // The rule's cutoff has passed (the table is soon), and so has the old one the organiser set.
    const table = new Date(Date.now() + 3 * 3600_000);
    await env.admin.sql`update public.plans set created_at = now() - interval '2 days', deadline = now() - interval '1 day',
                          proposed_window = tstzrange(${table}::timestamptz, ${new Date(table.getTime() + 3600_000)}::timestamptz, '[)'),
                          settings = settings || '{"custom_deadline": true}'::jsonb where id = ${p.planId}`;
    const { plan } = await reopen(p.org, p.planId);
    const cutoff = Date.parse(plan.loop!.cutoff!);
    expect(cutoff).toBeGreaterThan(Date.now() + 60_000);
    expect(cutoff).toBeLessThanOrEqual(table.getTime());
    // The half-time reminder counts from the re-open, not from the day the plan was made.
    expect((await pending(p.planId)).map((t) => t.kind)).toEqual(["plan_deadline", "plan_lock_confirm", "plan_nudge"]);

    const q = await lockedLoop();
    const at = new Date(Date.now() + 30 * 60_000).toISOString();
    expect((await reopen(q.org, q.planId, { deadline: at })).plan.loop!.cutoff).toBe(at);
    const r = await lockedLoop();
    await expectApiError(reopen(r.org, r.planId, { deadline: new Date(Date.now() - 60_000).toISOString() }), 400);
    expect(await status(r.planId)).toBe("locked");
  });

  it("nudges as a new plan does: half-way to the new cutoff, also to a friend who had that reminder before", async () => {
    const p = await loopPlan({ friends: 2 });
    const [voted, silent] = p.friends;
    await voted!.client.call("castVote", { params: { planId: p.planId, pitchId: p.pitches[0]!.id }, body: { value: "in" } });
    // Made two days ago; the silent friend had both reminders before the lock.
    await env.admin.sql`update public.plans set created_at = now() - interval '2 days' where id = ${p.planId}`;
    for (const slot of ["half_time", "hour_before", "manual"])
      await env.admin.sql`insert into public.plan_reminders_sent (plan_id, user_id, slot) values (${p.planId}, ${silent!.userId}, ${slot})`;
    await p.org.client.call("lockPlan", { params: { planId: p.planId } });
    const before = Date.now();
    await reopen(p.org, p.planId, { deadline: new Date(before + 40 * 60_000).toISOString() });
    const nudges = (await pending(p.planId)).filter((t) => t.kind === "plan_nudge");
    expect(nudges).toHaveLength(1);
    expect(Math.abs(nudges[0]!.due.getTime() - (before + 20 * 60_000))).toBeLessThan(30_000);

    const nudged = () => env.admin.sql<{ userId: string }[]>`
      select user_id from public.notifications where type = 'plan_nudge' and payload ->> 'planId' = ${p.planId}`;
    // Too early: nothing is due yet, whatever the plan's age says.
    await env.deps.db.service(null, (tx) => nudgePlan(tx, p.planId, null));
    expect(await nudged()).toHaveLength(0);
    // Half-way there.
    await env.admin.sql`update public.plans set deadline = now() + interval '15 minutes',
        settings = jsonb_set(settings, '{reopened_at}', to_jsonb(${new Date(Date.now() - 25 * 60_000).toISOString()}::text)) where id = ${p.planId}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where target_id = ${p.planId} and kind = 'plan_nudge' and fired_at is null`;
    await env.worker.tick();
    expect((await nudged()).map((n) => n.userId)).toEqual([silent!.userId]);
    // The organiser's own "Nudge N people" keeps its once-an-hour limit.
    const manual = await env.admin.sql`select 1 from public.plan_reminders_sent where plan_id = ${p.planId} and slot = 'manual'`;
    expect(manual).toHaveLength(1);
  });

  it("from booked (self route): gives the cancel text, ends the booking with a log row, then opens the vote", async () => {
    const p = await lockedLoop();
    const b = await book(p, { saidYes: true });
    expect(await status(p.planId)).toBe("booked");
    const lockRows = (await changes(p.planId, "lock")).length;
    const before = await sentCounts(env);

    const r = await reopen(p.org, p.planId);
    expect(r.toSend).toHaveLength(1);
    expect(r.toSend![0]).toMatchObject({ bookingId: b.id, placeId: p.places[0] });
    expect(r.toSend![0]!.messageToSend).toContain(`Ref ${b.code}`);
    expect(r.toSend![0]!.messageToSend).toContain("no longer need the table for 4");

    expect(r.plan.status).toBe("voting");
    expect(r.plan.loop).toMatchObject({ lockReason: null, decidedPitchId: null });
    const cutoff = Date.parse(r.plan.loop!.cutoff!);
    expect(cutoff).toBeGreaterThan(Date.now() + 60_000);
    expect(cutoff).toBeLessThanOrEqual(Date.parse(p.slot));
    const timers = (await pending(p.planId)).filter((t) => t.kind !== "plan_nudge"); // ps34 T34 reminders aside
    expect(timers.map((t) => t.kind)).toEqual(["plan_deadline", "plan_lock_confirm"]);
    expect(timers[0]!.due.getTime()).toBe(cutoff);
    expect(await changes(p.planId, "lock")).toHaveLength(lockRows + 1);

    const [row] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${b.id}`;
    expect(row!.state).toBe("cancelled_by_user");
    const log = await env.admin.sql<{ what: string }[]>`
      select detail ->> 'what' as what from public.booking_events where booking_id = ${b.id} and to_state = 'cancelled_by_user'`;
    expect(log.map((l) => l.what)).toEqual(["cancelled"]);

    // Nothing to or about the venue: no booking message, no agent action.
    const after = await sentCounts(env);
    expect(after.booking_messages).toBe(before.booking_messages);
    expect(after.agent_actions).toBe(before.agent_actions);

    // The vote is open: a new self booking is refused until the Plan locks again.
    await refused(p.org, "POST", `/plans/${p.planId}/bookings/self`, 409, "conflict",
      { route: "call", placeId: p.places[0]!, slot: p.slot, partySize: 4, saidYes: true });
  });

  it("from booking: refuses and nothing changes; after cancelling the booking it works", async () => {
    const p = await lockedLoop();
    const b = await book(p, { saidYes: false });
    const snap = async () => ({
      plan: (await env.admin.sql`select status, state_version from public.plans where id = ${p.planId}`)[0],
      bookings: await env.admin.sql`select state, state_version from public.bookings where plan_id = ${p.planId}`,
      timers: await pending(p.planId),
      changes: await changes(p.planId, "lock"),
      sent: await sentCounts(env),
    });
    const before = await snap();
    const e = await expectApiError(reopen(p.org, p.planId), 409, "plan_closed");
    expect(e.message).toContain("Cancel the booking first");
    expect(await snap()).toEqual(before);
    expect(await status(p.planId)).toBe("booking");
    await ok(p.org, "POST", `/plans/${p.planId}/bookings/${b.id}/cancel`);
    expect((await reopen(p.org, p.planId)).plan.status).toBe("voting");
  });

  it("from booked with an agent booking: refuses and nothing changes", async () => {
    const p = await lockedLoop();
    await env.admin.sql`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code, confirmed_by, confirmed_slot)
      values (${p.planId}, ${p.places[0]!}, ${p.org.userId}, 1, 'whatsapp', 'confirmed', ${p.slot}, 4, ${testCode()}, 'venue', ${p.slot})`;
    await env.admin.sql`update public.plans set status = 'booked' where id = ${p.planId}`;
    const snap = async () => ({
      plan: (await env.admin.sql`select status, state_version from public.plans where id = ${p.planId}`)[0],
      bookings: await env.admin.sql`select state, state_version from public.bookings where plan_id = ${p.planId}`,
      timers: await pending(p.planId),
      changes: await changes(p.planId, "lock"),
      sent: await sentCounts(env),
    });
    const before = await snap();
    const e = await expectApiError(reopen(p.org, p.planId), 409, "conflict");
    expect(e.message).toContain("booking sheet");
    expect(await snap()).toEqual(before);
  });

  it("from booked with a walk-in: no text, the booking ends, the vote opens; only the organiser can", async () => {
    const p = await lockedLoop();
    const b = await book(p, { route: "walk_in", saidYes: true });
    expect(await status(p.planId)).toBe("booked");
    await expectApiError(reopen(p.friends[0]!, p.planId), 403);
    expect(await status(p.planId)).toBe("booked");
    const r = await reopen(p.org, p.planId);
    expect(r.toSend ?? []).toEqual([]);
    expect(r.plan.status).toBe("voting");
    const [row] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${b.id}`;
    expect(row!.state).toBe("cancelled_by_user");
  });

  it("refuses on shape D, which has one place and no vote", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), shape: "rsvp", options: [placeId!] } });
    await expectApiError(reopen(org, plan.id), 409, "conflict");
    expect(await status(plan.id)).toBe("locked");
    // Locked from the start, so K13 and K22 are set beside K4, and the refusal leaves all three.
    expect((await pending(plan.id)).map((t) => t.kind)).toEqual(["plan_expire", "plan_rsvp_by", "reminder", "walkin_offer"]);
  });
});
