/**
 * Contract tests: start my own plan from this one (T14), "Leave the first plan?" when joining the
 * fork (R10) and the organiser's "then:" line (R9). Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

const named = async (first: string) => {
  const w = await signIn(env);
  await w.client.call("updateMe", { body: { firstName: first } });
  return w;
};

/** A group-loop Plan (Simple mode, 3 places) with an organiser called Zuri and friends who joined by the link. */
async function firstPlan(opts: { friends?: number; crew?: boolean } = {}) {
  const places = await seedPlaces(env, 3);
  const org = await named("Zuri");
  const friends: Who[] = [];
  for (let i = 0; i < (opts.friends ?? 2); i++) friends.push(await named(`Friend${i + 1}`));
  let crewId: string | undefined;
  if (opts.crew) {
    for (const f of friends) await f.client.call("follow", { params: { userId: org.userId } });
    crewId = (await org.client.call("createCrew", { body: { name: "Fork test crew", memberIds: friends.map((f) => f.userId) } })).crew.id;
  }
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: places, ...(crewId ? { crewId } : {}) },
  });
  if (!opts.crew) for (const f of friends) await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  return { org, friends, plan, places, crewId };
}

async function parentOf(planId: string): Promise<string | null> {
  const [r] = await env.admin.sql<{ parentPlanId: string | null }[]>`select parent_plan_id from public.plans where id = ${planId}`;
  return r!.parentPlanId;
}

async function inPlan(planId: string, userId: string): Promise<boolean> {
  const rows = await env.admin.sql`select 1 from public.plan_members where plan_id = ${planId} and user_id = ${userId}`;
  return rows.length > 0;
}

