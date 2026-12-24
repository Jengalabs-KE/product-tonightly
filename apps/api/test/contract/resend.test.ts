/**
 * Contract tests: a send whose answer was lost, sent again (pwalk3 M1 and M2).
 * The sender gives each message and each new plan an id of its own; the second send is the first one.
 * Older clients send no id and keep working. Every name and place here is made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;
const newPlan = (who: Who, more: Record<string, unknown> = {}) =>
  who.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), mode: "simple", ...more } });
const plansOf = async (who: Who) =>
  (await env.admin.sql<{ id: string }[]>`select id from public.plans where organiser_id = ${who.userId}`).length;
const said = async (planId: string) =>
  (await env.admin.sql<{ body: string }[]>`
    select body from public.plan_messages where plan_id = ${planId} and author_kind = 'user' order by created_at`).map((r) => r.body);

describe("a chat message sent again", () => {
  async function chat() {
    const org = await signIn(env);
    const { plan } = await newPlan(org);
    const friend = await signIn(env);
    await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    return { org, friend, planId: plan.id };
  }
  const post = (who: Who, planId: string, body: string, clientId?: string) =>
    who.client.call("postMessage", { params: { planId }, body: { body, ...(clientId ? { clientId } : {}) } });

  it("is in the chat once, and the second answer is the first message", async () => {
    const { org, planId } = await chat();
    const clientId = randomUUID();
    const first = await post(org, planId, "See you at seven", clientId);
    const again = await post(org, planId, "See you at seven", clientId);
    expect(again.message.id).toBe(first.message.id);
    expect(await said(planId)).toEqual(["See you at seven"]);
  });

  it("is in the chat once when both sends arrive together", async () => {
    const { org, planId } = await chat();
    const clientId = randomUUID();
    const [a, b] = await Promise.all([post(org, planId, "Running late", clientId), post(org, planId, "Running late", clientId)]);
    expect(a.message.id).toBe(b.message.id);
    expect(await said(planId)).toEqual(["Running late"]);
  });

  it("is still answered after the plan is called off", async () => {
    const { org, planId } = await chat();
    const clientId = randomUUID();
    const first = await post(org, planId, "On my way", clientId);
    await env.admin.sql`update public.plans set status = 'cancelled' where id = ${planId}`;
    expect((await post(org, planId, "On my way", clientId)).message.id).toBe(first.message.id);
  });

  it("belongs to one person and one plan: the same id from someone else, or elsewhere, is a new message", async () => {
    const { org, friend, planId } = await chat();
    const other = await chat();
    const clientId = randomUUID();
    await post(org, planId, "Mine", clientId);
    await post(friend, planId, "Theirs", clientId);
    await post(other.org, other.planId, "Elsewhere", clientId);
    expect(await said(planId)).toEqual(["Mine", "Theirs"]);
    expect(await said(other.planId)).toEqual(["Elsewhere"]);
  });

  it("with no id, as older clients send it, every send is a message", async () => {
    const { org, planId } = await chat();
    await post(org, planId, "Yes");
    await post(org, planId, "Yes");
    expect(await said(planId)).toEqual(["Yes", "Yes"]);
  });
});

describe("a new plan sent again", () => {
  const bothFlows: Array<[string, Record<string, unknown>]> = [["the group loop", {}], ["the older flow", { mode: undefined }]];

  it.each(bothFlows)("is one plan, and the second answer is the first (%s)", async (_name, more) => {
    const org = await signIn(env);
    const clientId = randomUUID();
    const first = await newPlan(org, { ...more, clientId });
    const again = await newPlan(org, { ...more, clientId });
    expect(again.plan.id).toBe(first.plan.id);
    expect(again.plan.linkCode).toBe(first.plan.linkCode);
    expect(await plansOf(org)).toBe(1);
  });

  it("is one plan when made from an ask", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const org = await signIn(env);
    const clientId = randomUUID();
    const { planDate, proposedWindow } = tomorrowEvening();
    const body = { occasion: "dinner" as const, clientId, request: { planDate, window: proposedWindow, cards: [{ placeId: placeId! }] } };
    const first = await org.client.call("createPlan", { body });
    const again = await org.client.call("createPlan", { body });
    expect(again.plan.id).toBe(first.plan.id);
    expect(await plansOf(org)).toBe(1);
  });

  it("is one plan when both sends arrive together", async () => {
    const org = await signIn(env);
    const clientId = randomUUID();
    const [a, b] = await Promise.all([newPlan(org, { clientId }), newPlan(org, { clientId })]);
    expect(a.plan.id).toBe(b.plan.id);
    expect(await plansOf(org)).toBe(1);
  });

  it("belongs to one person: the same id from someone else is their own plan", async () => {
    const [one, two] = [await signIn(env), await signIn(env)];
    const clientId = randomUUID();
    const a = await newPlan(one, { clientId });
    const b = await newPlan(two, { clientId });
    expect(b.plan.id).not.toBe(a.plan.id);
  });

  it("with no id, as older clients send it, every send is a plan", async () => {
    const org = await signIn(env);
    await newPlan(org);
    await newPlan(org);
    expect(await plansOf(org)).toBe(2);
  });
});
