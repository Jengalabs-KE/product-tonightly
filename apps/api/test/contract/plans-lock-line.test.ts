/**
 * The "why" line stored at each way a group-loop Plan can lock (journey fault F7): it says what
 * happened, not what was still to come when the vote was counted. Every name and place is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

/** Wanjiru and friends who joined by the link; two places at one price, so they can tie on everything. */
async function loopPlan(friends: number, mode: "simple" | "open" = "open", count = 2) {
  const places = await seedPlaces(env, count, { priceMinor: 150000 });
  const org = await signIn(env);
  await org.client.call("updateMe", { body: { firstName: "Wanjiru" } });
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", mode, options: places },
  });
  const others: Who[] = [];
  for (let i = 0; i < friends; i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    others.push(f);
  }
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const [a, b] = places.map((id) => pitches.find((p) => p.placeId === id)!);
  const [nameA, nameB] = [a!.target!.name, b!.target!.name];
  // Two places added together have no fixed order, so a tie's winner and the two names are read back.
  const nameOf = (id: string | null) => (id === a!.id ? nameA : nameB);
  const tied = `A full tie between (${nameA} and ${nameB}|${nameB} and ${nameA})\\.`;
  const c = places[2] ? pitches.find((p) => p.placeId === places[2])!.id : "";
  return { org, friends: others, planId: plan.id, c, a: a!.id, b: b!.id, nameA, nameB, nameOf, tied };
}

const vote = (who: Who, planId: string, pitchId: string, value: "in" | "pass" = "in") =>
  who.client.call("castVote", { params: { planId, pitchId }, body: { value } });
const lock = async (who: Who, planId: string) => (await who.client.call("lockPlan", { params: { planId } })).result;

/** The line as everyone meets it: the result's summary and reasons, its "why", and the plan's message. */
async function expectLine(who: Who, planId: string, line: string | RegExp) {
  const { result } = await who.client.call("getResult", { params: { planId } });
  if (typeof line === "string") expect(result.why!.line).toBe(line);
  else expect(result.why!.line).toMatch(line);
  expect(result.summary).toBe(result.why!.line);
  expect(result.reasons).toEqual([result.why!.line]);
  const [m] = await env.admin.sql<{ body: string }[]>`
    select body from public.plan_messages where plan_id = ${planId} and kind = 'locked' order by created_at desc limit 1`;
  expect(m!.body).toBe(result.why!.line);
  return result;
}

