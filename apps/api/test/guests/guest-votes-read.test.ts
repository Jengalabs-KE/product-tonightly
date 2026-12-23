/**
 * A guest who makes an account and says "That's me" can open the plan. Their moved vote keeps where it was
 * made (`guest_page`), and every read the web and phone plan screens make has to take it, while voting is
 * open and after the plan is decided. Needs the database. Made-up data only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, seedPlaces, signIn, testEnv, tomorrowEvening, type Caller, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Preset = "simple" | "open";
type Value = "in" | "maybe" | "pass";

async function planWithGuest(preset: Preset, said: Value[]) {
  const a = await signIn(env);
  const { plan } = await a.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), ...(preset === "simple" ? { preset } : { mode: "open" as const, shape: "pick_place" as const }) },
  });
  const pitched: string[] = [];
  for (const placeId of await seedPlaces(env, 2))
    pitched.push((await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId } })).pitch.id);
  const linkCode = plan.linkCode!;
  const { token } = await caller(env).client.call("joinGuestPlan", { params: { linkCode }, body: { firstName: "Amani" } });
  const g = caller(env, { headers: { "x-guest-token": token } });
  for (const [i, value] of said.entries())
    await g.client.call("voteGuestPlan", { params: { linkCode }, body: { pitchId: pitched[i]!, value } });
  return { a, id: plan.id, linkCode, keycode: plan.keycode!, pitched, token };
}

/** "That's me" on the plan link, or "Yes, that's me" after the plan code. */
async function thatsMe(b: Caller, by: { linkCode: string } | { keycode: string }, token: string) {
  const asked = await b.raw("POST", "/plans/join", by, { "x-guest-tokens": token });
  expect(await asked.json()).toMatchObject({ guestPlaceQuestion: { firstName: "Amani" } });
  const res = await b.raw("POST", "/plans/join", { ...by, guestPlace: "mine" }, { "x-guest-tokens": token });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ state: "in", joinApproved: true, guestPlace: { sentAt: 0 } });
}

/** Every read the plan screens make on opening. */
async function open(b: Caller, planId: string) {
  const params = { planId };
  const [{ plan }, { pitches }, { votes }, { totals }] = await Promise.all([
    b.client.call("getPlan", { params }),
    b.client.call("listPitches", { params }),
    b.client.call("myVotes", { params }),
    b.client.call("planTotals", { params }),
    b.client.call("getNeeds", { params }),
    b.client.call("listAvailability", { params }),
  ]);
  return { plan, pitches, votes, totals };
}

describe("a guest who says That's me can open the plan", () => {
  const cases = (["linkCode", "keycode"] as const).flatMap((by) => [
    { by, preset: "simple" as const, said: ["in"] as Value[], kind: "pick" },
    { by, preset: "open" as const, said: ["in", "maybe"] as Value[], kind: "vote" },
  ]);

  it.each(cases)("$preset plan, by $by: while voting is open, and once it is decided", async ({ by, preset, said, kind }) => {
    const p = await planWithGuest(preset, said);
    const b = await signIn(env);
    await thatsMe(b, by === "linkCode" ? { linkCode: p.linkCode } : { keycode: p.keycode }, p.token);
    const moved = said.map((value, i) => ({ pitchId: p.pitched[i], value, via: "guest_page", kind }));

    const before = await open(b, p.id);
    expect(["gathering", "voting"]).toContain(before.plan.status);
    expect(before.pitches).toHaveLength(2);
    expect(before.votes).toHaveLength(said.length);
    expect(before.votes).toEqual(expect.arrayContaining(moved.map((v) => expect.objectContaining(v))));
    expect(before.totals.pitches.find((t) => t.pitchId === p.pitched[0])).toMatchObject({ in: 1 });

    await p.a.client.call("lockPlan", { params: { planId: p.id } });
    const after = await open(b, p.id);
    expect(after.plan.status).toBe("locked");
    expect(after.votes).toEqual(before.votes);
    expect((await b.client.call("getResult", { params: { planId: p.id } })).result.winningPitchId).toBe(p.pitched[0]);
  });

  it("voting again from the app makes it an app vote, and nobody can send guest_page themselves", async () => {
    const p = await planWithGuest("open", ["in"]);
    const b = await signIn(env);
    await thatsMe(b, { keycode: p.keycode }, p.token);
    const path = `/plans/${p.id}/pitches/${p.pitched[0]}/vote`;
    expect((await b.raw("PUT", path, { value: "maybe", via: "guest_page" })).status).toBe(400);
    expect((await b.raw("PUT", path, { value: "maybe", via: "swipe" })).status).toBe(200);
    expect((await open(b, p.id)).votes).toMatchObject([{ pitchId: p.pitched[0], value: "maybe", via: "swipe" }]);
  });
});