describe("start my own plan from this one (T14)", () => {
  it("a member's fork has parent_plan_id, the same crew and shape, the maker as organiser, and no picks or votes", async () => {
    const { org, friends, plan, places, crewId } = await firstPlan({ friends: 2, crew: true });
    const [maker, other] = friends;
    // Picks and a vote on the first plan, so "fresh" means something.
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    await maker!.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[0]!.id }, body: { value: "in" } });
    await other!.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[1]!.id }, body: { value: "in" } });
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { headCount: 5 } });

    const { plan: fork } = await maker!.client.call("forkPlan", { params: { planId: plan.id } });
    expect(await parentOf(fork.id)).toBe(plan.id);
    expect(fork.id).not.toBe(plan.id);
    expect(fork).toMatchObject({
      crewId, occasion: plan.occasion, planDate: plan.planDate, proposedWindow: plan.proposedWindow,
      organiserId: maker!.userId, myRole: "organiser", myState: "in", kind: "plan",
    });
    expect(fork.crewId).toBe(plan.crewId);
    expect(fork.loop).toMatchObject({ mode: "simple", shape: "pick_place", headCount: null, lockReason: null, decidedPitchId: null, slots: [], thenNote: null });
    // Its own link and keycode, and only the maker in it: nobody is invited by the fork itself.
    expect(fork.linkCode).not.toBe(plan.linkCode);
    expect(fork.keycode).not.toBe(plan.keycode);
    expect(fork.members.map((m) => m.userId)).toEqual([maker!.userId]);
    // No places, picks or votes came over.
    expect((await maker!.client.call("listPitches", { params: { planId: fork.id } })).pitches).toHaveLength(0);
    const votes = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where plan_id = ${fork.id}`;
    expect(votes[0]!.n).toBe(0);
    // The first plan did not change: same members, picks and votes.
    const first = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan;
    expect(first.members).toHaveLength(3);
    expect(first.loop!.headCount).toBe(5);
    const firstVotes = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where plan_id = ${plan.id}`;
    expect(firstVotes[0]!.n).toBe(2);
    expect(places).toHaveLength(3);
    // The cutoff and timers are the fork's own.
    expect(fork.loop!.cutoff).not.toBeNull();
    const timers = await env.admin.sql<{ kind: string }[]>`select kind from public.job_timers where target_id = ${fork.id} and fired_at is null order by kind`;
    expect(timers.map((t) => t.kind).filter((k) => k !== "plan_nudge")).toEqual(["plan_deadline", "plan_lock_confirm"]);
  });

  it("a person who came by the link, not in the crew, forks without the crew", async () => {
    const { plan, crewId, org } = await firstPlan({ friends: 1, crew: true });
    const walkIn = await named("Kito");
    // A link joiner is a member of the plan but not of the crew.
    await walkIn.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const { plan: fork } = await walkIn.client.call("forkPlan", { params: { planId: plan.id } });
    expect(crewId).toBeDefined();
    expect(fork.crewId).toBeNull();
    expect(await parentOf(fork.id)).toBe(plan.id);
    expect(org.userId).not.toBe(fork.organiserId);
  });

  it("a fork of a locked plan works; shape D becomes pick-a-place and a time-slots plan keeps its future slots", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const org = await named("Zuri");
    const t = tomorrowEvening();
    const rsvp = (await org.client.call("createPlan", { body: { occasion: "dinner", ...t, shape: "rsvp", options: [placeId!] } })).plan;
    expect(rsvp.status).toBe("locked");
    const f1 = await named("Friend1");
    await f1.client.call("joinPlan", { body: { linkCode: rsvp.linkCode! } });
    const forkOfRsvp = (await f1.client.call("forkPlan", { params: { planId: rsvp.id } })).plan;
    expect(forkOfRsvp.loop).toMatchObject({ shape: "pick_place", slots: [], decidedPitchId: null, lockReason: null });
    expect(forkOfRsvp.status).toBe("gathering");

    const place = (await seedPlaces(env, 1))[0]!;
    const slots = [`${t.planDate}T16:30:00.000Z`, `${t.planDate}T17:30:00.000Z`];
    const both = (await org.client.call("createPlan", { body: { occasion: "dinner", ...t, mode: "open", shape: "pick_both", options: [place], slots } })).plan;
    const forkOfBoth = (await org.client.call("forkPlan", { params: { planId: both.id } })).plan;
    expect(forkOfBoth.loop).toMatchObject({ mode: "open", shape: "pick_both" });
    expect(forkOfBoth.loop!.slots.map((s) => s.startsAt)).toEqual(slots);
    // The slots' answers and the place did not come over.
    expect((await org.client.call("listPitches", { params: { planId: forkOfBoth.id } })).pitches).toHaveLength(0);
    // Slots already over: nothing to copy, so it falls back to pick-a-place.
    await env.admin.sql`update public.plan_slots set starts_at = now() - interval '1 hour' * position where plan_id = ${both.id}`;
    const forkLate = (await org.client.call("forkPlan", { params: { planId: both.id } })).plan;
    expect(forkLate.loop).toMatchObject({ mode: "open", shape: "pick_place", slots: [] });
  });

  it("only an approved member of a live plan can fork it", async () => {
    const { org, friends, plan } = await firstPlan({ friends: 1 });
    const outsider = await named("Outsider");
    await expectApiError(outsider.client.call("forkPlan", { params: { planId: plan.id } }), 404);
    // Someone who asked to join and is not let in yet is not a member.
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { settings: { approvalNeeded: true } } });
    const pending = await named("Pending");
    expect((await pending.client.call("joinPlan", { body: { linkCode: plan.linkCode! } })).joinApproved).toBe(false);
    await expectApiError(pending.client.call("forkPlan", { params: { planId: plan.id } }), 404);
    // A web guest cannot start a plan.
    const guest = await signIn(env, { guest: "Halima" });
    await expectApiError(guest.client.call("forkPlan", { params: { planId: plan.id } }), 403, "guest_not_allowed");
    // A member can; nothing was made by the refusals above.
    const made = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plans where parent_plan_id = ${plan.id}`;
    expect(made[0]!.n).toBe(0);
    await friends[0]!.client.call("forkPlan", { params: { planId: plan.id } });
  });

  it("a cancelled, expired or happened plan cannot be forked", async () => {
    const { org, friends, plan } = await firstPlan({ friends: 1 });
    await org.client.call("cancelPlan", { params: { planId: plan.id } });
    await expectApiError(friends[0]!.client.call("forkPlan", { params: { planId: plan.id } }), 409, "plan_closed");
    for (const status of ["expired", "happened"]) {
      const next = await firstPlan({ friends: 1 });
      await env.admin.sql`update public.plans set status = ${status} where id = ${next.plan.id}`;
      await expectApiError(next.friends[0]!.client.call("forkPlan", { params: { planId: next.plan.id } }), 409, "plan_closed");
    }
    const made = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plans where parent_plan_id = ${plan.id}`;
    expect(made[0]!.n).toBe(0);
  });
});

