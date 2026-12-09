/**
 * Contract tests for T35 (part pt35): Going, Maybe or Can't go; "Still coming? Yes / No / Late"
 * 3 hours before the table; a "no" lowers the counted head count and offers the organiser a
 * booking resize, which changes the booking only on their tap. Needs the database:
 * `pnpm --filter @tonightly/api test:db -- test/contract/plans-still-coming.test.ts`.
 * Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { logCount, mountG4, ok, refused, testCode } from "./bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
  mountG4(env);
});
afterAll(async () => env.close());

const HOUR = 3_600_000;
type Who = Awaited<ReturnType<typeof signIn>>;

/** An organiser and friends in a group-loop Plan (Simple mode). */
async function loopPlan(friends = 3) {
  const places = await seedPlaces(env, 2);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: places } });
  const fs: Who[] = [];
  for (let i = 0; i < friends; i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    fs.push(f);
  }
  return { org, friends: fs, plan, places };
}

async function lock(org: Who, planId: string): Promise<void> {
  const { pitches } = await org.client.call("listPitches", { params: { planId } });
  await org.client.call("castVote", { params: { planId, pitchId: pitches[0]!.id }, body: { value: "in" } });
  await org.client.call("lockPlan", { params: { planId } });
}

async function setTable(planId: string, startMs: number): Promise<void> {
  await env.admin.sql`update public.plans set agreed_window = null,
    proposed_window = tstzrange(${new Date(startMs)}, ${new Date(startMs + 3 * HOUR)}, '[)') where id = ${planId}`;
}

async function tableOf(planId: string): Promise<number> {
  const [r] = await env.admin.sql<{ start: Date }[]>`select coalesce(lower(agreed_window), lower(proposed_window)) as start from public.plans where id = ${planId}`;
  return r!.start.getTime();
}

async function pendingCheck(planId: string) {
  return env.admin.sql<{ dueAt: Date }[]>`
    select due_at from public.job_timers where target_id = ${planId} and kind = 'still_on_check' and fired_at is null order by due_at`;
}

