/**
 * An 18+ place needs everyone in the plan to have said they are 18 or older. Two people who signed up the
 * way the apps do it (the tick saved with the first name) can lock a bar; one person who did not say so
 * still rules it out, and only that person is told what is missing. Every name and place is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const OWN = /haven't told us you're 18 or older/;

/** Sign-up as the web and the phone do it: the code, then the first name with the tick, if it was made. */
async function signUp(firstName: string, ticked: boolean) {
  const who = await signIn(env);
  expect(who.session.user.declared18Plus).toBe(false);
  const me = await who.client.call("updateMe", { body: { firstName, ...(ticked ? { declared18Plus: true } : {}) } });
  expect(me.declared18Plus).toBe(ticked);
  return who;
}

async function bar() {
  const [id] = await seedPlaces(env, 1);
  await env.admin.sql`update public.places set age_limit = 18, category = 'drinks' where id = ${id!}`;
  return id!;
}

/** A plan by the first person on one 18+ bar, with the second person in. */
async function barPlan(organiserTicked: boolean, friendTicked: boolean) {
  const org = await signUp("Zawadi", organiserTicked);
  const friend = await signUp("Baraka", friendTicked);
  const placeId = await bar();
  const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), preset: "simple", options: [placeId] } });
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const pick = () => org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitches[0]!.id, how: "pick" } } });
  return { org, friend, planId: plan.id, pitchId: pitches[0]!.id, pick };
}

describe("18+ places and the sign-up tick", () => {
  it("two new sign-ups who ticked can lock a bar", async () => {
    const w = await barPlan(true, true);
    await w.pick();
    const { plan } = await w.org.client.call("getPlan", { params: { planId: w.planId } });
    expect(plan.status).toBe("locked");
    expect(plan.loop!.decidedPitchId).toBe(w.pitchId);
  });

  it("someone who did not declare still blocks it, and the organiser is not told who or what", async () => {
    const w = await barPlan(true, false);
    const e = await expectApiError(w.pick(), 409, "conflict");
    expect(e.message).toBe("That place doesn't fit everyone's needs, so it can't be picked.");
    // Once they say so themselves, it locks.
    await w.friend.client.call("updateMe", { body: { declared18Plus: true } });
    await w.pick();
  });

  it("the person who did not declare is told what is missing", async () => {
    const w = await barPlan(false, true);
    expect((await expectApiError(w.pick(), 409, "conflict")).message).toMatch(OWN);
  });

  it("changing the place after the lock: only the person concerned is told", async () => {
    for (const [mine, theirs] of [[false, true], [true, false]] as const) {
      const org = await signUp("Zawadi", mine);
      const friend = await signUp("Baraka", theirs);
      const [dinner] = await seedPlaces(env, 1);
      const barId = await bar();
      const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), preset: "simple", options: [dinner!, barId] } });
      await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
      const pitchOf = (placeId: string) => pitches.find((p) => p.placeId === placeId)!.id;
      await org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitchOf(dinner!), how: "pick" } } });
      const e = await expectApiError(org.client.call("updatePlan", { params: { planId: plan.id }, body: { repick: { pitchId: pitchOf(barId) } } }), 409, "conflict");
      if (mine) expect(e.message).toBe("That place doesn't fit everyone's needs, so it can't be picked.");
      else expect(e.message).toMatch(OWN);
    }
  });

  it("a plan with one fixed place: only the person concerned is told", async () => {
    const make = async (ticked: boolean) => (await signUp("Zawadi", ticked)).client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), shape: "rsvp", options: [await bar()] } });
    expect((await expectApiError(make(false), 409, "conflict")).message).toMatch(OWN);
    expect((await make(true)).plan.status).toBe("locked");
    // Someone else's missing answer: the general words only.
    const org = await signUp("Zawadi", true);
    const friend = await signUp("Baraka", false);
    await org.client.call("follow", { params: { userId: friend.userId } });
    await friend.client.call("follow", { params: { userId: org.userId } });
    const e = await expectApiError(org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), shape: "rsvp", options: [await bar()], memberIds: [friend.userId] } }), 409, "conflict");
    expect(e.message).toBe("That place doesn't fit everyone's needs.");
  });

  it("the private warning on a pitch names the age answer only to the person it is about", async () => {
    for (const [mine, theirs] of [[false, true], [true, false]] as const) {
      const org = await signUp("Zawadi", mine);
      const friend = await signUp("Baraka", theirs);
      const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening() } });
      await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      const { warning } = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: await bar(), source: "search" } });
      if (mine) {
        // Word for word what another personal limit says: here the friend's budget, on a place for all ages.
        const [pricey] = await seedPlaces(env, 1);
        await friend.client.call("updateMe", { body: { declared18Plus: true } });
        await friend.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 100, currency: "KES" } });
        const other = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: pricey!, source: "search" } });
        expect(warning).toContain("it doesn't fit everyone's needs");
        expect(other.warning).toBe(warning);
      } else {
        expect(warning).toMatch(OWN);
        expect(warning).not.toContain("everyone's needs");
      }
    }
  });

  it("with the pitcher's own answer missing too, a friend's missing answer still reads like any other limit of theirs", async () => {
    const run = async (friendTicked: boolean, friendCap: number | null) => {
      const org = await signUp("Zawadi", false);
      const friend = await signUp("Baraka", friendTicked);
      const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening() } });
      await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      if (friendCap !== null) await friend.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: friendCap, currency: "KES" } });
      const pitchBar = async () => (await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: await bar(), source: "search" } })).warning;
      const before = await pitchBar();
      await org.client.call("updateMe", { body: { declared18Plus: true } });
      return [before, await pitchBar()];
    };
    const age = await run(false, null);
    const budget = await run(true, 100);
    expect(age).toEqual(budget);
    expect(age[0]).toMatch(OWN);
    // The general words are there both before and after the pitcher answers, so answering shows nothing new.
    for (const w of age) expect(w).toContain("it doesn't fit everyone's needs");
    expect(age[1]).not.toMatch(OWN);
  });

  it("the pitcher's own budget is named to them", async () => {
    const org = await signUp("Zawadi", true);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await org.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 100, currency: "KES" } });
    const [pricey] = await seedPlaces(env, 1);
    const { warning } = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: pricey!, source: "search" } });
    expect(warning).toContain("it's over your budget");
    expect(warning).not.toContain("everyone's needs");
  });
});
