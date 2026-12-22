/**
 * A plan made the way the phone app makes it, then its shared link (review ps11 r1, finding 1), and a
 * guest's pitch with Tilly's picks off (finding 2). Needs the database. Every person and place is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

/** The body `NewPlan.tsx` sends (the phone's own test pins the same keys). */
function phoneBody(tillyPicks: boolean) {
  const t = tomorrowEvening();
  return {
    occasion: "dinner" as const,
    mode: "open" as const,
    planDate: t.planDate,
    proposedWindow: t.proposedWindow,
    deadline: new Date(Date.parse(t.proposedWindow.start) - 3600_000).toISOString(),
    settings: { tillyPicks },
  };
}

async function phonePlan(tillyPicks = true) {
  const host = await signIn(env);
  const { plan } = await host.client.call("createPlan", { body: phoneBody(tillyPicks) });
  return { host, plan, id: plan.id, params: { linkCode: plan.linkCode! }, planParams: { planId: plan.id } };
}
type PhonePlan = Awaited<ReturnType<typeof phonePlan>>;

async function join(p: PhonePlan, firstName = "Test Guest") {
  const j = await caller(env).client.call("joinGuestPlan", { params: p.params, body: { firstName } });
  return caller(env, { headers: { "x-guest-token": j.token } });
}