async function makeDue(planId: string): Promise<void> {
  await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second'
                       where target_id = ${planId} and kind = 'still_on_check' and fired_at is null`;
}

async function dueTimer(planId: string): Promise<void> {
  await env.admin.sql`insert into public.job_timers (kind, target_id, due_at, expected_version) values ('still_on_check', ${planId}, now() - interval '1 second', 1)`;
}

async function notes(planId: string, type: string) {
  return env.admin.sql<{ userId: string; payload: Record<string, unknown> }[]>`
    select user_id, payload from public.notifications where type = ${type} and payload ->> 'planId' = ${planId} order by created_at, id`;
}

async function lastResult(): Promise<Record<string, unknown>> {
  const [r] = await env.admin.sql<{ result: Record<string, unknown> }[]>`select result from public.jobs where kind = 'plan.still_coming' order by id desc limit 1`;
  return r!.result;
}

/** As if the plan was decided hours ago (the newest lock row), so the check is not "decided late". */
async function backdateLock(planId: string): Promise<void> {
  await env.admin.sql`update public.plan_results set created_at = now() - interval '6 hours' where plan_id = ${planId}`;
}

/** Locks the plan and brings the clock to the check: the table is 3 hours away, the check is due. */
async function asked(friends = 3) {
  const p = await loopPlan(friends);
  await lock(p.org, p.plan.id);
  await backdateLock(p.plan.id);
  await setTable(p.plan.id, Date.now() + 3 * HOUR - 30_000);
  await makeDue(p.plan.id);
  await env.worker.tick();
  return p;
}

async function stateOf(planId: string, userId: string): Promise<{ state: string; stillComing: string | null }> {
  const [r] = await env.admin.sql<{ state: string; stillComing: string | null }[]>`
    select state, still_coming from public.plan_members where plan_id = ${planId} and user_id = ${userId}`;
  return r!;
}

const answer = (who: Who, planId: string, a: "yes" | "no" | "late") =>
  who.client.call("answerStillComing", { params: { planId }, body: { answer: a } });

/** A self booking for `size`, and the plan booked. */
async function book(planId: string, orgId: string, size: number, state: "confirmed" | "handed_off" = "confirmed") {
  const [b] = await env.admin.sql<{ id: string }[]>`
    insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code,
                                 confirmed_by, confirmed_slot)
    select ${planId}, place_id, ${orgId}, 1, 'call_self', ${state}, coalesce(lower(p.agreed_window), lower(p.proposed_window)), ${size}, ${testCode()},
           ${state === "confirmed" ? "user_reported" : null}, ${state === "confirmed" ? env.admin.sql`coalesce(lower(p.agreed_window), lower(p.proposed_window))` : null}
      from public.pitches pi join public.plans p on p.id = pi.plan_id where pi.plan_id = ${planId} and pi.place_id is not null limit 1
    returning id`;
  await env.admin.sql`update public.plans set status = ${state === "confirmed" ? "booked" : "booking"} where id = ${planId}`;
  return b!.id;
}

describe("Going, Maybe, Can't go", () => {
  it("a Maybe is not counted as going, for members and guests", async () => {
    const { org, friends, plan } = await loopPlan(2);
    await friends[0]!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "maybe" } });
    const g = await caller(env).client.call("joinGuestPlan", { params: { linkCode: plan.linkCode! }, body: { firstName: "Test Guest" } });
    const guest = caller(env, { headers: { "x-guest-token": g.token } });
    const card = await guest.client.call("answerGuestPlan", { params: { linkCode: plan.linkCode! }, body: { state: "maybe" } });
    expect(card.you).toMatchObject({ state: "maybe" });
    // In: the organiser and one friend. The Maybe member and the Maybe guest are not.
    expect(card.inCount).toBe(2);
    const { plan: view } = await org.client.call("getPlan", { params: { planId: plan.id } });
    expect(view.loop!.card!.headCount).toMatchObject({ members: 2, lightGuests: 0, total: 2 });
  });
});

describe("the check's time", () => {
  it("is armed at the lock for 3 hours before the table", async () => {
    const { org, plan } = await loopPlan(1);
    expect(await pendingCheck(plan.id)).toHaveLength(0); // not on an open plan
    await lock(org, plan.id);
    const t = await pendingCheck(plan.id);
    expect(t).toHaveLength(1);
    expect(t[0]!.dueAt.getTime()).toBe((await tableOf(plan.id)) - 3 * HOUR);
  });

  it("moves with the table time", async () => {
    const { org, plan } = await loopPlan(1);
    await lock(org, plan.id);
    const later = (await tableOf(plan.id)) + 2 * HOUR;
    await setTable(plan.id, later);
    await makeDue(plan.id); // the old time fires: early for the new one, so it re-arms
    await env.worker.tick();
    expect(await lastResult()).toMatchObject({ action: "early" });
    const t = await pendingCheck(plan.id);
    expect(t).toHaveLength(1);
    expect(t[0]!.dueAt.getTime()).toBe(later - 3 * HOUR);
    expect(await notes(plan.id, "plan_still_coming")).toHaveLength(0);
  });

  it("is not armed nor sent for a plan decided later than 3 hours before the table", async () => {
    const { org, plan } = await loopPlan(1);
    await setTable(plan.id, Date.now() + 2 * HOUR);
    await lock(org, plan.id);
    expect(await pendingCheck(plan.id)).toHaveLength(0);
    await dueTimer(plan.id);
    await env.worker.tick();
    expect(await lastResult()).toMatchObject({ action: "decided_late" });
    expect(await notes(plan.id, "plan_still_coming")).toHaveLength(0);
  });

  it("is not sent for a cancelled or an expired plan", async () => {
    for (const status of ["cancelled", "expired"]) {
      const { org, plan } = await loopPlan(1);
      await lock(org, plan.id);
      await env.admin.sql`update public.plans set status = ${status} where id = ${plan.id}`;
      await setTable(plan.id, Date.now() + 3 * HOUR - 30_000);
      await dueTimer(plan.id);
      await env.worker.tick();
      expect(await lastResult(), status).toMatchObject({ action: "not_applicable" });
      expect(await notes(plan.id, "plan_still_coming"), status).toHaveLength(0);
    }
  });

  it("asks members who are Going or Maybe, once per table time", async () => {
    const p = await loopPlan(3);
    await lock(p.org, p.plan.id);
    await p.friends[1]!.client.call("setMyState", { params: { planId: p.plan.id }, body: { state: "maybe" } });
    await p.friends[2]!.client.call("setMyState", { params: { planId: p.plan.id }, body: { state: "out" } });
    await backdateLock(p.plan.id);
    await setTable(p.plan.id, Date.now() + 3 * HOUR - 30_000);
    await makeDue(p.plan.id);
    await env.worker.tick();
    const sent = (await notes(p.plan.id, "plan_still_coming")).map((n) => n.userId).sort();
    expect(sent).toEqual([p.org.userId, p.friends[0]!.userId, p.friends[1]!.userId].sort());
    await dueTimer(p.plan.id);
    await env.worker.tick();
    expect(await lastResult()).toMatchObject({ action: "already_asked" });
    expect(await notes(p.plan.id, "plan_still_coming")).toHaveLength(3);
  });
});

describe("answers", () => {
  it("are refused before the check is asked", async () => {
    const { org, friends, plan } = await loopPlan(1);
    await lock(org, plan.id);
    await expectApiError(answer(friends[0]!, plan.id, "yes"), 409, "conflict");
  });

  it("yes and late set Going, no sets Can't go; late is shown to the organiser only", async () => {
    const { org, friends, plan } = await asked(3);
    await answer(friends[0]!, plan.id, "no");
    await answer(friends[1]!, plan.id, "late");
    await answer(friends[2]!, plan.id, "yes");
    expect(await stateOf(plan.id, friends[0]!.userId)).toEqual({ state: "out", stillComing: "no" });
    expect(await stateOf(plan.id, friends[1]!.userId)).toEqual({ state: "in", stillComing: "late" });
    expect(await stateOf(plan.id, friends[2]!.userId)).toEqual({ state: "in", stillComing: "yes" });
    const orgView = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!;
    expect(orgView.stillComing!.summary).toMatchObject({ yes: 1, no: 1, late: 1, waiting: 1 });
    expect(orgView.stillComing!.summary!.lateNames).toHaveLength(1);
    const friendView = (await friends[2]!.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!;
    expect(friendView.stillComing).toMatchObject({ myAnswer: "yes" });
    expect(friendView.stillComing!.summary).toBeUndefined();
    expect(friendView.resizeOffer ?? null).toBeNull();
  });

  it("a person changes only their own answer, and can change it until the plan has happened", async () => {
    const { friends, plan } = await asked(2);
    await answer(friends[0]!, plan.id, "no");
    await answer(friends[1]!, plan.id, "yes");
    expect(await stateOf(plan.id, friends[0]!.userId)).toEqual({ state: "out", stillComing: "no" });
    await answer(friends[0]!, plan.id, "late");
    expect(await stateOf(plan.id, friends[0]!.userId)).toEqual({ state: "in", stillComing: "late" });
    expect(await stateOf(plan.id, friends[1]!.userId)).toEqual({ state: "in", stillComing: "yes" });
    await env.admin.sql`update public.plans set status = 'happened' where id = ${plan.id}`;
    await expectApiError(answer(friends[0]!, plan.id, "no"), 409, "plan_closed");
  });

  it("a guest answers on the card once asked; a named guest cannot say no", async () => {
    const p = await loopPlan(1);
    const g = await caller(env).client.call("joinGuestPlan", { params: { linkCode: p.plan.linkCode! }, body: { firstName: "Test Guest" } });
    const guest = caller(env, { headers: { "x-guest-token": g.token } });
    const params = { linkCode: p.plan.linkCode! };
    await lock(p.org, p.plan.id);
    await expectApiError(guest.client.call("stillComingGuestPlan", { params, body: { answer: "late" } }), 409, "conflict");
    await backdateLock(p.plan.id);
    await setTable(p.plan.id, Date.now() + 3 * HOUR - 30_000);
    await makeDue(p.plan.id);
    await env.worker.tick();
    const before = await guest.client.call("getGuestPlan", { params });
    expect(before.stillComing).toMatchObject({ answer: null });
    const late = await guest.client.call("stillComingGuestPlan", { params, body: { answer: "late" } });
    expect(late).toMatchObject({ you: { state: "in" }, stillComing: { answer: "late" } });
    const no = await guest.client.call("stillComingGuestPlan", { params, body: { answer: "no" } });
    expect(no).toMatchObject({ you: { state: "out" }, stillComing: { answer: "no" } });
  });
});

describe("after a no: the head count and the resize offer", () => {
  it("the counted head count drops; a hand-set one is left alone", async () => {
    const { org, friends, plan } = await asked(2);
    await answer(friends[0]!, plan.id, "no");
    let view = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!;
    expect(view.card!.headCount).toMatchObject({ total: 2, setByHand: false });
    await env.admin.sql`update public.plans set head_count = 6 where id = ${plan.id}`;
    await answer(friends[1]!, plan.id, "no");
    view = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!;
    expect(view.card!.headCount).toMatchObject({ total: 6, setByHand: true });
  });

  it("offers a resize to the organiser and co-organiser only; a difference of 1 does not push", async () => {
    const { org, friends, plan } = await asked(3);
    await env.admin.sql`update public.plans set co_organiser_id = ${friends[2]!.userId} where id = ${plan.id}`;
    await env.admin.sql`update public.plan_members set role = 'co_organiser' where plan_id = ${plan.id} and user_id = ${friends[2]!.userId}`;
    const bookingId = await book(plan.id, org.userId, 4);
    await answer(friends[0]!, plan.id, "no"); // 3 going, booked for 4: in the app only
    let o = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!;
    expect(o.resizeOffer).toEqual({ bookingId, bookedFor: 4, going: 3, how: "self" });
    expect(await notes(plan.id, "plan_resize_offer")).toHaveLength(0);
    await answer(friends[1]!, plan.id, "no"); // 2 going: pushed, once each
    o = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!;
    expect(o.resizeOffer).toMatchObject({ bookedFor: 4, going: 2 });
    const co = (await friends[2]!.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!;
    expect(co.resizeOffer).toMatchObject({ bookedFor: 4, going: 2 });
    const pushed = await notes(plan.id, "plan_resize_offer");
    expect(pushed.map((n) => n.userId).sort()).toEqual([org.userId, friends[2]!.userId].sort());
    expect(pushed[0]!.payload).toMatchObject({ bookingId, bookedFor: 4, going: 2 });
    // A plain member never sees it.
    const plain = (await friends[0]!.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!;
    expect(plain.resizeOffer ?? null).toBeNull();
  });

  it("no booking changes without the organiser's tap, and no timer releases or resizes the table", async () => {
    const { org, friends, plan } = await asked(3);
    const bookingId = await book(plan.id, org.userId, 4);
    const log = await logCount(env, bookingId);
    await answer(friends[0]!, plan.id, "no");
    await answer(friends[1]!, plan.id, "no");
    await answer(friends[2]!, plan.id, "no");
    await dueTimer(plan.id);
    await env.worker.tick();
    const [b] = await env.admin.sql<{ state: string; partySize: number }[]>`select state, party_size from public.bookings where id = ${bookingId}`;
    expect(b).toEqual({ state: "confirmed", partySize: 4 });
    expect(await logCount(env, bookingId)).toBe(log);
    expect((await env.admin.sql`select status from public.plans where id = ${plan.id}`)[0]).toMatchObject({ status: "booked" });
  });

  it("the organiser's tap resizes a self booking smaller, with one log row and the text to send", async () => {
    const { org, friends, plan } = await asked(3);
    const bookingId = await book(plan.id, org.userId, 4);
    const log = await logCount(env, bookingId);
    const path = `/plans/${plan.id}/bookings/${bookingId}/resize`;
    await refused(friends[0]!, "POST", path, 403, "forbidden", { partySize: 2 });
    await refused(org, "POST", path, 400, undefined, { partySize: 4 });
    const r = await ok(org, "POST", path, { partySize: 2 });
    expect(r.booking.partySize).toBe(2);
    expect(r.messageToSend).toMatch(/^Hi, we're now 2, not 4, for the table on /);
    expect(await logCount(env, bookingId)).toBe(log + 1);
  });
});

describe("the resize offer counts from the booked size", () => {
  const offerOf = async (who: Who, planId: string) => (await who.client.call("getPlan", { params: { planId } })).plan.loop!.resizeOffer ?? null;
  const setHand = (planId: string, n: number) => env.admin.sql`update public.plans set head_count = ${n} where id = ${planId}`;

  it("hand-set 8, booked 8, 5 in the app, no drop-out: no offer, no push; 2 drop-outs: offer 8 and 6, pushed", async () => {
    const { org, friends, plan } = await asked(4); // the organiser and 4 friends: 5 in the app
    await setHand(plan.id, 8);
    await book(plan.id, org.userId, 8);
    expect(await offerOf(org, plan.id)).toBeNull();
    expect(await notes(plan.id, "plan_resize_offer")).toHaveLength(0);
    await answer(friends[0]!, plan.id, "no"); // one drop-out: in the app, no push
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 8, going: 7 });
    expect(await notes(plan.id, "plan_resize_offer")).toHaveLength(0);
    await answer(friends[1]!, plan.id, "no"); // two: offer 8 and 6, pushed
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 8, going: 6 });
    expect(await notes(plan.id, "plan_resize_offer")).toHaveLength(1);
    // The head count set by hand is read, never written.
    const [p] = await env.admin.sql<{ headCount: number }[]>`select head_count from public.plans where id = ${plan.id}`;
    expect(p!.headCount).toBe(8);
  });

  it("a drop-out from before the booking was made does not count", async () => {
    const { org, friends, plan } = await asked(3);
    await answer(friends[0]!, plan.id, "no"); // before the booking
    await book(plan.id, org.userId, 4);
    expect(await offerOf(org, plan.id)).toBeNull();
    await answer(friends[1]!, plan.id, "no"); // after: one drop-out, not two
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 4, going: 3 });
    expect(await notes(plan.id, "plan_resize_offer")).toHaveLength(0);
  });

  it("after a resize the same drop-outs give no further offer; someone who comes back removes it", async () => {
    const { org, friends, plan } = await asked(4);
    await setHand(plan.id, 8);
    const bookingId = await book(plan.id, org.userId, 8);
    await answer(friends[0]!, plan.id, "no");
    await answer(friends[1]!, plan.id, "no");
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 8, going: 6 });
    await answer(friends[1]!, plan.id, "yes"); // comes back: one drop-out left
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 8, going: 7 });
    await answer(friends[2]!, plan.id, "no");
    await ok(org, "POST", `/plans/${plan.id}/bookings/${bookingId}/resize`, { partySize: 6 });
    expect(await offerOf(org, plan.id)).toBeNull();
    await answer(friends[3]!, plan.id, "no"); // a new drop-out after the resize: offer 6 and 5
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 6, going: 5 });
  });
});

describe("joins since the booking's size was set (fix2, major 2)", () => {
  const offerOf = async (who: Who, planId: string) => (await who.client.call("getPlan", { params: { planId } })).plan.loop!.resizeOffer ?? null;
  const setHand = (planId: string, n: number) => env.admin.sql`update public.plans set head_count = ${n} where id = ${planId}`;

  /** Booked 8 (hand-set 8), 5 in the app: the organiser and 4 friends. */
  async function booked8() {
    const p = await asked(4);
    await setHand(p.plan.id, 8);
    const bookingId = await book(p.plan.id, p.org.userId, 8);
    return { ...p, bookingId };
  }

  /** A friend who joins after the booking (member, Going). */
  async function lateJoiner(planId: string, linkCode: string) {
    const j = await signIn(env);
    await j.client.call("joinPlan", { body: { linkCode } });
    await j.client.call("setMyState", { params: { planId }, body: { state: "in" } });
    return j;
  }

  it("a 6th who joins after the booking and then leaves is not a drop: no offer, no push", async () => {
    const { org, plan } = await booked8();
    const j = await lateJoiner(plan.id, plan.linkCode!);
    expect(await offerOf(org, plan.id)).toBeNull();
    await j.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    expect(await offerOf(org, plan.id)).toBeNull();
    const k = await lateJoiner(plan.id, plan.linkCode!); // a second one, so a drop would reach 2
    await k.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    expect(await offerOf(org, plan.id)).toBeNull();
    expect(await notes(plan.id, "plan_resize_offer")).toHaveLength(0);
  });

  it("one drops and one joins: no offer", async () => {
    const { org, friends, plan } = await booked8();
    await answer(friends[0]!, plan.id, "no");
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 8, going: 7 });
    await lateJoiner(plan.id, plan.linkCode!);
    expect(await offerOf(org, plan.id)).toBeNull();
    expect(await notes(plan.id, "plan_resize_offer")).toHaveLength(0);
  });

  it("someone who was Going, leaves and comes back, then another drops: offer 8 and 7", async () => {
    const { org, friends, plan } = await booked8();
    await answer(friends[0]!, plan.id, "no");
    await answer(friends[0]!, plan.id, "yes"); // back: neither a drop nor a join
    expect(await offerOf(org, plan.id)).toBeNull();
    await answer(friends[1]!, plan.id, "no");
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 8, going: 7 });
  });

  it("two who were Going drop and nobody joins: offer 8 and 6, pushed", async () => {
    const { org, friends, plan } = await booked8();
    await answer(friends[0]!, plan.id, "no");
    await answer(friends[1]!, plan.id, "no");
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 8, going: 6 });
    expect(await notes(plan.id, "plan_resize_offer")).toHaveLength(1);
  });

  it("a resize takes the snapshot again: someone who left before it is not a drop afterwards", async () => {
    const { org, friends, plan, bookingId } = await booked8();
    await answer(friends[0]!, plan.id, "no");
    await env.admin.sql`update public.bookings set party_size = 7 where id = ${bookingId}`;
    expect(await offerOf(org, plan.id)).toBeNull(); // 4 in the app; booked 7, hand-set 8: nobody left since
    await answer(friends[1]!, plan.id, "no");
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 7, going: 6 });
  });
});

describe("leaving by deleting the row is a drop (fix2, major 3)", () => {
  const offerOf = async (who: Who, planId: string) => (await who.client.call("getPlan", { params: { planId } })).plan.loop!.resizeOffer ?? null;

  it("booked 4, all in the app, two members leave by removeMember: offer 4 and 2, pushed", async () => {
    const { org, friends, plan } = await asked(3);
    const bookingId = await book(plan.id, org.userId, 4);
    await friends[0]!.client.call("removeMember", { params: { planId: plan.id, userId: friends[0]!.userId } }); // Leave plan
    expect(await offerOf(org, plan.id)).toMatchObject({ bookingId, bookedFor: 4, going: 3 });
    expect(await notes(plan.id, "plan_resize_offer")).toHaveLength(0);
    await org.client.call("removeMember", { params: { planId: plan.id, userId: friends[1]!.userId } }); // the organiser removes
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 4, going: 2 });
    expect((await notes(plan.id, "plan_resize_offer")).map((n) => n.userId)).toEqual([org.userId]);
  });

  it("the organiser removing a Going guest is a drop", async () => {
    const { org, plan } = await asked(2);
    await caller(env).client.call("joinGuestPlan", { params: { linkCode: plan.linkCode! }, body: { firstName: "Test Guest" } });
    await env.admin.sql`update public.plan_guests set state = 'in', join_approved = true where plan_id = ${plan.id}`;
    const [g] = await env.admin.sql<{ id: string }[]>`select id from public.plan_guests where plan_id = ${plan.id}`;
    await book(plan.id, org.userId, 4); // organiser, 2 friends, 1 guest
    expect(await offerOf(org, plan.id)).toBeNull();
    await org.client.call("removeGuest", { params: { planId: plan.id, guestId: g!.id } });
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 4, going: 3 });
  });

  it("a link reset that deletes Going light guests counts them as drops, and pushes", async () => {
    const { org, plan } = await asked(1);
    for (const name of ["Test Guest A", "Test Guest B"]) {
      await caller(env).client.call("joinGuestPlan", { params: { linkCode: plan.linkCode! }, body: { firstName: name } });
    }
    await env.admin.sql`update public.plan_guests set state = 'in', join_approved = true where plan_id = ${plan.id}`;
    await book(plan.id, org.userId, 4); // organiser, 1 friend, 2 guests
    await org.client.call("resetPlanLink", { params: { planId: plan.id }, query: { confirm: "true" } });
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 4, going: 2 });
    expect(await notes(plan.id, "plan_resize_offer")).toHaveLength(1);
  });

  it("\"Leave the first plan?\" counts as a drop in the first plan", async () => {
    const { org, friends, plan } = await asked(3);
    await book(plan.id, org.userId, 4);
    const { plan: fork } = await friends[0]!.client.call("forkPlan", { params: { planId: plan.id } });
    await friends[1]!.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: true } });
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 4, going: 3 });
    await friends[2]!.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: true } });
    expect(await offerOf(org, plan.id)).toMatchObject({ bookedFor: 4, going: 2 });
    expect(await notes(plan.id, "plan_resize_offer")).toHaveLength(1);
  });

  it("deleting a plan with Going people and a booking succeeds", async () => {
    const { org, plan } = await asked(2);
    const bookingId = await book(plan.id, org.userId, 3);
    await env.admin.sql`delete from public.plans where id = ${plan.id}`;
    const [b] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.booking_going where booking_id = ${bookingId}`;
    expect(b!.n).toBe(3); // the booking stays (plan_id set null); its snapshot is kept
  });
});
