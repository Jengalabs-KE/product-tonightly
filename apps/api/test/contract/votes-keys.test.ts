/**
 * Vote keys (G2 keys): the castVote upsert infers the (pitch, person) key among picks and open
 * votes; a re-pick row beside it never collides; the older (non-loop) route still works.
 * Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function loopPlan(mode?: "open") {
  const places = await seedPlaces(env, 2);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", ...(mode ? { mode } : {}), options: places },
  });
  const friend = await signIn(env);
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  return { org, friend, plan, pitch: pitches[0]!.id, other: pitches[1]!.id };
}

const rowsOf = (planId: string, userId: string, pitchId: string) =>
  env.admin.sql<{ kind: string; value: string }[]>`
    select kind, value from public.votes where plan_id = ${planId} and user_id = ${userId} and pitch_id = ${pitchId} order by kind`;

describe("castVote with the (pitch, person, kind) keys", () => {
  it("Simple mode: a second pick on the same place keeps one row", async () => {
    const { friend, plan, pitch } = await loopPlan();
    const call = () => friend.client.call("castVote", { params: { planId: plan.id, pitchId: pitch }, body: { value: "in" } });
    await call();
    await call();
    expect(await rowsOf(plan.id, friend.userId, pitch)).toEqual([{ kind: "pick", value: "in" }]);
  });

  it("an open vote on a picked place replaces the pick: one row, never both", async () => {
    const { org, friend, plan, pitch } = await loopPlan();
    await friend.client.call("castVote", { params: { planId: plan.id, pitchId: pitch }, body: { value: "in" } });
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { mode: "open" } });
    await friend.client.call("castVote", { params: { planId: plan.id, pitchId: pitch }, body: { value: "maybe" } });
    expect(await rowsOf(plan.id, friend.userId, pitch)).toEqual([{ kind: "vote", value: "maybe" }]);
  });

  it("a re-pick vote beside a pick or an open vote does not collide with the upsert", async () => {
    const { org, friend, plan, pitch } = await loopPlan();
    await friend.client.call("castVote", { params: { planId: plan.id, pitchId: pitch }, body: { value: "in" } });
    await env.admin.sql`insert into public.votes (pitch_id, user_id, plan_id, value, kind)
                        values (${pitch}, ${friend.userId}, ${plan.id}, 'maybe', 'repick')`;
    // Pick again, then open the vote and vote: each upsert touches the pick/vote row only.
    await friend.client.call("castVote", { params: { planId: plan.id, pitchId: pitch }, body: { value: "in" } });
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { mode: "open" } });
    await friend.client.call("castVote", { params: { planId: plan.id, pitchId: pitch }, body: { value: "pass" } });
    expect(await rowsOf(plan.id, friend.userId, pitch)).toEqual([
      { kind: "repick", value: "maybe" },
      { kind: "vote", value: "pass" },
    ]);
  });
});

describe("the older (non-loop) vote route", () => {
  it("votes, changes the vote and keeps one row per place", async () => {
    const [p1] = await seedPlaces(env, 1);
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    await a.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "in" } });
    await a.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "love" } });
    expect(await rowsOf(plan.id, a.userId, x.pitch.id)).toEqual([{ kind: "vote", value: "love" }]);
  });
});
