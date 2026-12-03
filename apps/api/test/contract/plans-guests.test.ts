/**
 * The organiser's guest routes. Needs the database: run with `pnpm --filter api test:db`.
 * Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function newPlan() {
  const options = await seedPlaces(env, 2);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options } });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  return { org, plan, code: plan.linkCode!, pitchIds: pitches.map((p) => p.id) };
}

async function join(code: string, firstName: string) {
  const res = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: { firstName } });
  return { ...res, who: caller(env, { headers: { "x-guest-token": res.token } }) };
}
const card = (who: ReturnType<typeof caller>, linkCode: string) => who.client.call("getGuestPlan", { params: { linkCode } });

describe("named guests", () => {
  it("count for the head count, show as +1 guest until 'they know', then by first name", async () => {
    const { org, plan, code } = await newPlan();
    const me = await join(code, "Amani");
    const before = (await card(me.who, code)).inCount;
    const { guests } = await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: "Baraka" } });
    const named = guests.find((g) => g.kind === "named")!;
    expect(named).toMatchObject({ firstName: "Baraka", state: "in", theyKnow: false, claimed: false });
    let c = await card(me.who, code);
    expect(c.inCount).toBe(before + 1);
    expect(c.plusGuests).toBe(1);
    expect(c.names).not.toContain("Baraka");
    await org.client.call("setGuestTheyKnow", { params: { planId: plan.id, guestId: named.guestId }, body: { theyKnow: true } });
    c = await card(me.who, code);
    expect(c.plusGuests).toBe(0);
    expect(c.names).toContain("Baraka");
    expect((await org.client.call("listPlanGuests", { params: { planId: plan.id } })).guests).toHaveLength(2);
  });
});

describe("only the organiser", () => {
  it("a member, the co-organiser and an outsider are refused on every route", async () => {
    const { org, plan, code } = await newPlan();
    const { guests } = await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: "Baraka" } });
    const guestId = guests[0]!.guestId;
    const member = await signIn(env);
    const co = await signIn(env);
    const outsider = await signIn(env);
    for (const u of [member, co]) await u.client.call("joinPlan", { body: { linkCode: code } });
    await env.admin.sql`update public.plans set co_organiser_id = ${co.userId} where id = ${plan.id}`;
    const base = `/plans/${plan.id}`;
    const calls: [string, string, object?][] = [
      ["GET", `${base}/guests`],
      ["POST", `${base}/guests`, { firstName: "Chui" }],
      ["PUT", `${base}/guests/${guestId}/they-know`, { theyKnow: true }],
      ["DELETE", `${base}/guests/${guestId}/claim`],
      ["POST", `${base}/guests/${guestId}/approve`],
      ["DELETE", `${base}/guests/${guestId}`],
      ["POST", `${base}/link/reset`],
    ];
    for (const [method, path, body] of calls) {
      for (const u of [member, co]) expect((await u.raw(method, path, body)).status, `${method} ${path}`).toBe(403);
      expect((await outsider.raw(method, path, body)).status, `${method} ${path}`).toBe(404);
    }
    expect((await org.client.call("listPlanGuests", { params: { planId: plan.id } })).guests).toEqual(guests);
  });
});

describe("remove, reset and approve", () => {
  it("removing a guest removes their votes and the counts drop", async () => {
    const { org, plan, code, pitchIds } = await newPlan();
    const a = await join(code, "Amani");
    await a.who.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitchIds[0]!, value: "in" } });
    const before = (await card(caller(env), code)).inCount;
    const { guests } = await org.client.call("listPlanGuests", { params: { planId: plan.id } });
    await org.client.call("removeGuest", { params: { planId: plan.id, guestId: guests[0]!.guestId } });
    expect((await card(caller(env), code)).inCount).toBe(before - 1);
    const [v] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where plan_id = ${plan.id} and guest_id is not null`;
    expect(v!.n).toBe(0);
    await expectApiError(org.client.call("removeGuest", { params: { planId: plan.id, guestId: guests[0]!.guestId } }), 404, "not_found");
  });

  it("a reset link refuses the old link and old tokens, and frees a claimed name", async () => {
    const { org, plan, code } = await newPlan();
    const a = await join(code, "Amani");
    const { guests } = await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: "Baraka", theyKnow: true } });
    const chipId = guests.find((g) => g.kind === "named")!.guestId;
    const claimed = await caller(env).client.call("claimGuestName", { params: { linkCode: code }, body: { chipId } });
    const { linkCode } = await org.client.call("resetPlanLink", { params: { planId: plan.id } });
    expect(linkCode).not.toBe(code);
    expect((await caller(env).raw("GET", `/guest/plans/${code}`)).status).toBe(404);
    for (const token of [a.token, claimed.token])
      expect((await caller(env, { headers: { "x-guest-token": token } }).raw("GET", `/guest/plans/${linkCode}`)).status).toBe(401);
    // A claim made after the reset works, although the name was added before it.
    const again = await caller(env).client.call("claimGuestName", { params: { linkCode }, body: { chipId } });
    expect((await card(caller(env, { headers: { "x-guest-token": again.token } }), linkCode)).you!.firstName).toBe("Baraka");
  });

  it("an approved guest then counts", async () => {
    const { org, plan, code } = await newPlan();
    await join(code, "Held");
    await env.admin.sql`update public.plan_guests set join_approved = false where plan_id = ${plan.id}`;
    const before = (await card(caller(env), code)).inCount;
    const { guests } = await org.client.call("listPlanGuests", { params: { planId: plan.id } });
    expect(guests[0]!.approved).toBe(false);
    await org.client.call("approveGuest", { params: { planId: plan.id, guestId: guests[0]!.guestId } });
    expect((await card(caller(env), code)).inCount).toBe(before + 1);
  });
});
