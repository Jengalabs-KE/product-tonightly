/**
 * plan/12 section 4, row 19, "Nothing passes the limits": step 1 of 1.9 empties the list; the app
 * says which shared setting to loosen; the organiser is told; the organiser changes it. 1.0 adds:
 * the concierge offers 2 new options. The limit here is one friend's private budget cap.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, type TestEnv } from "../helpers";
import { ApiWalk, crew, lockPrompts, places, scenarioEnv, told, type Crew } from "./driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

/** Akinyi's cap is below every place on the list (each costs KES 1,500 a head). */
async function blockedCrew(mode?: "open"): Promise<Crew> {
  const c = await crew(env, mode ? { mode } : {});
  await c.akinyi.client.call("putNeeds", { params: { planId: c.planId }, body: { budgetCapMinor: 100_000 } });
  return c;
}

const lock = (c: Crew) => c.org.client.call("lockPlan", { params: { planId: c.planId } });
const justPick = (c: Crew, pitchId: string) =>
  c.org.client.call("updatePlan", { params: { planId: c.planId }, body: { lock: { pitchId, how: "pick" } } });
const chat = async (c: Crew) => (await c.brian.client.call("listMessages", { params: { planId: c.planId } })).messages.map((m) => m.body);

describe("SC-19 end to end: nothing passes the limits", () => {
  it("never locks, not even by the organiser; they change the list, Just pick, book, and the night happens", async () => {
    const c = await blockedCrew();
    const w = await ApiWalk.share(env, c);
    await c.say(c.org, c.places[0]!);
    await c.say(c.brian, c.places[0]!);

    await w.fire("K1");
    await w.check();
    expect(await lockPrompts(env, c.planId)).toEqual([
      { userId: c.org.userId, payload: expect.objectContaining({ prompt: "cutoff", pitchId: null }) },
    ]);
    await w.fire("K2");
    await w.armNextLook();
    await w.check(); // past K2 and still open
    expect(await told(env, c.planId, "plan_locked")).toEqual([]);
    await expectApiError(lock(c), 409, "conflict");
    for (const id of c.places) await expectApiError(justPick(c, c.pitch(id)), 409, "conflict");

    // The organiser's change: one place out, one that fits everyone in.
    const [cheaper] = await places(env, [{ name: "Tamu Tamu Cafe", priceMinor: 80_000 }]);
    await c.org.client.call("withdrawPitch", { params: { planId: c.planId, pitchId: c.pitch(c.places[2]!) } });
    const added = await c.org.client.call("createPitch", { params: { planId: c.planId }, body: { placeId: cheaper! } });
    await justPick(c, added.pitch.id);
    w.cancel("K2");
    await w.step("T2");
    const { result } = await c.org.client.call("getResult", { params: { planId: c.planId } });
    expect(result).toMatchObject({ winningPitchId: added.pitch.id, lockReason: "organiser_pick" });
    // Whose limit it was is never said to the group.
    expect(JSON.stringify([result, await chat(c)])).not.toMatch(/budget|cap|Akinyi/i);
    await w.bookAndGo();
  });

  it("open vote: nothing passes either, and K2 does not lock", async () => {
    const c = await blockedCrew("open");
    const w = await ApiWalk.share(env, c);
    await c.say(c.brian, c.places[0]!);
    await w.fire("K1");
    await w.fire("K2");
    await w.armNextLook();
    await w.check();
    await expectApiError(lock(c), 409, "conflict");
    await expectApiError(justPick(c, c.pitch(c.places[0]!)), 409, "conflict");
  });
});

describe("SC-19 findings", () => {
  /** Every line a person gets about it: the organiser's prompts, the Plan's chat and the refused lock. */
  let words: string;
  let concierge: number;

  beforeAll(async () => {
    const c = await blockedCrew();
    const w = await ApiWalk.share(env, c);
    await w.fire("K1");
    await w.fire("K2");
    await w.armNextLook();
    await w.check();
    const refusal = await expectApiError(lock(c), 409);
    words = JSON.stringify([(await lockPrompts(env, c.planId)).map((p) => p.payload), await chat(c), refusal.message]);
    concierge = (await c.org.client.call("listPitches", { params: { planId: c.planId } })).pitches.filter((p) => p.byTilly).length;
  });

  // Differs: row 19 "Says which shared setting to loosen". The prompt is the plain cutoff one with no
  // place, and the only words are the refused lock's: 'Add a place or use "Just pick"' (both refused
  // here: the Simple list is full and Just pick will not take a place that breaks a limit).
  it.fails("the organiser is told which shared setting to loosen", () => {
    expect(words).toMatch(/loosen|budget|area|the time/i);
  });

  // Differs: 1.0 "every option ruled out by a profile limit → the concierge offers 2 new options". None are added.
  it.fails("the concierge offers 2 new options", () => {
    expect(concierge).toBe(2);
  });
});
