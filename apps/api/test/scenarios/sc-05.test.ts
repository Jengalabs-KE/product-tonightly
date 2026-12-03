/**
 * plan/12 section 4, row 5, "Nobody votes": K1 with no votes; the leader wins; a prompt; it locks
 * at K2; the organiser is told, then all; the default pick (T4). The G10 walk then lets the plan
 * expire at K22.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TestEnv } from "../helpers";
import {
  ApiWalk, BAOBAB, crew, HOUR, ids, JACARANDA, KITO, lockPrompts, person, places, planStatus, scenarioEnv, tableDay, told, type Who,
} from "./driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

describe("SC-5 end to end: nobody votes", () => {
  it("Simple mode: K1 asks the organiser only; K2 locks on the first option as default_pick; all told; booked; the night happens", async () => {
    const c = await crew(env);
    const { plan } = await c.org.client.call("getPlan", { params: { planId: c.planId } });
    // K1 (1.6): an evening plan made a day or more ahead closes at 12:00 on the day (Nairobi). K2: 15 minutes later.
    expect(plan.loop!.cutoff).toBe(`${c.day.planDate}T09:00:00.000Z`);
    expect(plan.loop!.lockAt).toBe(`${c.day.planDate}T09:15:00.000Z`);
    const w = await ApiWalk.share(env, c);
    // "The first option" as the API lists it (that its order is the organiser's is the finding below).
    const first = (await c.org.client.call("listPitches", { params: { planId: c.planId } })).pitches[0]!.id;

    await w.fire("K1");
    await w.check();
    expect(await lockPrompts(env, c.planId)).toEqual([
      { userId: c.org.userId, payload: expect.objectContaining({ prompt: "cutoff", pitchId: first }) },
    ]);
    expect(await told(env, c.planId, "plan_locked")).toEqual([]);

    await w.fire("K2");
    await w.step("T4");
    const { result } = await c.org.client.call("getResult", { params: { planId: c.planId } });
    expect(result).toMatchObject({ winningPitchId: first, lockReason: "default_pick" });
    expect(result.why!.code).toBe("no_picks_default");
    expect(await told(env, c.planId, "plan_locked")).toEqual(ids(c.all));
    await w.bookAndGo();
  });

  it("open vote: the best fit leads; the organiser's Yes at the K1 prompt locks, and the line says so", async () => {
    const c = await crew(env, {
      mode: "open",
      places: [{ ...KITO, bookingMethod: "walk_in" }, { ...BAOBAB, bookingMethod: "partner" }, { ...JACARANDA, bookingMethod: "call" }],
    });
    const best = c.pitch(c.places[1]!);
    const w = await ApiWalk.share(env, c);
    await w.fire("K1");
    await w.check();
    expect((await lockPrompts(env, c.planId)).map((p) => p.payload.pitchId)).toEqual([best]);
    const { result } = await c.org.client.call("lockPlan", { params: { planId: c.planId } });
    expect(result).toMatchObject({ winningPitchId: best, lockReason: "deadline" });
    expect(result.why!.line).toBe("Nobody voted, so this is Plansy's best fit for the group. Wanjiru confirmed it.");
    w.cancel("K2");
    await w.step("T4");
    expect(await told(env, c.planId, "plan_locked")).toEqual(ids(c.friends));
    await w.bookAndGo();
  });
});

describe("SC-5 findings", () => {
  const offered: string[][] = [];
  const listed: string[][] = [];
  let expired: string;
  let silent: { who: Who; organiser: Who; heard: string[] };

  beforeAll(async () => {
    // Eight plans, so that a random order cannot match the offered one by luck (1 in 6 each).
    const org = await person(env, "Wanjiru");
    for (let i = 0; i < 8; i++) {
      const three = await places(env, [KITO, BAOBAB, JACARANDA]);
      const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tableDay(), preset: "simple", options: three } });
      offered.push(three);
      listed.push((await org.client.call("listPitches", { params: { planId: plan.id } })).pitches.map((p) => p.placeId!));
    }

    // A locked plan with no booking, two days and a minute after the table time, with the worker run.
    const c = await crew(env);
    const w = await ApiWalk.share(env, c);
    await w.fire("K1");
    await w.fire("K2");
    await w.step("T4");
    await w.advanceTo((await w.tableTime()) + 48 * HOUR + 60_000);
    await env.worker.tick();
    expired = await planStatus(env, c.planId);

    // A friend who was invited and never opened the app: a member, so reachable, but not yet "in".
    const organiser = await person(env, "Otieno");
    const who = await person(env, "Halima");
    await who.client.call("follow", { params: { userId: organiser.userId } });
    const { plan } = await organiser.client.call("createPlan", {
      body: { occasion: "dinner", ...tableDay(), preset: "simple", options: await places(env, [KITO, BAOBAB]), memberIds: [who.userId] },
    });
    await env.admin.sql`update public.plans set deadline = now() - interval '16 minutes',
                          settings = settings || '{"custom_deadline": true}'::jsonb where id = ${plan.id}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute'
                         where target_id = ${plan.id} and kind = 'plan_lock_confirm' and fired_at is null`;
    await env.worker.tick();
    expect(await planStatus(env, plan.id)).toBe("locked");
    silent = { who, organiser, heard: await told(env, plan.id, "plan_locked") };
  });

  // Differs: 1.0 says "Nobody picked: the first option stands". The options of one createPlan get the
  // same created_at, so their order is by random id: "the first option" is any of them.
  it.fails("the options keep the order the organiser offered them, so the first one stands", () => {
    expect(listed).toEqual(offered);
  });

  // Differs: T17, K22: 48 hours after the table time with no word the plan expires. No K22 timer is set
  // and nothing else expires it, so it stays 'locked' for ever (the G10 walk's end for this row).
  it.fails("the plan expires at K22 when nobody says anything", () => {
    expect(expired).toBe("expired");
  });

  // Differs: row 5 "Organiser, then all" and 1.7 (every reachable friend gets "It's on"): the API tells
  // only members who are already "in", so an invited friend who stayed silent hears nothing.
  it.fails("an invited friend who never answered is also told at the lock", () => {
    expect(silent.heard).toContain(silent.who.userId);
  });
});
