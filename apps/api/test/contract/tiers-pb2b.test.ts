/**
 * pb2b free and paid limits: the Plansy plan page (`GET /me/plan`), "Tell me when it opens" (saves a
 * date, sends nothing), and the rule that no limit ever stops anyone joining or voting: the 16th,
 * 20th and 40th person in a free plan vote like everyone else, and voting never uses an ask.
 * Made-up people and places only, on the test database (server gate).
 */
import { TIERS } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

describe("GET /me/plan", () => {
  it("is Free, with the settings file's figures and the next Nairobi midnight", async () => {
    const me = await signIn(env);
    const p = await me.client.call("getMyPlan", {});
    expect(p.tier).toBe("free");
    expect(p.asksPerDay).toBe(TIERS.free.asksPerDay);
    expect(p.remindPerPlan).toBe(TIERS.free.remindPerPlan);
    expect(p.asksUsedToday).toBe(0);
    expect(p.notifyWhenOpenAt).toBeNull();
    // Nairobi midnight is 21:00 UTC.
    expect(new Date(p.resetsAt).getUTCHours()).toBe(21);
    expect(new Date(p.resetsAt).getTime()).toBeGreaterThan(Date.now());
  });

  it("is for members only", async () => {
    const res = await env.app.request("/me/plan");
    expect(res.status).toBe(401);
  });
});

describe("Tell me when it opens", () => {
  it("saves a date once and sends nothing", async () => {
    const me = await signIn(env);
    const first = await me.client.call("notifyWhenPlusOpens", {});
    expect(first.notifyWhenOpenAt).not.toBeNull();
    const again = await me.client.call("notifyWhenPlusOpens", {});
    expect(again.notifyWhenOpenAt).toBe(first.notifyWhenOpenAt);
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.notifications where user_id = ${me.userId}`;
    expect(n!.n).toBe(0);
  });
});

describe("no limit stops anyone joining or voting", () => {
  it("the 16th, 20th and 40th person in a free plan join and vote, and voting uses no ask", async () => {
    const places = await seedPlaces(env, 2);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: places },
    });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    const pitchId = pitches[0]!.id;
    const people = [];
    for (let i = 2; i <= 40; i++) {
      const p = await signIn(env);
      await p.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      people.push({ n: i, p });
    }
    for (const { n, p } of people.filter((x) => [16, 20, 40].includes(x.n))) {
      await p.client.call("castVote", { params: { planId: plan.id, pitchId }, body: { value: "in" } });
      const [v] = await env.admin.sql<{ n: number }[]>`
        select count(*)::int as n from public.votes where plan_id = ${plan.id} and user_id = ${p.userId}`;
      expect(v!.n, `person ${n}`).toBe(1);
      expect((await p.client.call("getMyPlan", {})).asksUsedToday, `person ${n}`).toBe(0);
    }
    expect((await org.client.call("getMyPlan", {})).asksUsedToday).toBe(0);
  });
});
