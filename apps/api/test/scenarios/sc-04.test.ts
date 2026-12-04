/**
 * plan/12 section 4, row 4, "Tie": the top two are equal at K1; steps 3 to 6 of 1.9 (Simple mode:
 * the organiser's pick, then the fit score, 1.0); everyone is told, with the reason; a winner
 * always exists.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TestEnv } from "../helpers";
import { ApiWalk, BAOBAB, crew, ids, KITO, lockPrompts, scenarioEnv, told, type Crew } from "./driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

const result = async (c: Crew, who = c.org) => (await who.client.call("getResult", { params: { planId: c.planId } })).result;

/** K1 passes (the organiser is asked), then K2 (the timer locks, T4). */
async function toK2(w: ApiWalk): Promise<void> {
  await w.fire("K1");
  await w.check();
  await w.fire("K2");
  await w.step("T4");
}

describe("SC-4 end to end: a tie", () => {
  it("Simple mode, 2 each: K1 asks, K2 locks on the organiser's pick; all told with the reason; booked; the night happens", async () => {
    const c = await crew(env);
    const [A, B] = c.places;
    const w = await ApiWalk.share(env, c);
    await c.say(c.org, B!);
    await c.say(c.brian, A!);
    await c.say(c.sam, A!);
    await c.say(c.akinyi, B!);

    await w.fire("K1");
    await w.check(); // still open at K1: K2 is the lock
    expect(await lockPrompts(env, c.planId)).toEqual([
      { userId: c.org.userId, payload: expect.objectContaining({ prompt: "cutoff", pitchId: c.pitch(B!) }) },
    ]);
    await w.fire("K2");
    await w.step("T4");

    const r = await result(c);
    expect(r).toMatchObject({ winningPitchId: c.pitch(B!), lockReason: "deadline" });
    expect(r.why).toEqual({ code: "tie_organiser_pick", line: "A tie, 2 each. Wanjiru's pick, Baobab Terrace, stands." });
    expect(await told(env, c.planId, "plan_locked")).toEqual(ids(c.all));
    // "With the reason": every friend can read it, and it is in the Plan's chat.
    for (const f of c.friends) expect((await result(c, f)).why!.line).toBe(r.why!.line);
    const chat = await c.musa.client.call("listMessages", { params: { planId: c.planId } });
    expect(chat.messages.map((m) => m.body)).toContain(r.why!.line);
    await w.bookAndGo();
  });

  it("Simple mode, the organiser picked neither: the better fit score wins", async () => {
    const c = await crew(env, { places: [{ ...KITO, bookingMethod: "walk_in" }, { ...BAOBAB, bookingMethod: "partner" }] });
    const [A, B] = c.places;
    const w = await ApiWalk.share(env, c);
    await c.say(c.brian, A!);
    await c.say(c.sam, B!);
    await toK2(w);
    const r = await result(c);
    expect(r.winningPitchId).toBe(c.pitch(B!)); // books at once, so the better fit
    expect(r.why!.code).toBe("tie_fit");
    expect(r.why!.line).toBe("A tie, 1 each. Baobab Terrace fits the group a little better.");
    await w.bookAndGo();
  });

  it("open vote, 2 In each: fewer Pass wins (step 3), with the reason", async () => {
    const c = await crew(env, { mode: "open", places: [KITO, BAOBAB] });
    const [A, B] = c.places;
    const w = await ApiWalk.share(env, c);
    await c.say(c.brian, A!);
    await c.say(c.sam, A!);
    await c.say(c.akinyi, A!, "pass");
    await c.say(c.brian, B!);
    await c.say(c.sam, B!);
    await toK2(w);
    const r = await result(c);
    expect(r.winningPitchId).toBe(c.pitch(B!));
    expect(r.why).toEqual({ code: "fewest_pass", line: "2 In each. Baobab Terrace won because fewer people passed." });
    expect(await told(env, c.planId, "plan_locked")).toEqual(ids(c.all));
    await w.bookAndGo();
  });

  it("open vote, a full tie and a silent organiser: K2 flips the coin, so a winner always exists (step 6)", async () => {
    const c = await crew(env, { mode: "open", places: [KITO, BAOBAB] });
    const [A, B] = c.places;
    const w = await ApiWalk.share(env, c);
    await c.say(c.brian, A!);
    await c.say(c.sam, B!);
    await toK2(w);
    const r = await result(c);
    expect(r.why!.code).toBe("coin_flip");
    expect([c.pitch(A!), c.pitch(B!)]).toContain(r.winningPitchId);
    await w.bookAndGo();
  });
});

/*
 * Step 4. Two members share a start point next to Baobab Terrace. Kito Grill is about 2 km further
 * on, but books at once and is rated far higher, so it has the better fit. Each place has one In.
 * plan/12 1.9: the shorter trip for the person travelling furthest decides before the fit score.
 */
describe("SC-4 finding: step 4 (the shorter trip) is never applied", () => {
  let c: Crew;
  let r: Awaited<ReturnType<typeof result>>;

  beforeAll(async () => {
    const home = { lat: -1.29, lng: 36.8 };
    c = await crew(env, {
      mode: "open",
      places: [{ ...KITO, bookingMethod: "partner", lat: -1.29, lng: 36.82 }, { ...BAOBAB, bookingMethod: "walk_in", ...home }],
    });
    for (const [id, rating, takes] of [[c.places[0]!, 5, 500], [c.places[1]!, 1.5, 500]] as const) {
      await env.admin.sql`
        insert into public.place_stats (place_id, tonightly_rating, take_counts)
        values (${id}, ${rating}, ${env.admin.sql.json({ verified: takes })})
        on conflict (place_id) do update set tonightly_rating = excluded.tonightly_rating, take_counts = excluded.take_counts`;
    }
    for (const who of [c.brian, c.sam]) {
      await who.client.call("recordConsent", { body: { type: "location", granted: true, wordingVersion: "v1", surface: "test" } });
      await who.client.call("putNeeds", { params: { planId: c.planId }, body: { startPoint: home } });
    }
    await c.say(c.brian, c.places[0]!);
    await c.say(c.sam, c.places[1]!);
    const w = await ApiWalk.share(env, c);
    await toK2(w);
    r = await result(c);
    expect(r.winningPitchId).not.toBeNull();
  });

  // Differs: step 4 never runs (the API gives the engine's winner rule no travel times), so the fit score
  // decides: the Plan locks on Kito Grill, the far place ("fit_score"), not Baobab Terrace ("shorter_trip").
  it.fails("a tie on In and Pass goes to the shorter trip for whoever travels furthest", () => {
    expect(r.winningPitchId).toBe(c.pitch(c.places[1]!));
    expect(r.why!.code).toBe("shorter_trip");
  });
});