async function member(p: PhonePlan) {
  const friend = await signIn(env);
  await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state) values (${p.id}, ${friend.userId}, 'member', 'in')`;
  return friend;
}

const spot = async () => (await seedPlaces(env, 1))[0]!;
const hostPitch = async (p: PhonePlan) =>
  (await p.host.client.call("createPitch", { params: p.planParams, body: { placeId: await spot() } })).pitch.id;
const pitchOf = async (p: PhonePlan, placeId: string) =>
  (await p.host.client.call("listPitches", { params: p.planParams })).pitches.find((x) => x.placeId === placeId)!;

describe("a plan made the phone app's way", () => {
  it("gives a guest link that opens, and the guest votes", async () => {
    const p = await phonePlan();
    expect(p.plan.loop).toMatchObject({ mode: "open", shape: "pick_place" });
    const pitchId = await hostPitch(p);
    const opened = await caller(env).client.call("getGuestPlan", { params: p.params });
    expect(opened).toMatchObject({ planId: p.id, suggest: "open" });
    const g = await join(p);
    await g.client.call("voteGuestPlan", { params: p.params, body: { pitchId, value: "in" } });
    // The host votes too: totals come only after your own vote.
    await p.host.client.call("castVote", { params: { ...p.planParams, pitchId }, body: { value: "pass", via: "list" } });
    const { totals } = await p.host.client.call("planTotals", { params: p.planParams });
    expect(totals.pitches.find((x) => x.pitchId === pitchId)).toMatchObject({ in: 1 });
  });

  it("serves the phone's screens: vote, lock, result, re-open", async () => {
    const p = await phonePlan();
    const a = await hostPitch(p);
    const b = await hostPitch(p);
    await p.host.client.call("castVote", { params: { ...p.planParams, pitchId: a }, body: { value: "in", via: "list" } });
    await p.host.client.call("castVote", { params: { ...p.planParams, pitchId: b }, body: { value: "pass", via: "swipe" } });
    await p.host.client.call("lockPlan", { params: p.planParams });
    const { result } = await p.host.client.call("getResult", { params: p.planParams });
    expect(result).toMatchObject({ status: "decided", winningPitchId: a });
    expect(result.reasons.length).toBeGreaterThan(0);
    expect(result.counts?.find((c) => c.pitchId === a)).toMatchObject({ in: 1 });
    const again = await p.host.client.call("reopenPlan", {
      params: p.planParams,
      body: { deadline: new Date(Date.now() + 10 * 60_000).toISOString() },
    });
    expect(again.plan.status).toBe("voting");
  });

  it("counts what is left to add by the group-loop rules: the organiser the list, a friend one", async () => {
    const p = await phonePlan();
    expect(p.plan.pitchAllowance).toEqual({ limit: 6, used: 0, left: 6 });
    for (let i = 0; i < 4; i++) await hostPitch(p);
    const mine = await p.host.client.call("getPlan", { params: p.planParams });
    expect(mine.plan.pitchAllowance).toEqual({ limit: 6, used: 4, left: 2 });

    const friend = await member(p);
    const read = async () => (await friend.client.call("getPlan", { params: p.planParams })).plan.pitchAllowance;
    expect(await read()).toEqual({ limit: 1, used: 0, left: 1 });
    await friend.client.call("createPitch", { params: p.planParams, body: { placeId: await spot() } });
    expect(await read()).toEqual({ limit: 1, used: 1, left: 0 });
  });
});

describe("a plan made the web app's way", () => {
  // The body `consumer/plan/NewPlan.tsx` sends.
  it("gives a guest link that opens, and the guest suggests and votes", async () => {
    const host = await signIn(env);
    const t = tomorrowEvening();
    const { plan } = await host.client.call("createPlan", {
      body: {
        occasion: "dinner",
        mode: "open",
        title: "Test Night",
        planDate: t.planDate,
        proposedWindow: t.proposedWindow,
        deadline: new Date(Date.parse(t.proposedWindow.start) - 3600_000).toISOString(),
        settings: { approvalNeeded: false, tillyPicks: false },
      },
    });
    const params = { linkCode: plan.linkCode! };
    const p = { host, plan, id: plan.id, params, planParams: { planId: plan.id } };
    expect(await caller(env).client.call("getGuestPlan", { params })).toMatchObject({ planId: plan.id, suggest: "open" });
    const g = await join(p);
    const mine = await spot();
    await g.client.call("pitchGuestPlan", { params, body: { placeId: mine } });
    const pitchId = (await pitchOf(p, mine)).id;
    await g.client.call("voteGuestPlan", { params, body: { pitchId, value: "in" } });
    await host.client.call("lockPlan", { params: p.planParams });
    const { result } = await host.client.call("getResult", { params: p.planParams });
    expect(result.winningPitchId).toBe(pitchId);
  });
});

describe("a guest's pitch with Tilly's picks off", () => {
  it("is taken, and wins the vote like anyone's", async () => {
    const p = await phonePlan(false);
    const other = await hostPitch(p);
    const g = await join(p);
    expect((await g.client.call("getGuestPlan", { params: p.params })).suggest).toBe("open");
    const mine = await spot();
    await g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: mine } });
    const pitchId = (await pitchOf(p, mine)).id;
    await g.client.call("voteGuestPlan", { params: p.params, body: { pitchId, value: "in" } });
    await p.host.client.call("castVote", { params: { ...p.planParams, pitchId }, body: { value: "in", via: "list" } });
    await p.host.client.call("castVote", { params: { ...p.planParams, pitchId: other }, body: { value: "maybe", via: "list" } });
    await p.host.client.call("lockPlan", { params: p.planParams });
    const { result } = await p.host.client.call("getResult", { params: p.planParams });
    expect(result.winningPitchId).toBe(pitchId);
    expect(result.counts?.find((c) => c.pitchId === pitchId)).toMatchObject({ in: 2 });
  });

  it("stays, with its votes, when the picks are turned off afterwards", async () => {
    const p = await phonePlan(true);
    const g = await join(p);
    const mine = await spot();
    await g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: mine } });
    const pitchId = (await pitchOf(p, mine)).id;
    await p.host.client.call("castVote", { params: { ...p.planParams, pitchId }, body: { value: "in", via: "list" } });
    await p.host.client.call("updatePlan", { params: p.planParams, body: { settings: { tillyPicks: false } } });
    expect(await pitchOf(p, mine)).toMatchObject({ id: pitchId, status: "active" });
    const { totals } = await p.host.client.call("planTotals", { params: p.planParams });
    expect(totals.voters).toBe(1);
    expect(totals.pitches.find((x) => x.pitchId === pitchId)).toMatchObject({ in: 1 });
  });

  it("gets the group's hard limits: flagged for members, never picked, nothing told to the guest", async () => {
    const p = await phonePlan(false);
    await env.admin.sql`insert into public.plan_private_needs (plan_id, user_id, budget_cap_minor, currency)
                        values (${p.id}, ${p.host.userId}, 10000, 'KES')`;
    const g = await join(p);
    const mine = await spot();
    const card = await g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: mine } });
    expect(JSON.stringify(card)).not.toMatch(/needs|budget|flags/i);
    const pitch = await pitchOf(p, mine);
    expect(pitch.flags).toContain("doesn't fit everyone's needs");
    // The vote itself checks it too, not only the flag written when it was added.
    await expectApiError(
      p.host.client.call("updatePlan", { params: p.planParams, body: { lock: { pitchId: pitch.id, how: "pick" } } }),
      409,
      "conflict",
    );
  });

  it("still gets the limits after its guest is removed from a decided plan that is opened again", async () => {
    const p = await phonePlan(false);
    const g = await join(p);
    const mine = await spot();
    await g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: mine } });
    const pitchId = (await pitchOf(p, mine)).id;
    await p.host.client.call("updatePlan", { params: p.planParams, body: { lock: { pitchId, how: "pick" } } });
    const [row] = await env.admin.sql<{ id: string }[]>`select id from public.plan_guests where plan_id = ${p.id}`;
    await p.host.client.call("removeGuest", { params: { ...p.planParams, guestId: row!.id } });
    await env.admin.sql`insert into public.plan_private_needs (plan_id, user_id, budget_cap_minor, currency)
                        values (${p.id}, ${p.host.userId}, 10000, 'KES')`;
    await p.host.client.call("reopenPlan", { params: p.planParams, body: {} });
    await expectApiError(
      p.host.client.call("updatePlan", { params: p.planParams, body: { lock: { pitchId, how: "pick" } } }),
      409,
      "conflict",
    );
  });

  it("keeps an anonymous pitch anonymous", async () => {
    const p = await phonePlan(false);
    await env.admin.sql`update public.plans set settings = settings || '{"anonymous_pitches":true,"show_pitched_by":true}' where id = ${p.id}`;
    const g = await join(p, "Test Nameless");
    await g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: await spot() } });
    const asHost = await p.host.client.call("listPitches", { params: p.planParams });
    expect(asHost.pitches).toHaveLength(1);
    expect(JSON.stringify(asHost)).not.toContain("Nameless");
    expect(JSON.stringify(await caller(env).client.call("getGuestPlan", { params: p.params }))).not.toContain("Nameless");
  });
});
