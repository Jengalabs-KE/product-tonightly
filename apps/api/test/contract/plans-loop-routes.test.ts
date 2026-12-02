/**
 * Contract tests: the group-loop actions on their own paths (plan/13 B52, G3). Open the vote,
 * lock on a place, re-pick, set slots and swap each answer on a path of their own, call the same
 * handlers as PATCH /plans/:planId and pick-other, and refuse anyone who is not the organiser.
 * Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

/** An organiser and friends who joined by the link; a group-loop Plan with these places. */
async function loopPlan(opts: { friends?: number; places?: number; mode?: "simple" | "open" } = {}) {
  const places = await seedPlaces(env, opts.places ?? 3);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", ...(opts.mode ? { mode: opts.mode } : {}), options: places },
  });
  const friends: Who[] = [];
  for (let i = 0; i < (opts.friends ?? 2); i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    friends.push(f);
  }
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const pitch = (placeId: string) => pitches.find((p) => p.placeId === placeId)!.id;
  return { org, friends, plan, places, pitch };
}

const vote = (who: Who, planId: string, pitchId: string, value: "in" | "maybe" | "pass") =>
  who.client.call("castVote", { params: { planId, pitchId }, body: { value } });

/** A "when?" plan (shape B) with one place and two slots, with one friend in. */
async function slotsPlan() {
  const [placeId] = await seedPlaces(env, 1);
  const org = await signIn(env);
  const t = tomorrowEvening();
  const at = (h: number) => new Date(Date.parse(t.proposedWindow.start) + h * 3600_000).toISOString();
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...t, mode: "open", shape: "pick_time", options: [placeId!], slots: [at(0), at(1)] },
  });
  const friend = await signIn(env);
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  return { org, friend, plan, at };
}

describe("open the vote: POST /plans/:planId/vote/open", () => {
  it("the organiser opens it; picks become In votes and nobody is counted twice", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan();
    const [b, c] = friends;
    await vote(b!, plan.id, pitch(places[1]!), "in");
    await vote(c!, plan.id, pitch(places[1]!), "in");
    const r = await org.client.call("openPlanVote", { params: { planId: plan.id } });
    expect(r.plan.loop).toMatchObject({ mode: "open", shape: "pick_place" });
    expect(r.plan.status).toBe("voting");
    const rows = await env.admin.sql<{ kind: string; n: number }[]>`
      select kind, count(*)::int as n from public.votes where plan_id = ${plan.id} and value = 'in' group by 1`;
    expect(rows).toEqual([{ kind: "vote", n: 2 }]);
    // Opening it again changes nothing.
    const again = await org.client.call("openPlanVote", { params: { planId: plan.id } });
    expect(again.plan.loop!.mode).toBe("open");
    // Friends can now say Maybe or Pass on the other places.
    await vote(b!, plan.id, pitch(places[0]!), "maybe");
  });

  it("a friend who is not the organiser is refused; so is someone outside the Plan; an older Plan is not a group-loop Plan", async () => {
    const { org, friends, plan } = await loopPlan();
    await expectApiError(friends[0]!.client.call("openPlanVote", { params: { planId: plan.id } }), 403);
    const outsider = await signIn(env);
    await expectApiError(outsider.client.call("openPlanVote", { params: { planId: plan.id } }), 404);
    const old = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await expectApiError(org.client.call("openPlanVote", { params: { planId: old.plan.id } }), 400);
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.mode).toBe("simple");
  });

  it("after the lock the vote cannot be opened", async () => {
    const { org, plan, places, pitch } = await loopPlan({ friends: 1 });
    await org.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[0]!) } });
    await expectApiError(org.client.call("openPlanVote", { params: { planId: plan.id } }), 409, "plan_closed");
  });
});

