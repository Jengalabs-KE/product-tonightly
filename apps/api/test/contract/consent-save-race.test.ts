/**
 * A save that needs a consent, and the withdrawal of that consent, sent at the same moment, many
 * times, on a real PostgreSQL. Whoever wins, nothing is left once the withdrawal is in.
 * Everything here is made up: invented people, fake phones and test plans.
 */
import { randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nairobi, signIn, testEnv, type Caller, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Person = Awaited<ReturnType<typeof signIn>>;
type Type = "location" | "sensitive_profile" | "notifications" | "personalisation";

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

  it("a spending limit saved as the withdrawal arrives never brings the food needs back", async () => {
    const kept = await race("sensitive_profile", async (p) => ({
      before: () => p.client.call("putMySensitive", { body: { allergies: ["peanut"], diet: ["vegan"] } }),
      saves: () => [p.client.call("putMySensitive", { body: { maxSpendMinor: 100000, currency: "KES" } })],
      left: () => count(env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.user_sensitive where user_id = ${p.userId} and (cardinality(allergies) > 0 or cardinality(diet) > 0)`),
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

describe("push tokens (notifications)", () => {
  const tokens = (userId: string) => count(env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.devices where user_id = ${userId}`);
  const register = (p: Person, n = 0) => p.client.call("registerDevice", { body: { pushToken: `ExponentPushToken[${p.userId}-${n}]`, platform: "ios" } });

  it("no token is left when the save and the withdrawal arrive together", async () => {
    const kept = await race("notifications", async (p) => ({
      before: () => register(p, 1),
      saves: () => [register(p, 2)],
      left: () => tokens(p.userId),
    }));
    expect(kept).toBe(0);
  });

  it("not answered yet still saves; after a no nothing is saved; after a new yes it is", async () => {
    const p = await signIn(env);
    await register(p);
    expect(await tokens(p.userId)).toBe(1);
    await answer(p, "notifications", false);
    expect(await tokens(p.userId)).toBe(0);
    expect(await saved(register(p))).toBe(false);
    expect(await tokens(p.userId)).toBe(0);
    await answer(p, "notifications", true);
    await register(p);
    expect(await tokens(p.userId)).toBe(1);
  });
});

describe("the taste pick (personalisation)", () => {
  const profiles = (userId: string) => count(env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.taste_profiles where user_id = ${userId}`);
  const pick = (p: Person) => p.client.call("putMyTaste", { body: { tiles: ["rooftops"] } });

  it("no profile is left when the save and the withdrawal arrive together", async () => {
    const kept = await race("personalisation", async (p) => ({ saves: () => [pick(p)], left: () => profiles(p.userId) }));
    expect(kept).toBe(0);
  });

  it("not answered yet still saves; a no deletes it, and sign-up still gets a 200 but nothing is stored", async () => {
    const p = await signIn(env);
    expect(await pick(p)).toMatchObject({ saved: true, personalised: false });
    await answer(p, "personalisation", false);
    expect(await profiles(p.userId)).toBe(0);
    expect(await pick(p)).toMatchObject({ saved: false, personalised: false });
    expect(await profiles(p.userId)).toBe(0);
    await answer(p, "personalisation", true);
    expect(await pick(p)).toMatchObject({ saved: true, personalised: true });
    expect(await profiles(p.userId)).toBe(1);
  });

  it("off and on again: Today is personal again before a new pick is saved", async () => {
    const p = await signIn(env);
    const personal = async () => (await p.client.call("getToday", { query: {} })).personal;
    expect(await personal()).toBe(false);
    await answer(p, "personalisation", true);
    await pick(p);
    await answer(p, "personalisation", false);
    expect(await personal()).toBe(false);
    await answer(p, "personalisation", true);
    expect(await profiles(p.userId)).toBe(0);
    expect(await personal()).toBe(true);
  });

  it("a no also clears the list of places closest to their taste; nobody else's", async () => {
    const [p, other] = [await signIn(env), await signIn(env)];
    const city = await nairobi(env);
    const list = (userId: string) => count(env.admin.sql<{ n: number }[]>`select count(*)::int as n from ranking.taste_neighbours where user_id = ${userId}`);
    for (let i = 0; i < 3; i++) {
      await env.admin.sql`
        with pl as (insert into public.places (name, category, location, city_id, listing_status)
                    values (${`Made-up taste place ${i}`}, 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.8, -1.27), 4326)::extensions.geography, ${city}, 'live') returning id)
        insert into ranking.taste_neighbours (user_id, place_id, sim) select u, pl.id, 0.5 from pl, unnest(${[p.userId, other.userId]}::uuid[]) u`;
    }
    for (const x of [p, other]) {
      await answer(x, "personalisation", true);
      await pick(x);
      expect(await list(x.userId)).toBe(3);
    }
    await answer(p, "personalisation", false);
    expect(await list(p.userId)).toBe(0);
    expect(await profiles(p.userId)).toBe(0);
    expect(await list(other.userId)).toBe(3);
  });
});

describe("a withdrawal and someone else's account deletion", () => {
  const startPoint = { lat: -1.28, lng: 36.81 };

  /** An organiser and a friend with a start point and food needs in each of their shared Plans. */
  async function sharedPlans(n: number) {
    const [organiser, friend] = [await signIn(env), await signIn(env)];
    await answer(friend, "location", true);
    await answer(friend, "sensitive_profile", true);
    for (let i = 0; i < n; i++) {
      const planId = await plan(organiser);
      await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state, join_approved) values (${planId}, ${friend.userId}, 'member', 'in', true)`;
      await friend.client.call("putNeeds", { params: { planId }, body: { startPoint, diet: ["vegan"] } });
    }
    return { organiser, friend };
  }
  const left = (userId: string) =>
    count(env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.plan_private_needs where user_id = ${userId} and (start_point is not null or cardinality(diet) > 0)`);

  it("the withdrawal does not wait for a deletion that is still running", async () => {
    const { organiser, friend } = await sharedPlans(3);
    let release!: () => void;
    let ready!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const started = new Promise<void>((r) => (ready = r));
    const deletion = env.admin.sql.begin(async (tx) => {
      await tx`select private.delete_account(${organiser.userId}, false)`;
      ready();
      await gate;
    });
    await Promise.race([started, deletion]);
    const answers = Promise.all([answer(friend, "location", false), answer(friend, "sensitive_profile", false)]).then(() => "answered");
    const first = await Promise.race([answers, pause(2000).then(() => "waited")]);
    release();
    await Promise.all([deletion, answers]);
    expect(first).toBe("answered");
    expect(await left(friend.userId)).toBe(0);
  });

  it("both at the same moment: both succeed and nothing is left", async () => {
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let i = 0; i < 4; i++) {
          const { organiser, friend } = await sharedPlans(3);
          await Promise.all([
            env.deps.db.service(null, (tx) => tx`select private.delete_account(${organiser.userId}, false)`),
            pause(randomInt(0, 15)).then(() => answer(friend, "location", false)),
            pause(randomInt(0, 15)).then(() => answer(friend, "sensitive_profile", false)),
          ]);
          expect(await left(friend.userId)).toBe(0);
        }
      }),
    );
  });
});

describe("limits for a Plan are saved field by field", () => {
  it("a field that was not sent stays; a field sent empty is cleared", async () => {
    const p = await signIn(env);
    const planId = await plan(p);
    await answer(p, "location", true);
    await answer(p, "sensitive_profile", true);
    const put = (body: object) => p.client.call("putNeeds", { params: { planId }, body: body as never });
    await put({ budgetCapMinor: 200000, currency: "KES", diet: ["vegan"], allergies: ["peanut"], notTonight: ["sushi"], startPoint: { lat: -1.28, lng: 36.81 } });
    const row = async () => ({ ...(await env.admin.sql`
      select budget_cap_minor, budget_cap_set, currency, diet, allergies, not_tonight, start_point is not null as point from public.plan_private_needs where plan_id = ${planId}`)[0] });
    const all = { budgetCapMinor: 200000, budgetCapSet: true, currency: "KES", diet: ["vegan"], allergies: ["peanut"], notTonight: ["sushi"], point: true };
    expect(await row()).toEqual(all);
    await put({ notTonight: ["club"] });
    expect(await row()).toEqual({ ...all, notTonight: ["club"] });
    await put({ budgetCapMinor: null, diet: [], startPoint: null });
    expect(await row()).toEqual({ ...all, notTonight: ["club"], budgetCapMinor: null, diet: [], point: false });
  });
});
