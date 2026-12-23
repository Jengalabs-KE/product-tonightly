/**
 * Nobody is asked their age (pxanyage). Two people who have said nothing can vote on, lock and swap to an 18+
 * bar. Someone who has said themselves they are under 18 still rules it out, and only that person is told why.
 * Every name and place is made up.
 */
import { ageLabel } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const OWN = /you told us you're under 18/;
const GENERAL = "That place doesn't fit everyone's needs, so it can't be picked.";

type Said = "nothing" | "under 18";

/** Sign-up as the web and the phone do it: the code, then the first name. "Under 18" is the person's own switch in Me. */
async function signUp(firstName: string, said: Said = "nothing") {
  const who = await signIn(env);
  const me = await who.client.call("updateMe", { body: { firstName, ...(said === "under 18" ? { saidUnder18: true } : {}) } });
  expect(me.saidUnder18).toBe(said === "under 18");
  return who;
}

async function bar(ageLimit = 18) {
  const [id] = await seedPlaces(env, 1);
  await env.admin.sql`update public.places set age_limit = ${ageLimit}, category = 'drinks' where id = ${id!}`;
  return id!;
}

/** The person's own switch in Me, turned on later. */
const saysUnder18 = (who: Awaited<ReturnType<typeof signUp>>) => who.client.call("updateMe", { body: { saidUnder18: true } });

/** A plan by the first person on one 18+ bar, with the second person in. The organiser says it once the bar is on the plan: before that it is refused. */
async function barPlan(organiser: Said, friendSaid: Said, ageLimit = 18) {
  const org = await signUp("Zawadi");
  const friend = await signUp("Baraka", friendSaid);
  const placeId = await bar(ageLimit);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), preset: "simple", options: [placeId] } });
  if (organiser === "under 18") await saysUnder18(org);
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const pick = () => org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitches[0]!.id, how: "pick" } } });
  return { org, friend, placeId, planId: plan.id, pitchId: pitches[0]!.id, pick };
}