describe("lock on a place: POST /plans/:planId/lock/place", () => {
  it("\"Just pick\" is the default: the organiser locks on any listed place, against the vote if need be", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan();
    await vote(friends[0]!, plan.id, pitch(places[0]!), "in");
    await vote(friends[1]!, plan.id, pitch(places[0]!), "in");
    const r = await org.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[2]!) } });
    expect(r.plan.status).toBe("locked");
    expect(r.plan.loop).toMatchObject({ lockReason: "organiser_pick", decidedPitchId: pitch(places[2]!) });
    const res = await org.client.call("getResult", { params: { planId: plan.id } });
    expect(res.result).toMatchObject({ winningPitchId: pitch(places[2]!), lockReason: "organiser_pick" });
    expect(res.result.why!.line).toMatch(/The vote had .* ahead, 2 to 0/);
  });

  it("\"We decided in the chat\" (how: outside) is the organiser's alone", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan();
    const r = await org.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[1]!), how: "outside" } });
    expect(r.plan.loop).toMatchObject({ lockReason: "outside", decidedPitchId: pitch(places[1]!) });
    expect((await friends[0]!.client.call("getResult", { params: { planId: plan.id } })).result.why!.line).toBe("Decided in the group chat.");
  });

  it("a non-organiser is refused on both ways to lock; an outsider gets 404; a place not in the Plan 404", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan();
    const [b] = friends;
    await expectApiError(b!.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[0]!), how: "pick" } }), 403);
    await expectApiError(b!.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[0]!), how: "outside" } }), 403);
    await expectApiError(b!.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[0]!) } }), 403);
    const outsider = await signIn(env);
    await expectApiError(outsider.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[0]!) } }), 404);
    await expectApiError(org.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: "00000000-0000-4000-8000-000000000000" } }), 404);
    await expectApiError(org.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[0]!), how: "x" as never } }), 400);
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.status).toBe("voting");
  });

  it("a second lock is refused once the Plan is decided", async () => {
    const { org, plan, places, pitch } = await loopPlan({ friends: 1 });
    await org.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[0]!) } });
    await expectApiError(org.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[1]!) } }), 409, "plan_closed");
  });
});

describe("re-pick: POST /plans/:planId/repick", () => {
  it("the organiser moves a locked Plan to another listed place; logged as a change", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan({ mode: "open" });
    const [A, , C] = places.map((p) => pitch(p));
    await vote(friends[0]!, plan.id, A!, "in");
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    const r = await org.client.call("repickPlace", { params: { planId: plan.id }, body: { pitchId: C! } });
    expect(r.plan).toMatchObject({ status: "locked", loop: { lockReason: "repick_swap", decidedPitchId: C } });
    const changes = await env.admin.sql<{ what: string }[]>`select what from public.plan_changes where plan_id = ${plan.id} and what = 'place'`;
    expect(changes).toHaveLength(1);
    await expectApiError(org.client.call("repickPlace", { params: { planId: plan.id }, body: { pitchId: C! } }), 409); // already there
    await expectApiError(org.client.call("repickPlace", { params: { planId: plan.id }, body: { pitchId: "00000000-0000-4000-8000-000000000000" } }), 404);
  });

  it("a non-organiser is refused; so is a re-pick before the lock", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan();
    await expectApiError(org.client.call("repickPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[1]!) } }), 409, "plan_closed");
    await org.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[0]!) } });
    await expectApiError(friends[0]!.client.call("repickPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[1]!) } }), 403);
    const outsider = await signIn(env);
    await expectApiError(outsider.client.call("repickPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[1]!) } }), 404);
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.decidedPitchId).toBe(pitch(places[0]!));
  });

  it("not while a booking is under way", async () => {
    const { org, plan, places, pitch } = await loopPlan({ friends: 1 });
    await org.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[0]!) } });
    await env.admin.sql`update public.plans set status = 'booking' where id = ${plan.id}`;
    await expectApiError(org.client.call("repickPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[1]!) } }), 409, "plan_closed");
  });
});

