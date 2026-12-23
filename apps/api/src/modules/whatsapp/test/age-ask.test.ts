/**
 * "Are you 18 or older?" on WhatsApp. A friend who joins there is asked when the plan has an 18+ place, before
 * the vote. Yes lets the group pick the bar. No, "Not now" and silence all leave it blocked, and the organiser
 * hears that an age answer is missing, never whose. Made-up data only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, tomorrowEvening } from "../../../../test/helpers";
import { encodePayload } from "../lib";
import { seedPlaces, signIn, waEnv, waNumber, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => {
  await e.close();
});

const ASK = "are you 18 or older?";
const GROUP = "That place is 18+, and not everyone in this plan has told us they're 18 or older, so it can't be picked yet.";

/** A plan by someone who is 18 or older, on one place: a bar (18+) unless told otherwise. */
async function plan(adultsOnly = true) {
  const org = await signIn(e);
  await org.client.call("updateMe", { body: { firstName: "Zawadi", declared18Plus: true } });
  const [placeId] = await seedPlaces(e, 1);
  if (adultsOnly) await e.admin.sql`update public.places set age_limit = 18, category = 'drinks' where id = ${placeId!}`;
  const { plan: p } = await org.client.call("createPlan", { body: { occasion: "drinks", preset: "simple", ...tomorrowEvening(), options: [placeId!] } });
  const { pitches } = await org.client.call("listPitches", { params: { planId: p.id } });
  const pitchId = pitches[0]!.id;
  return {
    org, id: p.id, code: p.linkCode!, pitchId,
    pick: () => org.client.call("updatePlan", { params: { planId: p.id }, body: { lock: { pitchId, how: "pick" } } }),
    view: async () => (await org.client.call("getPlan", { params: { planId: p.id } })).plan,
    age: (answer: "yes" | "no" | "later") => encodePayload({ action: "age", planId: p.id, answer }),
    menu: encodePayload({ action: "votemenu", planId: p.id }),
    choose: encodePayload({ action: "pick", planId: p.id, pitchId }),
  };
}
type P = Awaited<ReturnType<typeof plan>>;
async function join(p: P) {
  const who = waNumber();
  await e.say(who, `JOIN ${p.code}`, { name: "Amani Demo" });
  return who;
}
const declared = async (p: P) => (await e.admin.sql<{ declared18Plus: boolean }[]>`
  select u.declared_18_plus from public.plan_members m join public.users u on u.id = m.user_id where m.plan_id = ${p.id} and m.role = 'member'`)[0]!.declared18Plus;
const sent = (who: string) => JSON.stringify(e.graph.to(who).map((m) => m.body));

/** Still blocked, and the organiser is told that an answer is missing without a name. */
async function blocked(p: P) {
  expect(await declared(p)).toBe(false);
  expect((await expectApiError(p.pick(), 409, "conflict")).message).toBe(GROUP);
  const line = (await p.view()).loop!.ageLine;
  expect(line).toContain("an age answer is missing");
  expect(line).not.toContain("Amani");
}

describe("18 or older, asked on WhatsApp", () => {
  it("yes: asked on joining and before the vote, then the group can pick the bar", async () => {
    const p = await plan();
    const who = await join(p);
    expect(sent(who)).toContain("Hi Amani, you're in the Drinks plan");
    expect(e.lastTo(who)?.text).toContain(ASK);
    await blocked(p);
    await e.tap(who, p.menu);
    expect(e.lastTo(who)?.text).toContain(ASK);
    await e.tap(who, p.choose);
    expect(e.lastTo(who)?.text).toContain(ASK);
    await e.tap(who, p.age("yes"));
    expect(await declared(p)).toBe(true);
    expect(e.lastTo(who)?.text).toContain("Pick a spot to vote on");
    expect((await p.view()).loop!.ageLine).toBeNull();
    await p.pick();
    expect((await p.view()).status).toBe("locked");
  });

  it("no: still blocked, they can vote, and a restart does not ask again", async () => {
    const p = await plan();
    const who = await join(p);
    await e.tap(who, p.age("no"));
    expect(sent(who)).toContain("You can still vote");
    expect(e.lastTo(who)?.text).toContain("Pick a spot to vote on");
    await blocked(p);
    await e.restart();
    await e.tap(who, p.choose);
    expect(e.lastTo(who)?.text).toContain("Are you in?");
    await e.tap(who, encodePayload({ action: "vote", planId: p.id, pitchId: p.pitchId, vote: "in" }));
    expect(e.lastTo(who)?.text).toContain("Got it");
    await blocked(p);
  });

  it("no answer: silence, typed words and Not now confirm nothing", async () => {
    const p = await plan();
    const who = await join(p);
    await blocked(p);
    await e.say(who, "yes");
    await blocked(p);
    await e.say(who, "vote");
    expect(e.lastTo(who)?.text).toContain(ASK);
    await e.tap(who, p.age("later"));
    expect(e.lastTo(who)?.text).toContain("Pick a spot to vote on");
    await blocked(p);
  });

  it("a later no takes back a yes", async () => {
    const p = await plan();
    const who = await join(p);
    await e.tap(who, p.age("yes"));
    await e.tap(who, p.age("no"));
    await blocked(p);
  });

  it("someone not in the plan cannot answer with a copied button, and nothing is saved for them or the member", async () => {
    const p = await plan();
    await join(p);
    const other = waNumber();
    await e.tap(other, p.age("yes"));
    expect(e.lastTo(other)?.text).toContain("You're not in that plan");
    await blocked(p);
  });

  it("not asked with no 18+ place, nor of someone who already said so in the app; asked once a bar is added", async () => {
    const p = await plan(false);
    const who = await join(p);
    await e.tap(who, p.menu);
    expect(sent(who)).not.toContain(ASK);
    const [barId] = await seedPlaces(e, 1);
    await e.admin.sql`update public.places set age_limit = 18 where id = ${barId!}`;
    await p.org.client.call("createPitch", { params: { planId: p.id }, body: { placeId: barId!, source: "search" } });
    await e.tap(who, p.menu);
    expect(e.lastTo(who)?.text).toContain(ASK);

    const q = await plan();
    const b = await signIn(e);
    await b.client.call("updateMe", { body: { firstName: "Baraka", declared18Plus: true } });
    await e.say(b.phone!.slice(1), `JOIN ${q.code}`);
    expect(sent(b.phone!.slice(1))).not.toContain(ASK);
    await q.pick();
  });

  it("an \"I decide\" plan has no vote and no 18+ rule to hold it back, so nobody is asked and no line shows", async () => {
    const p = await plan();
    await e.admin.sql`update public.plans set settings = settings || '{"i_decide": {"show_name": true, "suggestions": []}}'::jsonb where id = ${p.id}`;
    const who = await join(p);
    expect(sent(who)).not.toContain(ASK);
    expect((await p.view()).loop!.ageLine).toBeNull();
  });
});
