/**
 * Contract tests: "Ask for another place" on a locked plan (plg3s2b; plan/12 1.6 K16 and K17, 1.7, 1.8).
 *
 * Who may ask (the engine's rules and the API's own), the limits, when, who sees an ask, Keep, the
 * answer outside the message cap, K17 lapsing and K16 set at the lock. Every name and place is made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { expirePlan } from "../../src/modules/plans/timers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;
const MIN = 60_000;

/** An organiser and friends who joined by the link; a group-loop Plan with these places. */
async function loopPlan(opts: { friends?: number; places?: number; mode?: "simple" | "open" } = {}) {
  const places = await seedPlaces(env, opts.places ?? 3);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", ...(opts.mode ? { mode: opts.mode } : {}), options: places },
  });
  const friends: Who[] = [];
  for (let i = 0; i < (opts.friends ?? 3); i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    friends.push(f);
  }
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const pitch = (placeId: string) => pitches.find((p) => p.placeId === placeId)!.id;
  return { org, friends, plan, places, pitch };
}

const vote = (who: Who, planId: string, pitchId: string, value: "in" | "maybe" | "pass" | "love") =>
  who.client.call("castVote", { params: { planId, pitchId }, body: { value } });

/**
 * A Simple-mode plan locked on A. The organiser, `b` and `c` picked A; `d` and `e` picked B; `f` picked
 * C; `g` did not pick at all. So d, e and f picked options that did not win; g has no ground.
 */
async function lockedSimple() {
  const p = await loopPlan({ friends: 6, places: 3 });
  const [b, c, d, e, f, g] = p.friends as [Who, Who, Who, Who, Who, Who];
  const [A, B, C] = p.places.map((x) => p.pitch(x)) as [string, string, string];
  for (const who of [p.org, b, c]) await vote(who, p.plan.id, A, "in");
  for (const who of [d, e]) await vote(who, p.plan.id, B, "in");
  await vote(f, p.plan.id, C, "in");
  const locked = await p.org.client.call("lockPlan", { params: { planId: p.plan.id } });
  expect(locked.result.winningPitchId).toBe(A);
  return { ...p, b, c, d, e, f, g, A, B, C };
}

const ask = (who: Who, planId: string, reason: "too_far" | "too_pricey" | "was_there_recently" | "food_doesnt_work" | "other" = "too_far", placeId?: string) =>
  who.client.call("createRepickAsk", { params: { planId }, body: { reason, ...(placeId ? { placeId } : {}) } });

const list = (who: Who, planId: string) => who.client.call("listRepickAsks", { params: { planId } });

const testCode = () => `TNL-${randomUUID().replace(/-/g, "").slice(0, 5).toUpperCase()}`;

/** A booking that stands on the plan, as the organiser or the venue left it. */
async function standingBooking(planId: string, placeId: string, orgId: string, opts: { depositPaid?: boolean } = {}) {
  await env.admin.sql`
    insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code, confirmed_by, deposit_paid)
    values (${planId}, ${placeId}, ${orgId}, 1, 'whatsapp', 'confirmed', ${tomorrowEvening().proposedWindow.start}, 6, ${testCode()}, 'venue', ${opts.depositPaid ?? false})`;
}

async function notificationsOf(userId: string, type: string, planId: string) {
  return env.admin.sql<{ payload: { planId: string; askId?: string; answer?: string } }[]>`
    select payload from public.notifications where user_id = ${userId} and type = ${type} and payload ->> 'planId' = ${planId} order by created_at`;
}