describe("joining a fork asks to leave the first plan (R10)", () => {
  async function withFork() {
    const base = await firstPlan({ friends: 2 });
    const maker = await named("Maker");
    await maker.client.call("joinPlan", { body: { linkCode: base.plan.linkCode! } });
    const { plan: fork } = await maker.client.call("forkPlan", { params: { planId: base.plan.id } });
    return { ...base, maker, fork, joiner: base.friends[0]!, other: base.friends[1]! };
  }

  it("with no answer: changes nothing and asks, naming the first organiser's first name", async () => {
    const { plan, fork, joiner } = await withFork();
    const r = await joiner.client.call("joinPlan", { body: { linkCode: fork.linkCode! } });
    expect(r).toMatchObject({ planId: fork.id, joinApproved: false, leaveFirstQuestion: { firstPlanId: plan.id, firstOrganiserFirstName: "Zuri", approvalNeeded: false } });
    expect(await inPlan(plan.id, joiner.userId)).toBe(true);
    expect(await inPlan(fork.id, joiner.userId)).toBe(false);
    // By keycode too, and asking twice is the same.
    const k = await joiner.client.call("joinPlan", { body: { keycode: fork.keycode! } });
    expect(k.leaveFirstQuestion?.firstPlanId).toBe(plan.id);
    expect(await inPlan(fork.id, joiner.userId)).toBe(false);
  });

  it("yes: leaves the first plan and joins the fork together", async () => {
    const { org, plan, fork, joiner, other, maker } = await withFork();
    const r = await joiner.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: true } });
    expect(r).toMatchObject({ planId: fork.id, joinApproved: true, state: "in" });
    expect(r.leaveFirstQuestion ?? null).toBeNull();
    expect(await inPlan(plan.id, joiner.userId)).toBe(false);
    expect(await inPlan(fork.id, joiner.userId)).toBe(true);
    // Leaving is not being removed: no plan_removals row, so they can come back by the link.
    const removals = await env.admin.sql`select 1 from public.plan_removals where plan_id = ${plan.id} and user_id = ${joiner.userId}`;
    expect(removals).toHaveLength(0);
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.members.map((m) => m.userId).sort())
      .toEqual([org.userId, other.userId, maker.userId].sort());
    expect((await joiner.client.call("getPlan", { params: { planId: fork.id } })).plan.members).toHaveLength(2);
    expect((await joiner.client.call("joinPlan", { body: { linkCode: plan.linkCode! } })).joinApproved).toBe(true);
  });

  it("no: refuses the join and leaves both plans as they were", async () => {
    const { plan, fork, joiner } = await withFork();
    await expectApiError(joiner.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: false } }), 409, "conflict");
    expect(await inPlan(plan.id, joiner.userId)).toBe(true);
    expect(await inPlan(fork.id, joiner.userId)).toBe(false);
  });

  it("when the fork needs approval, yes is refused and nobody is ever in neither plan", async () => {
    const { plan, fork, joiner, other, maker } = await withFork();
    await maker.client.call("updatePlan", { params: { planId: fork.id }, body: { settings: { approvalNeeded: true } } });
    const requests = async () =>
      (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.notifications where type = 'plan_join_request' and (payload->>'planId') = ${fork.id}`)[0]!.n;
    const stays = async (who: Who) => {
      expect(await inPlan(plan.id, who.userId)).toBe(true);
      expect(await inPlan(fork.id, who.userId)).toBe(false);
      const rows = await env.admin.sql`select 1 from public.plan_members where plan_id = ${fork.id} and user_id = ${who.userId}`;
      expect(rows).toHaveLength(0);
    };
    // No answer: the question, and nothing changes.
    const ask = await joiner.client.call("joinPlan", { body: { linkCode: fork.linkCode! } });
    expect(ask.leaveFirstQuestion).toMatchObject({ firstPlanId: plan.id, approvalNeeded: true });
    await stays(joiner);
    // No: refused, nothing changes.
    await expectApiError(joiner.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: false } }), 409, "conflict");
    await stays(joiner);
    // Yes: refused with a plain message, nothing changes, no request is filed. Asking again is the same,
    // so an organiser who declines or never answers cannot leave the person in neither plan.
    for (let i = 0; i < 2; i++) {
      await expectApiError(joiner.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: true } }), 409, "conflict");
      await stays(joiner);
    }
    expect(await requests()).toBe(0);
    // The organiser removing them from the fork changes nothing about the first plan.
    await maker.client.call("removeMember", { params: { planId: fork.id, userId: joiner.userId } }).catch(() => undefined);
    await stays(joiner);
    // Someone who is not in the first plan can still ask to join and wait for approval.
    const newcomer = await named("Newcomer");
    const r = await newcomer.client.call("joinPlan", { body: { linkCode: fork.linkCode! } });
    expect(r).toMatchObject({ planId: fork.id, joinApproved: false, state: "in" });
    expect(await requests()).toBe(1);
    expect(await inPlan(plan.id, other.userId)).toBe(true);
  });

  it("a join refused for another reason leaves the person in the first plan", async () => {
    const { org, plan, maker, fork, joiner, other } = await withFork();
    const stays = async (who: Who) => {
      expect(await inPlan(plan.id, who.userId)).toBe(true);
      expect(await inPlan(fork.id, who.userId)).toBe(false);
    };
    // Removed from the fork by its organiser.
    await env.admin.sql`insert into public.plan_removals (plan_id, user_id, removed_by) values (${fork.id}, ${joiner.userId}, ${maker.userId})`;
    await expectApiError(joiner.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: true } }), 403);
    await stays(joiner);
    // Blocked by the fork's organiser.
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${maker.userId}, ${other.userId})`;
    await expectApiError(other.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: true } }), 404);
    await stays(other);
    // Link switched off.
    await env.admin.sql`delete from public.blocks where blocker_id = ${maker.userId}`;
    await maker.client.call("updatePlan", { params: { planId: fork.id }, body: { settings: { anyoneWithLink: false } } });
    await expectApiError(other.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: true } }), 403);
    await stays(other);
    // Full.
    await maker.client.call("updatePlan", { params: { planId: fork.id }, body: { settings: { anyoneWithLink: true } } });
    const filler = await named("Filler");
    await filler.client.call("joinPlan", { body: { linkCode: fork.linkCode! } });
    await env.admin.sql`update public.plans set max_members = 2 where id = ${fork.id}`;
    await expectApiError(other.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: true } }), 409, "plan_full");
    await stays(other);
    // Even with no answer, a refused join gets the refusal, not the question.
    await expectApiError(other.client.call("joinPlan", { body: { linkCode: fork.linkCode! } }), 409, "plan_full");
    // The fork is closed.
    await env.admin.sql`update public.plans set max_members = 40 where id = ${fork.id}`;
    await maker.client.call("cancelPlan", { params: { planId: fork.id } });
    await expectApiError(other.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: true } }), 409, "plan_closed");
    await stays(other);
    expect(org.userId).toBeDefined();
  });

  it("when the person leaving organised the first plan, it gets a new organiser by the removeMember rule", async () => {
    const { org, plan, friends } = await firstPlan({ friends: 2 });
    const maker = friends[0]!;
    const { plan: fork } = await maker.client.call("forkPlan", { params: { planId: plan.id } });
    // The organiser (Zuri) joins the fork and says yes. The earliest member who is in takes over.
    const r = await org.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: true } });
    expect(r.joinApproved).toBe(true);
    const [row] = await env.admin.sql<{ organiserId: string | null; status: string }[]>`select organiser_id, status from public.plans where id = ${plan.id}`;
    expect(row!.organiserId).toBe(friends[0]!.userId);
    expect(row!.status).not.toBe("cancelled");
    const roles = await env.admin.sql<{ userId: string; role: string }[]>`select user_id, role from public.plan_members where plan_id = ${plan.id} order by created_at, user_id`;
    expect(roles).toEqual([{ userId: friends[0]!.userId, role: "organiser" }, { userId: friends[1]!.userId, role: "member" }]);
    expect(await inPlan(plan.id, org.userId)).toBe(false);

    // The same rule as a plain "leave": the organiser leaves another plan and the same member is picked.
    const again = await firstPlan({ friends: 2 });
    await again.org.client.call("removeMember", { params: { planId: again.plan.id, userId: again.org.userId } });
    const [viaLeave] = await env.admin.sql<{ organiserId: string }[]>`select organiser_id from public.plans where id = ${again.plan.id}`;
    expect(viaLeave!.organiserId).toBe(again.friends[0]!.userId);
  });

  it("someone who is not in the first plan joins the fork with no question", async () => {
    const { fork, plan } = await withFork();
    const newcomer = await named("Newcomer");
    const r = await newcomer.client.call("joinPlan", { body: { linkCode: fork.linkCode! } });
    expect(r).toMatchObject({ planId: fork.id, joinApproved: true, state: "in" });
    expect(r.leaveFirstQuestion ?? null).toBeNull();
    expect(await inPlan(plan.id, newcomer.userId)).toBe(false);
    // An answer from someone not in the first plan changes nothing about the first plan.
    const another = await named("Another");
    const yes = await another.client.call("joinPlan", { body: { linkCode: fork.linkCode!, leaveFirst: false } });
    expect(yes.joinApproved).toBe(true);
    // Someone who already left the first plan, or whose first plan is over, is not asked either.
    const ended = await withFork();
    await env.admin.sql`update public.plans set status = 'happened' where id = ${ended.plan.id}`;
    const r2 = await ended.joiner.client.call("joinPlan", { body: { linkCode: ended.fork.linkCode! } });
    expect(r2.joinApproved).toBe(true);
    expect(r2.leaveFirstQuestion ?? null).toBeNull();
  });

  it("a member already in the fork just gets their place back, with no question", async () => {
    const { fork, maker } = await withFork();
    const r = await maker.client.call("joinPlan", { body: { linkCode: fork.linkCode! } });
    expect(r).toMatchObject({ planId: fork.id, joinApproved: true, state: "in" });
    expect(r.leaveFirstQuestion ?? null).toBeNull();
  });
});

