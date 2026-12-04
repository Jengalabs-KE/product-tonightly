/**
 * plan/12 section 4, row 6, "Only the organiser votes": at K1 their choice stands, shown as their
 * pick; everyone is told; they can book at once (T4, or "Just pick", T2).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TestEnv } from "../helpers";
import { ApiWalk, crew, ids, lockPrompts, scenarioEnv, told } from "./driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

describe("SC-6 end to end: only the organiser votes", () => {
  it("K1 asks about their choice; K2 locks on it; all told; booked; the night happens", async () => {
    const c = await crew(env);
    const B = c.places[1]!;
    const w = await ApiWalk.share(env, c);
    await c.say(c.org, B);
    await w.fire("K1");
    await w.check();
    expect(await lockPrompts(env, c.planId)).toEqual([
      { userId: c.org.userId, payload: expect.objectContaining({ prompt: "cutoff", pitchId: c.pitch(B) }) },
    ]);
    await w.fire("K2");
    await w.step("T4");
    const { result } = await c.org.client.call("getResult", { params: { planId: c.planId } });
    expect(result).toMatchObject({ winningPitchId: c.pitch(B), lockReason: "default_pick" });
    expect(result.why!.line).toBe("Baobab Terrace won. 1 of 5 picked it.");
    expect(await told(env, c.planId, "plan_locked")).toEqual(ids(c.all));
    await w.bookAndGo();
  });

  it("they can book at once: Just pick locks now, shows as the organiser's pick, and books before K1", async () => {
    const c = await crew(env);
    const B = c.places[1]!;
    const w = await ApiWalk.share(env, c);
    await c.say(c.org, B);
    const { plan } = await c.org.client.call("updatePlan", {
      params: { planId: c.planId }, body: { lock: { pitchId: c.pitch(B), how: "pick" } },
    });
    expect(plan.loop).toMatchObject({ lockReason: "organiser_pick", decidedPitchId: c.pitch(B) });
    w.cancel("K1", "K2");
    await w.step("T2");
    const { result } = await c.org.client.call("getResult", { params: { planId: c.planId } });
    expect(result.why!.line).toMatch(/^Wanjiru picked this\./);
    expect(await told(env, c.planId, "plan_locked")).toEqual(ids(c.friends));
    await w.bookAndGo();
  });
});

describe("SC-6 finding: the K1 choice is not shown as their pick", () => {
  let line: string;

  beforeAll(async () => {
    const c = await crew(env);
    await c.say(c.org, c.places[1]!);
    const w = await ApiWalk.share(env, c);
    await w.fire("K1");
    await w.fire("K2");
    await w.step("T4");
    line = (await c.brian.client.call("getResult", { params: { planId: c.planId } })).result.why!.line;
  });

  // Differs: row 6 says "shown as their pick". After K2 the card's line is "Baobab Terrace won. 1 of 5
  // picked it." and the lock reason is default_pick: nothing says it was the organiser's (also G10's finding).
  it.fails("the decided line says it was the organiser's pick", () => {
    expect(line).toMatch(/Wanjiru|organiser/i);
  });
});
