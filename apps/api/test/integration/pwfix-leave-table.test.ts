/**
 * pwfix-cantcome: someone who leaves a decided Plan, or is taken off it, counts like a "Can't make it":
 * the head count drops and the organiser is offered the smaller table. Needs the database. Made-up only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TestEnv } from "../helpers";
import { ApiWalk, crew, scenarioEnv, type Crew } from "../scenarios/driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

const offers = (planId: string) => env.admin.sql<{ userId: string; to: number }[]>`
  select user_id, (payload ->> 'to')::int as to from public.notifications
   where type = 'plan_resize_offer' and payload ->> 'planId' = ${planId} order by created_at`;

/** Five going, the Plan decided and the table confirmed. */
async function booked(): Promise<Crew> {
  const c = await crew(env);
  const [A] = c.places;
  for (const who of c.all) await c.say(who, A!);
  const w = await ApiWalk.share(env, c);
  await c.org.client.call("lockPlan", { params: { planId: c.planId } });
  w.cancel("K1", "K2");
  await w.step("T3");
  await w.book();
  await w.saidYes();
  return c;
}

const drop = (by: Crew["org"], planId: string, userId: string) => by.client.call("removeMember", { params: { planId, userId } });

describe("leaving a booked Plan", () => {
  it("offers the organiser the smaller table when a friend leaves", async () => {
    const c = await booked();
    await drop(c.brian, c.planId, c.brian.userId);
    await drop(c.sam, c.planId, c.sam.userId);
    expect((await offers(c.planId)).at(-1)).toEqual({ userId: c.org.userId, to: 3 });
  });

  it("offers it to the new organiser when the organiser leaves", async () => {
    const c = await booked();
    await drop(c.brian, c.planId, c.brian.userId);
    await drop(c.org, c.planId, c.org.userId);
    const [p] = await env.admin.sql<{ organiserId: string }[]>`select organiser_id from public.plans where id = ${c.planId}`;
    expect((await offers(c.planId)).at(-1)).toEqual({ userId: p!.organiserId, to: 3 });
  });

  it("the organiser can still call a booked Plan off, and gets the words for the venue", async () => {
    const c = await booked();
    const r = await c.org.client.call("cancelPlan", { params: { planId: c.planId } });
    expect(r.plan.status).toBe("cancelled");
    expect(r.toSend?.length).toBe(1);
  });
});