/** Puts the plan past K2 and lets the timer run. */
async function runLockTimer(planId: string) {
  await env.admin.sql`update public.plans set deadline = now() - interval '20 minutes',
                        settings = settings || '{"custom_deadline": true}'::jsonb where id = ${planId}`;
  await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${planId} and fired_at is null`;
  await env.worker.tick();
}

describe("the line at the lock", () => {
  it("the vote: the organiser locks on the leader", async () => {
    const p = await loopPlan(2);
    await vote(p.friends[0]!, p.planId, p.a);
    expect((await lock(p.org, p.planId)).lockReason).toBe("organiser_pick");
    await expectLine(p.org, p.planId, `${p.nameA} won. 1 of 3 said In, nobody passed.`);
  });

  it("the deadline: the timer locks on the leader", async () => {
    const p = await loopPlan(2);
    await vote(p.friends[0]!, p.planId, p.b);
    await runLockTimer(p.planId);
    const r = await expectLine(p.org, p.planId, `${p.nameB} won. 1 of 3 said In, nobody passed.`);
    expect(r.lockReason).toBe("deadline");
  });

  it("early agreement: everyone voted and the organiser says yes", async () => {
    const p = await loopPlan(1);
    for (const who of [p.org, p.friends[0]!]) {
      await vote(who, p.planId, p.a);
      await vote(who, p.planId, p.b, "pass");
    }
    expect((await lock(p.org, p.planId)).lockReason).toBe("early_agree");
    await expectLine(p.org, p.planId, `${p.nameA} won. 2 of 2 said In, nobody passed.`);
  });

  it("the organiser's pick", async () => {
    const p = await loopPlan(2);
    await vote(p.friends[0]!, p.planId, p.a);
    await p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { lock: { pitchId: p.b, how: "pick" } } });
    await expectLine(p.org, p.planId, `Wanjiru picked this. The vote had ${p.nameA} ahead, 1 to 0.`);
  });

  it("decided in the chat", async () => {
    const p = await loopPlan(1);
    await p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { lock: { pitchId: p.b, how: "outside" } } });
    await expectLine(p.org, p.planId, "Decided in the group chat.");
  });

  it("a full tie the organiser locks: it says who locked which, not that they still pick", async () => {
    const p = await loopPlan(0);
    await vote(p.org, p.planId, p.a);
    await vote(p.org, p.planId, p.b);
    const r = await lock(p.org, p.planId);
    expect(r.why!.code).toBe("organiser_tiebreak");
    await expectLine(p.org, p.planId, new RegExp(`^${p.tied} Wanjiru locked it on ${p.nameOf(r.winningPitchId)}\\.$`));
  });

  it("a full tie the co-organiser locks names the co-organiser", async () => {
    const p = await loopPlan(1);
    const [co] = p.friends;
    await co!.client.call("updateMe", { body: { firstName: "Baraka" } });
    await env.admin.sql`update public.plans set co_organiser_id = ${co!.userId} where id = ${p.planId}`;
    await vote(p.org, p.planId, p.a);
    await vote(co!, p.planId, p.b);
    const r = await lock(co!, p.planId);
    await expectLine(p.org, p.planId, new RegExp(`^${p.tied} Baraka locked it on ${p.nameOf(r.winningPitchId)}\\.$`));
  });

  it("a full tie at the deadline: the coin, as before", async () => {
    const p = await loopPlan(1);
    await vote(p.friends[0]!, p.planId, p.a);
    await vote(p.friends[0]!, p.planId, p.b);
    await runLockTimer(p.planId);
    await expectLine(p.org, p.planId, /^A full tie and no pick from Wanjiru, so Plansy flipped a coin: .+\.$/);
  });

  it("a tie in Simple mode: the organiser's pick stands", async () => {
    const p = await loopPlan(1, "simple");
    await vote(p.friends[0]!, p.planId, p.a);
    await vote(p.org, p.planId, p.b);
    await lock(p.org, p.planId);
    await expectLine(p.org, p.planId, `A tie, 1 each. Wanjiru's pick, ${p.nameB}, stands.`);
  });

  it("no picks, locked by the organiser: no longer \"is asked to confirm\"", async () => {
    const p = await loopPlan(1, "simple");
    const r = await lock(p.org, p.planId);
    await expectLine(p.org, p.planId, `Nobody picked, so the first option, ${p.nameOf(r.winningPitchId)}, stands. Wanjiru confirmed it.`);
  });

  it("no picks, locked by the timer: nobody confirmed", async () => {
    const p = await loopPlan(1, "simple");
    await runLockTimer(p.planId);
    const r = await expectLine(p.org, p.planId, /^Nobody picked, so the first option, .+, stands\.$/);
    expect(r.why!.line).toContain(p.nameOf(r.winningPitchId));
    expect(r.lockReason).toBe("default_pick");
  });

  // A full vote where nobody voted on a place: the timer locks, so the line may not say anyone confirmed.
  const bestFit = "Nobody voted, so this is Plansy's best fit for the group.";

  it("nobody voted, locked by the organiser: they did confirm it", async () => {
    const p = await loopPlan(1);
    await lock(p.org, p.planId);
    await expectLine(p.org, p.planId, `${bestFit} Wanjiru confirmed it.`);
  });

  it("nobody voted, locked by the timer: nobody confirmed", async () => {
    const p = await loopPlan(1);
    await runLockTimer(p.planId);
    const r = await expectLine(p.org, p.planId, bestFit);
    expect(r.lockReason).toBe("default_pick");
  });

  it("the only voter dropped out, locked by the timer: nobody confirmed", async () => {
    const p = await loopPlan(1);
    await vote(p.friends[0]!, p.planId, p.b);
    await p.friends[0]!.client.call("setMyState", { params: { planId: p.planId }, body: { state: "out" } });
    await runLockTimer(p.planId);
    const r = await expectLine(p.org, p.planId, bestFit);
    expect(r.lockReason).toBe("deadline");
  });

  // People voted, but the place they chose stopped fitting someone's limit before the lock.
  // It turns 18+, and people in the plan have said they are under 18.
  const rulingOut = async (pitchId: string) => {
    await env.admin.sql`update public.places set age_limit = 18 where id = (select place_id from public.pitches where id = ${pitchId})`;
    await env.admin.sql`update public.users set said_under_18 = true
      where id in (select m.user_id from public.plan_members m join public.pitches p on p.plan_id = m.plan_id where p.id = ${pitchId})`;
  };
  const noFitVotes = "No votes for a place still in the running, so this is Plansy's best fit for the group.";

  it("every vote was on a ruled-out place, locked by the organiser: it does not say nobody voted", async () => {
    const p = await loopPlan(1);
    for (const who of [p.org, p.friends[0]!]) await vote(who, p.planId, p.a);
    await rulingOut(p.a);
    await lock(p.org, p.planId);
    const r = await expectLine(p.org, p.planId, `${noFitVotes} Wanjiru confirmed it.`);
    expect(r.winningPitchId).toBe(p.b);
  });

  it("every vote was on a ruled-out place, locked by the timer", async () => {
    const p = await loopPlan(1);
    for (const who of [p.org, p.friends[0]!]) await vote(who, p.planId, p.a);
    await rulingOut(p.a);
    await runLockTimer(p.planId);
    const r = await expectLine(p.org, p.planId, noFitVotes);
    expect(r.winningPitchId).toBe(p.b);
  });

  it("every pick was on a ruled-out place, locked by the organiser: it does not say nobody picked", async () => {
    const p = await loopPlan(1, "simple");
    for (const who of [p.org, p.friends[0]!]) await vote(who, p.planId, p.a);
    await rulingOut(p.a);
    await lock(p.org, p.planId);
    await expectLine(p.org, p.planId, `No picks for a place still in the running, so ${p.nameB} stands. Wanjiru confirmed it.`);
  });

  it("every pick was on a ruled-out place, locked by the timer", async () => {
    const p = await loopPlan(1, "simple");
    await vote(p.friends[0]!, p.planId, p.a);
    await rulingOut(p.a);
    await runLockTimer(p.planId);
    await expectLine(p.org, p.planId, `No picks for a place still in the running, so ${p.nameB} stands.`);
  });

  // Three more ways a place people chose is out of the running at the lock.
  const turnDown = (who: Who, planId: string, pitchId: string) => who.client.call("rejectOption", { params: { planId, pitchId } });
  const winnerName = async (p: { org: Who; planId: string }) => {
    const { result } = await p.org.client.call("getResult", { params: { planId: p.planId } });
    const { pitches } = await p.org.client.call("listPitches", { params: { planId: p.planId } });
    return pitches.find((x) => x.id === result.winningPitchId)!.target!.name;
  };

  for (const how of ["organiser", "timer"] as const) {
    const close = async (p: { org: Who; planId: string }) => (how === "organiser" ? void (await lock(p.org, p.planId)) : runLockTimer(p.planId));
    const confirmed = how === "organiser" ? " Wanjiru confirmed it." : "";

    it(`the picked place was turned down, locked by the ${how}: it does not say nobody picked`, async () => {
      const p = await loopPlan(2, "simple");
      for (const who of p.friends) await vote(who, p.planId, p.a);
      await turnDown(p.org, p.planId, p.a);
      await close(p);
      await expectLine(
        p.org,
        p.planId,
        `${p.nameA} was turned down, so ${p.nameB}, the next best, comes up. No picks for a place still in the running, so ${p.nameB} stands.${confirmed}`,
      );
    });

    it(`one place turned down and the picked one ruled out, locked by the ${how}`, async () => {
      const p = await loopPlan(2, "simple", 3);
      for (const who of [p.org, ...p.friends]) await vote(who, p.planId, p.a);
      await turnDown(p.friends[0]!, p.planId, p.c);
      await rulingOut(p.a);
      await close(p);
      const r = await expectLine(p.org, p.planId, new RegExp(`No picks for a place still in the running, so .+ stands\\.${confirmed}$`));
      expect(r.winningPitchId).toBe(p.b);
      expect(r.why!.line).toContain(`so ${await winnerName(p)} stands.`);
      expect(r.why!.line).not.toContain("Nobody");
    });

    it(`the friend took back the place everyone voted for, locked by the ${how}: it does not say nobody voted`, async () => {
      const p = await loopPlan(2);
      const [extra] = await seedPlaces(env, 1, { priceMinor: 150000 });
      const { pitch } = await p.friends[0]!.client.call("createPitch", { params: { planId: p.planId }, body: { placeId: extra! } });
      for (const who of [p.org, ...p.friends]) await vote(who, p.planId, pitch.id);
      await p.friends[0]!.client.call("withdrawPitch", { params: { planId: p.planId, pitchId: pitch.id } });
      await close(p);
      await expectLine(p.org, p.planId, `${noFitVotes}${confirmed}`);
    });
  }

  it("a place turned down and nobody picked: it still says nobody picked", async () => {
    const p = await loopPlan(1, "simple");
    await turnDown(p.friends[0]!, p.planId, p.a);
    await lock(p.org, p.planId);
    // The "was turned down" part shows only when the place was first in the list, which is not fixed here.
    await expectLine(p.org, p.planId, new RegExp(`Nobody picked, so the first option, ${p.nameB}, stands\\. Wanjiru confirmed it\\.$`));
  });

  it("only the time was answered, locked by the timer: nobody confirmed the place", async () => {
    const places = await seedPlaces(env, 2, { priceMinor: 150000 });
    const org = await signIn(env);
    await org.client.call("updateMe", { body: { firstName: "Wanjiru" } });
    const t = tomorrowEvening();
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "dinner", ...t, mode: "open", shape: "pick_both", options: places, slots: [t.proposedWindow.start] },
    });
    const friend = await signIn(env);
    await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await friend.client.call("putAvailability", {
      params: { planId: plan.id },
      body: { answer: "works", slotIds: [plan.loop!.slots[0]!.id] },
    });
    await runLockTimer(plan.id);
    const { result } = await org.client.call("getResult", { params: { planId: plan.id } });
    expect(result.lockReason).toBe("deadline");
    expect(result.why!.line).toBe(bestFit);
  });
});
