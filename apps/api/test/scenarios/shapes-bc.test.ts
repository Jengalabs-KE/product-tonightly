/**
 * plan/12 section 4, rows 1, 4, 5, 6 and 19 on shapes B (`pick_time`: one place, three slots) and
 * C (`pick_both`: places and three slots). plan/12 7.2 asks for one end-to-end test per row on each
 * shape it applies to; `sc-01` to `sc-19` walk shape A. Both shapes run under "More options"
 * (the open vote). `crew().works()` writes the member's own answer row.
 *
 * Rules only these shapes have: a slot answer counts as a reply, so K2's reason is `deadline`, not
 * `default_pick` (rows 5 and 6); a slot tie goes to the earlier slot (row 4); the winning slot is
 * the table time from the lock on.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, type TestEnv } from "../helpers";
import { ApiWalk, BAOBAB, crew, HOUR, ids, KITO, lockPrompts, MIN, scenarioEnv, told, type Crew, type PlanShape } from "./driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

const SHAPES: { shape: PlanShape; name: string }[] = [
  { shape: "pick_time", name: "shape B" },
  { shape: "pick_both", name: "shape C" },
];

const result = async (c: Crew) => (await c.org.client.call("getResult", { params: { planId: c.planId } })).result;

describe("shape C: row 1", () => {
  it("row 1: 3 of 5 In on one place and a slot; the organiser's Yes is an early lock; all told; booked", async () => {
    const c = await crew(env, { shape: "pick_both" });
    const A = c.places[0]!;
    const w = await ApiWalk.share(env, c);
    // C has places: 3 of 5 on one place is K5.
    for (const who of [c.org, c.brian, c.sam]) {
      await c.say(who, A);
      await c.works(who, 1);
    }
    await env.worker.tick();
    await w.check(); // met, still no lock on its own (T6 is removed)

    const { result: r } = await c.org.client.call("lockPlan", { params: { planId: c.planId } });
    expect(r).toMatchObject({ winningPitchId: c.pitch(A), lockReason: "early_agree" });
    w.cancel("K1", "K2");
    await w.step("T3");
    expect(await told(env, c.planId, "plan_locked")).toEqual(ids(c.friends));
    await w.bookAndGo();
  });
});

describe("shape B: row 1", () => {
  // Differs: the API refuses a place vote on shape B (409), and a slot answer does not count as
  // "everyone in has voted" (`everyoneVoted`), and K5 has no ranking on B. So everyone in answering
  // the slots never gives `early_agree`.
  it.fails("everyone in has answered the slots: the organiser's tap is an early lock", async () => {
    const c = await crew(env, { shape: "pick_time" });
    const A = c.places[0]!;
    const w = await ApiWalk.share(env, c);
    for (const who of c.all) await c.works(who, 1);
    await env.worker.tick();
    await w.check();

    const { result: r } = await c.org.client.call("lockPlan", { params: { planId: c.planId } });
    expect(r).toMatchObject({ winningPitchId: c.pitch(A), lockReason: "early_agree" });
    w.cancel("K1", "K2");
    await w.step("T3");
    expect(await told(env, c.planId, "plan_locked")).toEqual(ids(c.friends));
    await w.bookAndGo();
  });
});

describe.each(SHAPES)("$name: rows 5 and 6", ({ shape }) => {

  it("row 5: nobody answers; K1 asks the organiser only; K2 locks as default_pick; all told; booked", async () => {
    const c = await crew(env, { shape });
    const w = await ApiWalk.share(env, c);
    await w.fire("K1");
    await w.check();
    expect((await lockPrompts(env, c.planId)).map((p) => [p.userId, p.payload.prompt])).toEqual([[c.org.userId, "cutoff"]]);
    await w.fire("K2");
    await w.step("T4");
    expect(await result(c)).toMatchObject({ lockReason: "default_pick" });
    expect(await told(env, c.planId, "plan_locked")).toEqual(ids(c.all));
    await w.bookAndGo();
  });

  it("row 5: a friend who only answered a time slot has replied, so K2's reason is deadline", async () => {
    const c = await crew(env, { shape });
    const w = await ApiWalk.share(env, c);
    await c.works(c.sam, 0);
    await w.fire("K1");
    await w.fire("K2");
    await w.step("T4");
    expect(await result(c)).toMatchObject({ lockReason: "deadline" });
    await w.bookAndGo();
  });

  it("row 6: only the organiser answers; K2 locks as default_pick, all told, booked", async () => {
    const c = await crew(env, { shape });
    const w = await ApiWalk.share(env, c);
    // Shape B has one place and the API refuses a place vote there: the organiser answers slots only.
    if (shape === "pick_both") await c.say(c.org, c.places[0]!);
    await c.works(c.org, 2);
    await w.fire("K1");
    await w.check();
    expect((await lockPrompts(env, c.planId)).map((p) => p.userId)).toEqual([c.org.userId]);
    await w.fire("K2");
    await w.step("T4");
    expect(await result(c)).toMatchObject({ lockReason: "default_pick" });
    expect(await told(env, c.planId, "plan_locked")).toEqual(ids(c.all));
    await w.bookAndGo();
  });

  it("row 6: the organiser's Just pick locks now, before K1, and books", async () => {
    const c = await crew(env, { shape });
    const A = c.places[0]!;
    const w = await ApiWalk.share(env, c);
    await c.works(c.org, 0);
    const { plan } = await c.org.client.call("updatePlan", {
      params: { planId: c.planId }, body: { lock: { pitchId: c.pitch(A), how: "pick" } },
    });
    expect(plan.loop).toMatchObject({ lockReason: "organiser_pick", decidedPitchId: c.pitch(A) });
    w.cancel("K1", "K2");
    await w.step("T2");
    await w.bookAndGo();
  });
});

describe("shape C: row 4, a tie on the place and on the slot", () => {
  it("2 In each: fewer Pass wins the place (step 3); K2 locks as deadline; all told; booked", async () => {
    const c = await crew(env, { shape: "pick_both", places: [KITO, BAOBAB] });
    const [A, B] = c.places as [string, string];
    const w = await ApiWalk.share(env, c);
    await c.say(c.brian, A);
    await c.say(c.sam, A);
    await c.say(c.akinyi, A, "pass");
    await c.say(c.brian, B);
    await c.say(c.sam, B);
    await c.works(c.brian, 1);
    await c.works(c.sam, 1);
    await w.fire("K1");
    await w.fire("K2");
    await w.step("T4");
    const r = await result(c);
    expect(r).toMatchObject({ winningPitchId: c.pitch(B), lockReason: "deadline" });
    expect(r.why).toEqual({ code: "fewest_pass", line: "2 In each. Baobab Terrace won because fewer people passed." });
    expect(await told(env, c.planId, "plan_locked")).toEqual(ids(c.all));
    await w.bookAndGo();
  });
});

describe("shape B: row 4, a tie on the slot", () => {
  it("a tie of 2 each locks at K2 as deadline (the answers are replies); booked", async () => {
    const c = await crew(env, { shape: "pick_time" });
    const w = await ApiWalk.share(env, c);
    for (const who of [c.org, c.brian]) await c.works(who, 1);
    for (const who of [c.sam, c.akinyi]) await c.works(who, 2);
    await c.works(c.musa, 0);
    await w.fire("K1");
    await w.fire("K2");
    await w.step("T4");
    expect(await result(c)).toMatchObject({ lockReason: "deadline" });
    await w.bookAndGo();
  });
});

/** 1.5 and row 4: the lock stores the winning slot as the agreed window, and the timers count from it. */
describe.each(SHAPES)("$name: the winning slot is the table time", ({ shape }) => {
  it("a slot tie goes to the earlier slot: the table time is that slot", async () => {
    const c = await crew(env, { shape });
    const w = await ApiWalk.share(env, c);
    for (const who of [c.org, c.brian]) await c.works(who, 1);
    for (const who of [c.sam, c.akinyi]) await c.works(who, 2);
    await c.works(c.musa, 0);
    await w.fire("K1");
    await w.fire("K2");
    await w.step("T4");
    // The second slot (18:15), not the third. Both stored times have moved with the clock.
    const [slot] = await env.admin.sql<{ startsAt: Date }[]>`
      select starts_at from public.plan_slots where id = ${c.slots[1]!.id}`;
    expect((await w.storedTableTime()).toISOString()).toBe(slot!.startsAt.toISOString());
    // In the walk's own time it is still the 18:15 that was offered.
    expect(Math.abs((await w.tableTime()) - Date.parse(c.slots[1]!.startsAt))).toBeLessThan(1000);
  });

  it("a slot later than the window start: K13, K22 and the re-pick close count from the slot", async () => {
    const c = await crew(env, { shape });
    // 19:00, two hours after the window opens. No clock moves, so the times are exact.
    const slot = Date.parse(c.slots[2]!.startsAt);
    expect(slot - Date.parse(c.day.proposedWindow.start)).toBe(2 * HOUR);
    await c.works(c.org, 2);
    await c.org.client.call("updatePlan", {
      params: { planId: c.planId }, body: { lock: { pitchId: c.pitch(c.places[0]!), how: "pick" } },
    });

    const timers = await env.admin.sql<{ kind: string; dueAt: Date }[]>`
      select kind, due_at from public.job_timers
       where target_id = ${c.planId} and fired_at is null and kind in ('walkin_offer', 'plan_expire')`;
    const due = Object.fromEntries(timers.map((t) => [t.kind, t.dueAt.getTime()]));
    const [p] = await env.admin.sql<{ agreed: Date; closeAt: Date }[]>`
      select lower(agreed_window) as agreed, repick_close_at as close_at from public.plans where id = ${c.planId}`;
    expect(p!.agreed.getTime()).toBe(slot);
    expect(due).toEqual({ walkin_offer: slot - 2 * HOUR, plan_expire: slot + 48 * HOUR });
    expect(p!.closeAt.getTime()).toBe(slot - 90 * MIN);
  });
});

