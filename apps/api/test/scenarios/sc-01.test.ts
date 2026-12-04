/**
 * plan/12 section 4, row 1, "Agreement comes fast": K5, or everyone in has voted; "Lock on X now?"
 * to the organiser; the organiser hears, and everyone at the lock; an early lock (T3).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TestEnv } from "../helpers";
import { ApiWalk, crew, ids, lockPrompts, planStatus, scenarioEnv, told, type Crew } from "./driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

describe("SC-1 end to end: agreement comes fast", () => {
  it("K5 (3 of 5 on one place): no lock on its own; the organiser's Yes is an early lock; all told; booked; the night happens", async () => {
    const c = await crew(env);
    const [A] = c.places;
    const w = await ApiWalk.share(env, c);
    for (const who of [c.org, c.brian, c.sam]) await c.say(who, A!);
    await env.worker.tick();
    // K5 is met: still no lock (T6, the automatic lock, is removed).
    await w.check();

    const { result } = await c.org.client.call("lockPlan", { params: { planId: c.planId } });
    expect(result).toMatchObject({ winningPitchId: c.pitch(A!), lockReason: "early_agree" });
    expect(result.why!.line).toBe("Kito Grill won. 3 of 5 picked it.");
    w.cancel("K1", "K2");
    await w.step("T3");
    // "Organiser; all at the lock": the organiser tapped it; every friend gets "It's on".
    expect(await told(env, c.planId, "plan_locked")).toEqual(ids(c.friends));
    await w.bookAndGo();
  });

  it("everyone in has picked, split, K5 not met: the organiser's Yes is still an early lock", async () => {
    const c = await crew(env);
    const [A, B, C] = c.places;
    const w = await ApiWalk.share(env, c);
    await c.say(c.org, A!);
    await c.say(c.brian, A!);
    await c.say(c.sam, B!);
    await c.say(c.akinyi, B!);
    await c.say(c.musa, C!);
    await env.worker.tick();
    await w.check();
    const { result } = await c.org.client.call("lockPlan", { params: { planId: c.planId } });
    expect(result).toMatchObject({ winningPitchId: c.pitch(A!), lockReason: "early_agree" });
    w.cancel("K1", "K2");
    await w.step("T3");
  });

  it("before either, the same tap is the organiser's own pick, not an early agreement", async () => {
    const c = await crew(env);
    await c.say(c.brian, c.places[0]!);
    const { result } = await c.org.client.call("lockPlan", { params: { planId: c.planId } });
    expect(result.lockReason).toBe("organiser_pick");
  });

  it("open vote: K5 met, no lock on its own; the organiser's Yes is an early lock", async () => {
    const c = await crew(env, { mode: "open" });
    const [A] = c.places;
    const w = await ApiWalk.share(env, c);
    for (const who of [c.org, c.brian, c.sam]) await c.say(who, A!);
    await env.worker.tick();
    await w.check();
    const { result } = await c.org.client.call("lockPlan", { params: { planId: c.planId } });
    expect(result).toMatchObject({ winningPitchId: c.pitch(A!), lockReason: "early_agree" });
    w.cancel("K1", "K2");
    await w.step("T3");
    await w.bookAndGo();
  });
});

// Findings: the row's "What the app does" is a prompt that the API never raises before K1.
describe("SC-1 findings: 'Lock on X now?' is never raised before the cutoff", () => {
  let k5: { c: Crew; prompted: string[]; status: string };
  let everyone: { c: Crew; prompted: string[]; status: string };

  async function after(picks: (c: Crew) => Promise<void>) {
    const c = await crew(env);
    await picks(c);
    await env.worker.tick();
    return { c, prompted: (await lockPrompts(env, c.planId)).map((p) => p.userId), status: await planStatus(env, c.planId) };
  }

  beforeAll(async () => {
    k5 = await after(async (c) => {
      for (const who of [c.org, c.brian, c.sam]) await c.say(who, c.places[0]!);
    });
    everyone = await after(async (c) => {
      const [A, B, C] = c.places;
      await c.say(c.org, A!);
      await c.say(c.brian, A!);
      await c.say(c.sam, B!);
      await c.say(c.akinyi, B!);
      await c.say(c.musa, C!);
    });
    expect([k5.status, everyone.status]).toEqual(["voting", "voting"]);
  });

  // Differs: plan/12 row 1 and 1.3 T3 show "Lock on X now?" when K5 is met; the API sends the organiser nothing.
  it.fails("when K5 is met the organiser is asked 'Lock on X now?'", () => {
    expect(k5.prompted).toEqual([k5.c.org.userId]);
  });

  // Differs: the same when everyone in has voted; no plan_lock_prompt is written, and no timer covers it.
  it.fails("when everyone in has voted the organiser is asked 'Lock on X now?'", () => {
    expect(everyone.prompted).toEqual([everyone.c.org.userId]);
  });
});
