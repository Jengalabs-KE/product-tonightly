/**
 * Contract tests: the four card lines of the group-loop Plan view (plan/12 5.3, part plg3v2):
 * "What changed", "Who's waiting on whom", "Your say counted" and the head count line.
 * Every name here is made up. Needs the database: run with `pnpm --filter api test:db`.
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

async function named(who: Who, firstName: string) {
  await env.admin.sql`update public.users set first_name = ${firstName} where id = ${who.userId}`;
}

/** An organiser (first name "Wanjiru") and friends with made-up first names who joined by the link. */
async function cardPlan(opts: { friends?: string[]; places?: number; mode?: "simple" | "open" } = {}) {
  const places = await seedPlaces(env, opts.places ?? 3);
  const org = await signIn(env);
  await named(org, "Wanjiru");
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", ...(opts.mode ? { mode: opts.mode } : {}), options: places },
  });
  const friends: Who[] = [];
  for (const name of opts.friends ?? ["Zuri", "Baraka", "Imani"]) {
    const f = await signIn(env);
    await named(f, name);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    friends.push(f);
  }
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const pitch = (placeId: string) => pitches.find((p) => p.placeId === placeId)!.id;
  return { org, friends, plan, places, pitches, pitch };
}

const view = async (who: Who, planId: string) => (await who.client.call("getPlan", { params: { planId } })).plan;
const cardOf = async (who: Who, planId: string) => (await view(who, planId)).loop!.card!;
const vote = (who: Who, planId: string, pitchId: string, value: "in" | "maybe" | "pass") =>
  who.client.call("castVote", { params: { planId, pitchId }, body: { value } });

async function addGuest(planId: string, kind: "light" | "named", firstName: string, over: { addedBy?: string; theyKnow?: boolean; state?: string; approved?: boolean } = {}) {
  const token = kind === "light" ? randomBytes(32).toString("hex") : null;
  await env.admin.sql`
    insert into public.plan_guests (plan_id, kind, first_name, token_hash, they_know, state, join_approved, added_by)
    values (${planId}, ${kind}, ${firstName}, ${token}, ${over.theyKnow ?? false}, ${over.state ?? "in"}, ${over.approved ?? true}, ${over.addedBy ?? null})`;
}

describe("What changed", () => {
  it("shows the latest plan_changes line, and a newer change replaces it", async () => {
    const { org, plan } = await cardPlan({ friends: [] });
    const first = (await cardOf(org, plan.id)).whatChanged!;
    expect(first.what).toBe("mode");
    expect(first.summary).toBe("Started in Simple mode.");

    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { headCount: 5 } });
    const second = (await cardOf(org, plan.id)).whatChanged!;
    expect(second).toMatchObject({ what: "head_count", summary: "Head count: 5." });
    expect(Date.parse(second.at)).toBeGreaterThanOrEqual(Date.parse(first.at));

    // A change the API did not write is shown too, newest first.
    await env.admin.sql`insert into public.plan_changes (plan_id, what, by_kind, summary, created_at)
                        values (${plan.id}, 'time', 'system', 'Moved to 8pm.', now() + interval '1 minute')`;
    expect((await cardOf(org, plan.id)).whatChanged).toMatchObject({ what: "time", summary: "Moved to 8pm." });
  });

  it("a change logged with no line still shows a plain one", async () => {
    const { org, plan } = await cardPlan({ friends: [] });
    await env.admin.sql`insert into public.plan_changes (plan_id, what, by_kind, created_at)
                        values (${plan.id}, 'place', 'system', now() + interval '1 minute')`;
    expect((await cardOf(org, plan.id)).whatChanged).toMatchObject({ what: "place", summary: "The place changed." });
  });
});

