/** Contract tests: the Crew invite link (plg3c). Made-up people only. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Person = Awaited<ReturnType<typeof signIn>>;

async function crewOf(owner: Person, name = "Link crew") {
  return (await owner.client.call("createCrew", { body: { name } })).crew;
}

async function memberCount(crewId: string): Promise<number> {
  const [r] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.crew_members where crew_id = ${crewId}`;
  return r!.n;
}

describe("crew link: make and join", () => {
  it("the owner makes a link and a signed-in person joins by it", async () => {
    const owner = await signIn(env);
    const guest = await signIn(env);
    const crew = await crewOf(owner);

    // No link yet.
    expect((await owner.client.call("getCrewLink", { params: { crewId: crew.id } })).link).toBeNull();

    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    expect(link).not.toBeNull();
    expect(link!.code).toMatch(/^[A-Za-z0-9_-]{10,32}$/);
    expect((await owner.client.call("getCrewLink", { params: { crewId: crew.id } })).link!.code).toBe(link!.code);
    // Making it again returns the live one; it does not replace it.
    expect((await owner.client.call("makeCrewLink", { params: { crewId: crew.id } })).link!.code).toBe(link!.code);

    // A stranger can't see the Crew until they join.
    await expectApiError(guest.client.call("getCrew", { params: { crewId: crew.id } }), 404);
    const joined = await guest.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
    expect(joined).toEqual({ crewId: crew.id, alreadyMember: false });

    const seen = (await guest.client.call("getCrew", { params: { crewId: crew.id } })).crew;
    expect(seen.myRole).toBe("member");
    expect(seen.members.map((m) => m.userId).sort()).toEqual([owner.userId, guest.userId].sort());
    expect((await guest.client.call("listCrews")).crews).toEqual([{ id: crew.id, name: "Link crew", memberCount: 2, myRole: "member" }]);
  });

  it("joining needs sign-in, and a full account (not a web guest)", async () => {
    const owner = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });

    await expectApiError(caller(env).client.call("joinCrewByLink", { body: { linkCode: link!.code } }), 401);
    const webGuest = await signIn(env, { guest: "Guest" });
    await expectApiError(webGuest.client.call("joinCrewByLink", { body: { linkCode: link!.code } }), 403);
    expect(await memberCount(crew.id)).toBe(1);
  });

  it("a code that does not exist, has the wrong shape, or belongs to a deleted Crew refuses", async () => {
    const owner = await signIn(env);
    const guest = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });

    await expectApiError(guest.client.call("joinCrewByLink", { body: { linkCode: "NoSuchCode1" } }), 404);
    await expectApiError(guest.client.call("joinCrewByLink", { body: { linkCode: "short" } }), 400);
    await owner.client.call("deleteCrew", { params: { crewId: crew.id } });
    await expectApiError(guest.client.call("joinCrewByLink", { body: { linkCode: link!.code } }), 404);
  });

  it("someone the owner blocked (or who blocked the owner) gets the same answer as an expired link", async () => {
    const owner = await signIn(env);
    const blocked = await signIn(env);
    const blocker = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${owner.userId}, ${blocked.userId}), (${blocker.userId}, ${owner.userId})`;

    await expectApiError(blocked.client.call("joinCrewByLink", { body: { linkCode: link!.code } }), 404);
    await expectApiError(blocker.client.call("joinCrewByLink", { body: { linkCode: link!.code } }), 404);
    expect(await memberCount(crew.id)).toBe(1);
  });
});

describe("crew link: turn off and remake", () => {
  it("a turned-off link refuses, and remaking gives a new code", async () => {
    const owner = await signIn(env);
    const early = await signIn(env);
    const late = await signIn(env);
    const afterRemake = await signIn(env);
    const crew = await crewOf(owner);
    const first = (await owner.client.call("makeCrewLink", { params: { crewId: crew.id } })).link!;
    await early.client.call("joinCrewByLink", { body: { linkCode: first.code } });

    // Turn off: the code stops working at once; people already in stay in.
    expect(await owner.client.call("turnOffCrewLink", { params: { crewId: crew.id } })).toEqual({ ok: true });
    expect((await owner.client.call("getCrewLink", { params: { crewId: crew.id } })).link).toBeNull();
    await expectApiError(late.client.call("joinCrewByLink", { body: { linkCode: first.code } }), 404);
    expect((await early.client.call("getCrew", { params: { crewId: crew.id } })).crew.myRole).toBe("member");
    // Turning off twice is fine.
    expect(await owner.client.call("turnOffCrewLink", { params: { crewId: crew.id } })).toEqual({ ok: true });

    // Making a link again gives a new code; the turned-off one never comes back.
    const second = (await owner.client.call("makeCrewLink", { params: { crewId: crew.id } })).link!;
    expect(second.code).not.toBe(first.code);
    await expectApiError(late.client.call("joinCrewByLink", { body: { linkCode: first.code } }), 404);

    // Remake: a new code at once, and the one before stops.
    const third = (await owner.client.call("remakeCrewLink", { params: { crewId: crew.id } })).link!;
    expect(new Set([first.code, second.code, third.code]).size).toBe(3);
    await expectApiError(late.client.call("joinCrewByLink", { body: { linkCode: second.code } }), 404);
    expect((await owner.client.call("getCrewLink", { params: { crewId: crew.id } })).link!.code).toBe(third.code);
    await afterRemake.client.call("joinCrewByLink", { body: { linkCode: third.code } });
    expect(await memberCount(crew.id)).toBe(3);

    // The database keeps every code, one live: nothing is reused.
    const rows = await env.admin.sql<{ code: string; live: boolean }[]>`
      select code, revoked_at is null as live from public.crew_invite_links where crew_id = ${crew.id} order by created_at`;
    expect(rows.map((r) => r.code)).toEqual([first.code, second.code, third.code]);
    expect(rows.map((r) => r.live)).toEqual([false, false, true]);
  });

  it("remaking a Crew that has no link just makes one", async () => {
    const owner = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("remakeCrewLink", { params: { crewId: crew.id } });
    expect(link!.code).toMatch(/^[A-Za-z0-9_-]{10,32}$/);
  });
});

describe("crew link: a Crew with no working owner", () => {
  it("refuses when the owner's account is leaving, suspended or deleted, since nobody could turn the link off", async () => {
    const owner = await signIn(env);
    const member = await signIn(env);
    const late = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    await member.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
    const body = { linkCode: link!.code };

    await env.admin.sql`update public.users set status = 'suspended' where id = ${owner.userId}`;
    await expectApiError(late.client.call("joinCrewByLink", { body }), 404);
    await env.admin.sql`update public.users set status = 'active', deleted_at = now() + interval '13 days' where id = ${owner.userId}`;
    await expectApiError(late.client.call("joinCrewByLink", { body }), 404);
    // A deleted account takes its membership with it and no one is promoted.
    await env.admin.sql`delete from public.crew_members where crew_id = ${crew.id} and user_id = ${owner.userId}`;
    await expectApiError(late.client.call("joinCrewByLink", { body }), 404);
    expect(await memberCount(crew.id)).toBe(1);
  });
});

describe("crew link: guessing", () => {
  it("each account gets 30 tries an hour, misses included", async () => {
    const owner = await signIn(env);
    const guesser = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    for (let i = 0; i < 30; i++) {
      await expectApiError(guesser.client.call("joinCrewByLink", { body: { linkCode: "NoSuchCode1" } }), 404);
    }
    // The right code is refused too once the tries are used up.
    await expectApiError(guesser.client.call("joinCrewByLink", { body: { linkCode: link!.code } }), 429);
    expect(await memberCount(crew.id)).toBe(1);
  });
});

describe("crew link: who may change it", () => {
  it("a non-owner cannot see, make, turn off or remake the link", async () => {
    const owner = await signIn(env);
    const member = await signIn(env);
    const stranger = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    await member.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
    const params = { crewId: crew.id };

    // A member of the Crew is refused (403); someone outside it does not learn the Crew exists (404).
    await expectApiError(member.client.call("getCrewLink", { params }), 403);
    await expectApiError(member.client.call("makeCrewLink", { params }), 403);
    await expectApiError(member.client.call("turnOffCrewLink", { params }), 403);
    await expectApiError(member.client.call("remakeCrewLink", { params }), 403);
    await expectApiError(stranger.client.call("getCrewLink", { params }), 404);
    await expectApiError(stranger.client.call("makeCrewLink", { params }), 404);
    await expectApiError(stranger.client.call("turnOffCrewLink", { params }), 404);
    await expectApiError(stranger.client.call("remakeCrewLink", { params }), 404);

    // Nothing changed: the same code is still the live one and still works.
    expect((await owner.client.call("getCrewLink", { params })).link!.code).toBe(link!.code);
    const another = await signIn(env);
    expect((await another.client.call("joinCrewByLink", { body: { linkCode: link!.code } })).alreadyMember).toBe(false);
  });

  it("when the owner leaves, the next owner controls the link", async () => {
    const owner = await signIn(env);
    const next = await signIn(env);
    const crew = await crewOf(owner);
    const first = (await owner.client.call("makeCrewLink", { params: { crewId: crew.id } })).link!;
    await next.client.call("joinCrewByLink", { body: { linkCode: first.code } });
    await expectApiError(next.client.call("remakeCrewLink", { params: { crewId: crew.id } }), 403);

    await owner.client.call("removeCrewMember", { params: { crewId: crew.id, userId: owner.userId } });
    await expectApiError(owner.client.call("getCrewLink", { params: { crewId: crew.id } }), 404);
    const second = (await next.client.call("remakeCrewLink", { params: { crewId: crew.id } })).link!;
    expect(second.code).not.toBe(first.code);
  });
});

describe("crew link: size cap and joining twice", () => {
  it("a member now blocked with someone in the Crew gets the expired answer, not 'already a member'", async () => {
    const owner = await signIn(env);
    const guest = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    const body = { linkCode: link!.code };
    await guest.client.call("joinCrewByLink", { body });
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${owner.userId}, ${guest.userId})`;
    await expectApiError(guest.client.call("joinCrewByLink", { body }), 404);
  });

  it("joining twice does not add twice, even at the same moment", async () => {
    const owner = await signIn(env);
    const guest = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    const body = { linkCode: link!.code };

    expect(await guest.client.call("joinCrewByLink", { body })).toEqual({ crewId: crew.id, alreadyMember: false });
    expect(await guest.client.call("joinCrewByLink", { body })).toEqual({ crewId: crew.id, alreadyMember: true });
    expect(await memberCount(crew.id)).toBe(2);

    const racer = await signIn(env);
    const results = await Promise.all([1, 2, 3, 4].map(() => racer.client.call("joinCrewByLink", { body })));
    expect(results.filter((r) => !r.alreadyMember)).toHaveLength(1);
    expect(await memberCount(crew.id)).toBe(3);
    // The owner opening their own link adds nothing either.
    expect((await owner.client.call("joinCrewByLink", { body })).alreadyMember).toBe(true);
    expect(await memberCount(crew.id)).toBe(3);
  });

  it("a full Crew refuses a join, and the last seat goes to only one of two people", async () => {
    const owner = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    const body = { linkCode: link!.code };

    // 38 more people make 39 of the 40 seats.
    const fillers: Person[] = [];
    for (let i = 0; i < 38; i++) fillers.push(await signIn(env));
    await env.admin.sql`
      insert into public.crew_members (crew_id, user_id, role)
      select ${crew.id}, u, 'member' from unnest(${fillers.map((f) => f.userId)}::uuid[]) as u`;
    expect(await memberCount(crew.id)).toBe(39);

    // Two people reach for the last seat together: one gets it, the other is refused.
    const a = await signIn(env);
    const b = await signIn(env);
    const outcomes = await Promise.allSettled([a.client.call("joinCrewByLink", { body }), b.client.call("joinCrewByLink", { body })]);
    expect(outcomes.filter((o) => o.status === "fulfilled")).toHaveLength(1);
    const refused = outcomes.find((o) => o.status === "rejected") as PromiseRejectedResult;
    expect(refused.reason).toMatchObject({ status: 409 });
    expect(await memberCount(crew.id)).toBe(40);

    // Now it is full: a new person is refused, with a plain message, and nothing is added.
    const late = await signIn(env);
    const err = await expectApiError(late.client.call("joinCrewByLink", { body }), 409);
    expect(err.message).toBe("This Crew is full (40 people).");
    expect(await memberCount(crew.id)).toBe(40);
    // Someone already in is not turned away because the Crew is full.
    expect((await fillers[0]!.client.call("joinCrewByLink", { body })).alreadyMember).toBe(true);
    // The owner can still turn off and remake the link of a full Crew.
    expect((await owner.client.call("remakeCrewLink", { params: { crewId: crew.id } })).link!.code).not.toBe(link!.code);
  });
});

describe("crew link: joining by link is not 'someone you know' (review 1, major 1)", () => {
  const planWindow = { proposedWindow: { start: "2099-01-01T18:00:00Z", end: "2099-01-01T20:00:00Z" }, planDate: "2099-01-01" };

  it("a stranger who joined by link cannot add a member to a new Crew", async () => {
    const owner = await signIn(env);
    const handAdded = await signIn(env);
    const stranger = await signIn(env);
    const crew = await crewOf(owner);
    await env.admin.sql`insert into public.crew_members (crew_id, user_id, role) values (${crew.id}, ${handAdded.userId}, 'member')`;
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });

    // Before joining: refused. After joining by link: still refused (a shared Crew by link is not enough).
    await expectApiError(stranger.client.call("createCrew", { body: { name: "Mine", memberIds: [handAdded.userId] } }), 400);
    await stranger.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
    await expectApiError(stranger.client.call("createCrew", { body: { name: "Mine", memberIds: [handAdded.userId] } }), 400);
    await expectApiError(stranger.client.call("createCrew", { body: { name: "Mine", memberIds: [owner.userId] } }), 400);

    // Nor a Crew add, nor a Plan invite.
    const own = await crewOf(stranger, "Stranger crew");
    await expectApiError(stranger.client.call("addCrewMember", { params: { crewId: own.id }, body: { userId: handAdded.userId } }), 400);
    await expectApiError(stranger.client.call("createPlan", { body: { occasion: "dinner", ...planWindow, memberIds: [handAdded.userId] } }), 400);
    // And the other way round: the member cannot pull the stranger in either.
    await expectApiError(owner.client.call("createCrew", { body: { name: "Back", memberIds: [stranger.userId] } }), 400);
  });

  it("a follow still counts for someone who joined by link", async () => {
    const owner = await signIn(env);
    const guest = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    await guest.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
    // canInvite(guest, owner): the invitee (owner) must follow the inviter (guest).
    await env.admin.sql`insert into public.follows (follower_id, followed_id) values (${owner.userId}, ${guest.userId})`;
    const made = await guest.client.call("createCrew", { body: { name: "Followed", memberIds: [owner.userId] } });
    expect(made.crew.members.map((m) => m.userId).sort()).toEqual([guest.userId, owner.userId].sort());
  });
});

describe("crew link: a Plan for the whole Crew (review 2, finding 1)", () => {
  const planWindow = { proposedWindow: { start: "2099-01-01T18:00:00Z", end: "2099-01-01T20:00:00Z" }, planDate: "2099-01-01" };

  async function planMembers(planId: string): Promise<string[]> {
    const rows = await env.admin.sql<{ userId: string }[]>`select user_id from public.plan_members where plan_id = ${planId}`;
    return rows.map((r) => r.userId).sort();
  }
  async function plansBy(organiser: Person): Promise<number> {
    const [r] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plans where organiser_id = ${organiser.userId}`;
    return r!.n;
  }
  /** A Crew with its owner, one member added by hand and `joiners` people who joined by the link. */
  async function mixedCrew(joiners: number) {
    const owner = await signIn(env);
    const handAdded = await signIn(env);
    const crew = await crewOf(owner);
    await env.admin.sql`insert into public.crew_members (crew_id, user_id, role) values (${crew.id}, ${handAdded.userId}, 'member')`;
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    const linked: Person[] = [];
    for (let i = 0; i < joiners; i++) {
      const p = await signIn(env);
      await p.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
      linked.push(p);
    }
    return { owner, handAdded, crew, linked };
  }

  it("a Plan for the whole Crew includes people who joined by link", async () => {
    const { owner, handAdded, crew, linked } = await mixedCrew(2);
    const everyone = [owner, handAdded, ...linked].map((p) => p.userId).sort();

    // The owner's Plan for the Crew invites everyone, link joiners too.
    const byOwner = (await owner.client.call("createPlan", { body: { occasion: "dinner", ...planWindow, crewId: crew.id } })).plan;
    expect(await planMembers(byOwner.id)).toEqual(everyone);
    const states = await env.admin.sql<{ userId: string; state: string }[]>`
      select user_id, state from public.plan_members where plan_id = ${byOwner.id} and user_id <> ${owner.userId}`;
    expect(states.every((s) => s.state === "invited")).toBe(true);
    const [note] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.notifications where user_id = ${linked[0]!.userId} and type = 'plan_invite'
         and payload ->> 'planId' = ${byOwner.id}`;
    expect(note!.n).toBe(1);

    // A member added by hand may start one too.
    const byHand = (await handAdded.client.call("createPlan", { body: { occasion: "drinks", ...planWindow, crewId: crew.id } })).plan;
    expect(await planMembers(byHand.id)).toEqual(everyone);
  });

  it("a blocked pair is skipped and the Plan is still made", async () => {
    const { owner, handAdded, crew, linked } = await mixedCrew(3);
    const [fine, blockedByOwner, blocksOwner] = linked as [Person, Person, Person];
    // Blocks made after they joined: the owner blocked one, another blocked the owner.
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id)
                        values (${owner.userId}, ${blockedByOwner.userId}), (${blocksOwner.userId}, ${owner.userId})`;

    const { plan } = await owner.client.call("createPlan", { body: { occasion: "dinner", ...planWindow, crewId: crew.id } });
    expect(await planMembers(plan.id)).toEqual([owner, handAdded, fine].map((p) => p.userId).sort());

    // Naming a blocked Crew member by hand as well still leaves them out, and the Plan is made.
    const again = await owner.client.call("createPlan", {
      body: { occasion: "drinks", ...planWindow, crewId: crew.id, memberIds: [blockedByOwner.userId] } });
    expect(await planMembers(again.plan.id)).toEqual([owner, handAdded, fine].map((p) => p.userId).sort());
    const [notes] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.notifications where user_id = any(${[blockedByOwner.userId, blocksOwner.userId]}::uuid[])
         and type = 'plan_invite'`;
    expect(notes!.n).toBe(0);
  });

  it("a link joiner cannot start a whole-Crew Plan", async () => {
    const { owner, crew, linked } = await mixedCrew(1);
    const joiner = linked[0]!;
    const err = await expectApiError(joiner.client.call("createPlan", { body: { occasion: "dinner", ...planWindow, crewId: crew.id } }), 403);
    expect(err.message).toBe("Ask the Crew's owner to start a Plan for everyone, or pick people yourself.");
    expect(await plansBy(joiner)).toBe(0);
    // Someone outside the Crew still gets "No such Crew."
    const outsider = await signIn(env);
    await expectApiError(outsider.client.call("createPlan", { body: { occasion: "dinner", ...planWindow, crewId: crew.id } }), 404);

    // A link joiner who becomes the owner (the owner left) may.
    const solo = await crewOf(owner, "Solo");
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: solo.id } });
    await joiner.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
    const third = await signIn(env);
    await third.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
    await owner.client.call("removeCrewMember", { params: { crewId: solo.id, userId: owner.userId } });
    expect((await joiner.client.call("getCrew", { params: { crewId: solo.id } })).crew.myRole).toBe("owner");
    const { plan } = await joiner.client.call("createPlan", { body: { occasion: "dinner", ...planWindow, crewId: solo.id } });
    expect(await planMembers(plan.id)).toEqual([joiner.userId, third.userId].sort());
  });

  // The group-loop path (a body with a preset, mode or shape) is a second path to the same rule.
  it("a group-loop Plan for the whole Crew includes people who joined by link", async () => {
    const { owner, handAdded, crew, linked } = await mixedCrew(2);
    const everyone = [owner, handAdded, ...linked].map((p) => p.userId).sort();

    const byOwner = (await owner.client.call("createPlan", { body: { occasion: "dinner", ...planWindow, preset: "simple", crewId: crew.id } })).plan;
    expect(await planMembers(byOwner.id)).toEqual(everyone);
    const [note] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.notifications where user_id = ${linked[0]!.userId} and type = 'plan_invite'
         and payload ->> 'planId' = ${byOwner.id}`;
    expect(note!.n).toBe(1);

    // A member added by hand may start one too.
    const byHand = (await handAdded.client.call("createPlan", {
      body: { occasion: "drinks", ...planWindow, mode: "simple", shape: "pick_place", crewId: crew.id } })).plan;
    expect(await planMembers(byHand.id)).toEqual(everyone);
  });

  it("a group-loop Plan skips a blocked pair and is still made", async () => {
    const { owner, handAdded, crew, linked } = await mixedCrew(3);
    const [fine, blockedByOwner, blocksOwner] = linked as [Person, Person, Person];
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id)
                        values (${owner.userId}, ${blockedByOwner.userId}), (${blocksOwner.userId}, ${owner.userId})`;
    const { plan } = await owner.client.call("createPlan", { body: { occasion: "dinner", ...planWindow, preset: "simple", crewId: crew.id } });
    expect(await planMembers(plan.id)).toEqual([owner, handAdded, fine].map((p) => p.userId).sort());
  });

  it("a link joiner cannot start a group-loop Plan for the whole Crew", async () => {
    const { owner, crew, linked } = await mixedCrew(1);
    const joiner = linked[0]!;
    const err = await expectApiError(
      joiner.client.call("createPlan", { body: { occasion: "dinner", ...planWindow, preset: "simple", crewId: crew.id } }), 403);
    expect(err.message).toBe("Ask the Crew's owner to start a Plan for everyone, or pick people yourself.");
    expect(await plansBy(joiner)).toBe(0);
    // Someone outside the Crew still gets "No such Crew."
    const outsider = await signIn(env);
    await expectApiError(outsider.client.call("createPlan", { body: { occasion: "dinner", ...planWindow, preset: "simple", crewId: crew.id } }), 404);
    // The owner may.
    const { plan } = await owner.client.call("createPlan", { body: { occasion: "dinner", ...planWindow, preset: "simple", crewId: crew.id } });
    expect(await planMembers(plan.id)).toContain(joiner.userId);
  });

  it("a fork by a link joiner is not put under the Crew", async () => {
    const { owner, handAdded, crew, linked } = await mixedCrew(1);
    const { plan } = await owner.client.call("createPlan", { body: { occasion: "dinner", ...planWindow, preset: "simple", crewId: crew.id } });
    expect((await linked[0]!.client.call("forkPlan", { params: { planId: plan.id } })).plan.crewId).toBeNull();
    expect((await handAdded.client.call("forkPlan", { params: { planId: plan.id } })).plan.crewId).toBe(crew.id);
  });

  it("memberIds keep the full invite check", async () => {
    const { owner, crew, linked } = await mixedCrew(1);
    const joiner = linked[0]!;
    const stranger = await signIn(env);

    // A stranger next to the Crew: refused, and no Plan is made.
    await expectApiError(owner.client.call("createPlan", {
      body: { occasion: "dinner", ...planWindow, crewId: crew.id, memberIds: [stranger.userId] } }), 400);
    expect(await plansBy(owner)).toBe(0);
    // The link joiner picked by hand, without the Crew: the full check, which a Crew by link does not pass.
    await expectApiError(owner.client.call("createPlan", { body: { occasion: "dinner", ...planWindow, memberIds: [joiner.userId] } }), 400);
    expect(await plansBy(owner)).toBe(0);
    // The same person picked by hand inside a whole-Crew Plan is one of the Crew: fine.
    const { plan } = await owner.client.call("createPlan", {
      body: { occasion: "dinner", ...planWindow, crewId: crew.id, memberIds: [joiner.userId] } });
    expect(await planMembers(plan.id)).toContain(joiner.userId);
    // Adding people to a Plan later keeps the full check too.
    await expectApiError(owner.client.call("addPlanMembers", { params: { planId: plan.id }, body: { userIds: [stranger.userId] } }), 400);
  });
});

describe("crew link: a removed person cannot rejoin (review 1, major 2)", () => {
  it("a removed person cannot rejoin with the same code", async () => {
    const owner = await signIn(env);
    const guest = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    const body = { linkCode: link!.code };
    await guest.client.call("joinCrewByLink", { body });
    await owner.client.call("removeCrewMember", { params: { crewId: crew.id, userId: guest.userId } });
    await expectApiError(guest.client.call("joinCrewByLink", { body }), 404);
    expect(await memberCount(crew.id)).toBe(1);
    // Others can still use the same link.
    const other = await signIn(env);
    expect((await other.client.call("joinCrewByLink", { body })).alreadyMember).toBe(false);
  });

  it("leaving is not a removal", async () => {
    const owner = await signIn(env);
    const guest = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    const body = { linkCode: link!.code };
    await guest.client.call("joinCrewByLink", { body });
    await guest.client.call("removeCrewMember", { params: { crewId: crew.id, userId: guest.userId } });
    expect((await guest.client.call("joinCrewByLink", { body })).alreadyMember).toBe(false);
  });

  it("an owner's add by hand clears the removal", async () => {
    const owner = await signIn(env);
    const guest = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    const body = { linkCode: link!.code };
    await guest.client.call("joinCrewByLink", { body });
    await owner.client.call("removeCrewMember", { params: { crewId: crew.id, userId: guest.userId } });
    await expectApiError(guest.client.call("joinCrewByLink", { body }), 404);

    // The owner adds them back by hand (they follow the owner, so the owner may add them).
    await env.admin.sql`insert into public.follows (follower_id, followed_id) values (${guest.userId}, ${owner.userId})`;
    await owner.client.call("addCrewMember", { params: { crewId: crew.id }, body: { userId: guest.userId } });
    expect(await memberCount(crew.id)).toBe(2);
    const [rec] = await env.admin.sql`select 1 from public.crew_removals where crew_id = ${crew.id} and user_id = ${guest.userId}`;
    expect(rec).toBeUndefined();
    // Leaves, then can use the link again (no record).
    await guest.client.call("removeCrewMember", { params: { crewId: crew.id, userId: guest.userId } });
    expect((await guest.client.call("joinCrewByLink", { body })).alreadyMember).toBe(false);
  });
});

describe("crew link: when the owner leaves, a hand-added member comes first (plg3cm review 1, major 2)", () => {
  it("a hand-added member becomes owner even if a link joiner joined first", async () => {
    const owner = await signIn(env);
    const joiner = await signIn(env);
    const handAdded = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    await joiner.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
    // Added by hand a moment later, so the link joiner has the earlier joined_at.
    await env.admin.sql`insert into public.crew_members (crew_id, user_id, role, joined_at)
                        values (${crew.id}, ${handAdded.userId}, 'member', now() + interval '1 minute')`;

    await owner.client.call("removeCrewMember", { params: { crewId: crew.id, userId: owner.userId } });
    expect((await handAdded.client.call("getCrew", { params: { crewId: crew.id } })).crew.myRole).toBe("owner");
    expect((await joiner.client.call("getCrew", { params: { crewId: crew.id } })).crew.myRole).toBe("member");
    // The link joiner cannot control the link or start a Plan for the whole Crew.
    await expectApiError(joiner.client.call("remakeCrewLink", { params: { crewId: crew.id } }), 403);
  });

  it("a link joiner takes over only when no hand-added member is left, the earliest first", async () => {
    const owner = await signIn(env);
    const first = await signIn(env);
    const second = await signIn(env);
    const handAdded = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    await first.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
    await second.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
    await env.admin.sql`insert into public.crew_members (crew_id, user_id, role) values (${crew.id}, ${handAdded.userId}, 'member')`;

    // Owner leaves: the hand-added member takes over. Then they leave: the earliest link joiner does.
    await owner.client.call("removeCrewMember", { params: { crewId: crew.id, userId: owner.userId } });
    await handAdded.client.call("removeCrewMember", { params: { crewId: crew.id, userId: handAdded.userId } });
    expect((await first.client.call("getCrew", { params: { crewId: crew.id } })).crew.myRole).toBe("owner");
    expect((await second.client.call("getCrew", { params: { crewId: crew.id } })).crew.myRole).toBe("member");
  });
});

describe("crew link: Same as last time for a link joiner (plg3cm review 1, major 1)", () => {
  /** A Crew Plan by the owner, with a hand-added member and a link joiner, then over. */
  async function pastCrewPlan() {
    const owner = await signIn(env);
    const handAdded = await signIn(env);
    const joiner = await signIn(env);
    const crew = await crewOf(owner);
    await env.admin.sql`insert into public.crew_members (crew_id, user_id, role) values (${crew.id}, ${handAdded.userId}, 'member')`;
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    await joiner.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
    const places = await seedPlaces(env, 2);
    const { plan } = await owner.client.call("createPlan", {
      body: { occasion: "dinner", ...tomorrowEvening(), crewId: crew.id, preset: "simple", options: places } });
    await env.admin.sql`update public.plans set status = 'happened' where id = ${plan.id}`;
    return { owner, handAdded, joiner, crew, plan, places };
  }

  it("a link joiner repeats a Crew Plan and gets a Plan without the Crew, not a 403", async () => {
    const { handAdded, joiner, crew, plan, places } = await pastCrewPlan();
    // One old guest follows them, so that person may come through `canInvite`.
    await env.admin.sql`insert into public.follows (follower_id, followed_id) values (${handAdded.userId}, ${joiner.userId})`;

    const draft = await joiner.client.call("repeatDraft", { params: { planId: plan.id } });
    expect(draft.crewId).toBeNull();
    expect(draft.memberIds).toContain(handAdded.userId);

    const next = await joiner.client.call("createPlan", {
      body: { ...tomorrowEvening(), repeatOfPlanId: plan.id, options: places } });
    const [row] = await env.admin.sql<{ crewId: string | null; organiserId: string }[]>`
      select crew_id, organiser_id from public.plans where id = ${next.plan.id}`;
    expect(row!.crewId).toBeNull();
    expect(row!.organiserId).toBe(joiner.userId);
    const inPlan = await env.admin.sql<{ userId: string }[]>`select user_id from public.plan_members where plan_id = ${next.plan.id}`;
    expect(inPlan.map((m) => m.userId)).toContain(handAdded.userId);
    expect(crew.id).not.toBe(row!.crewId);
  });

  it("the owner and a hand-added member still keep the Crew on repeat", async () => {
    const { owner, handAdded, crew, plan } = await pastCrewPlan();
    for (const who of [owner, handAdded]) {
      expect((await who.client.call("repeatDraft", { params: { planId: plan.id } })).crewId).toBe(crew.id);
    }
  });
});

describe("crew link: blocks with any member (review 1, minor 3)", () => {
  it("a person blocked by a non-owner member cannot join by link", async () => {
    const owner = await signIn(env);
    const member = await signIn(env);
    const blocked = await signIn(env);
    const blocker = await signIn(env);
    const crew = await crewOf(owner);
    const { link } = await owner.client.call("makeCrewLink", { params: { crewId: crew.id } });
    await member.client.call("joinCrewByLink", { body: { linkCode: link!.code } });
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${member.userId}, ${blocked.userId}), (${blocker.userId}, ${member.userId})`;

    await expectApiError(blocked.client.call("joinCrewByLink", { body: { linkCode: link!.code } }), 404);
    await expectApiError(blocker.client.call("joinCrewByLink", { body: { linkCode: link!.code } }), 404);
    expect(await memberCount(crew.id)).toBe(2);
  });
});
