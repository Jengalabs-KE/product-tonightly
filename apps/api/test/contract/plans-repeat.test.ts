/**
 * Contract tests for plg3m3 (plan/12 T15 and K23): repeat a Plan, "same as last time", the three
 * presets, a Crew's usual day, and the weekly prompt. Needs the test database.
 * Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decideLoop, loadLoop } from "../../src/modules/plans/loop";
import { buildRepeatDraft, nextWeeklyPrompt } from "../../src/modules/plans/repeat";
import { expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

/** An organiser with a Crew of friends who follow them. */
async function crewOf(friendCount = 2, usualDay?: number) {
  const org = await signIn(env);
  const friends: Who[] = [];
  for (let i = 0; i < friendCount; i++) {
    const f = await signIn(env);
    await f.client.call("follow", { params: { userId: org.userId } });
    friends.push(f);
  }
  const { crew } = await org.client.call("createCrew", { body: { name: "Thursday crew", memberIds: friends.map((f) => f.userId) } });
  if (usualDay !== undefined) await org.client.call("updateCrew", { params: { crewId: crew.id }, body: { usualDay } });
  return { org, friends, crew };
}

/**
 * A Plan that has run its course: the Crew's Plan, three places offered, the organiser's "Just pick" on
 * the first, friends' votes on it, then marked as over (`happened`, or `cancelled`).
 */
async function pastPlan(opts: { end?: "happened" | "cancelled"; shape?: "pick_place" | "rsvp" } = {}) {
  const { org, friends, crew } = await crewOf();
  const places = await seedPlaces(env, 3);
  const rsvp = opts.shape === "rsvp";
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), crewId: crew.id, preset: "simple", ...(rsvp ? { shape: "rsvp" as const } : {}),
      options: rsvp ? [places[0]!] : places },
  });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const winner = pitches.find((p) => p.placeId === places[0])!;
  if (!rsvp) {
    for (const f of friends) await f.client.call("castVote", { params: { planId: plan.id, pitchId: winner.id }, body: { value: "in" } });
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: winner.id, how: "pick" } } });
  }
  return { org, friends, crew, places, plan, winner, over: () => end(plan.id, opts.end ?? "happened") };
}

const end = (planId: string, status: "happened" | "cancelled" | "expired") =>
  env.admin.sql`update public.plans set status = ${status} where id = ${planId}`;

interface PlanDb { repeatOf: string | null; crewId: string | null; shape: string; mode: string; status: string; occasion: string }
const planRow = async (id: string) => {
  const [r] = await env.admin.sql<PlanDb[]>`
    select repeat_of_plan_id as repeat_of, crew_id, shape, mode, status, occasion from public.plans where id = ${id}`;
  return r!;
};

