/**
 * A "Simply decide" plan made the way the web's New plan makes it, then its shared link (pf35e, fault F8).
 * Needs the database. Every person and place is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

/** The body the web's `NewPlan.tsx` sends; `mode` is what these cases are about. */
function webBody() {
  const t = tomorrowEvening();
  return { occasion: "dinner" as const, planDate: t.planDate, proposedWindow: t.proposedWindow, settings: { approvalNeeded: false, tillyPicks: false } };
}

describe("a plan made the web's way, by Simply decide", () => {
  it("gives a guest link that opens, and the guest joins and picks", async () => {
    const host = await signIn(env);
    const { plan } = await host.client.call("createPlan", { body: { ...webBody(), mode: "simple" } });
    expect(plan.loop).toMatchObject({ mode: "simple", shape: "pick_place" });
    const places = await seedPlaces(env, 2);
    const pitched: string[] = [];
    for (const placeId of places)
      pitched.push((await host.client.call("createPitch", { params: { planId: plan.id }, body: { placeId, source: "search" } })).pitch.id);
    const params = { linkCode: plan.linkCode! };
    expect(await caller(env).client.call("getGuestPlan", { params })).toMatchObject({ planId: plan.id, mode: "simple" });
    const joined = await caller(env).client.call("joinGuestPlan", { params, body: { firstName: "Test Guest" } });
    const guest = caller(env, { headers: { "x-guest-token": joined.token } });
    const card = await guest.client.call("voteGuestPlan", { params, body: { pitchId: pitched[1]!, value: "in" } });
    expect(card.you).toMatchObject({ state: "in" });
    expect(card.options.map((o) => o.picked)).toEqual([false, true]);
    expect(card.options[1]!.counts).toMatchObject({ in: 1 });
  });

  it("needs the mode sent: a plan made with none has no guest link page", async () => {
    const host = await signIn(env);
    const { plan } = await host.client.call("createPlan", { body: webBody() });
    await expectApiError(caller(env).client.call("getGuestPlan", { params: { linkCode: plan.linkCode! } }), 404);
  });
});
