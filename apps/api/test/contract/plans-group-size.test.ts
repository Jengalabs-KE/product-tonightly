/**
 * What the winner rule is told about the group: how many are coming (link guests and a count set by
 * hand included), and the trips from the start points members gave. Every name and place is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

/** The organiser, a friend and `guests` link guests, voting on a small place (takes 3) and a big one (takes 20). */
async function group(guests: number, mode: "open" | "simple" = "open") {
  const places = await seedPlaces(env, 2, { priceMinor: 150000 });
  await env.admin.sql`update public.places set group_capacity = case when id = ${places[0]!} then 3 else 20 end where id = any(${places}::uuid[])`;
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", mode, options: places },
  });
  const friend = await signIn(env);
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  for (let i = 0; i < guests; i++) {
    const guest = caller(env);
    await guest.client.call("joinGuestPlan", { params: { linkCode: plan.linkCode! }, body: { firstName: `Guest ${i + 1}` } });
  }
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const [small, big] = places.map((id) => pitches.find((p) => p.placeId === id)!.id) as [string, string];
  const vote = (who: Who, pitchId: string) => who.client.call("castVote", { params: { planId: plan.id, pitchId }, body: { value: "in" } });
  return { org, friend, planId: plan.id, places, small, big, vote };
}

const lock = async (who: Who, planId: string) => (await who.client.call("lockPlan", { params: { planId } })).result;

describe("a place too small for the group", () => {
  it("cannot win with 2 members and 4 link guests going, nor be picked by the organiser", async () => {
    const g = await group(4);
    await g.vote(g.org, g.small);
    await g.vote(g.friend, g.small);
    await expectApiError(
      g.org.client.call("updatePlan", { params: { planId: g.planId }, body: { lock: { pitchId: g.small, how: "pick" } } }), 409, "conflict");
    expect((await lock(g.org, g.planId)).winningPitchId).toBe(g.big);
  });

  it("can win when the guests said they can't go", async () => {
    const g = await group(2);
    await env.admin.sql`update public.plan_guests set state = 'out' where plan_id = ${g.planId}`;
    await g.vote(g.org, g.small);
    await g.vote(g.friend, g.small);
    expect((await lock(g.org, g.planId)).winningPitchId).toBe(g.small);
  });

  it("a count set by hand is the count: above the people in it rules the place out, below it lets it win", async () => {
    const more = await group(0);
    await more.org.client.call("updatePlan", { params: { planId: more.planId }, body: { headCount: 6 } });
    await more.vote(more.org, more.small);
    expect((await lock(more.org, more.planId)).winningPitchId).toBe(more.big);

    const fewer = await group(4);
    await fewer.org.client.call("updatePlan", { params: { planId: fewer.planId }, body: { headCount: 3 } });
    await fewer.vote(fewer.org, fewer.small);
    expect((await lock(fewer.org, fewer.planId)).winningPitchId).toBe(fewer.small);
  });
});