describe("swap: POST /plans/:planId/swap", () => {
  it("the organiser swaps to the runner-up", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan({ mode: "open" });
    const [b, c] = friends as [Who, Who];
    const [A, B] = places.map((p) => pitch(p));
    await vote(b, plan.id, A!, "in");
    await vote(c, plan.id, A!, "in");
    await vote(org, plan.id, B!, "in");
    const locked = await org.client.call("lockPlan", { params: { planId: plan.id } });
    expect(locked.result.winningPitchId).toBe(A);
    const r = await org.client.call("swapPlace", { params: { planId: plan.id } });
    expect(r.plan).toMatchObject({ status: "locked", loop: { lockReason: "repick_swap", decidedPitchId: B } });
    const res = await org.client.call("getResult", { params: { planId: plan.id } });
    expect(res.result).toMatchObject({ winningPitchId: B, lockReason: "repick_swap" });
  });

  it("a non-organiser is refused; so is a swap before the lock", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan();
    await expectApiError(org.client.call("swapPlace", { params: { planId: plan.id } }), 409, "plan_closed");
    await org.client.call("lockPlanOnPlace", { params: { planId: plan.id }, body: { pitchId: pitch(places[0]!) } });
    await expectApiError(friends[0]!.client.call("swapPlace", { params: { planId: plan.id } }), 403);
    const outsider = await signIn(env);
    await expectApiError(outsider.client.call("swapPlace", { params: { planId: plan.id } }), 404);
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.decidedPitchId).toBe(pitch(places[0]!));
  });

  it("a Plan from before the group loop has no swap here", async () => {
    const org = await signIn(env);
    const old = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await expectApiError(org.client.call("swapPlace", { params: { planId: old.plan.id } }), 400);
  });
});

describe("slots: PUT /plans/:planId/slots", () => {
  it("the organiser replaces the slots (1 to 3, in order)", async () => {
    const { org, plan, at } = await slotsPlan();
    const r = await org.client.call("setPlanSlots", { params: { planId: plan.id }, body: { slots: [at(2), at(0), at(1)] } });
    expect(r.plan.loop!.slots.map((s) => [s.position, s.startsAt])).toEqual([[1, at(0)], [2, at(1)], [3, at(2)]]);
    const one = await org.client.call("setPlanSlots", { params: { planId: plan.id }, body: { slots: [at(1)] } });
    expect(one.plan.loop!.slots.map((s) => s.startsAt)).toEqual([at(1)]);
    await expectApiError(org.client.call("setPlanSlots", { params: { planId: plan.id }, body: { slots: [at(0), at(1), at(2), at(3)] } }), 400);
    await expectApiError(org.client.call("setPlanSlots", { params: { planId: plan.id }, body: { slots: [] } }), 400);
    await expectApiError(org.client.call("setPlanSlots", { params: { planId: plan.id }, body: { slots: ["2020-01-01T10:00:00.000Z"] } }), 400);
  });

  it("a non-organiser is refused; an outsider gets 404; a place-only Plan has no slots", async () => {
    const { org, friend, plan, at } = await slotsPlan();
    await expectApiError(friend.client.call("setPlanSlots", { params: { planId: plan.id }, body: { slots: [at(0)] } }), 403);
    const outsider = await signIn(env);
    await expectApiError(outsider.client.call("setPlanSlots", { params: { planId: plan.id }, body: { slots: [at(0)] } }), 404);
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.slots).toHaveLength(2);
    const a = await loopPlan({ friends: 0 });
    await expectApiError(a.org.client.call("setPlanSlots", { params: { planId: a.plan.id }, body: { slots: [at(0)] } }), 400);
    const old = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await expectApiError(org.client.call("setPlanSlots", { params: { planId: old.plan.id }, body: { slots: [at(0)] } }), 400);
  });

  it("not once the Plan is decided", async () => {
    const { org, plan, at } = await slotsPlan();
    await env.admin.sql`update public.plans set status = 'locked' where id = ${plan.id}`;
    await expectApiError(org.client.call("setPlanSlots", { params: { planId: plan.id }, body: { slots: [at(0)] } }), 409, "plan_closed");
  });
});

