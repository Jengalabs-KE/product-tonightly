/**
 * A tap on an old vote button after the plan locked on an event that was called off (pf20-fix4).
 * The reply must never say "It's on". Every name and number is made up.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { seedEvent, tomorrowEvening } from "../../../../test/helpers";
import { DbHuddleClient } from "../adapters";
import * as calls from "../call";
import { encodePayload } from "../lib";
import { seedPlaces, signIn, waEnv, waNumber, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => {
  await e.close();
});

/** A friend on WhatsApp, a plan with one event, the event set to `status`, then the lock. */
async function lockedOn(status: string) {
  const [placeId] = await seedPlaces(e, 1);
  const eventId = await seedEvent(e, placeId!);
  const w = tomorrowEvening().proposedWindow;
  await e.admin.sql`update public.events set starts_at = ${w.start}, ends_at = ${w.end} where id = ${eventId}`;
  const org = await signIn(e);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  const { pitch } = await org.client.call("createPitch", { params: { planId: plan.id }, body: { eventId } });
  const friend = waNumber();
  await e.say(friend, `JOIN ${plan.linkCode}`, { name: "Amani Demo" });
  await e.tap(friend, encodePayload({ action: "vote", planId: plan.id, pitchId: pitch.id, vote: "in" }));
  await org.client.call("castVote", { params: { planId: plan.id, pitchId: pitch.id }, body: { value: "in" } });
  await e.admin.sql`update public.events set status = ${status} where id = ${eventId}`;
  await org.client.call("lockPlan", { params: { planId: plan.id } });
  const [ev] = await e.admin.sql<{ title: string }[]>`select title from public.events where id = ${eventId}`;
  const buttons = [
    encodePayload({ action: "votemenu", planId: plan.id }),
    encodePayload({ action: "pick", planId: plan.id, pitchId: pitch.id }),
    encodePayload({ action: "vote", planId: plan.id, pitchId: pitch.id, vote: "in" }),
  ];
  return { planId: plan.id, pitchId: pitch.id, friend, title: ev!.title, buttons };
}

const card = (planId: string) => new DbHuddleClient(e.deps, { phoneOf: () => undefined }).getPlan(planId);

describe("an old vote button after the lock", () => {
  it.each(["cancelled", "postponed"])("%s: says the vote closed but the event was called off", async (status) => {
    const p = await lockedOn(status);
    for (const b of p.buttons) {
      await e.tap(p.friend, b);
      expect(e.lastTo(p.friend)?.text, b).toBe(`Voting has closed, but ${p.title} was ${status}. Check with the organiser.`);
    }
    const plan = (await card(p.planId))!;
    expect(plan.winner).toBeUndefined();
    expect(plan.calledOff).toEqual({ name: p.title, how: status });
  });

  it.each(["scheduled", "sold_out"])("%s: still says it is on", async (status) => {
    const p = await lockedOn(status);
    for (const b of p.buttons) {
      await e.tap(p.friend, b);
      expect(e.lastTo(p.friend)?.text, b).toBe(`Voting has closed. It's on at ${p.title}.`);
    }
    const plan = (await card(p.planId))!;
    expect(plan.winner?.pitchId).toBe(p.pitchId);
    expect(plan.calledOff).toBeUndefined();
  });
});

