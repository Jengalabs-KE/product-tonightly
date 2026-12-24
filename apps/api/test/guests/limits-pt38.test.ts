/**
 * pt38: the three limits, saved by a guest and by a member. Needs the database: run with
 * `pnpm --filter api test:db` on the batched server gate, with SUPABASE_DB_CONTAINER set to your own stack.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { limitsOf } from "../../src/modules/ask/runtime";
import { loadProfiles } from "../../src/modules/plans/engine";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function plan() {
  const a = await signIn(env);
  const { plan: p } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple" } });
  for (const placeId of await seedPlaces(env, 2)) await a.client.call("createPitch", { params: { planId: p.id }, body: { placeId } });
  return { a, p, params: { linkCode: p.linkCode! } };
}

describe("a guest's limits", () => {
  it("are saved at join, changed and cleared, and are theirs alone", async () => {
    const { params, p } = await plan();
    const joined = await caller(env).client.call("joinGuestPlan", {
      params, body: { limits: { diet: ["vegetarian"], allergies: ["peanut"], maxSpendMinor: 150000, currency: "KES", consent: true } },
    });
    const me = caller(env, { headers: { "x-guest-token": joined.token } });
    expect((await me.client.call("getGuestLimits", { params })).limits).toMatchObject({ diet: ["vegetarian"], allergies: ["peanut"], maxSpendMinor: 150000 });
    expect((await me.client.call("putGuestLimits", { params, body: { allergies: [] } })).limits?.allergies).toEqual([]);
    expect((await me.client.call("deleteGuestLimits", { params })).limits).toBeNull();
    expect((await me.client.call("getGuestLimits", { params })).limits).toBeNull();

    // Another guest, and nobody with no token, cannot read or change them.
    const other = await caller(env).client.call("joinGuestPlan", { params, body: {} });
    const o = caller(env, { headers: { "x-guest-token": other.token } });
    await me.client.call("putGuestLimits", { params, body: { diet: ["halal"], consent: true } });
    expect((await o.client.call("getGuestLimits", { params })).limits).toBeNull();
    await expectApiError(caller(env).client.call("getGuestLimits", { params }), 401);
    const rows = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_guest_limits where plan_id = ${p.id}`;
    expect(rows[0]!.n).toBe(1);
  });

  it("need their yes to be kept", async () => {
    const { params } = await plan();
    const joined = await caller(env).client.call("joinGuestPlan", { params, body: {} });
    const me = caller(env, { headers: { "x-guest-token": joined.token } });
    await expectApiError(me.client.call("putGuestLimits", { params, body: { allergies: ["peanut"] } }), 403, "consent_needed");
  });
});

describe("a member's plan limits", () => {
  it("need the sensitive-profile consent for diet and allergies, pre-fill from the taste profile, and clear", async () => {
    const { a, p } = await plan();
    const params = { planId: p.id };
    await expectApiError(a.client.call("putNeeds", { params, body: { allergies: ["peanut"] } }), 403, "consent_needed");
    await a.client.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "v1", surface: "test" } });
    await a.client.call("putMySensitive", { body: { diet: ["vegetarian"], maxSpendMinor: 200000 } });
    const first = await a.client.call("getNeeds", { params });
    expect(first.prefill).toMatchObject({ diet: ["vegetarian"], maxSpendMinor: 200000 });
    const saved = await a.client.call("putNeeds", { params, body: { allergies: ["peanut"], budgetCapMinor: 100000, currency: "KES" } });
    expect(saved.needs).toMatchObject({ allergies: ["peanut"], budgetCapMinor: 100000 });
    await a.client.call("deleteNeeds", { params });
    expect((await a.client.call("getNeeds", { params })).needs).toBeNull();
    // Another person cannot read it.
    const b = await signIn(env);
    await expectApiError(b.client.call("getNeeds", { params }), 404);
  });
  it("keep the profile's allergies, diet and areas when only a budget cap is set", async () => {
    const { a, p } = await plan();
    const params = { planId: p.id };
    await a.client.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "v1", surface: "test" } });
    await a.client.call("putMySensitive", { body: { diet: ["vegetarian"], allergies: ["peanut"], maxSpendMinor: 200000 } });
    const capOnly = await a.client.call("putNeeds", { params, body: { budgetCapMinor: 100000, currency: "KES" } });
    expect(capOnly.needs).toMatchObject({ budgetCapMinor: 100000, allergies: ["peanut"], diet: ["vegetarian"] });
    // Only a field sent explicitly, even empty, overrides.
    const cleared = await a.client.call("putNeeds", { params, body: { diet: [] } });
    expect(cleared.needs).toMatchObject({ diet: [], allergies: ["peanut"], budgetCapMinor: 100000 });
  });
  it("follow a profile allergy added after a one-field edit, until the person says their own", async () => {
    const { a, p } = await plan();
    const params = { planId: p.id };
    const members = [{ userId: a.userId, joinedAt: new Date() }] as never;
    const check = () => env.deps.db.service(a.userId, (tx) => loadProfiles(tx, p.id, members)).then((r) => r.profiles[0]!);
    await a.client.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "v1", surface: "test" } });
    await a.client.call("putNeeds", { params, body: { budgetCapMinor: 100000, currency: "KES" } });
    expect((await check()).allergies).toEqual([]);
    // Added on Wednesday, after Monday's cap-only edit: Saturday's Plan sees it.
    await a.client.call("putMySensitive", { body: { allergies: ["peanut"], diet: ["vegetarian"], cantTravelAreaIds: [] } });
    const m = await check();
    expect(m.allergies).toEqual(["peanut"]);
    expect(m.diets).toContain("vegetarian");
    expect(m.budget?.cap).toBe(1000);
    // An empty list sent for this Plan is the person's own answer and stays.
    await a.client.call("putNeeds", { params, body: { allergies: [] } });
    await a.client.call("putMySensitive", { body: { allergies: ["peanut", "shellfish"], diet: ["vegetarian"] } });
    const own = await check();
    expect(own.allergies).toEqual([]);
    expect(own.diets).toContain("vegetarian");
  });
  it("send the profile's no-go areas to Tilly and Finder, and only with the consent", async () => {
    const a = await signIn(env);
    const [area] = await env.admin.sql<{ id: string }[]>`select id from public.areas limit 1`;
    await a.client.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "v1", surface: "test" } });
    await a.client.call("putMySensitive", { body: { cantTravelAreaIds: [area!.id] } });
    expect((await limitsOf(env.deps, a.userId)).limits.cantTravelAreaIds).toEqual([area!.id]);
    await a.client.call("recordConsent", { body: { type: "sensitive_profile", granted: false, wordingVersion: "v1", surface: "test" } });
    expect((await limitsOf(env.deps, a.userId)).limits.cantTravelAreaIds).toEqual([]);
  });
  it("tell the Ask an age only when the person said it: under 18, or a date of birth", async () => {
    const a = await signIn(env);
    const age = async () => (await limitsOf(env.deps, a.userId)).limits.ageYears;
    expect(await age()).toBeUndefined();
    await a.client.call("updateMe", { body: { saidUnder18: true } });
    expect(await age()).toBe(17);
    await a.client.call("updateMe", { body: { saidUnder18: false } });
    expect(await age()).toBeUndefined();
  });

  it("a spending limit and areas saved with no yes to food needs count in every plan; food needs still need it", async () => {
    const { a, p } = await plan();
    const [area] = await env.admin.sql<{ id: string }[]>`select id from public.areas where slug = 'karen'`;
    await a.client.call("recordConsent", { body: { type: "sensitive_profile", granted: false, wordingVersion: "v1", surface: "test" } });
    const s = await a.client.call("putMySensitive", { body: { maxSpendMinor: 100000, currency: "KES", cantTravelAreaIds: [area!.id] } });
    expect(s.sensitive).toMatchObject({ maxSpendMinor: 100000, cantTravelAreaIds: [area!.id], allergies: [], diet: [] });
    for (const body of [{ allergies: ["peanut"] }, { maxSpendMinor: 200000, faithRules: ["halal"] }, { usualSpendMinor: 5 }, { cantTravelAreaIds: [], dateOfBirth: "1990-02-03" }])
      await expectApiError(a.client.call("putMySensitive", { body }), 403, "consent_needed");

    // Food written straight to the table is still not read without the yes; the two limits are.
    await env.deps.db.asUser(a.userId, (tx) => tx`update public.user_sensitive set diet = '{vegan}', allergies = '{peanut}', faith_rules = '{halal}', intolerances = '{dairy}', usual_spend_minor = 9 where user_id = ${a.userId}`);
    const members = [{ userId: a.userId, joinedAt: new Date() }] as never;
    const [m] = (await env.deps.db.service(a.userId, (tx) => loadProfiles(tx, p.id, members))).profiles;
    expect(m).toMatchObject({ diets: [], allergies: [], cantTravelTo: [area!.id], budget: { cap: 1000 } });
    expect(m!.budget).not.toHaveProperty("usual");
    expect((await limitsOf(env.deps, a.userId)).limits).toMatchObject({ diet: [], allergies: [], cantTravelAreaIds: [area!.id], budgetMaxKes: 1000 });

    // The person's own view of the plan shows the same areas.
    const params = { planId: p.id };
    const own = await a.client.call("putNeeds", { params, body: { notTonight: ["sushi"] } });
    expect(own.needs).toMatchObject({ cantTravelAreaIds: [area!.id], diet: [], allergies: [] });

    // Taken back.
    await a.client.call("putMySensitive", { body: { maxSpendMinor: null, cantTravelAreaIds: [] } });
    expect((await limitsOf(env.deps, a.userId)).limits).toMatchObject({ cantTravelAreaIds: [], budgetMaxKes: undefined });
  });
});