describe("the old paths keep working and do the same thing", () => {
  it("PATCH /plans/:planId { mode: open } opens the vote like the new route", async () => {
    const a = await loopPlan();
    const b = await loopPlan();
    await vote(a.friends[0]!, a.plan.id, a.pitch(a.places[0]!), "in");
    await vote(b.friends[0]!, b.plan.id, b.pitch(b.places[0]!), "in");
    const viaPatch = await a.org.client.call("updatePlan", { params: { planId: a.plan.id }, body: { mode: "open" } });
    const viaRoute = await b.org.client.call("openPlanVote", { params: { planId: b.plan.id } });
    expect(viaPatch.plan.loop!.mode).toBe(viaRoute.plan.loop!.mode);
    expect(viaPatch.plan.loop!.mode).toBe("open");
    const kinds = async (id: string) => env.admin.sql<{ kind: string }[]>`select kind from public.votes where plan_id = ${id}`;
    expect((await kinds(a.plan.id)).map((k) => k.kind)).toEqual((await kinds(b.plan.id)).map((k) => k.kind));
    await expectApiError(a.friends[0]!.client.call("updatePlan", { params: { planId: a.plan.id }, body: { mode: "open" } }), 403);
  });

  it("PATCH lock (pick and outside) locks like the new route; a friend is still refused", async () => {
    const a = await loopPlan();
    const b = await loopPlan();
    const viaPatch = await a.org.client.call("updatePlan", { params: { planId: a.plan.id }, body: { lock: { pitchId: a.pitch(a.places[1]!), how: "pick" } } });
    const viaRoute = await b.org.client.call("lockPlanOnPlace", { params: { planId: b.plan.id }, body: { pitchId: b.pitch(b.places[1]!), how: "pick" } });
    expect(viaPatch.plan.status).toBe(viaRoute.plan.status);
    expect(viaPatch.plan.loop!.lockReason).toBe(viaRoute.plan.loop!.lockReason);
    expect(viaPatch.plan.loop!.lockReason).toBe("organiser_pick");
    const c = await loopPlan();
    const out = await c.org.client.call("updatePlan", { params: { planId: c.plan.id }, body: { lock: { pitchId: c.pitch(c.places[0]!), how: "outside" } } });
    expect(out.plan.loop!.lockReason).toBe("outside");
    const d = await loopPlan();
    await expectApiError(d.friends[0]!.client.call("updatePlan", { params: { planId: d.plan.id }, body: { lock: { pitchId: d.pitch(d.places[0]!), how: "pick" } } }), 403);
  });

  it("PATCH repick and POST result/pick-other still re-pick and swap", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan({ mode: "open" });
    const [A, B, C] = places.map((p) => pitch(p));
    await vote(friends[0]!, plan.id, A!, "in");
    await vote(friends[1]!, plan.id, A!, "in");
    await vote(org, plan.id, B!, "in");
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    const swapped = await org.client.call("pickOtherWinner", { params: { planId: plan.id } });
    expect(swapped.result).toMatchObject({ winningPitchId: B, lockReason: "repick_swap" });
    const other = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { repick: { pitchId: C! } } });
    expect(other.plan).toMatchObject({ status: "locked", loop: { lockReason: "repick_swap", decidedPitchId: C } });
    await expectApiError(friends[0]!.client.call("updatePlan", { params: { planId: plan.id }, body: { repick: { pitchId: A! } } }), 403);
    await expectApiError(friends[0]!.client.call("pickOtherWinner", { params: { planId: plan.id } }), 403);
  });

  it("PATCH slots still replaces the slots like the new route", async () => {
    const a = await slotsPlan();
    const b = await slotsPlan();
    // Each plan's slots are relative to its own window, so compare the shape of the answer.
    const viaPatch = await a.org.client.call("updatePlan", { params: { planId: a.plan.id }, body: { slots: [a.at(2), a.at(0)] } });
    const viaRoute = await b.org.client.call("setPlanSlots", { params: { planId: b.plan.id }, body: { slots: [b.at(2), b.at(0)] } });
    expect(viaPatch.plan.loop!.slots.map((s) => s.position)).toEqual(viaRoute.plan.loop!.slots.map((s) => s.position));
    expect(viaPatch.plan.loop!.slots.map((s) => s.startsAt)).toEqual([a.at(0), a.at(2)]);
    await expectApiError(a.friend.client.call("updatePlan", { params: { planId: a.plan.id }, body: { slots: [a.at(0)] } }), 403);
  });

  it("PATCH /plans/:planId still changes the title (the old plan change)", async () => {
    const { org, plan } = await loopPlan({ friends: 0 });
    const r = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { title: "Friday out" } });
    expect(r.plan.title).toBe("Friday out");
  });
});