describe("T15: repeat a Plan", () => {
  it("a repeat has repeat_of_plan_id, the same crew and shape, no votes, and the last winner is not the leader", async () => {
    const { org, friends, crew, places, plan, over } = await pastPlan();
    await over();
    const [winnerPlace, b, c] = places as [string, string, string];

    // Offer the place that won last time again, with two others: "same as last time", fresh picks.
    const again = await org.client.call("createPlan", {
      body: { ...tomorrowEvening(), repeatOfPlanId: plan.id, options: [winnerPlace, b, c] },
    });
    const next = again.plan;
    expect(next.id).not.toBe(plan.id);
    expect(await planRow(next.id)).toMatchObject({
      repeatOf: plan.id, crewId: crew.id, shape: "pick_place", mode: "simple", occasion: "dinner", status: "voting",
    });
    expect(next.crewId).toBe(crew.id);
    expect(next.organiserId).toBe(org.userId);
    // The Crew is the people: everyone in the old Crew is invited, nobody has answered.
    const inPlan = await env.admin.sql<{ userId: string; state: string }[]>`
      select user_id, state from public.plan_members where plan_id = ${next.id} order by user_id`;
    expect(inPlan.map((m) => m.userId).sort()).toEqual([org.userId, ...friends.map((f) => f.userId)].sort());
    expect(inPlan.filter((m) => m.userId !== org.userId).every((m) => m.state === "invited")).toBe(true);

    // No votes (and no picks) were carried over; the old Plan's answers stay where they were.
    const [v] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where plan_id = ${next.id}`;
    expect(v!.n).toBe(0);
    const [old] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where plan_id = ${plan.id}`;
    expect(old!.n).toBeGreaterThan(0);

    // The last winner is left out of the picks, so it cannot lead.
    const { pitches } = await org.client.call("listPitches", { params: { planId: next.id } });
    expect(pitches.map((p) => p.placeId).sort()).toEqual([b, c].sort());
    const leader = await env.deps.db.service(null, async (tx) => {
      const { place } = decideLoop(await loadLoop(tx, next.id));
      return place.ranking[0]?.placeId ?? null;
    });
    expect(leader).not.toBeNull();
    const [lp] = await env.admin.sql<{ placeId: string }[]>`select place_id from public.pitches where id = ${leader!}`;
    expect(lp!.placeId).not.toBe(winnerPlace);
  });

  it("any member can repeat it, a cancelled Plan too; what they send wins over the old Plan", async () => {
    const { friends, crew, plan, places, over } = await pastPlan({ end: "cancelled" });
    await over();
    const [friend] = friends as [Who];
    const res = await friend.client.call("createPlan", {
      body: { ...tomorrowEvening(), repeatOfPlanId: plan.id, occasion: "drinks", title: "Drinks instead", options: [places[1]!, places[2]!] },
    });
    expect(res.plan.organiserId).toBe(friend.userId); // the repeater organises the new one
    expect(res.plan.occasion).toBe("drinks");
    expect(res.plan.title).toBe("Drinks instead");
    expect(res.plan.crewId).toBe(crew.id);
    expect((await planRow(res.plan.id)).repeatOf).toBe(plan.id);
  });

  it("is refused on a live Plan, and on a Plan the caller is not in", async () => {
    const { org, friends, plan, over } = await pastPlan(); // locked: still on
    const body = { ...tomorrowEvening(), repeatOfPlanId: plan.id };
    await expectApiError(org.client.call("createPlan", { body }), 409, "conflict");
    // Every live state: still being voted on, or booked.
    await env.admin.sql`update public.plans set status = 'voting' where id = ${plan.id}`;
    await expectApiError(org.client.call("createPlan", { body }), 409, "conflict");
    await env.admin.sql`update public.plans set status = 'booked' where id = ${plan.id}`;
    await expectApiError(friends[0]!.client.call("createPlan", { body }), 409, "conflict");
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plans where repeat_of_plan_id = ${plan.id}`;
    expect(n!.n).toBe(0);

    await over();
    const stranger = await signIn(env);
    await expectApiError(stranger.client.call("createPlan", { body }), 404);
    await expectApiError(org.client.call("createPlan", { body: { ...body, repeatOfPlanId: "00000000-0000-4000-8000-000000000000" } }), 404);
    // Once it is over, a member repeats it.
    expect((await org.client.call("createPlan", { body })).plan.crewId).not.toBeNull();
  });

  it("a Plan with no Crew: the people you may invite come along; a Crew you left does not", async () => {
    const org = await signIn(env);
    const known = await signIn(env);
    const stranger = await signIn(env); // joined by link, follows nobody the organiser knows
    await known.client.call("follow", { params: { userId: org.userId } });
    const places = await seedPlaces(env, 2);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "lunch", ...tomorrowEvening(), preset: "simple", options: places } });
    await known.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await stranger.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await end(plan.id, "happened");

    const draft = await env.deps.db.service(org.userId, (tx) => buildRepeatDraft(tx, plan.id, org.userId));
    expect(draft).toMatchObject({ repeatOfPlanId: plan.id, crewId: null, occasion: "lunch", shape: "pick_place", mode: "simple" });
    expect(draft.memberIds).toEqual([known.userId]); // the stranger is not someone the organiser may add
    const next = await org.client.call("createPlan", { body: { ...tomorrowEvening(), repeatOfPlanId: plan.id } });
    const inPlan = await env.admin.sql<{ userId: string }[]>`select user_id from public.plan_members where plan_id = ${next.plan.id}`;
    expect(inPlan.map((m) => m.userId).sort()).toEqual([org.userId, known.userId].sort());
  });

  it("\"same as last time\" does not suggest a place the reader's rule hid since (pxl6r)", async () => {
    const { org, places, plan, over } = await pastPlan();
    await over();
    await env.admin.sql`select private.place_rule_hide(${places[1]!}, 'home_name', 'court', 'test')`;
    const draft = await env.deps.db.service(org.userId, (tx) => buildRepeatDraft(tx, plan.id, org.userId));
    expect(draft.suggestedOptions).toEqual([places[2]!]);
  });

  it("\"same as last time\" fills the create screen: the old shape and Crew, picks without the winner, no votes", async () => {
    const { org, crew, places, plan, over } = await pastPlan();
    await over();
    const draft = await env.deps.db.service(org.userId, (tx) => buildRepeatDraft(tx, plan.id, org.userId));
    expect(draft).toMatchObject({
      repeatOfPlanId: plan.id, crewId: crew.id, occasion: "dinner", mode: "simple", shape: "pick_place",
      headCount: null, memberIds: [], lastWinnerPlaceId: places[0],
    });
    expect([...draft.suggestedOptions].sort()).toEqual([places[1]!, places[2]!].sort());
    // Only a member sees it, and only once the Plan is over.
    const stranger = await signIn(env);
    await expect(env.deps.db.service(stranger.userId, (tx) => buildRepeatDraft(tx, plan.id, stranger.userId))).rejects.toMatchObject({ status: 404 });
    await env.admin.sql`update public.plans set status = 'locked' where id = ${plan.id}`;
    await expect(env.deps.db.service(org.userId, (tx) => buildRepeatDraft(tx, plan.id, org.userId))).rejects.toMatchObject({ status: 409 });
  });

  it("the route GET /plans/:planId/repeat: a member gets the draft, a stranger gets 404, a live Plan is refused", async () => {
    const { org, friends, crew, places, plan, over } = await pastPlan();
    // Still on (locked): refused.
    await expectApiError(org.client.call("repeatDraft", { params: { planId: plan.id } }), 409, "conflict");
    await over();
    for (const who of [org, friends[0]!]) {
      const draft = await who.client.call("repeatDraft", { params: { planId: plan.id } });
      expect(draft).toMatchObject({
        repeatOfPlanId: plan.id, crewId: crew.id, occasion: "dinner", mode: "simple", shape: "pick_place", lastWinnerPlaceId: places[0],
      });
      expect([...draft.suggestedOptions].sort()).toEqual([places[1]!, places[2]!].sort());
    }
    const stranger = await signIn(env);
    await expectApiError(stranger.client.call("repeatDraft", { params: { planId: plan.id } }), 404);
    await expectApiError(org.client.call("repeatDraft", { params: { planId: "00000000-0000-4000-8000-000000000000" } }), 404);
  });

  it("a second repeat of the same Plan while the first is live is refused with 409 and the live Plan's id", async () => {
    const { org, friends, plan, over } = await pastPlan();
    await over();
    const body = { ...tomorrowEvening(), repeatOfPlanId: plan.id };
    const first = await org.client.call("createPlan", { body });
    await expectApiError(friends[0]!.client.call("createPlan", { body }), 409, "conflict");
    // The refusal carries the live Plan's id so the app can open it (also on the draft route).
    const refused = await env.deps.db.service(friends[0]!.userId, (tx) => buildRepeatDraft(tx, plan.id, friends[0]!.userId)).catch((e) => e);
    expect(refused).toMatchObject({ status: 409, code: "conflict", issues: [{ path: "livePlanId", message: first.plan.id }] });
    await expectApiError(friends[0]!.client.call("repeatDraft", { params: { planId: plan.id } }), 409, "conflict");
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plans where repeat_of_plan_id = ${plan.id}`;
    expect(n!.n).toBe(1);
  });

  it("two members repeating the same Plan at the same time: one wins, the other gets 409, one live Plan", async () => {
    const { org, friends, plan, over } = await pastPlan();
    await over();
    const body = { ...tomorrowEvening(), repeatOfPlanId: plan.id };
    const results = await Promise.allSettled([org.client.call("createPlan", { body }), friends[0]!.client.call("createPlan", { body })]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const refused = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(refused).toHaveLength(1);
    expect(refused[0]!.reason).toMatchObject({ status: 409, code: "conflict" });
    const rows = await env.admin.sql<{ id: string }[]>`select id from public.plans where repeat_of_plan_id = ${plan.id}`;
    expect(rows).toHaveLength(1);
  });

  it("once the earlier repeat is over (happened, cancelled or expired), the Plan can be repeated again", async () => {
    const { org, friends, plan, over } = await pastPlan();
    await over();
    for (const status of ["happened", "cancelled", "expired"] as const) {
      const next = await org.client.call("createPlan", { body: { ...tomorrowEvening(), repeatOfPlanId: plan.id } });
      // While it is on, a repeat is refused.
      await expectApiError(friends[0]!.client.call("createPlan", { body: { ...tomorrowEvening(), repeatOfPlanId: plan.id } }), 409, "conflict");
      await end(next.plan.id, status);
    }
    const again = await friends[0]!.client.call("createPlan", { body: { ...tomorrowEvening(), repeatOfPlanId: plan.id } });
    expect((await planRow(again.plan.id)).repeatOf).toBe(plan.id);
  });

  it("shape D keeps its one place: the host's choice is not dropped", async () => {
    const { org, places, plan, over } = await pastPlan({ shape: "rsvp" });
    await over();
    const again = await org.client.call("createPlan", { body: { ...tomorrowEvening(), repeatOfPlanId: plan.id, options: [places[0]!] } });
    expect(again.plan.status).toBe("locked");
    expect(again.plan.loop).toMatchObject({ shape: "rsvp", lockReason: "organiser_pick" });
    expect((await planRow(again.plan.id)).repeatOf).toBe(plan.id);
  });
});

describe("the three presets", () => {
  it("Dinner and Drinks need no occasion; \"I've picked, who's in?\" is shape D", async () => {
    const places = await seedPlaces(env, 3);
    const org = await signIn(env);
    const t = tomorrowEvening();
    const dinner = await org.client.call("createPlan", { body: { ...t, preset: "dinner", options: places } });
    expect(dinner.plan.occasion).toBe("dinner");
    expect(dinner.plan.loop).toMatchObject({ mode: "simple", shape: "pick_place" });
    const drinks = await org.client.call("createPlan", { body: { ...t, preset: "drinks" } });
    expect(drinks.plan.occasion).toBe("drinks");
    expect(drinks.plan.loop).toMatchObject({ mode: "simple", shape: "pick_place" });
    const picked = await org.client.call("createPlan", { body: { ...t, occasion: "birthday", preset: "picked", options: [places[0]!] } });
    expect(picked.plan.status).toBe("locked");
    expect(picked.plan.loop).toMatchObject({ shape: "rsvp", lockReason: "organiser_pick" });
    // The caller's own occasion wins over the preset's.
    expect((await org.client.call("createPlan", { body: { ...t, preset: "dinner", occasion: "brunch" } })).plan.occasion).toBe("brunch");
    // The other presets need to be told what the plan is for; "picked" needs its one place.
    await expectApiError(org.client.call("createPlan", { body: { ...t, preset: "picked" } }), 400);
    await expectApiError(org.client.call("createPlan", { body: { ...t, preset: "picked", occasion: "dinner" } }), 400);
  });
});

describe("a Crew's usual day", () => {
  it("the owner sets and clears it; it comes back on the Crew; members cannot", async () => {
    const { org, friends, crew } = await crewOf(1);
    expect(crew.usualDay).toBeNull();
    await expectApiError(friends[0]!.client.call("updateCrew", { params: { crewId: crew.id }, body: { usualDay: 4 } }), 403);
    const set = await org.client.call("updateCrew", { params: { crewId: crew.id }, body: { usualDay: 4 } });
    expect(set.crew).toMatchObject({ usualDay: 4, name: "Thursday crew" });
    expect((await friends[0]!.client.call("getCrew", { params: { crewId: crew.id } })).crew.usualDay).toBe(4);
    // A rename alone keeps the day and the timer.
    const renamed = await org.client.call("updateCrew", { params: { crewId: crew.id }, body: { name: "Thursdays" } });
    expect(renamed.crew).toMatchObject({ usualDay: 4, name: "Thursdays" });
    const open = await env.admin.sql`select 1 from public.job_timers where target_id = ${crew.id} and kind = 'weekly_prompt' and fired_at is null`;
    expect(open).toHaveLength(1);
    // Cleared: no day, no timer.
    const cleared = await org.client.call("updateCrew", { params: { crewId: crew.id }, body: { usualDay: null } });
    expect(cleared.crew.usualDay).toBeNull();
    const none = await env.admin.sql`select 1 from public.job_timers where target_id = ${crew.id} and kind = 'weekly_prompt' and fired_at is null`;
    expect(none).toHaveLength(0);
    // Not a weekday, and an empty change.
    await expectApiError(org.client.call("updateCrew", { params: { crewId: crew.id }, body: { usualDay: 8 } }), 400);
    await expectApiError(org.client.call("updateCrew", { params: { crewId: crew.id }, body: { usualDay: 0 } }), 400);
    await expectApiError(org.client.call("updateCrew", { params: { crewId: crew.id }, body: {} }), 400);
  });
});

describe("K23: the weekly prompt", () => {
  const openTimers = (crewId: string) => env.admin.sql<{ id: string; due: Date; version: number | null }[]>`
    select id, due_at as due, expected_version as version from public.job_timers
     where target_id = ${crewId} and kind = 'weekly_prompt' and fired_at is null order by due_at`;
  const prompts = (crewId: string) => env.admin.sql<{ userId: string }[]>`
    select user_id from public.notifications where type = 'crew_weekly_prompt' and payload->>'crewId' = ${crewId}`;
  const dueNow = (id: string) => env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where id = ${id}`;

  it("fires at 18:00 the day before the crew's usual day", async () => {
    const { crew } = await crewOf(1, 4); // Thursday
    const [t, ...rest] = await openTimers(crew.id);
    expect(rest).toHaveLength(0);
    expect(t!.version).toBe(4);
    // 18:00 Nairobi time (the crew has no city, so Nairobi's clock): 15:00 UTC, on a Wednesday.
    expect(t!.due.getUTCHours()).toBe(15);
    expect(t!.due.getUTCMinutes()).toBe(0);
    expect(t!.due.getUTCDay()).toBe(3);
    expect(t!.due.getTime()).toBeGreaterThan(Date.now());
    expect(t!.due.getTime() - Date.now()).toBeLessThanOrEqual(7 * 86_400_000);
    // It is the same time the rule gives, never a day other than the evening before.
    expect(t!.due.getTime()).toBe(nextWeeklyPrompt(4, Date.now(), "Africa/Nairobi"));
  });

  it("when due the worker tells each member once, and sets next week's prompt", async () => {
    const { org, friends, crew } = await crewOf(2, 5);
    const [t] = await openTimers(crew.id);
    await dueNow(t!.id);
    await env.worker.tick();
    const sent = await prompts(crew.id);
    expect(sent.map((s) => s.userId).sort()).toEqual([org.userId, ...friends.map((f) => f.userId)].sort());
    const [fired] = await env.admin.sql<{ firedAt: Date | null; result: string | null }[]>`select fired_at, result from public.job_timers where id = ${t!.id}`;
    expect(fired!.firedAt).not.toBeNull();
    expect(fired!.result).toBe("queued");
    // Next week's: one open timer, a week or less ahead, same weekday and hour.
    const next = await openTimers(crew.id);
    expect(next).toHaveLength(1);
    expect(next[0]!.id).not.toBe(t!.id);
    expect(next[0]!.due.getTime()).toBeGreaterThan(Date.now());
    expect(next[0]!.due.getUTCHours()).toBe(15);
    expect(next[0]!.due.getUTCDay()).toBe(4); // a Friday crew is prompted on the Thursday
    // A second tick sends nothing more.
    await env.worker.tick();
    expect(await prompts(crew.id)).toHaveLength(3);
  });

  it("does not fire with no usual day: no timer is made, and a stale one sends nothing and sets none", async () => {
    const { crew } = await crewOf(1); // no usual day
    expect(await openTimers(crew.id)).toHaveLength(0);
    // A leftover timer (for a day the owner has since cleared) is closed without sending or repeating.
    const [stale] = await env.admin.sql<{ id: string }[]>`
      insert into public.job_timers (kind, target_id, due_at, expected_version)
      values ('weekly_prompt', ${crew.id}, now() - interval '1 second', 4) returning id`;
    await env.worker.tick();
    expect(await prompts(crew.id)).toHaveLength(0);
    expect(await openTimers(crew.id)).toHaveLength(0);
    const [r] = await env.admin.sql<{ firedAt: Date | null }[]>`select fired_at from public.job_timers where id = ${stale!.id}`;
    expect(r!.firedAt).not.toBeNull();
  });

  it("a timer for an old usual day, or for a deleted Crew, sends nothing", async () => {
    const { crew } = await crewOf(1, 4);
    const [t] = await openTimers(crew.id);
    // The owner moved the day to Saturday and the old timer was somehow left: it is ignored.
    await env.admin.sql`update public.crews set usual_day = 6 where id = ${crew.id}`;
    await dueNow(t!.id);
    await env.worker.tick();
    expect(await prompts(crew.id)).toHaveLength(0);
    expect(await openTimers(crew.id)).toHaveLength(0);

    const other = await crewOf(1, 2);
    const [t2] = await openTimers(other.crew.id);
    await other.org.client.call("deleteCrew", { params: { crewId: other.crew.id } });
    await dueNow(t2!.id);
    await env.worker.tick();
    expect(await prompts(other.crew.id)).toHaveLength(0);
    expect(await openTimers(other.crew.id)).toHaveLength(0);
  });
});
