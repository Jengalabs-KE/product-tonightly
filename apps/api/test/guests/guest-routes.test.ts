/** Guest-token routes. Needs the database (G2 schema applied): run with `pnpm --filter api test:db`. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { testCode } from "../contract/bookings-self-helpers";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function simplePlan() {
  const a = await signIn(env);
  const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple" } });
  const places = await seedPlaces(env, 2);
  const pitched = [];
  for (const placeId of places) pitched.push((await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId } })).pitch.id);
  return { a, plan, code: plan.linkCode!, pitched };
}

/** A light guest who joined an open plan; `decide` then locks it on the first option. */
async function joinedGuest() {
  const plan = await simplePlan();
  const joined = await caller(env).client.call("joinGuestPlan", { params: { linkCode: plan.code }, body: {} });
  const g = caller(env, { headers: { "x-guest-token": joined.token } });
  const decide = () => env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${plan.pitched[0]!} where id = ${plan.plan.id}`;
  const row = async () => (await env.admin.sql<{ status: string; version: number; visits: number }[]>`
    select status, state_version as version, (select count(*)::int from public.visits v where v.plan_id = p.id) as visits
      from public.plans p where id = ${plan.plan.id}`)[0]!;
  return { ...plan, g, decide, row, params: { linkCode: plan.code } };
}

describe("a guest's We're here", () => {
  it("ends a decided plan with no visit row, and closes an unanswered self booking; a second tap changes nothing", async () => {
    const { a, plan, g, decide, row, params } = await joinedGuest();
    await decide();
    const [b] = await env.admin.sql<{ id: string }[]>`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code)
      select ${plan.id}, place_id, ${a.userId}, 1, 'call_self', 'handed_off', ${tomorrowEvening().proposedWindow.start}, 4, ${testCode()}
        from public.pitches where plan_id = ${plan.id} and place_id is not null limit 1 returning id`;
    const card = await g.client.call("hereGuestPlan", { params });
    expect(card).toMatchObject({ status: "happened", you: { state: "in" } });
    expect(card.winner).not.toBeNull();
    const after = await row();
    expect(after).toMatchObject({ status: "happened", visits: 0 });
    const [booking] = await env.admin.sql<{ state: string; confirmedBy: string }[]>`
      select state, confirmed_by from public.bookings where id = ${b!.id}`;
    expect(booking).toEqual({ state: "completed", confirmedBy: "user_reported" });
    expect((await g.client.call("hereGuestPlan", { params })).status).toBe("happened");
    expect(await row()).toEqual(after);
    // A member who taps afterwards still gets their own visit.
    await a.client.call("nightHere", { params: { planId: plan.id } });
    expect((await row()).visits).toBe(1);
  });

  it("is refused on a plan that is not decided, for a guest who is not in, and without this plan's token", async () => {
    const open = await joinedGuest();
    await expectApiError(open.g.client.call("hereGuestPlan", { params: open.params }), 409, "conflict");
    expect((await open.row()).status).toBe("voting");

    const out = await joinedGuest();
    await out.g.client.call("answerGuestPlan", { params: out.params, body: { state: "out" } });
    await out.decide();
    await expectApiError(out.g.client.call("hereGuestPlan", { params: out.params }), 409, "conflict");

    const held = await joinedGuest();
    await env.admin.sql`update public.plan_guests set join_approved = false where plan_id = ${held.plan.id}`;
    await held.decide();
    await expectApiError(held.g.client.call("hereGuestPlan", { params: held.params }), 409, "conflict");

    const d = await joinedGuest();
    await d.decide();
    await expectApiError(caller(env).client.call("hereGuestPlan", { params: d.params }), 401, "guest_token_invalid");
    await expectApiError(out.g.client.call("hereGuestPlan", { params: d.params }), 401, "guest_token_invalid");
    for (const p of [out, held, d]) expect(await p.row()).toMatchObject({ status: "locked", visits: 0 });
    await env.admin.sql`update public.plans set status = 'cancelled' where id = ${d.plan.id}`;
    await expectApiError(d.g.client.call("hereGuestPlan", { params: d.params }), 404, "link_gone");
  });
});

describe("guest routes", () => {
  it("join gives a token once; the card needs it for names; a wrong token is 401; an unknown link is 404", async () => {
    const { code, plan } = await simplePlan();
    const stranger = caller(env);
    const before = await stranger.client.call("getGuestPlan", { params: { linkCode: code } });
    expect(before).toMatchObject({ planId: plan.id, you: null, names: null });
    const joined = await stranger.client.call("joinGuestPlan", { params: { linkCode: code }, body: { firstName: "Amani" } });
    expect(joined.card.you).toEqual({ firstName: "Amani", state: "in" });
    const g = caller(env, { headers: { "x-guest-token": joined.token } });
    expect((await g.client.call("getGuestPlan", { params: { linkCode: code } })).names).toContain("Amani");
    await expectApiError(caller(env, { headers: { "x-guest-token": "gst_" + "x".repeat(30) } }).client.call("getGuestPlan", { params: { linkCode: code } }), 401, "guest_token_invalid");
    await expectApiError(stranger.client.call("getGuestPlan", { params: { linkCode: "NoSuchLink1" } }), 404, "link_gone");
    // A token of another plan is not a guest of this one.
    const other = await simplePlan();
    await expectApiError(g.client.call("getGuestPlan", { params: { linkCode: other.code } }), 401, "guest_token_invalid");
  });

  it("simple mode: In is the pick and moves; Out clears the pick and the guest stops counting", async () => {
    const { code, pitched } = await simplePlan();
    const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: {} });
    const g = caller(env, { headers: { "x-guest-token": j.token } });
    const p = { linkCode: code };
    let card = await g.client.call("voteGuestPlan", { params: p, body: { pitchId: pitched[0]!, value: "in" } });
    expect(card.options.map((o) => o.picked)).toEqual([true, false]);
    card = await g.client.call("voteGuestPlan", { params: p, body: { pitchId: pitched[1]!, value: "in" } });
    expect(card.options.map((o) => o.picked)).toEqual([false, true]);
    expect(card.options[1]!.counts).toMatchObject({ in: 1 });
    const inBefore = card.inCount;
    card = await g.client.call("answerGuestPlan", { params: p, body: { state: "out" } });
    expect(card.you!.state).toBe("out");
    expect(card.options.every((o) => !o.picked)).toBe(true);
    expect(card.inCount).toBe(inBefore - 1);
    expect(card.options.every((o) => (o.counts?.in ?? 0) === 0)).toBe(true);
    // Back in on the same place.
    card = await g.client.call("voteGuestPlan", { params: p, body: { pitchId: pitched[1]!, value: "in" } });
    expect(card.you!.state).toBe("in");
    expect(card.options[1]!.picked).toBe(true);
  });

  it("rename, a bad option and a locked plan", async () => {
    const { a, code, plan, pitched } = await simplePlan();
    const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: {} });
    const g = caller(env, { headers: { "x-guest-token": j.token } });
    expect((await g.client.call("renameGuest", { params: { linkCode: code }, body: { firstName: "Zuri" } })).you!.firstName).toBe("Zuri");
    await expectApiError(g.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: "00000000-0000-4000-8000-000000000000", value: "in" } }), 400);
    await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${pitched[0]!} where id = ${plan.id}`;
    await expectApiError(g.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "out" } }), 409, "plan_closed");
    const card = await g.client.call("getGuestPlan", { params: { linkCode: code } });
    expect(card.winner?.pitchId).toBe(pitched[0]);
    void a;
  });
});
