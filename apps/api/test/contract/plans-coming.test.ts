/**
 * Contract tests: who is coming, the one count on the plan view (journey fault F3).
 * Every name here is made up. Needs the database: run `pnpm --filter api test:db` first.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

async function person(firstName: string): Promise<Who> {
  const who = await signIn(env);
  await env.admin.sql`update public.users set first_name = ${firstName} where id = ${who.userId}`;
  return who;
}

async function planWith(...friends: string[]) {
  const org = await person("Wanjiru");
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: await seedPlaces(env, 2) } });
  const joined: Who[] = [];
  for (const f of friends) {
    const who = await person(f);
    await who.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    joined.push(who);
  }
  return { org, friends: joined, planId: plan.id };
}

/** A guest who came by the link in a browser: a first name and a hashed token, no account. */
async function linkGuest(planId: string, firstName: string, over: { state?: string; approved?: boolean } = {}) {
  const hash = randomBytes(32).toString("hex");
  const [g] = await env.admin.sql<{ id: string }[]>`
    insert into public.plan_guests (plan_id, kind, first_name, token_hash, state, join_approved)
    values (${planId}, 'light', ${firstName}, ${hash}, ${over.state ?? "in"}, ${over.approved ?? true}) returning id`;
  return { id: g!.id, hash };
}

const read = async (who: Who, planId: string) => (await who.client.call("getPlan", { params: { planId } })).plan;
const comingFor = async (who: Who, planId: string) => (await read(who, planId)).coming!;
const setState = (planId: string, who: Who, state: string) => env.admin.sql`update public.plan_members set state = ${state} where plan_id = ${planId} and user_id = ${who.userId}`;

describe("who is coming", () => {
  it("1 account holder and 2 browser guests make 3, by first name, and the card line says the same", async () => {
    const { org, planId } = await planWith();
    await linkGuest(planId, "Akinyi");
    await linkGuest(planId, "Baraka");
    const plan = await read(org, planId);
    expect(plan.coming).toEqual({
      count: 3, maybe: 0, setByHand: false,
      names: [{ firstName: "Wanjiru", guest: false }, { firstName: "Akinyi", guest: true }, { firstName: "Baraka", guest: true }],
    });
    expect(plan.loop!.card!.headCount.total).toBe(3);
  });

  it("gives a maybe apart, never in the count or the names", async () => {
    const { org, friends, planId } = await planWith("Zuri");
    await friends[0]!.client.call("setMyState", { params: { planId }, body: { state: "maybe" } });
    expect(await comingFor(org, planId)).toEqual({ count: 1, maybe: 1, setByHand: false, names: [{ firstName: "Wanjiru", guest: false }] });
  });

  it("leaves out a guest who left, one still to answer, and a friend who can't make it", async () => {
    const { org, friends, planId } = await planWith("Zuri");
    await linkGuest(planId, "Akinyi");
    await linkGuest(planId, "Leftone", { state: "out" });
    await linkGuest(planId, "Waitone", { state: "invited" });
    await friends[0]!.client.call("setMyState", { params: { planId }, body: { state: "out" } });
    const c = await comingFor(org, planId);
    expect(c).toMatchObject({ count: 2, maybe: 0 });
    expect(c.names.map((n) => n.firstName)).toEqual(["Wanjiru", "Akinyi"]);
  });

  it("leaves out a guest and a friend the organiser has not approved", async () => {
    const { org, friends, planId } = await planWith("Zuri");
    await linkGuest(planId, "Akinyi", { approved: false });
    await env.admin.sql`update public.plan_members set join_approved = false where plan_id = ${planId} and user_id = ${friends[0]!.userId}`;
    expect(await comingFor(org, planId)).toEqual({ count: 1, maybe: 0, setByHand: false, names: [{ firstName: "Wanjiru", guest: false }] });
  });

  it("counts a named plus-one, and names them only once \"they know\"", async () => {
    const { org, planId } = await planWith();
    const { guests } = await org.client.call("addNamedGuest", { params: { planId }, body: { firstName: "Otieno" } });
    const hidden = await comingFor(org, planId);
    expect(hidden.count).toBe(2);
    expect(hidden.names.map((n) => n.firstName)).toEqual(["Wanjiru"]);
    await org.client.call("setGuestTheyKnow", { params: { planId, guestId: guests[0]!.guestId }, body: { theyKnow: true } });
    const known = await comingFor(org, planId);
    expect(known.count).toBe(2);
    expect(known.names).toContainEqual({ firstName: "Otieno", guest: true });
  });

  it("a head count set by hand wins, up or down", async () => {
    const { org, planId } = await planWith();
    await linkGuest(planId, "Akinyi");
    for (const headCount of [8, 1]) {
      await org.client.call("updatePlan", { params: { planId }, body: { headCount } });
      expect(await comingFor(org, planId)).toMatchObject({ count: headCount, setByHand: true });
    }
    await org.client.call("updatePlan", { params: { planId }, body: { headCount: null } });
    expect(await comingFor(org, planId)).toMatchObject({ count: 2, setByHand: false });
  });
});

describe("what a member may see", () => {
  it("gives the count and no name to someone who is not in; the organiser always sees names", async () => {
    const { org, friends, planId } = await planWith("Zuri");
    await linkGuest(planId, "Akinyi");
    for (const state of ["invited", "maybe", "out"]) {
      await setState(planId, friends[0]!, state);
      expect(await comingFor(friends[0]!, planId)).toMatchObject({ count: 2, names: [] });
    }
    await setState(planId, friends[0]!, "in");
    expect((await comingFor(friends[0]!, planId)).names.map((n) => n.firstName)).toContain("Akinyi");
    await setState(planId, org, "out");
    expect((await comingFor(org, planId)).names.map((n) => n.firstName)).toEqual(["Zuri", "Akinyi"]);
  });

  it("never holds a guest's id, token, phone or link, even when one was typed as a name", async () => {
    const { org, friends, planId } = await planWith("Zuri");
    const guest = await linkGuest(planId, "Akinyi");
    await linkGuest(planId, "0700 000 001");
    await linkGuest(planId, "https://example.test/me");
    for (const who of [org, friends[0]!]) {
      const c = await comingFor(who, planId);
      expect(c.count).toBe(5);
      expect(c.names.map((n) => n.firstName)).toEqual(["Wanjiru", "Zuri", "Akinyi"]);
      for (const n of c.names) expect(Object.keys(n).sort()).toEqual(["firstName", "guest"]);
      const all = JSON.stringify(await read(who, planId));
      for (const secret of [guest.id, guest.hash, "0700 000 001", "example.test"]) expect(all).not.toContain(secret);
    }
  });
});