describe("JOIN on a decided plan", () => {
  /** The plan's link code, after adding `settings` to the decided plan. */
  async function link(planId: string, settings: Record<string, boolean | string> = {}) {
    const [r] = await e.admin.sql<{ linkCode: string }[]>`
      update public.plans set settings = settings || ${e.admin.sql.json(settings)} where id = ${planId} returning link_code`;
    return r!.linkCode;
  }
  async function saysWhereAndWhen(who: string, code: string, title: string) {
    await e.say(who, `JOIN ${code}`, { name: "Amani Demo" });
    expect(e.lastTo(who)?.text).toContain(`It's on at ${title}`);
    expect(e.lastTo(who)?.text).toMatch(/\d(am|pm)?–\d/);
    expect(e.lastTo(who)?.text).not.toContain("to vote");
    expect(JSON.stringify(e.graph.last(who)!.body)).not.toContain("Vote now");
  }

  it("says where and when to someone already in, and offers no vote", async () => {
    const p = await lockedOn("scheduled");
    await saysWhereAndWhen(p.friend, await link(p.planId), p.title);
  });

  it("says where and when to someone new whom the plan still lets in", async () => {
    const p = await lockedOn("scheduled");
    await saysWhereAndWhen(waNumber(), await link(p.planId, { loop: "v2" }), p.title);
  });

  it.each([
    ["the plan takes nobody new", {}],
    ["they wait to be let in", { loop: "v2", approval_needed: true }],
  ] as const)("says nothing about the place when %s", async (_, settings) => {
    const p = await lockedOn("scheduled");
    const code = await link(p.planId, settings);
    const who = waNumber();
    await e.say(who, `JOIN ${code}`, { name: "Amani Demo" });
    expect(e.lastTo(who)?.text).toBeDefined();
    expect(e.lastTo(who)?.text).not.toContain(p.title);
  });

  /** Someone the organiser added from the app, who has not answered yet. */
  async function invited(planId: string) {
    const b = await signIn(e);
    await e.admin.sql`insert into public.plan_members (plan_id, user_id, role, state, joined_via) values (${planId}, ${b.userId}, 'member', 'invited', 'app')`;
    return { userId: b.userId, digits: b.phone!.slice(1) };
  }
  const stateOf = async (planId: string, userId: string) =>
    (await e.admin.sql<{ state: string }[]>`select state from public.plan_members where plan_id = ${planId} and user_id = ${userId}`)[0]!.state;
  const say = {
    JOIN: async (digits: string, planId: string) => e.say(digits, `JOIN ${await link(planId)}`, { name: "Amani Demo" }),
    "I'm in": (digits: string, planId: string) => e.tapTemplate(digits, encodePayload({ action: "join", planId }), undefined),
  };

  it.each(["JOIN", "I'm in"] as const)("somebody invited who has not answered is counted as in by %s", async (how) => {
    const p = await lockedOn("scheduled");
    const b = await invited(p.planId);
    await say[how](b.digits, p.planId);
    expect(await stateOf(p.planId, b.userId)).toBe("in");
    expect(e.lastTo(b.digits)?.text).toContain("ou're in the Dinner plan. ");
    expect(e.lastTo(b.digits)?.text).toContain(`It's on at ${p.title}`);
    expect(e.lastTo(b.digits)?.text).not.toContain("already in");
  });

  it.each(["JOIN", "I'm in"] as const)("a full plan stays full: by %s they read their place in line, never the place or time", async (how) => {
    const p = await lockedOn("scheduled");
    await e.admin.sql`update public.plans set seat_limit = 2 where id = ${p.planId}`; // the organiser and the friend
    const b = await invited(p.planId);
    for (let i = 0; i < 2; i++) {
      await say[how](b.digits, p.planId);
      expect(await stateOf(p.planId, b.userId)).toBe("invited");
      expect(e.lastTo(b.digits)?.text).toContain("you're number 1 in line for a seat");
      expect(e.lastTo(b.digits)?.text).not.toContain(p.title);
    }
  });

  it("they are in and read so at once when the look at the plan fails, and an open plan is not looked at", async () => {
    const real = calls.callAs;
    const looks: string[] = [];
    const spy = vi.spyOn(calls, "callAs").mockImplementation(((...a: Parameters<typeof real>) => {
      if (a[1] !== "getPlan") return real(...a);
      looks.push(a[1]);
      return Promise.reject(new Error("made-up outage"));
    }) as typeof real);
    try {
      const p = await lockedOn("scheduled"); // its friend joins while the plan is open
      expect(looks).toEqual([]);
      const who = waNumber();
      await e.say(who, `JOIN ${await link(p.planId, { loop: "v2" })}`, { name: "Amani Demo" });
      expect(looks).toEqual(["getPlan"]);
      expect(e.lastTo(who)?.text).toBe(
        "Hi Amani, you're in the Dinner plan. Open the plan in the app for the place and time. We'll send plan updates and reminders here. Reply STOP any time to stop them.",
      );
    } finally {
      spy.mockRestore();
    }
  });
});
