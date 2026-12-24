/**
 * GD-10, DECISIONS #38: while a plan is open, a member who has not voted gets no counts, from the
 * API, the data API view or the live broadcast. Needs the database: `pnpm --filter api test:db`.
 * Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function planWithOneVote() {
  const options = await seedPlaces(env, 3);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options, mode: "open" as const },
  });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const join = async (name: string) => {
    const u = await signIn(env, { guest: name });
    await u.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    return u;
  };
  const voter = await join("Amani");
  const waiting = await join("Baraka");
  await voter.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[0]!.id }, body: { value: "in", via: "list" } });
  return { org, voter, waiting, plan, pitchId: pitches[0]!.id };
}

const viewRows = (userId: string, planId: string) =>
  env.deps.db.asUser(userId, (tx) => tx<{ n: number }[]>`
    select count(*)::int as n from public.plan_vote_totals where plan_id = ${planId}`).then((r) => r[0]!.n);

const broadcasts = (planId: string) => env.admin.sql<{ payload: Record<string, unknown> }[]>`
  select payload from realtime.messages where topic = ${"plan:" + planId} and event = 'totals'`;

describe("totals only after your own vote, while the plan is open", () => {
  it("the API and the view give a member who has not voted no counts, the organiser too", async () => {
    const { org, voter, waiting, plan, pitchId } = await planWithOneVote();
    for (const who of [waiting, org]) {
      const t = await who.client.call("planTotals", { params: { planId: plan.id } });
      expect(t.totals).toEqual({ planId: plan.id, pitches: [], voters: 0 });
      expect(await viewRows(who.userId, plan.id)).toBe(0);
    }
    const mine = await voter.client.call("planTotals", { params: { planId: plan.id } });
    expect(mine.totals.voters).toBe(1);
    expect(mine.totals.pitches.find((p) => p.pitchId === pitchId)).toMatchObject({ in: 1 });
    expect(await viewRows(voter.userId, plan.id)).toBeGreaterThan(0);
  });

  it("the live broadcast carries no counts while the plan is open", async () => {
    const { plan } = await planWithOneVote();
    const sent = await broadcasts(plan.id);
    expect(sent.length).toBeGreaterThan(0);
    for (const m of sent) {
      expect(m.payload.planId).toBe(plan.id);
      expect(m.payload).not.toHaveProperty("pitches");
      expect(m.payload).not.toHaveProperty("voters");
    }
  });

  it("once decided, a member who never voted gets the counts", async () => {
    const { org, waiting, plan, pitchId } = await planWithOneVote();
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId, how: "pick" } } });
    const t = await waiting.client.call("planTotals", { params: { planId: plan.id } });
    expect(t.totals.voters).toBe(1);
    expect(await viewRows(waiting.userId, plan.id)).toBeGreaterThan(0);
  });

  it.each(["cancelled", "expired"])("a %s plan with no decision gives no counts to a member who never voted", async (status) => {
    const { org, voter, waiting, plan } = await planWithOneVote();
    await env.admin.sql`update public.plans set status = ${status} where id = ${plan.id}`;
    for (const who of [waiting, org]) {
      const t = await who.client.call("planTotals", { params: { planId: plan.id } });
      expect(t.totals).toEqual({ planId: plan.id, pitches: [], voters: 0 });
      expect(await viewRows(who.userId, plan.id)).toBe(0);
    }
    const mine = await voter.client.call("planTotals", { params: { planId: plan.id } });
    expect(mine.totals.voters).toBe(1);
    expect(await viewRows(voter.userId, plan.id)).toBeGreaterThan(0);

    // The broadcast reaches everyone, so on an ended plan it carries no counts either.
    await env.admin.sql`select private.broadcast_plan(${plan.id}, 'totals')`;
    for (const m of await broadcasts(plan.id)) expect(m.payload).not.toHaveProperty("pitches");
  });
});
