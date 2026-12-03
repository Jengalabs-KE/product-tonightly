/** Guest-token routes. Needs the database (G2 schema applied): run with `pnpm --filter api test:db`. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function simplePlan() {
  const a = await signIn(env);
<<<<<<< HEAD
  const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
=======
  const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple" } });
>>>>>>> origin/main
  const places = await seedPlaces(env, 2);
  const pitched = [];
  for (const placeId of places) pitched.push((await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId } })).pitch.id);
  return { a, plan, code: plan.linkCode!, pitched };
}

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
<<<<<<< HEAD
    await g.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitched[0]!, value: "in" } });
    await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${pitched[0]!} where id = ${plan.id}`;
    // A locked plan takes no more votes.
    await expectApiError(g.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitched[1]!, value: "in" } }), 409, "plan_closed");
=======
    await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${pitched[0]!} where id = ${plan.id}`;
    await expectApiError(g.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "out" } }), 409, "plan_closed");
>>>>>>> origin/main
    const card = await g.client.call("getGuestPlan", { params: { linkCode: code } });
    expect(card.winner?.pitchId).toBe(pitched[0]);
    void a;
  });
<<<<<<< HEAD

  it("a locked plan still takes in or out, a name and a new guest; the votes stay as its record (fixz)", async () => {
    const { code, plan, pitched } = await simplePlan();
    const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: {} });
    const g = caller(env, { headers: { "x-guest-token": j.token } });
    const p = { linkCode: code };
    await g.client.call("voteGuestPlan", { params: p, body: { pitchId: pitched[0]!, value: "in" } });
    await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${pitched[0]!} where id = ${plan.id}`;
    const inBefore = (await g.client.call("getGuestPlan", { params: p })).inCount;
    let card = await g.client.call("answerGuestPlan", { params: p, body: { state: "out" } });
    expect(card.you!.state).toBe("out");
    expect(card.inCount).toBe(inBefore - 1);
    const [kept] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where plan_id = ${plan.id} and guest_id is not null`;
    expect(kept!.n).toBe(1);
    card = await g.client.call("answerGuestPlan", { params: p, body: { state: "in" } });
    expect(card.you!.state).toBe("in");
    expect((await g.client.call("renameGuest", { params: p, body: { firstName: "Zuri" } })).you!.firstName).toBe("Zuri");
    // Someone who opens the link after the lock can still say they are coming.
    const late = await caller(env).client.call("joinGuestPlan", { params: p, body: { firstName: "Baraka" } });
    expect(late.card.you).toEqual({ firstName: "Baraka", state: "in" });
    expect(late.card.names).toEqual(expect.arrayContaining(["Baraka", "Zuri"]));
    for (const status of ["booking", "booked"]) {
      await env.admin.sql`update public.plans set status = ${status} where id = ${plan.id}`;
      expect((await g.client.call("answerGuestPlan", { params: p, body: { state: "in" } })).you!.state).toBe("in");
    }
    // Once the night has happened nothing changes any more.
    await env.admin.sql`update public.plans set status = 'happened' where id = ${plan.id}`;
    await expectApiError(g.client.call("answerGuestPlan", { params: p, body: { state: "out" } }), 409, "plan_closed");
    await expectApiError(g.client.call("renameGuest", { params: p, body: { firstName: "Late" } }), 409, "plan_closed");
    await expectApiError(caller(env).client.call("joinGuestPlan", { params: p, body: {} }), 409, "plan_closed");
  });

  it("an RSVP plan is locked from the start and a guest can join and answer it (fixz)", async () => {
    const a = await signIn(env);
    const [placeId] = await seedPlaces(env, 1);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), shape: "rsvp", options: [placeId!] } });
    expect(plan.status).toBe("locked");
    const p = { linkCode: plan.linkCode! };
    const j = await caller(env).client.call("joinGuestPlan", { params: p, body: {} });
    expect(j.card).toMatchObject({ shape: "rsvp", status: "locked", you: { state: "in" } });
    const g = caller(env, { headers: { "x-guest-token": j.token } });
    expect((await g.client.call("answerGuestPlan", { params: p, body: { state: "out" } })).you!.state).toBe("out");
  });

  it("a withdrawn option is not shown and a vote on it is refused (r-c2 #2)", async () => {
    const { code, plan, pitched } = await simplePlan();
    await env.admin.sql`update public.pitches set status = 'withdrawn' where id = ${pitched[1]!}`;
    const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: {} });
    const g = caller(env, { headers: { "x-guest-token": j.token } });
    const card = await g.client.call("getGuestPlan", { params: { linkCode: code } });
    expect(card.options.map((o) => o.pitchId)).toEqual([pitched[0]]);
    await expectApiError(g.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitched[1]!, value: "in" } }), 400);
    void plan;
  });

  it("a party link code does not open the plan guest routes (r-c2 #3)", async () => {
    const { code, plan } = await simplePlan();
    await env.admin.sql`update public.plans set kind = 'party' where id = ${plan.id}`;
    await expectApiError(caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: {} }), 404, "link_gone");
  });

  it("simple mode: Maybe or Pass on another option keeps the pick (r-c2 #4)", async () => {
    const { code, pitched } = await simplePlan();
    const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: {} });
    const g = caller(env, { headers: { "x-guest-token": j.token } });
    const p = { linkCode: code };
    await g.client.call("voteGuestPlan", { params: p, body: { pitchId: pitched[0]!, value: "in" } });
    const card = await g.client.call("voteGuestPlan", { params: p, body: { pitchId: pitched[1]!, value: "maybe" } });
    expect(card.options.map((o) => o.picked)).toEqual([true, false]);
  });
=======
>>>>>>> origin/main
});