describe("the head count line", () => {
  it("counts members, light guests and named guests apart, and only people who are in and approved", async () => {
    const { org, friends, plan } = await cardPlan({ friends: ["Zuri", "Baraka"] });
    await addGuest(plan.id, "light", "Halima");
    await addGuest(plan.id, "named", "Otieno", { addedBy: org.userId, theyKnow: true });
    await addGuest(plan.id, "named", "Njeri", { addedBy: org.userId });
    // Not counted: a guest who is out, one still invited, one not approved, and a member who is out.
    await addGuest(plan.id, "light", "Outa", { state: "out" });
    await addGuest(plan.id, "light", "Invy", { state: "invited" });
    await addGuest(plan.id, "named", "Heldo", { addedBy: org.userId, approved: false });
    await env.admin.sql`update public.plan_members set state = 'out' where plan_id = ${plan.id} and user_id = ${friends[1]!.userId}`;

    const c = (await cardOf(org, plan.id)).headCount;
    expect(c).toMatchObject({ members: 2, lightGuests: 1, namedGuests: 2, total: 5, setByHand: false });
    expect(c.line).toBe("5 going: 3 joined here, 2 added by you");
    const asFriend = (await cardOf(friends[0]!, plan.id)).headCount;
    expect(asFriend.line).toBe("5 going: 3 joined here, 2 added by Wanjiru");
  });

  it("with a head count set by hand the line shows that number as the total", async () => {
    const { org, friends, plan } = await cardPlan({ friends: ["Zuri"] });
    await addGuest(plan.id, "named", "Otieno", { addedBy: org.userId });
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { headCount: 8 } });
    const c = (await cardOf(friends[0]!, plan.id)).headCount;
    expect(c).toMatchObject({ members: 2, namedGuests: 1, total: 8, setByHand: true });
    expect(c.line).toBe("8 going (set by hand): 2 joined here, 1 added by Wanjiru");
    expect((await view(friends[0]!, plan.id)).loop!.headCount).toBe(8);
  });

  it("says \"Booked for\" only when the Plan is booked", async () => {
    const { org, plan } = await cardPlan({ friends: ["Zuri"] });
    expect((await cardOf(org, plan.id)).headCount.line).toBe("2 going: 2 joined here");
    await env.admin.sql`update public.plans set status = 'locked' where id = ${plan.id}`;
    expect((await cardOf(org, plan.id)).headCount.line).not.toMatch(/booked/i);
    await env.admin.sql`update public.plans set status = 'booking' where id = ${plan.id}`;
    expect((await cardOf(org, plan.id)).headCount.line).not.toMatch(/booked/i);
    await env.admin.sql`update public.plans set status = 'booked' where id = ${plan.id}`;
    expect((await cardOf(org, plan.id)).headCount.line).toBe("Booked for 2: 2 joined here");
  });

  it("counts a named guest without \"they know\" but never names them", async () => {
    const { org, friends, plan } = await cardPlan({ friends: ["Zuri"] });
    await addGuest(plan.id, "named", "Secretname", { addedBy: friends[0]!.userId, theyKnow: false });
    for (const who of [org, friends[0]!]) {
      const c = (await cardOf(who, plan.id)).headCount;
      expect(c.namedGuests).toBe(1);
      expect(c.total).toBe(3);
      expect(JSON.stringify(await cardOf(who, plan.id))).not.toContain("Secretname");
    }
    expect((await cardOf(org, plan.id)).headCount.line).toBe("3 going: 2 joined here, 1 added by Zuri");
    expect((await cardOf(friends[0]!, plan.id)).headCount.line).toBe("3 going: 2 joined here, 1 added by you");
  });

  it("names an adder who is no longer in the Plan as \"a friend\"", async () => {
    const { org, friends, plan } = await cardPlan({ friends: ["Zuri"] });
    await addGuest(plan.id, "named", "Otieno", { addedBy: friends[0]!.userId });
    await env.admin.sql`update public.plan_members set state = 'out' where plan_id = ${plan.id} and user_id = ${friends[0]!.userId}`;
    const line = (await cardOf(org, plan.id)).headCount.line;
    expect(line).toBe("2 going: 1 joined here, 1 added by a friend");
    expect(line).not.toContain("Zuri");
  });
});

