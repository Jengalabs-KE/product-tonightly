/**
 * "I'm home safe" tells the crew (plnight review 1): the first tap puts one system line in the Plan
 * chat and queues one notification for each other member who is still in; the sender gets none; a
 * second tap, or two at once, adds nothing. Made-up people only, on the test database.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
type Signed = Awaited<ReturnType<typeof signIn>>;

beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

/** A decided (booked) Plan by `owner` that `others` joined by its link. */
async function bookedPlan(owner: Signed, others: Signed[]): Promise<string> {
  const { plan } = await owner.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  for (const o of others) await o.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  await env.admin.sql`update public.plans set status = 'booked' where id = ${plan.id}`;
  return plan.id;
}

async function named(first: string): Promise<Signed> {
  const p = await signIn(env);
  await env.admin.sql`update public.users set first_name = ${first} where id = ${p.userId}`;
  return p;
}

const lines = (planId: string) => env.admin.sql<{ authorId: string | null; authorKind: string; kind: string; body: string }[]>`
  select author_id, author_kind, kind, body from public.plan_messages where plan_id = ${planId} and kind = 'home_safe' order by created_at`;
const notes = (planId: string) => env.admin.sql<{ userId: string; type: string; payload: Record<string, unknown> }[]>`
  select user_id, type, payload from public.notifications where type = 'night_home_safe' and payload->>'planId' = ${planId} order by user_id`;

describe("I'm home safe tells the crew", () => {
  it("writes one system line in the plan chat that every member can read", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const planId = await bookedPlan(amina, [baraka]);
    await baraka.client.call("nightHomeSafe", { params: { planId } });

    expect(await lines(planId)).toEqual([{ authorId: baraka.userId, authorKind: "system", kind: "home_safe", body: "Baraka is home safe." }]);
    for (const reader of [amina, baraka]) {
      const { messages } = await reader.client.call("listMessages", { params: { planId }, query: { limit: 50 } });
      const mine = messages.filter((m) => m.kind === "home_safe");
      expect(mine).toHaveLength(1);
      expect(mine[0]!.authorKind).toBe("system");
      expect(mine[0]!.body).toBe("Baraka is home safe.");
    }
  });

  it("queues one notification for each other member who is still in, and none for the sender", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const chebet = await named("Chebet");
    const dedan = await named("Dedan");
    const planId = await bookedPlan(amina, [baraka, chebet, dedan]);
    await dedan.client.call("setMyState", { params: { planId }, body: { state: "out" } }); // said they can't come
    await chebet.client.call("nightHomeSafe", { params: { planId } });

    const got = await notes(planId);
    expect(got.map((n) => n.userId).sort()).toEqual([amina.userId, baraka.userId].sort());
    expect(got.some((n) => n.userId === chebet.userId)).toBe(false); // the sender
    expect(got.some((n) => n.userId === dedan.userId)).toBe(false); // out of the Plan
    // The first name rides in the payload, so the notify service needs no extra look-up for its words.
    for (const n of got) expect(n.payload).toEqual({ planId, memberId: chebet.userId, firstName: "Chebet" });
    // The state of the night is unchanged: the tap still counts for the sender.
    expect((await chebet.client.call("getNight", { params: { planId } })).me.homeSafeAt).not.toBeNull();
  });

  it("a second tap adds no second line and no second notification, and keeps the first time", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const planId = await bookedPlan(amina, [baraka]);
    const first = await baraka.client.call("nightHomeSafe", { params: { planId } });
    const again = await baraka.client.call("nightHomeSafe", { params: { planId } });
    expect(again.me.homeSafeAt).toBe(first.me.homeSafeAt);
    expect(await lines(planId)).toHaveLength(1);
    expect(await notes(planId)).toHaveLength(1);
  });

  it("two taps at the same moment still add one line and one notification", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const planId = await bookedPlan(amina, [baraka]);
    await Promise.all([1, 2, 3].map(() => baraka.client.call("nightHomeSafe", { params: { planId } })));
    expect(await lines(planId)).toHaveLength(1);
    expect(await notes(planId)).toHaveLength(1);
  });

  it("is one line per person: a different member's tap adds their own, and 'We're here' adds none", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const planId = await bookedPlan(amina, [baraka]);
    await baraka.client.call("nightHere", { params: { planId } });
    expect(await lines(planId)).toHaveLength(0);
    expect(await notes(planId)).toHaveLength(0);
    await baraka.client.call("nightHomeSafe", { params: { planId } });
    await amina.client.call("nightHomeSafe", { params: { planId } });
    expect((await lines(planId)).map((l) => l.body)).toEqual(["Baraka is home safe.", "Amina is home safe."]);
    expect((await notes(planId)).map((n) => n.userId).sort()).toEqual([amina.userId, baraka.userId].sort());
  });

  it("a member who tapped 'We're here' first still tells the crew on the first home-safe tap", async () => {
    const amina = await named("Amina");
    const baraka = await named("Baraka");
    const planId = await bookedPlan(amina, [baraka]);
    await baraka.client.call("nightHere", { params: { planId } });
    await baraka.client.call("nightHomeSafe", { params: { planId } });
    expect(await lines(planId)).toHaveLength(1);
    expect(await notes(planId)).toHaveLength(1);
  });

  it("says nothing when the tap is refused (Plan not decided, or not a member)", async () => {
    const amina = await named("Amina");
    const stranger = await named("Stranger");
    const { plan } = await amina.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await expectApiError(amina.client.call("nightHomeSafe", { params: { planId: plan.id } }), 409);
    await env.admin.sql`update public.plans set status = 'booked' where id = ${plan.id}`;
    await expectApiError(stranger.client.call("nightHomeSafe", { params: { planId: plan.id } }), 404);
    expect(await lines(plan.id)).toHaveLength(0);
    expect(await notes(plan.id)).toHaveLength(0);
  });
});