describe("18+ places when nobody is asked their age", () => {
  it.each([18, 21])("two people who said nothing can vote on a %i+ bar and lock it, and it says to bring ID", async (limit) => {
    const w = await barPlan("nothing", "nothing", limit);
    await w.friend.client.call("castVote", { params: { planId: w.planId, pitchId: w.pitchId }, body: { value: "in" } });
    const { pitches } = await w.friend.client.call("listPitches", { params: { planId: w.planId } });
    expect(pitches[0]!.flags).not.toContain("doesn't fit everyone's needs");
    expect(ageLabel(pitches[0]!.target!.ageLimit)).toBe(`${limit}+, bring ID`);
    await w.pick();
    const { plan } = await w.org.client.call("getPlan", { params: { planId: w.planId } });
    expect(plan.status).toBe("locked");
    expect(plan.loop!.decidedPitchId).toBe(w.pitchId);
  });

  it("an event at a 21+ venue carries the venue's limit", async () => {
    const org = await signUp("Zawadi");
    const venue = await bar(21);
    const start = tomorrowEvening().proposedWindow.start;
    const [e] = await env.admin.sql<{ id: string }[]>`
      insert into public.events (title, category, place_id, starts_at, time_zone, age_limit, status, listing_status, label, confidence)
      values ('Made-up quiz', 'drinks', ${venue}, ${start}, 'Africa/Nairobi', 18, 'scheduled', 'live', 'verified', 0.9) returning id`;
    const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening() } });
    const { pitch } = await org.client.call("createPitch", { params: { planId: plan.id }, body: { eventId: e!.id, source: "search" } });
    expect(pitch.target!.ageLimit).toBe(21);
  });

  it.each([18, 21])("someone who said they are under 18 still rules out a %i+ bar, and the organiser is not told who or what", async (limit) => {
    const w = await barPlan("nothing", "under 18", limit);
    expect((await expectApiError(w.pick(), 409, "conflict")).message).toBe(GENERAL);
    // Taken back by the person: no answer again, which rules nothing out.
    const me = await w.friend.client.call("updateMe", { body: { saidUnder18: false } });
    expect(me).toMatchObject({ saidUnder18: false, declared18Plus: false });
    await w.pick();
  });

  it("the person who said it is told why", async () => {
    const w = await barPlan("under 18", "nothing");
    expect((await expectApiError(w.pick(), 409, "conflict")).message).toMatch(OWN);
  });

  it("an app from before still sends the old answer: its no is kept as under 18, its yes changes nothing", async () => {
    const w = await barPlan("nothing", "nothing");
    expect(await w.friend.client.call("updateMe", { body: { declared18Plus: false } })).toMatchObject({ saidUnder18: true, declared18Plus: false });
    expect((await expectApiError(w.pick(), 409, "conflict")).message).toBe(GENERAL);
    expect(await w.friend.client.call("updateMe", { body: { declared18Plus: true } })).toMatchObject({ saidUnder18: true, declared18Plus: false });
    await expectApiError(w.pick(), 409, "conflict");
    // Saying under 18 replaces an older yes, said while nothing else was.
    await w.friend.client.call("updateMe", { body: { saidUnder18: false } });
    expect(await w.friend.client.call("updateMe", { body: { declared18Plus: true } })).toMatchObject({ saidUnder18: false, declared18Plus: true });
    expect(await w.friend.client.call("updateMe", { body: { saidUnder18: true } })).toMatchObject({ saidUnder18: true, declared18Plus: false });
    await expectApiError(w.pick(), 409, "conflict");
  });

  it("an older stored false is no answer: it was never told apart from not answering", async () => {
    const w = await barPlan("nothing", "nothing");
    await env.admin.sql`update public.users set declared_18_plus = false where id = any(${[w.org.userId, w.friend.userId]}::uuid[])`;
    await w.pick();
  });

  it("a date of birth under 18 counts as saying so, only while the person agrees to its use", async () => {
    const w = await barPlan("nothing", "nothing");
    const agree = (granted: boolean) => env.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface) values (${w.friend.userId}, 'sensitive_profile', ${granted}, 'v1', 'test')`;
    await agree(true);
    await w.friend.client.call("putMySensitive", { body: { dateOfBirth: `${new Date().getUTCFullYear() - 16}-01-01` } });
    expect((await expectApiError(w.pick(), 409, "conflict")).message).toBe(GENERAL);
    await w.friend.client.call("putMySensitive", { body: { dateOfBirth: "1990-02-03" } });
    await w.pick();
  });

  it("changing the place after the lock: only the person concerned is told", async () => {
    for (const [mine, theirs] of [["under 18", "nothing"], ["nothing", "under 18"], ["nothing", "nothing"]] as const) {
      const org = await signUp("Zawadi");
      const friend = await signUp("Baraka", theirs);
      const [dinner] = await seedPlaces(env, 1);
      const barId = await bar();
      const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), preset: "simple", options: [dinner!, barId] } });
      if (mine === "under 18") await saysUnder18(org);
      await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
      const pitchOf = (placeId: string) => pitches.find((p) => p.placeId === placeId)!.id;
      await org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitchOf(dinner!), how: "pick" } } });
      const swap = org.client.call("updatePlan", { params: { planId: plan.id }, body: { repick: { pitchId: pitchOf(barId) } } });
      if (mine === theirs) await swap;
      else if (mine === "nothing") expect((await expectApiError(swap, 409, "conflict")).message).toBe(GENERAL);
      else expect((await expectApiError(swap, 409, "conflict")).message).toMatch(OWN);
    }
  });

  it("a plan with one fixed place: only the person concerned is told", async () => {
    const make = async (said: Said) => (await signUp("Zawadi", said)).client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), shape: "rsvp", options: [await bar()] } });
    expect((await expectApiError(make("under 18"), 409, "conflict")).message).toMatch(OWN);
    expect((await make("nothing")).plan.status).toBe("locked");
    const org = await signUp("Zawadi");
    const friend = await signUp("Baraka", "under 18");
    await org.client.call("follow", { params: { userId: friend.userId } });
    await friend.client.call("follow", { params: { userId: org.userId } });
    const e = await expectApiError(org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), shape: "rsvp", options: [await bar()], memberIds: [friend.userId] } }), 409, "conflict");
    expect(e.message).toBe("That place doesn't fit everyone's needs.");
  });

  it("adding an 18+ place is refused to the person who said it; for a friend's answer the private warning reads like any other limit", async () => {
    const add = async (mine: Said, theirs: Said, friendCap?: number) => {
      const org = await signUp("Zawadi", mine);
      const friend = await signUp("Baraka", theirs);
      const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening() } });
      await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      if (friendCap) await friend.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: friendCap, currency: "KES" } });
      return org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: await bar(), source: "search" } });
    };
    expect((await add("nothing", "nothing")).warning ?? "").not.toMatch(/18|everyone's needs/);
    const theirs = (await add("nothing", "under 18")).warning;
    expect(theirs).toContain("it doesn't fit everyone's needs");
    expect(theirs).not.toMatch(/18/);
    expect(theirs).toBe((await add("nothing", "nothing", 100)).warning);
    // Their own answer: told why, and nothing about anyone else.
    for (const friend of ["nothing", "under 18"] as const) {
      const { message } = await expectApiError(add("under 18", friend), 409, "conflict");
      expect(message).toMatch(OWN);
      expect(message).not.toContain("everyone's needs");
    }
  });

  it("the pitcher's own budget is named to them", async () => {
    const org = await signUp("Zawadi");
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await org.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 100, currency: "KES" } });
    const [pricey] = await seedPlaces(env, 1);
    const { warning } = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: pricey!, source: "search" } });
    expect(warning).toContain("it's over your budget");
    expect(warning).not.toContain("everyone's needs");
  });
});