describe("Who's waiting on whom", () => {
  it("names nobody behind a Pass, a Can't or a budget", async () => {
    const { org, friends, plan, pitch, places } = await cardPlan({ friends: ["Zuri", "Baraka", "Imani"], mode: "open" });
    const [zuri, baraka, imani] = friends as [Who, Who, Who];
    await vote(zuri, plan.id, pitch(places[0]!), "pass");
    // Baraka's Can't on a place, and Imani's private budget.
    await env.admin.sql`insert into public.plan_cants (plan_id, pitch_id, user_id, source, reason)
                        values (${plan.id}, ${pitch(places[1]!)}, ${baraka.userId}, 'member', 'private reason')`;
    await env.admin.sql`insert into public.plan_private_needs (plan_id, user_id, budget_cap_minor, currency)
                        values (${plan.id}, ${imani.userId}, 100, 'KES')`;
    // One more person has not replied at all.
    const late = await signIn(env);
    await named(late, "Latecomer");
    await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state) values (${plan.id}, ${late.userId}, 'member', 'invited')`;

    for (const who of [org, zuri, baraka, imani]) {
      const card = await cardOf(who, plan.id);
      expect(card.waiting).toMatchObject({ on: "replies", count: 1 });
      const text = JSON.stringify(card);
      for (const name of ["Zuri", "Baraka", "Imani", "Latecomer", "private reason"]) expect(text).not.toContain(name);
    }
    expect((await cardOf(org, plan.id)).waiting!.line).toBe("Waiting for 1 more reply, then you lock the plan.");
    expect((await cardOf(zuri, plan.id)).waiting!.line).toBe("Waiting for 1 more reply, then Wanjiru locks the plan.");
  });

  it("waits on the organiser once every reply is in, then on booking, and on the venue", async () => {
    const { org, friends, plan } = await cardPlan({ friends: ["Zuri"] });
    expect((await cardOf(friends[0]!, plan.id)).waiting).toMatchObject({ on: "organiser", count: null, line: "Waiting on Wanjiru to lock the plan." });
    expect((await cardOf(org, plan.id)).waiting!.line).toBe("Waiting on you to lock the plan.");
    await env.admin.sql`update public.plans set status = 'locked', lock_reason = 'organiser_pick' where id = ${plan.id}`;
    expect((await cardOf(friends[0]!, plan.id)).waiting).toMatchObject({ on: "organiser", line: "Waiting on Wanjiru to book." });
    await env.admin.sql`update public.plans set status = 'booking' where id = ${plan.id}`;
    expect((await cardOf(friends[0]!, plan.id)).waiting).toMatchObject({ on: "venue" });
    await env.admin.sql`update public.plans set status = 'booked' where id = ${plan.id}`;
    expect((await cardOf(friends[0]!, plan.id)).waiting).toBeNull();
  });
});

describe("Your say counted", () => {
  it("shows only to a caller who has voted or picked, and says nothing about anyone else's vote", async () => {
    const { org, friends, plan, pitch, places } = await cardPlan({ friends: ["Zuri", "Baraka"] });
    const [zuri, baraka] = friends as [Who, Who];
    expect((await cardOf(zuri, plan.id)).yourSay).toBeNull();
    expect((await cardOf(org, plan.id)).yourSay).toBeNull();

    await vote(zuri, plan.id, pitch(places[0]!), "in"); // Simple mode: a pick
    const mine = (await cardOf(zuri, plan.id)).yourSay!;
    expect(mine).toMatchObject({ kind: "pick", places: 1, line: "Your pick counted." });
    // Nobody else's view changes because Zuri picked.
    expect((await cardOf(baraka, plan.id)).yourSay).toBeNull();
    expect((await cardOf(org, plan.id)).yourSay).toBeNull();

    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { mode: "open" } });
    await vote(zuri, plan.id, pitch(places[1]!), "pass");
    await vote(baraka, plan.id, pitch(places[1]!), "in");
    expect((await cardOf(zuri, plan.id)).yourSay).toMatchObject({ kind: "vote", places: 2, line: "Your say counted: 2 places." });
    expect((await cardOf(baraka, plan.id)).yourSay).toMatchObject({ kind: "vote", places: 1, line: "Your say counted: 1 place." });
    const text = JSON.stringify((await cardOf(baraka, plan.id)).yourSay);
    expect(text).not.toContain("Zuri");
    expect(text).not.toContain(pitch(places[0]!));
  });
});

describe("a person not yet in the Plan", () => {
  it("sees counts and no first names through these lines", async () => {
    const { org, friends, plan } = await cardPlan({ friends: ["Zuri"] });
    await addGuest(plan.id, "named", "Otieno", { addedBy: org.userId, theyKnow: true });
    await addGuest(plan.id, "light", "Halima");
    const invited = await signIn(env);
    await named(invited, "Newcomer");
    await invited.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await env.admin.sql`update public.plan_members set state = 'invited' where plan_id = ${plan.id} and user_id = ${invited.userId}`;
    expect((await view(invited, plan.id)).myState).toBe("invited");

    const card = await cardOf(invited, plan.id);
    expect(card.headCount).toMatchObject({ members: 2, lightGuests: 1, namedGuests: 1, total: 4 });
    expect(card.headCount.line).toBe("4 going: 3 joined here, 1 added by a friend");
    expect(card.waiting!.line).toContain("then the organiser locks the plan");
    const text = JSON.stringify(card);
    for (const name of ["Wanjiru", "Zuri", "Otieno", "Halima", "Newcomer"]) expect(text).not.toContain(name);
    // The same Plan read by someone who has joined does name the organiser.
    expect(JSON.stringify(await cardOf(friends[0]!, plan.id))).toContain("Wanjiru");
  });
});

describe("edges", () => {
  it("a shape D plan returns the view with its card", async () => {
    const places = await seedPlaces(env, 1);
    const org = await signIn(env);
    await named(org, "Wanjiru");
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), shape: "rsvp", options: places } });
    const card = (await view(org, plan.id)).loop!.card!;
    expect(plan.loop).toMatchObject({ shape: "rsvp" });
    // The newest change is the lock written after the "mode" line in the same transaction.
    expect(card.whatChanged).toMatchObject({ what: "lock" });
    expect(card.headCount).toMatchObject({ members: 1, total: 1 });
    expect(card.waiting).toMatchObject({ on: "organiser", line: "Waiting on you to book." });
    expect(card.yourSay).toBeNull();
  });

  it("a Plan with no changes, no guests and no votes returns the view without errors", async () => {
    const { org, plan } = await cardPlan({ friends: [] });
    await env.admin.sql`delete from public.plan_changes where plan_id = ${plan.id}`;
    const card = await cardOf(org, plan.id);
    expect(card.whatChanged).toBeNull();
    expect(card.yourSay).toBeNull();
    expect(card.headCount).toMatchObject({ members: 1, lightGuests: 0, namedGuests: 0, total: 1, line: "1 going: 1 joined here" });
  });
});