describe('the "then:" line (R9)', () => {
  it("is saved, at most 200 characters, can be cleared, and shows on the card", async () => {
    const { org, friends, plan } = await firstPlan({ friends: 1 });
    const line = "then drinks at the rooftop, about 10pm";
    const set = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: line } });
    expect(set.plan.loop!.thenNote).toBe(line);
    // Members see it on the card.
    expect((await friends[0]!.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.thenNote).toBe(line);
    expect(set.plan.version).toBeGreaterThan(plan.version);

    // 200 is fine, 201 is not; the line was not changed by the refusal.
    const long = "x".repeat(200);
    expect((await org.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: long } })).plan.loop!.thenNote).toBe(long);
    await expectApiError(org.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: "x".repeat(201) } }), 400);
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.thenNote).toBe(long);

    // Cleared with null, and with an empty line.
    expect((await org.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: null } })).plan.loop!.thenNote).toBeNull();
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: line } });
    expect((await org.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: "   " } })).plan.loop!.thenNote).toBeNull();
    const [row] = await env.admin.sql<{ thenNote: string | null }[]>`select then_note from public.plans where id = ${plan.id}`;
    expect(row!.thenNote).toBeNull();
  });

  it("only the organiser can change it", async () => {
    const { org, friends, plan } = await firstPlan({ friends: 2 });
    await expectApiError(friends[0]!.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: "then pizza" } }), 403);
    const outsider = await named("Outsider");
    await expectApiError(outsider.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: "then pizza" } }), 404);
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: "then pizza" } });
    // A co-organiser is not the organiser.
    await env.admin.sql`update public.plan_members set role = 'co_organiser' where plan_id = ${plan.id} and user_id = ${friends[0]!.userId}`;
    await env.admin.sql`update public.plans set co_organiser_id = ${friends[0]!.userId} where id = ${plan.id}`;
    await expectApiError(friends[0]!.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: "then tacos" } }), 403);
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.thenNote).toBe("then pizza");
  });

  it("can be set after the plan is locked, not after it is closed, and is for group-loop plans only", async () => {
    const { org, plan } = await firstPlan({ friends: 1 });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitches[0]!.id, how: "pick" } } });
    const locked = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan;
    expect(locked.status).toBe("locked");
    const r = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: "then dessert" } });
    expect(r.plan.loop).toMatchObject({ thenNote: "then dessert", lockReason: "organiser_pick" });
    await org.client.call("cancelPlan", { params: { planId: plan.id } });
    await expectApiError(org.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: "then nothing" } }), 409, "plan_closed");

    const old = (await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening() } })).plan;
    expect(old.loop).toBeNull();
    await expectApiError(org.client.call("updatePlan", { params: { planId: old.id }, body: { thenNote: "then food" } }), 400);
  });

  it("a fork starts with no line, and the first plan's line stays on the first plan", async () => {
    const { org, friends, plan } = await firstPlan({ friends: 1 });
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { thenNote: "then drinks at the rooftop" } });
    const { plan: fork } = await friends[0]!.client.call("forkPlan", { params: { planId: plan.id } });
    expect(fork.loop!.thenNote).toBeNull();
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.thenNote).toBe("then drinks at the rooftop");
  });
});
