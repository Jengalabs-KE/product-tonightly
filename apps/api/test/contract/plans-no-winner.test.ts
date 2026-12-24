/**
 * The lock time has passed and no place can win: the plan view says why and what to do, to each person,
 * so no page goes on promising a lock. Needs the test database. Every name and place is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function everyonePassed() {
  const options = await seedPlaces(env, 2);
  await env.admin.sql`update public.places set hours = null where id = any(${options}::uuid[])`;
  const org = await signIn(env);
  const start = Date.now() + 26 * 3_600_000;
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", planDate: new Date(start).toISOString().slice(0, 10), proposedWindow: { start: new Date(start).toISOString(), end: new Date(start + 3 * 3_600_000).toISOString() }, preset: "simple", options },
  });
  const params = { planId: plan.id };
  const friend = await signIn(env);
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  await org.client.call("updatePlan", { params, body: { mode: "open" } });
  const { pitches } = await org.client.call("listPitches", { params });
  for (const who of [org, friend])
    for (const { id } of pitches) await who.client.call("castVote", { params: { ...params, pitchId: id }, body: { value: "pass" } });
  const said = async (who: typeof org) => (await who.client.call("getPlan", { params })).plan.loop!.noWinner;
  /** The voting time ended this many minutes ago. */
  const closed = async (minutes: number) => {
    await env.admin.sql`update public.plans set created_at = now() - interval '2 hours', deadline = now() - make_interval(mins => ${minutes}),
                          settings = settings || '{"custom_deadline": true}'::jsonb where id = ${plan.id}`;
  };
  return { org, friend, params, pitch: pitches[0]!.id, said, closed };
}

describe("no place can win once the lock time has passed", () => {
  it("says nothing while the voting time or the 15 minutes after it run", async () => {
    const s = await everyonePassed();
    expect(await s.said(s.org)).toBeNull();
    await s.closed(5);
    expect(await s.said(s.org)).toBeNull();
    expect(await s.said(s.friend)).toBeNull();
  });

  it("then tells the organiser and a friend why, and what to do", async () => {
    const s = await everyonePassed();
    await s.closed(20);
    for (const who of [s.org, s.friend]) expect(await s.said(who)).toMatch(/^.*got Passes and nobody in\..*"Pitch a spot"\.$/);
  });

  it("stops saying it when a vote lets a place win", async () => {
    const s = await everyonePassed();
    await s.closed(20);
    await s.friend.client.call("castVote", { params: { ...s.params, pitchId: s.pitch }, body: { value: "in" } });
    expect(await s.said(s.friend)).toBeNull();
  });
});