describe("who may ask (T18)", () => {
  it("cannot name a place a source switch hid", async () => {
    const { plan, d } = await lockedSimple();
    const [gone] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${gone!}`;
    await expectApiError(ask(d, plan.id, "too_far", gone!), 404);
  });

  it("in Simple mode someone who picked a loser may ask; the organiser may not; someone with no ground may not", async () => {
    const { org, plan, d, g, places } = await lockedSimple();
    const made = await ask(d, plan.id, "too_pricey", places[2]);
    expect(made.ask).toMatchObject({ status: "open", reason: "too_pricey", placeId: places[2], free: false, firstName: null, closedAt: null });
    // The organiser changes the place with Pick another; an ask from them is refused.
    await expectApiError(ask(org, plan.id), 403, "forbidden");
    // g did not pick, did not pass on the winner and suggested nothing: no ground.
    const none = await expectApiError(ask(g, plan.id), 409, "conflict");
    expect(none.message).toMatch(/pick didn't win/);
    // A stranger sees no plan at all.
    const stranger = await signIn(env);
    await expectApiError(ask(stranger, plan.id), 404);
  });

  it("passing on the winner in the open vote is a ground", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan({ friends: 3, mode: "open", places: 2 });
    const [b, c, d] = friends as [Who, Who, Who];
    const [A, B] = places.map((x) => pitch(x)) as [string, string];
    await vote(b, plan.id, A, "in");
    await vote(c, plan.id, A, "in");
    await vote(d, plan.id, A, "pass");
    await vote(d, plan.id, B, "in");
    const locked = await org.client.call("lockPlan", { params: { planId: plan.id } });
    expect(locked.result.winningPitchId).toBe(A);
    expect((await ask(d, plan.id, "food_doesnt_work")).ask.status).toBe("open");
    await expectApiError(ask(c, plan.id), 409, "conflict"); // c voted In on the winner
  });

  it("shape D (RSVP) refuses: it has one place", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), shape: "rsvp", options: [placeId!] } });
    const friend = await signIn(env);
    await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const refused = await expectApiError(ask(friend, plan.id), 409, "conflict");
    expect(refused.message).toMatch(/RSVP plan has one place/);
    const [row] = await env.admin.sql<{ closeAt: Date | null }[]>`select repick_close_at as close_at from public.plans where id = ${plan.id}`;
    expect(row!.closeAt).toBeNull(); // shape D takes no asks, so it has no K16
  });

  it("a co-organiser may not ask either; they change the place themselves", async () => {
    const { plan, d } = await lockedSimple();
    await env.admin.sql`update public.plans set co_organiser_id = ${d.userId} where id = ${plan.id}`;
    await expectApiError(ask(d, plan.id), 403, "forbidden");
  });

  it("someone who is out, or not approved, is refused", async () => {
    const { plan, d, e } = await lockedSimple();
    await env.admin.sql`update public.plan_members set state = 'out' where plan_id = ${plan.id} and user_id = ${d.userId}`;
    const out = await expectApiError(ask(d, plan.id), 409, "conflict");
    expect(out.message).toMatch(/in first/);
    await env.admin.sql`update public.plan_members set join_approved = false where plan_id = ${plan.id} and user_id = ${e.userId}`;
    await expectApiError(ask(e, plan.id), 404);
    const rows = await env.admin.sql`select 1 from public.plan_repick_asks where plan_id = ${plan.id}`;
    expect(rows).toHaveLength(0);
  });

  it("an unknown preferred place is a 404, not a database error", async () => {
    const { plan, d } = await lockedSimple();
    await expectApiError(ask(d, plan.id, "other", randomUUID()), 404);
  });
});

describe("limits", () => {
  it("one ask per person, two per plan; a late joiner's limit ask is free and outside the two", async () => {
    const { org, plan, d, e, f } = await lockedSimple();
    await ask(d, plan.id);
    const again = await expectApiError(ask(d, plan.id, "other"), 409, "conflict");
    expect(again.message).toMatch(/already asked/);
    await ask(e, plan.id, "too_pricey");
    const third = await expectApiError(ask(f, plan.id), 409, "conflict");
    expect(third.message).toMatch(/two asks/);

    // A friend who joins after the lock, with a budget limit the winner breaks: free, outside the two.
    const late = await signIn(env);
    await late.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await env.admin.sql`insert into public.plan_private_needs (plan_id, user_id, budget_cap_minor, currency)
                        values (${plan.id}, ${late.userId}, 100000, 'KES')`;
    const free = await ask(late, plan.id, "too_pricey");
    expect(free.ask).toMatchObject({ status: "open", free: true });
    const counts = await env.admin.sql<{ free: boolean; n: number }[]>`
      select free, count(*)::int as n from public.plan_repick_asks where plan_id = ${plan.id} group by free order by free`;
    expect(counts).toEqual([{ free: false, n: 2 }, { free: true, n: 1 }]);
    // The late joiner has one ask, free or not.
    await expectApiError(ask(late, plan.id), 409, "conflict");
    // The organiser sees all three.
    expect((await list(org, plan.id)).asks).toHaveLength(3);
  });

  it("asks within 15 minutes show as one", async () => {
    const { org, plan, d, e } = await lockedSimple();
    const first = (await ask(d, plan.id)).ask;
    const second = (await ask(e, plan.id, "too_pricey")).ask;
    let seen = await list(org, plan.id);
    expect(seen.asks).toHaveLength(2);
    expect(seen.groups).toHaveLength(1);
    expect(seen.groups[0]).toMatchObject({ count: 2, status: "open", reasons: ["too_far", "too_pricey"] });
    expect(seen.groups[0]!.askIds.sort()).toEqual([first.id, second.id].sort());
    // The organiser is told once for the two.
    expect(await notificationsOf(org.userId, "plan_repick_ask", plan.id)).toHaveLength(1);
    // 20 minutes apart they are two.
    await env.admin.sql`update public.plan_repick_asks set created_at = created_at - interval '20 minutes' where id = ${first.id}`;
    seen = await list(org, plan.id);
    expect(seen.groups).toHaveLength(2);
  });
});

describe("when", () => {
  it("nothing before the lock", async () => {
    const { friends, plan } = await loopPlan({ friends: 2 });
    const refused = await expectApiError(ask(friends[0]!, plan.id), 409, "conflict");
    expect(refused.message).toMatch(/once the plan is decided/);
  });

  it("nothing after K16 (the stored repick_close_at, and a table close to the time)", async () => {
    const { d, e, plan } = await lockedSimple();
    await env.admin.sql`update public.plans set repick_close_at = now() - interval '1 minute' where id = ${plan.id}`;
    const late = await expectApiError(ask(d, plan.id), 409, "conflict");
    expect(late.message).toMatch(/too late/);
    expect(await env.admin.sql`select 1 from public.plan_repick_asks where plan_id = ${plan.id}`).toHaveLength(0);
    // The engine's own K16 (table time minus 90 minutes) refuses too, with no stored time at all.
    await env.admin.sql`update public.plans set repick_close_at = null where id = ${plan.id}`;
    expect((await ask(e, plan.id)).ask.status).toBe("open"); // the table is tomorrow evening: still before K16
  });

  it("the lock sets repick_close_at: 90 minutes before the table, 3 hours with a confirmed table", async () => {
    const table = Date.parse(tomorrowEvening().proposedWindow.start);
    const closeOf = async (planId: string) => {
      const [r] = await env.admin.sql<{ ms: number }[]>`select (extract(epoch from repick_close_at) * 1000)::float8 as ms from public.plans where id = ${planId}`;
      return r!.ms;
    };
    const a = await lockedSimple();
    expect(await closeOf(a.plan.id)).toBe(table - 90 * MIN);

    // A table is confirmed before the lock: 3 hours before.
    const p = await loopPlan({ friends: 2, places: 2 });
    const [A] = p.places.map((x) => p.pitch(x)) as [string];
    await vote(p.org, p.plan.id, A, "in");
    await standingBooking(p.plan.id, p.places[0]!, p.org.userId);
    await p.org.client.call("lockPlan", { params: { planId: p.plan.id } });
    expect(await closeOf(p.plan.id)).toBe(table - 180 * MIN);

    // A swap is a new lock and sets it again.
    const b = await lockedSimple();
    await env.admin.sql`update public.plans set repick_close_at = null where id = ${b.plan.id}`;
    await b.org.client.call("updatePlan", { params: { planId: b.plan.id }, body: { repick: { pitchId: b.B } } });
    expect(await closeOf(b.plan.id)).toBe(table - 90 * MIN);
  });

  it("with \"Deposit paid\" set, an ask is refused with a clear message, not a database error", async () => {
    const { d, plan, places, org } = await lockedSimple();
    await standingBooking(plan.id, places[0]!, org.userId, { depositPaid: true });
    const refused = await expectApiError(ask(d, plan.id), 409, "conflict");
    expect(refused.message).toMatch(/deposit is marked paid/);
    expect(await env.admin.sql`select 1 from public.plan_repick_asks where plan_id = ${plan.id}`).toHaveLength(0);
  });

  it("with asks turned off for the plan, an ask is refused", async () => {
    const { d, plan, org } = await lockedSimple();
    await env.admin.sql`update public.plans set repick_asks_on = false where id = ${plan.id}`;
    const refused = await expectApiError(ask(d, plan.id), 409, "conflict");
    expect(refused.message).toMatch(/turned off/);
    expect((await list(org, plan.id)).asksOn).toBe(false);
  });
});

describe("K17: an ask nobody answers lapses", () => {
  it("each ask has a timer for 30 minutes after it; the worker lapses the asks that are due, and the decision stays", async () => {
    const { org, d, e, plan, A } = await lockedSimple();
    const made = (await ask(d, plan.id)).ask;
    const timers = await env.admin.sql<{ due: Date; targetId: string }[]>`
      select due_at as due, target_id from public.job_timers where target_id = ${plan.id} and kind = 'repick_ask_lapse' and fired_at is null`;
    expect(timers).toHaveLength(1);
    const [row] = await env.admin.sql<{ at: Date }[]>`select created_at as at from public.plan_repick_asks where id = ${made.id}`;
    expect(timers[0]!.due.getTime()).toBe(row!.at.getTime() + 30 * MIN);

    // 31 minutes pass: d's ask is due, and the worker's sweep turns its timer into a job.
    await env.admin.sql`update public.plan_repick_asks set created_at = created_at - interval '31 minutes' where id = ${made.id}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${plan.id} and kind = 'repick_ask_lapse' and fired_at is null`;
    await env.worker.tick();
    // e asks now: the next sweep leaves e's ask alone (its timer is 30 minutes away).
    const second = (await ask(e, plan.id, "too_pricey")).ask;
    await env.worker.tick();
    const after = await list(org, plan.id);
    expect(after.asks.find((a) => a.id === made.id)).toMatchObject({ status: "lapsed" });
    expect(after.asks.find((a) => a.id === made.id)!.closedAt).not.toBeNull();
    expect(after.asks.find((a) => a.id === second.id)!.status).toBe("open"); // not due yet
    // The decision stays; the asker is not told of a lapse; the person cannot ask twice.
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop).toMatchObject({ decidedPitchId: A });
    expect(await notificationsOf(d.userId, "plan_repick_answer", plan.id)).toHaveLength(0);
    await expectApiError(ask(d, plan.id), 409, "conflict");
    await expectApiError(org.client.call("keepRepickAsk", { params: { planId: plan.id, askId: made.id } }), 409, "conflict");
  });

  it("K17 is K16 if that is sooner", async () => {
    const { d, plan } = await lockedSimple();
    await env.admin.sql`update public.plans set repick_close_at = now() + interval '10 minutes' where id = ${plan.id}`;
    const [closeRow] = await env.admin.sql<{ at: Date }[]>`select repick_close_at as at from public.plans where id = ${plan.id}`;
    await ask(d, plan.id);
    const [t] = await env.admin.sql<{ due: Date }[]>`
      select due_at as due from public.job_timers where target_id = ${plan.id} and kind = 'repick_ask_lapse' and fired_at is null`;
    expect(t!.due.getTime()).toBe(closeRow!.at.getTime());
  });

  const pendingTimers = (planId: string) =>
    env.admin.sql<{ due: Date }[]>`select due_at as due from public.job_timers where target_id = ${planId} and kind = 'repick_ask_lapse' and fired_at is null order by due_at`;

  it("a table confirmed after the lock: an ask made close to the 3-hour K16 lapses when the worker runs at K16", async () => {
    const { d, org, plan, places } = await lockedSimple();
    // The table is 100 minutes away. The stored K16 is the lock-time one, set far off on purpose, so only
    // the live K16 (3 hours before once the table is confirmed, which is 80 minutes ago) can lapse the ask.
    await env.admin.sql`update public.plans set agreed_window = tstzrange(now() + interval '100 minutes', now() + interval '220 minutes'),
                        repick_close_at = now() + interval '90 minutes' where id = ${plan.id}`;
    const made = (await ask(d, plan.id)).ask;
    // Its timer is the live K16 before the confirmation: 90 minutes before the table, 10 minutes away.
    await standingBooking(plan.id, places[0]!, org.userId);
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${plan.id} and kind = 'repick_ask_lapse' and fired_at is null`;
    await env.worker.tick();
    expect((await list(org, plan.id)).asks.find((a) => a.id === made.id)!.status).toBe("lapsed");
    expect(await pendingTimers(plan.id)).toHaveLength(0);
  });

  it("a confirmed booking cancelled between the ask and its timer: the ask is never open with no timer", async () => {
    const { d, org, plan, places } = await lockedSimple();
    const made = (await ask(d, plan.id)).ask;
    await standingBooking(plan.id, places[0]!, org.userId);
    // The timer comes due early (as if K16 had moved sooner), then the booking is cancelled before the worker runs.
    await env.admin.sql`update public.bookings set state = 'cancelled_by_user' where plan_id = ${plan.id}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${plan.id} and kind = 'repick_ask_lapse' and fired_at is null`;
    await env.worker.tick();
    const status = (await list(org, plan.id)).asks.find((a) => a.id === made.id)!.status;
    const timers = await pendingTimers(plan.id);
    expect(status === "lapsed" || (status === "open" && timers.length === 1)).toBe(true);
    expect(status === "open" ? timers[0]!.due.getTime() : 0).toBeGreaterThan(status === "open" ? Date.now() : -1);
  });

  it("a timer that fires while another ask is not yet due leaves it open with its own timer; a second run adds none", async () => {
    const { d, e, org, plan } = await lockedSimple();
    const first = (await ask(d, plan.id)).ask;
    await env.admin.sql`update public.plan_repick_asks set created_at = created_at - interval '31 minutes' where id = ${first.id}`;
    const second = (await ask(e, plan.id, "too_pricey")).ask;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${plan.id} and kind = 'repick_ask_lapse' and fired_at is null and due_at = (select min(due_at) from public.job_timers where target_id = ${plan.id} and kind = 'repick_ask_lapse' and fired_at is null)`;
    await env.worker.tick();
    const after = await list(org, plan.id);
    expect(after.asks.find((a) => a.id === first.id)!.status).toBe("lapsed");
    expect(after.asks.find((a) => a.id === second.id)!.status).toBe("open");
    const timers = await pendingTimers(plan.id);
    expect(timers).toHaveLength(1);
    // Running the job again changes nothing and adds no timer.
    const { lapseAsks } = await import("../../src/modules/plans/repick");
    const again = await env.admin.sql.begin((tx) => lapseAsks(tx as never, plan.id));
    expect(again).toMatchObject({ action: "none_due", lapsed: 0 });
    expect(await pendingTimers(plan.id)).toHaveLength(1);
  });

  it("the timer is its own kind: the loop's timers do not include it, so a reschedule cannot drop it", async () => {
    const { LOOP_TIMER_KINDS } = await import("../../src/modules/plans/timers");
    expect(LOOP_TIMER_KINDS as readonly string[]).not.toContain("repick_ask_lapse");
    const { d, plan, org, B } = await lockedSimple();
    await ask(d, plan.id);
    // Locking again (a swap) replaces the night timers and the loop's; the open ask's timer is closed with the ask.
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { repick: { pitchId: B } } });
    const open = await env.admin.sql`select 1 from public.job_timers where target_id = ${plan.id} and kind = 'repick_ask_lapse' and fired_at is null`;
    expect(open).toHaveLength(0);
  });
});

describe("Keep", () => {
  it("closes the ask and the asks shown with it; the asker gets the answer, outside the message cap", async () => {
    const { org, plan, d, e } = await lockedSimple();
    const a1 = (await ask(d, plan.id)).ask;
    const a2 = (await ask(e, plan.id, "too_pricey")).ask;
    // Back-date e's ask, so d's and e's are two groups.
    await env.admin.sql`update public.plan_repick_asks set created_at = created_at - interval '20 minutes' where id = ${a2.id}`;
    const kept = await org.client.call("keepRepickAsk", { params: { planId: plan.id, askId: a1.id } });
    expect(kept.ask).toMatchObject({ id: a1.id, status: "kept" });
    expect(kept.ask.closedAt).not.toBeNull();
    const seen = await list(org, plan.id);
    expect(seen.asks.find((a) => a.id === a1.id)!.status).toBe("kept");
    expect(seen.asks.find((a) => a.id === a2.id)!.status).toBe("open"); // another group
    // The asker is told; the answer is the plan_repick_answer type (outside the cap in notify).
    const told = await notificationsOf(d.userId, "plan_repick_answer", plan.id);
    expect(told).toHaveLength(1);
    expect(told[0]!.payload).toMatchObject({ askId: a1.id, answer: "kept" });
    expect(await notificationsOf(e.userId, "plan_repick_answer", plan.id)).toHaveLength(0);
    // The asker sees the answer on next open.
    expect((await list(d, plan.id)).asks[0]).toMatchObject({ id: a1.id, status: "kept" });
    // Answered twice is refused; the decision stays.
    await expectApiError(org.client.call("keepRepickAsk", { params: { planId: plan.id, askId: a1.id } }), 409, "conflict");
  });

  it("asks shown as one are kept together", async () => {
    const { org, plan, d, e } = await lockedSimple();
    const a1 = (await ask(d, plan.id)).ask;
    const a2 = (await ask(e, plan.id, "too_pricey")).ask;
    await org.client.call("keepRepickAsk", { params: { planId: plan.id, askId: a1.id } });
    const seen = await list(org, plan.id);
    expect(seen.asks.map((a) => a.status).sort()).toEqual(["kept", "kept"]);
    expect(await notificationsOf(e.userId, "plan_repick_answer", plan.id)).toHaveLength(1);
    expect(a2.id).not.toBe(a1.id);
    // With nothing open the plan's lapse timers are closed.
    expect(await env.admin.sql`select 1 from public.job_timers where target_id = ${plan.id} and kind = 'repick_ask_lapse' and fired_at is null`).toHaveLength(0);
  });

  it("the co-organiser may keep; another member may not", async () => {
    const { plan, d, e, c } = await lockedSimple();
    await env.admin.sql`update public.plans set co_organiser_id = ${c.userId} where id = ${plan.id}`;
    const a1 = (await ask(d, plan.id)).ask;
    await expectApiError(e.client.call("keepRepickAsk", { params: { planId: plan.id, askId: a1.id } }), 403, "forbidden");
    const kept = await c.client.call("keepRepickAsk", { params: { planId: plan.id, askId: a1.id } });
    expect(kept.ask.status).toBe("kept");
  });

  it("a swap by the organiser closes the open asks as swapped and tells each asker who is a member", async () => {
    const { org, plan, d, e, B } = await lockedSimple();
    await ask(d, plan.id);
    await ask(e, plan.id, "too_pricey");
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { repick: { pitchId: B } } });
    const rows = await env.admin.sql<{ status: string }[]>`select status from public.plan_repick_asks where plan_id = ${plan.id}`;
    expect(rows.map((r) => r.status)).toEqual(["swapped", "swapped"]);
    for (const who of [d, e]) {
      const told = await notificationsOf(who.userId, "plan_repick_answer", plan.id);
      expect(told).toHaveLength(1);
      expect(told[0]!.payload.answer).toBe("swapped");
    }
  });
});

describe("who sees an ask (plan/12 1.8: organiser and co-organiser only)", () => {
  it("a member who is neither cannot read another person's ask", async () => {
    const { org, plan, d, e, c } = await lockedSimple();
    const mine = (await ask(d, plan.id)).ask;
    await ask(e, plan.id, "too_pricey");
    // The organiser sees every ask, with the first name.
    const all = await list(org, plan.id);
    expect(all.asks).toHaveLength(2);
    expect(all.asks.every((a) => typeof a.firstName === "string")).toBe(true);
    expect(all.groups.length).toBeGreaterThan(0);
    // d reads only their own, with no name and no groups; c (who did not ask) reads nothing.
    const own = await list(d, plan.id);
    expect(own.asks.map((a) => a.id)).toEqual([mine.id]);
    expect(own.asks[0]!.firstName).toBeNull();
    expect(own.groups).toEqual([]);
    expect((await list(c, plan.id)).asks).toEqual([]);
    // Keep and the list are not open to a stranger either.
    const stranger = await signIn(env);
    await expectApiError(list(stranger, plan.id), 404);
    // The database says the same under row-level security: d reads only their own row.
    const rls = await env.deps.db.asUser(d.userId, (tx) => tx<{ id: string }[]>`select id from public.plan_repick_asks where plan_id = ${plan.id}`);
    expect(rls.map((r) => r.id)).toEqual([mine.id]);
    // The co-organiser sees them all.
    await env.admin.sql`update public.plans set co_organiser_id = ${c.userId} where id = ${plan.id}`;
    expect((await list(c, plan.id)).asks).toHaveLength(2);
  });
});

describe("no ask stays open once the plan is not decided any more", () => {
  const lapseTimers = (planId: string) => env.admin.sql`
    select 1 from public.job_timers where target_id = ${planId} and kind = 'repick_ask_lapse' and fired_at is null`;

  it("re-opening the vote lapses the open ask; after the next lock the organiser has nothing old to keep", async () => {
    const { org, plan, d } = await lockedSimple();
    const { ask: mine } = await ask(d, plan.id);
    await org.client.call("reopenPlan", { params: { planId: plan.id }, body: {} });
    const [after] = (await list(d, plan.id)).asks;
    expect(after).toMatchObject({ id: mine.id, status: "lapsed" });
    expect(after!.closedAt).not.toBeNull();
    expect(await lapseTimers(plan.id)).toHaveLength(0);
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    expect((await list(org, plan.id)).groups.map((g) => g.status)).toEqual(["lapsed"]);
    await expectApiError(org.client.call("keepRepickAsk", { params: { planId: plan.id, askId: mine.id } }), 409, "conflict");
  });

  it("calling the plan off lapses it, and bringing the plan back does not open it again", async () => {
    const { org, plan, d } = await lockedSimple();
    await ask(d, plan.id);
    await org.client.call("cancelPlan", { params: { planId: plan.id } });
    expect((await list(d, plan.id)).asks.map((a) => a.status)).toEqual(["lapsed"]);
    expect(await lapseTimers(plan.id)).toHaveLength(0);
    await org.client.call("restorePlan", { params: { planId: plan.id } });
    expect((await list(d, plan.id)).asks.map((a) => a.status)).toEqual(["lapsed"]);
  });

  it("an answered ask keeps its answer when the plan is called off", async () => {
    const { org, plan, d } = await lockedSimple();
    const { ask: mine } = await ask(d, plan.id);
    await org.client.call("keepRepickAsk", { params: { planId: plan.id, askId: mine.id } });
    await org.client.call("cancelPlan", { params: { planId: plan.id } });
    expect((await list(d, plan.id)).asks.map((a) => a.status)).toEqual(["kept"]);
  });

  it("an ask whose own timer never ran is closed when the night happens and when the plan expires", async () => {
    const over = (planId: string, hoursAgo: number) => env.admin.sql`
      update public.plans set proposed_window = tstzrange(now() - make_interval(hours => ${hoursAgo}), now() - make_interval(hours => ${hoursAgo - 1}), '[)')
       where id = ${planId}`;
    const a = await lockedSimple();
    await ask(a.d, a.plan.id);
    await over(a.plan.id, 3);
    await a.org.client.call("nightWent", { params: { planId: a.plan.id }, body: { went: true } });
    expect((await list(a.d, a.plan.id)).asks.map((x) => x.status)).toEqual(["lapsed"]);

    const b = await lockedSimple();
    await ask(b.d, b.plan.id);
    await over(b.plan.id, 50);
    expect(await env.deps.db.service(null, (tx) => expirePlan(tx, b.plan.id))).toMatchObject({ action: "expired" });
    expect((await list(b.d, b.plan.id)).asks.map((x) => x.status)).toEqual(["lapsed"]);
  });
});