describe("row 19 on shapes B and C: nothing passes the limits", () => {
  /** Akinyi's cap is below every place (each costs KES 1,500 a head). */
  async function blocked(shape: PlanShape): Promise<Crew> {
    const c = await crew(env, { shape });
    await c.akinyi.client.call("putNeeds", { params: { planId: c.planId }, body: { budgetCapMinor: 100_000 } });
    return c;
  }
  const lock = (c: Crew) => c.org.client.call("lockPlan", { params: { planId: c.planId } });

  it("shape C: K1 asks with no place; K2 does not lock; neither lock nor Just pick is allowed", async () => {
    const c = await blocked("pick_both");
    const w = await ApiWalk.share(env, c);
    await c.say(c.brian, c.places[0]!);
    await c.works(c.brian, 0);
    await w.fire("K1");
    expect(await lockPrompts(env, c.planId)).toEqual([
      { userId: c.org.userId, payload: expect.objectContaining({ prompt: "cutoff", pitchId: null }) },
    ]);
    await w.fire("K2");
    await w.armNextLook(c.slots[0]!.startsAt);
    await w.check(); // past K2 and still open
    expect(await told(env, c.planId, "plan_locked")).toEqual([]);
    await expectApiError(lock(c), 409, "conflict");
    for (const id of c.places) {
      await expectApiError(
        c.org.client.call("updatePlan", { params: { planId: c.planId }, body: { lock: { pitchId: c.pitch(id), how: "pick" } } }),
        409, "conflict",
      );
    }
  });

  // Differs: on shape B the one place is "decided" without looking at the limits (`decidePlan`'s
  // fixed place), so the Plan locks on a place that breaks Akinyi's cap. Shape A and C refuse.
  it.fails("shape B: the only place breaks a limit, so the Plan does not lock", async () => {
    const c = await blocked("pick_time");
    const w = await ApiWalk.share(env, c);
    await c.works(c.brian, 0);
    await w.fire("K1");
    await w.fire("K2");
    await w.check(); // still open: nothing locked on a place that breaks a limit
    await expectApiError(lock(c), 409, "conflict");
  });
});