describe("the group is told when a place is too small", () => {
  const flags = async (who: Who, planId: string, pitchId: string) =>
    (await who.client.call("listPitches", { params: { planId } })).pitches.find((p) => p.id === pitchId)!.flags;
  const nameOf = async (who: Who, planId: string, pitchId: string) =>
    (await who.client.call("listPitches", { params: { planId } })).pitches.find((p) => p.id === pitchId)!.target!.name;
  const resultNow = async (who: Who, planId: string) => (await who.client.call("getPlan", { params: { planId } })).plan.loop!.result!;
  const closeVote = (planId: string) => env.admin.sql`
    update public.plans set deadline = now() - interval '1 minute', settings = settings || '{"custom_deadline": true}'::jsonb where id = ${planId}`;

  it("the list warns with guests counted, to every member, and stops when they can't go", async () => {
    const g = await group(4);
    for (const who of [g.org, g.friend]) expect(await flags(who, g.planId, g.small)).toContain("can't take a group of 6");
    expect((await flags(g.org, g.planId, g.big)).join()).not.toContain("group of");
    await env.admin.sql`update public.plan_guests set state = 'out' where plan_id = ${g.planId}`;
    expect((await flags(g.org, g.planId, g.small)).join()).not.toContain("group of");
  });

  it("the list warns on a count set by hand, and an older plan still counts members only", async () => {
    const g = await group(0);
    await g.org.client.call("updatePlan", { params: { planId: g.planId }, body: { headCount: 6 } });
    expect(await flags(g.org, g.planId, g.small)).toContain("can't take a group of 6");
    // The older kind of plan decides on members only, so its warning does too.
    await env.admin.sql`update public.plans set settings = settings - 'loop' where id = ${g.planId}`;
    expect((await flags(g.org, g.planId, g.small)).join()).not.toContain("group of");
  });

  it.each(["open", "simple"] as const)("the result says the size, not that nobody chose (%s), before and after the lock", async (mode) => {
    const g = await group(4, mode);
    const small = await nameOf(g.org, g.planId, g.small);
    await g.vote(g.org, g.small);
    await g.vote(g.friend, g.small);
    await closeVote(g.planId);
    const r = await resultNow(g.friend, g.planId);
    expect(r.winner!.pitchId).toBe(g.big);
    const said = `${small} can't take a group of 6. No ${mode === "open" ? "votes" : "picks"} for a place still in the running, so `;
    expect(r.reason).toContain(said);
    expect(r.reason).not.toContain("Nobody");
    const why = (await lock(g.org, g.planId)).why!;
    expect(why.line).toContain(said);
    expect(why.line).not.toContain("Nobody");
  });

  it("when nobody chose anything the result still says so", async () => {
    const g = await group(4);
    await closeVote(g.planId);
    expect((await resultNow(g.org, g.planId)).reason).toMatch(/^Nobody voted,/);
  });

  it("a place out for someone's own need is not named", async () => {
    const g = await group(0);
    await env.admin.sql`update public.places set group_capacity = null, age_limit = 18 where id = ${g.places[0]!}`;
    // DECISIONS #60: only someone who says they are under 18 has an 18+ place kept away from them.
    await g.friend.client.call("updateMe", { body: { saidUnder18: true } });
    await g.vote(g.org, g.small);
    await closeVote(g.planId);
    expect((await resultNow(g.org, g.planId)).reason).not.toContain(await nameOf(g.org, g.planId, g.small));
  });

  it("the organiser who picks it is told the size", async () => {
    const g = await group(4);
    const e = await g.org.client.call("updatePlan", { params: { planId: g.planId }, body: { lock: { pitchId: g.small, how: "pick" } } }).catch((x: Error) => x);
    expect((e as Error).message).toBe("That place can't take a group of 6, so it can't be picked.");
  });

  it("a one-place plan above the place's size is refused with the size", async () => {
    const places = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set group_capacity = 3 where id = ${places[0]!}`;
    const org = await signIn(env);
    const make = (headCount: number) => org.client.call("createPlan", {
      body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", shape: "rsvp", headCount, options: places },
    });
    const e = await make(6).catch((x: Error) => x);
    expect((e as Error).message).toBe("That place can't take a group of 6.");
    expect((await make(3)).plan.status).toBe("locked");
  });

  it("once decided the winner stays the winner, never its own runner-up, when the guests drop out", async () => {
    const g = await group(4);
    await g.vote(g.org, g.small);
    await g.vote(g.friend, g.small);
    const locked = await lock(g.org, g.planId);
    await env.admin.sql`update public.plan_guests set state = 'out' where plan_id = ${g.planId}`;
    const r = await resultNow(g.org, g.planId);
    expect(r.winner!.pitchId).toBe(g.big);
    expect(r.reason).toBe(locked.why!.line);
    expect(r.runnerUp).toBeNull();
  });
});

describe("the shorter trip", () => {
  /** One In each; the first place is about 2 km from `home`, the second is at it. The first has the better fit. */
  async function tied(startsKnown: number) {
    const g = await group(0);
    const home = { lat: -1.29, lng: 36.8 };
    await env.admin.sql`
      update public.places set group_capacity = null,
             booking_method = case when id = ${g.places[0]!} then 'partner' else 'walk_in' end,
             location = extensions.st_setsrid(extensions.st_makepoint(case when id = ${g.places[0]!} then 36.82 else 36.8 end, -1.29), 4326)::extensions.geography
       where id = any(${g.places}::uuid[])`;
    for (const who of [g.org, g.friend].slice(0, startsKnown)) {
      await who.client.call("recordConsent", { body: { type: "location", granted: true, wordingVersion: "v1", surface: "test" } });
      await who.client.call("putNeeds", { params: { planId: g.planId }, body: { startPoint: home } });
    }
    await g.vote(g.org, g.small);
    await g.vote(g.friend, g.big);
    return { near: g.big, far: g.small, r: await lock(g.org, g.planId) };
  }

  it("breaks a tie when 2 members gave a start point", async () => {
    const { r, near } = await tied(2);
    expect(r.why!.code).toBe("shorter_trip");
    expect(r.winningPitchId).toBe(near);
  });

  it("is skipped with only 1 start point known: the fit score decides, as before", async () => {
    const { r } = await tied(1);
    expect(r.why!.code).toBe("fit_score");
  });
});
