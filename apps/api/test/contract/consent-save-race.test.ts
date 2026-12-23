/**
 * A save that needs a consent, and the withdrawal of that consent, sent at the same moment, many
 * times, on a real PostgreSQL. Whoever wins, nothing is left once the withdrawal is in.
 * Everything here is made up: invented people, fake phones and test plans.
 */
import { randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signIn, testEnv, type Caller, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Person = Awaited<ReturnType<typeof signIn>>;
type Type = "location" | "sensitive_profile";

const PEOPLE = 6;
const ROUNDS = 20;

const answer = (p: Caller, type: Type, granted: boolean) =>
  p.client.call("recordConsent", { body: { type, granted, wordingVersion: "v1", surface: "test" } });

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A save may be refused for want of the consent, and for nothing else. */
async function saved(p: Promise<unknown>): Promise<boolean> {
  try {
    await p;
    return true;
  } catch (e) {
    const err = e as { status?: number; code?: string; message?: string };
    if (err.status === 403 && err.code === "consent_needed") return false;
    throw e;
  }
}

/**
 * Yes, then the saves and the withdrawal together. `left` counts what is still stored after both
 * have answered. Gives the number of rounds in which something was left.
 */
async function race(type: Type, setUp: (p: Person) => Promise<{ saves: () => Promise<unknown>[]; left: () => Promise<number>; before?: () => Promise<unknown> }>) {
  let kept = 0;
  await Promise.all(
    Array.from({ length: PEOPLE }, async () => {
      const p = await signIn(env);
      const { saves, left, before } = await setUp(p);
      for (let i = 0; i < ROUNDS; i++) {
        await answer(p, type, true);
        await before?.();
        await Promise.all([...saves().map(saved), pause(randomInt(0, 8)).then(() => answer(p, type, false))]);
        if ((await left()) > 0) kept++;
      }
    }),
  );
  return kept;
}

async function plan(p: Person): Promise<string> {
  const { plan } = await p.client.call("createPlan", {
    body: { occasion: "lunch", planDate: "2099-01-01", proposedWindow: { start: "2099-01-01T09:00:00Z", end: "2099-01-01T11:00:00Z" } },
  });
  return plan.id;
}

const count = async (rows: Promise<{ n: number }[]>) => (await rows)[0]!.n;

describe("allergies, diet and faith (sensitive_profile)", () => {
  it("the profile: nothing is left when the save and the withdrawal arrive together", async () => {
    const kept = await race("sensitive_profile", async (p) => ({
      saves: () => [p.client.call("putMySensitive", { body: { allergies: ["peanut"], diet: ["vegan"] } })],
      left: () => count(env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.user_sensitive where user_id = ${p.userId}`),
    }));
    expect(kept).toBe(0);
  });

  it("a Plan's own diet and allergies are cleared by a withdrawal; the other limits stay", async () => {
    const p = await signIn(env);
    const planId = await plan(p);
    await answer(p, "sensitive_profile", true);
    await p.client.call("putNeeds", { params: { planId }, body: { diet: ["vegan"], allergies: ["peanut"], notTonight: ["sushi"], budgetCapMinor: 200000, currency: "KES" } });
    await answer(p, "sensitive_profile", false);
    const rows = await env.admin.sql`select diet, allergies, not_tonight, budget_cap_minor from public.plan_private_needs where plan_id = ${planId}`;
    expect(rows.map((r) => ({ ...r }))).toEqual([{ diet: null, allergies: null, notTonight: ["sushi"], budgetCapMinor: 200000 }]);
  });

  const foodLeft = (planId: string) =>
    count(env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.plan_private_needs
       where plan_id = ${planId} and (cardinality(diet) > 0 or cardinality(allergies) > 0)`);

  it("a Plan's own diet and allergies: nothing is left when both arrive together", async () => {
    const kept = await race("sensitive_profile", async (p) => {
      const planId = await plan(p);
      return {
        // Each round starts with no saved limits, so the first save for a Plan is covered too.
        before: () => env.admin.sql`delete from public.plan_private_needs where plan_id = ${planId}`,
        saves: () => [p.client.call("putNeeds", { params: { planId }, body: { diet: ["vegan"], allergies: ["peanut"] } })],
        left: () => foodLeft(planId),
      };
    });
    expect(kept).toBe(0);
  });

  it("another limit saved at the same moment does not write the old diet back", async () => {
    const kept = await race("sensitive_profile", async (p) => {
      const planId = await plan(p);
      return {
        before: () => p.client.call("putNeeds", { params: { planId }, body: { diet: ["vegan"], allergies: ["peanut"] } }),
        saves: () => [p.client.call("putNeeds", { params: { planId }, body: { notTonight: ["sushi"] } })],
        left: () => foodLeft(planId),
      };
    });
    expect(kept).toBe(0);
  });
});

describe("the start point (location)", () => {
  const pointLeft = (planId: string) =>
    count(env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.plan_private_needs where plan_id = ${planId} and start_point is not null`);
  const startPoint = { lat: -1.28, lng: 36.81 };

  it("nothing is left when the save and the withdrawal arrive together", async () => {
    const kept = await race("location", async (p) => {
      const planId = await plan(p);
      return {
        before: () => env.admin.sql`delete from public.plan_private_needs where plan_id = ${planId}`,
        saves: () => [p.client.call("putNeeds", { params: { planId }, body: { startPoint } })],
        left: () => pointLeft(planId),
      };
    });
    expect(kept).toBe(0);
  });

  it("another limit saved at the same moment does not write the old point back", async () => {
    const kept = await race("location", async (p) => {
      const planId = await plan(p);
      return {
        before: () => p.client.call("putNeeds", { params: { planId }, body: { startPoint } }),
        saves: () => [p.client.call("putNeeds", { params: { planId }, body: { notTonight: ["sushi"] } })],
        left: () => pointLeft(planId),
      };
    });
    expect(kept).toBe(0);
  });

  it("a first save and a second one together with the withdrawal: nothing is left", async () => {
    const kept = await race("location", async (p) => {
      const planId = await plan(p);
      return {
        before: () => env.admin.sql`delete from public.plan_private_needs where plan_id = ${planId}`,
        saves: () => [
          p.client.call("putNeeds", { params: { planId }, body: { startPoint } }),
          pause(randomInt(0, 6)).then(() => p.client.call("putNeeds", { params: { planId }, body: { notTonight: ["sushi"] } })),
        ],
        left: () => pointLeft(planId),
      };
    });
    expect(kept).toBe(0);
  });
});
