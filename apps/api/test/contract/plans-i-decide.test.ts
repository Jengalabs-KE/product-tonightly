/** "I decide" (plan/25). Needs the database: run with `TEST_DB_REUSE=1` after `pnpm --filter api test:db`. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedEvent, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";
import { testCode } from "./bookings-self-helpers";
// After the helpers, which load the app: the plan modules import each other and need its order.
import { instantOf } from "../../src/modules/plans/i-decide";
import { expirePlan } from "../../src/modules/plans/timers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const day = (n: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date(Date.now() + n * 86_400_000));
const SEVEN = { day: day(3), time: "19:00" };
const EIGHT = { day: day(3), time: "20:00" };

async function ask(over: { showName?: boolean; name?: string } = {}) {
  const a = await signIn(env);
  await env.admin.sql`update public.users set first_name = ${over.name ?? "Zawadi"} where id = ${a.userId}`;
  const places = await seedPlaces(env, 3);
  const { plan } = await a.client.call("createIDecide", { body: { placeId: places[0]!, when: SEVEN, showName: over.showName ?? true } });
  const params = { planId: plan.id };
  const link = { linkCode: plan.linkCode! };
  const now = async () => (await a.client.call("getPlan", { params })).plan;
  return { a, plan, places, params, link, now, block: async () => (await now()).loop!.iDecide! };
}
type Asked = Awaited<ReturnType<typeof ask>>;

async function guest(s: Asked, body: { firstName?: string; state?: "in" | "out" | "invited"; rev?: number } = {}) {
  const joined = await caller(env).client.call("joinGuestPlan", { params: s.link, body });
  const g = caller(env, { headers: { "x-guest-token": joined.token } });
  return { ...g, card: joined.card, read: () => g.client.call("getGuestPlan", { params: s.link }) };
}
const member = async (s: Asked) => {
  const m = await signIn(env);
  await m.client.call("joinPlan", { body: { linkCode: s.link.linkCode } });
  return m;
};
const notes = async (userId: string, type: string) =>
  (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.notifications where user_id = ${userId} and type = ${type}`)[0]!.n;

describe("asking", () => {
  it("makes a plan with one place, no cutoff and no vote, that nothing decides but the organiser", async () => {
    const s = await ask();
    expect(s.plan).toMatchObject({ status: "voting", deadline: null, loop: { mode: "simple", shape: "pick_place", cutoff: null, lockAt: null } });
    expect(await s.block()).toMatchObject({
      phase: "asking", timeZone: "Africa/Nairobi", timeFixed: false, wallpaper: "night-dinner", inCount: 1, inBeforeChange: 0, changed: null, showName: true, suggestions: [],
      start: instantOf(SEVEN, "Africa/Nairobi").toISOString(),
    });
    const timers = await env.admin.sql<{ kind: string }[]>`select kind from public.job_timers where target_id = ${s.plan.id} and fired_at is null`;
    expect(timers.map((t) => t.kind)).toEqual(["plan_expire"]);
    const { plans } = await s.a.client.call("listPlans", { query: {} });
    expect(plans.find((p) => p.id === s.plan.id)).toMatchObject({ iDecide: true, deadline: null });
  });

  it("refuses what an ask does not have: more places, a vote, a cutoff, turning down, taking the place back", async () => {
    const s = await ask();
    const [pitch] = (await s.a.client.call("listPitches", { params: s.params })).pitches;
    const p = { ...s.params, pitchId: pitch!.id };
    await expectApiError(s.a.client.call("createPitch", { params: s.params, body: { placeId: s.places[1]! } }), 409, "conflict");
    await expectApiError(s.a.client.call("withdrawPitch", { params: p }), 409, "conflict");
    await expectApiError(s.a.client.call("rejectOption", { params: p }), 409, "conflict");
    await expectApiError(s.a.client.call("updatePlan", { params: s.params, body: { mode: "open" } }), 409, "conflict");
    await expectApiError(s.a.client.call("updatePlan", { params: s.params, body: { deadline: new Date(Date.now() + 3600_000).toISOString() } }), 409, "conflict");
    await expectApiError(s.a.client.call("nudgeFriends", { params: s.params }), 409, "conflict");
    const g = await guest(s);
    await expectApiError(g.client.call("voteGuestPlan", { params: s.link, body: { pitchId: pitch!.id, value: "in" } }), 409, "conflict");
    await expectApiError(g.client.call("pitchGuestPlan", { params: s.link, body: { placeId: s.places[1]! } }), 403, "forbidden");
  });

  it("refuses a time gone by, one too far ahead and a place that is not listed", async () => {
    const a = await signIn(env);
    const [placeId] = await seedPlaces(env, 1);
    const make = (when: { day: string; time: string }, id = placeId!) => a.client.call("createIDecide", { body: { placeId: id, when, showName: false } });
    await expectApiError(make({ day: day(-1), time: "19:00" }), 400, "bad_request");
    await expectApiError(make({ day: day(120), time: "19:00" }), 400, "bad_request");
    await expectApiError(make(SEVEN, "00000000-0000-4000-8000-000000000000"), 404);
  });

  it("takes an event's own time and keeps it", async () => {
    const a = await signIn(env);
    const [placeId, other] = await seedPlaces(env, 2);
    const eventId = await seedEvent(env, placeId!);
    const [ev] = await env.admin.sql<{ at: Date }[]>`select starts_at as at from public.events where id = ${eventId}`;
    const { plan } = await a.client.call("createIDecide", { body: { eventId, showName: false } });
    expect(plan.loop!.iDecide).toMatchObject({ timeFixed: true, place: { kind: "event" }, start: ev!.at.toISOString() });
    await expectApiError(a.client.call("changeIDecideTime", { params: { planId: plan.id }, body: { rev: plan.version, when: EIGHT } }), 409, "conflict");
    const s = { link: { linkCode: plan.linkCode! } } as Asked;
    const g = await guest(s, { state: "invited" });
    await expectApiError(g.client.call("suggestGuestPlan", { params: s.link, body: { when: EIGHT } }), 409, "conflict");
    // Another place instead of the event: its time no longer holds the plan.
    await g.client.call("suggestGuestPlan", { params: s.link, body: { placeId: other! } });
    const [sug] = (await a.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.iDecide!.suggestions!;
    const after = await a.client.call("takeIDecideSuggestion", { params: { planId: plan.id, suggestionId: sug!.id }, body: { rev: plan.version } });
    expect(after.plan.loop!.iDecide).toMatchObject({ timeFixed: false, changed: "place", place: { kind: "place" } });
  });

  it("is off with the switch, but links already sent keep working", async () => {
    const s = await ask();
    const off = await testEnv({ iDecide: false });
    try {
      const a = await signIn(off);
      await expectApiError(a.client.call("createIDecide", { body: { placeId: s.places[0]!, when: SEVEN, showName: false } }), 404, "not_found");
      expect((await caller(off).client.call("getGuestPlan", { params: s.link })).iDecide?.phase).toBe("asking");
    } finally {
      await off.close();
    }
  });
});

describe("answers and privacy", () => {
  it("yes, no and undecided guests: the organiser sees who, a stranger sees counts only", async () => {
    const s = await ask();
    await guest(s, { firstName: "Baraka", state: "in" });
    await guest(s, { firstName: "Neema", state: "out" });
    await guest(s, { state: "invited" });
    const b = await s.block();
    expect(b.inCount).toBe(2);
    expect(b.people!.map((p) => [p.name, p.state])).toEqual([["Zawadi", "in"], ["Baraka", "in"], ["Neema", "out"], ["Guest", "invited"]]);
    const stranger = await caller(env).client.call("getGuestPlan", { params: s.link });
    expect(stranger).toMatchObject({ names: null, you: null, inCount: 2, iDecide: { inCount: 2, askAgain: false, mySuggestion: null } });
    expect(JSON.stringify(stranger)).not.toMatch(/Baraka|Neema/);
    const m = await member(s);
    expect((await m.client.call("getPlan", { params: s.params })).plan.loop!.iDecide).toMatchObject({ people: null, suggestions: null });
    await expectApiError(m.client.call("confirmIDecide", { params: s.params, body: { rev: s.plan.version } }), 403, "forbidden");
    await expectApiError(m.client.call("changeIDecideTime", { params: s.params, body: { rev: s.plan.version, when: EIGHT } }), 403, "forbidden");
    const other = await signIn(env);
    await expectApiError(other.client.call("confirmIDecide", { params: s.params, body: { rev: s.plan.version } }), 404);
  });

  it("the organiser's name is nowhere on the link unless they agreed", async () => {
    const s = await ask({ showName: false, name: "Kipenzi" });
    const g = await guest(s, { firstName: "Baraka", state: "in" });
    const seen = [g.card, await g.read(), await caller(env).client.call("getGuestPlan", { params: s.link }), await caller(env).client.call("planPreview", { params: s.link })];
    expect(JSON.stringify(seen)).not.toContain("Kipenzi");
    const yes = await ask({ showName: true, name: "Kipenzi" });
    expect((await caller(env).client.call("getGuestPlan", { params: yes.link })).organiser).toBe("Kipenzi");
    expect((await caller(env).client.call("planPreview", { params: yes.link })).organiserFirstName).toBe("Kipenzi");
  });

  it("a full plan takes no more yes, still takes a no, and has room again when someone drops out", async () => {
    const s = await ask();
    await env.admin.sql`update public.plans set max_members = 2 where id = ${s.plan.id}`;
    const g = await guest(s, { state: "in" });
    expect(g.card.iDecide!.full).toBe(true);
    await expectApiError(guest(s, { state: "in" }), 409, "plan_full");
    await expectApiError(guest(s, { state: "invited" }), 409, "plan_full");
    const no = await guest(s, { state: "out" });
    await expectApiError(no.client.call("answerGuestPlan", { params: s.link, body: { state: "in" } }), 409, "plan_full");
    // Someone who is in can say so again on a full plan.
    await g.client.call("answerGuestPlan", { params: s.link, body: { state: "in" } });
    await g.client.call("answerGuestPlan", { params: s.link, body: { state: "out" } });
    expect((await no.client.call("answerGuestPlan", { params: s.link, body: { state: "in" } })).you!.state).toBe("in");
  });

  it("a first answer on any other plan is refused, so old pages behave as before", async () => {
    const a = await signIn(env);
    const d = day(2);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", planDate: d, proposedWindow: { start: `${d}T16:00:00.000Z`, end: `${d}T19:00:00.000Z` }, preset: "simple" } });
    const link = { linkCode: plan.linkCode! };
    await expectApiError(caller(env).client.call("joinGuestPlan", { params: link, body: { state: "out" } }), 400, "bad_request");
    const j = await caller(env).client.call("joinGuestPlan", { params: link, body: {} });
    const g = caller(env, { headers: { "x-guest-token": j.token } });
    await expectApiError(g.client.call("suggestGuestPlan", { params: link, body: { when: EIGHT } }), 409, "conflict");
    await expectApiError(a.client.call("confirmIDecide", { params: { planId: plan.id }, body: { rev: 1 } }), 404);
    expect(j.card.iDecide).toBeUndefined();
  });
});

describe("suggestions", () => {
  it("one per guest, a new one replaces it, and the organiser takes one with a tap", async () => {
    const s = await ask();
    const g = await guest(s, { firstName: "Baraka", state: "in" });
    const g2 = await guest(s, { firstName: "Neema", state: "out" });
    await g.client.call("suggestGuestPlan", { params: s.link, body: { placeId: s.places[1]! } });
    const card = await g.client.call("suggestGuestPlan", { params: s.link, body: { when: EIGHT } });
    expect(card.iDecide!.mySuggestion).toMatchObject({ start: instantOf(EIGHT, "Africa/Nairobi").toISOString(), placeName: null });
    expect((await g2.client.call("suggestGuestPlan", { params: s.link, body: { placeId: s.places[2]! } })).iDecide!.mySuggestion!.placeName).toMatch(/^Test Place/);
    const b = await s.block();
    expect(b.suggestions!.map((x) => x.by).sort()).toEqual(["Baraka", "Neema"]);
    const time = b.suggestions!.find((x) => x.by === "Baraka")!;
    const after = (await s.a.client.call("takeIDecideSuggestion", { params: { ...s.params, suggestionId: time.id }, body: { rev: b.rev } })).plan.loop!.iDecide!;
    // Baraka's yes was for 7pm. It is kept, and shown as old until they answer again.
    expect(after).toMatchObject({ start: time.start, changed: "time", inCount: 1, inBeforeChange: 1 });
    expect(after.suggestions!.map((x) => x.by)).toEqual(["Neema"]);
    expect((await g.read()).iDecide).toMatchObject({ askAgain: true, changed: "time", mySuggestion: null });
    const again = await g.client.call("answerGuestPlan", { params: s.link, body: { state: "in", rev: after.rev } });
    expect(again.iDecide).toMatchObject({ askAgain: false, inCount: 2, inBeforeChange: 0 });
  });

  it("refuses the same time, the same place, another city, a place off the list and a time gone by", async () => {
    const s = await ask();
    const g = await guest(s, { state: "invited" });
    const send = (body: { when: { day: string; time: string } } | { placeId: string }) => g.client.call("suggestGuestPlan", { params: s.link, body });
    await expectApiError(send({ when: SEVEN }), 400, "bad_request");
    await expectApiError(send({ when: { day: day(-1), time: "19:00" } }), 400, "bad_request");
    await expectApiError(send({ placeId: s.places[0]! }), 400, "bad_request");
    const [far] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set city_id = null where id = ${far!}`;
    await expectApiError(send({ placeId: far! }), 400, "bad_request");
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${s.places[1]!}`;
    await expectApiError(send({ placeId: s.places[1]! }), 404, "not_listed");
    await expectApiError(caller(env).client.call("suggestGuestPlan", { params: s.link, body: { when: EIGHT } }), 401, "guest_token_invalid");
  });

  it("one that can no longer be used is not offered, and a removed guest's goes with them", async () => {
    const s = await ask();
    const g = await guest(s, { firstName: "Baraka", state: "invited" });
    await g.client.call("suggestGuestPlan", { params: s.link, body: { placeId: s.places[1]! } });
    const id = (await s.block()).suggestions![0]!.id;
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${s.places[1]!}`;
    expect((await s.block()).suggestions).toEqual([]);
    await expectApiError(s.a.client.call("takeIDecideSuggestion", { params: { ...s.params, suggestionId: id }, body: { rev: s.plan.version } }), 404);
    await g.client.call("suggestGuestPlan", { params: s.link, body: { when: EIGHT } });
    const { guests } = await s.a.client.call("listPlanGuests", { params: s.params });
    await s.a.client.call("removeGuest", { params: { ...s.params, guestId: guests[0]!.guestId } });
    expect((await s.block()).suggestions).toEqual([]);
  });
});

describe("it's on", () => {
  it("locks the plan once, tells the members who are in once, and closes suggestions", async () => {
    const s = await ask();
    const m = await member(s);
    const g = await guest(s, { state: "in" });
    const rev = (await s.block()).rev;
    // Two phones at once: one lock, one push, both see it on.
    const both = await Promise.all([1, 2].map(() => s.a.client.call("confirmIDecide", { params: s.params, body: { rev } })));
    expect(both.map((r) => r.plan.loop!.iDecide!.phase)).toEqual(["on", "on"]);
    expect(await notes(m.userId, "plan_locked")).toBe(1);
    expect(await notes(s.a.userId, "plan_locked")).toBe(0);
    const [r] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_results where plan_id = ${s.plan.id}`;
    expect(r!.n).toBe(1);
    expect((await g.read())).toMatchObject({ status: "locked", winner: { name: expect.stringMatching(/^Test Place/) }, iDecide: { phase: "on", inCount: 3 } });
    await expectApiError(g.client.call("suggestGuestPlan", { params: s.link, body: { when: EIGHT } }), 409, "plan_closed");
    // A late yes still counts; opening a vote again does not exist here.
    expect((await guest(s, { state: "in" })).card.iDecide!.inCount).toBe(4);
    await expectApiError(s.a.client.call("reopenPlan", { params: s.params, body: {} }), 409, "conflict");
    await expectApiError(s.a.client.call("pickOtherWinner", { params: s.params }), 409, "conflict");
  });

  it("confirming while the other host changes the time: the one who was looking at the old plan is told", async () => {
    const s = await ask();
    const co = await member(s);
    await env.admin.sql`update public.plans set co_organiser_id = ${co.userId} where id = ${s.plan.id}`;
    const { rev } = await s.block();
    await s.a.client.call("changeIDecideTime", { params: s.params, body: { rev, when: EIGHT } });
    await expectApiError(co.client.call("confirmIDecide", { params: s.params, body: { rev } }), 409, "conflict");
    expect((await s.block()).phase).toBe("asking");
    await co.client.call("confirmIDecide", { params: s.params, body: { rev: rev + 1 } });
    expect(await s.block()).toMatchObject({ phase: "on", start: instantOf(EIGHT, "Africa/Nairobi").toISOString() });
  });

  it("the app's older lock buttons mean \"It's on\" here", async () => {
    const s = await ask();
    await s.a.client.call("lockPlan", { params: s.params });
    expect((await s.block()).phase).toBe("on");
    const t = await ask();
    const [pitch] = (await t.a.client.call("listPitches", { params: t.params })).pitches;
    await t.a.client.call("updatePlan", { params: t.params, body: { lock: { pitchId: pitch!.id, how: "pick" } } });
    expect((await t.block()).phase).toBe("on");
  });

  it("is refused for a place that went off the list", async () => {
    const s = await ask();
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${s.places[0]!}`;
    expect((await s.block()).place.name).toBeNull();
    await expectApiError(s.a.client.call("confirmIDecide", { params: s.params, body: { rev: s.plan.version } }), 409, "conflict");
  });
});

describe("a new time", () => {
  it("after it's on: stays on, keeps the length, tells members, and an answer to the old time is refused", async () => {
    const s = await ask();
    const m = await member(s);
    const g = await guest(s, { firstName: "Baraka", state: "in" });
    const on = (await s.a.client.call("confirmIDecide", { params: s.params, body: { rev: s.plan.version } })).plan;
    const late = { day: day(4), time: "23:30" };
    const after = (await s.a.client.call("changeIDecideTime", { params: s.params, body: { rev: on.version, when: late } })).plan;
    const b = after.loop!.iDecide!;
    expect(after.planDate).toBe(day(4));
    expect(b).toMatchObject({ phase: "on", changed: "time", inCount: 1, inBeforeChange: 2 });
    expect(Date.parse(b.end) - Date.parse(b.start)).toBe(3 * 3600_000);
    expect(await notes(m.userId, "plan_changed")).toBe(1);
    // Baraka's page still shows the old time: their tap must not count for the new one.
    await expectApiError(g.client.call("answerGuestPlan", { params: s.link, body: { state: "in", rev: on.version } }), 409, "conflict");
    await expectApiError(guest(s, { state: "in", rev: on.version }), 409, "conflict");
    // The same for a signed-in member whose page is old.
    await expectApiError(m.client.call("setMyState", { params: s.params, body: { state: "in", rev: on.version } }), 409, "conflict");
    expect((await s.block())).toMatchObject({ inCount: 1, inBeforeChange: 2 });
    await m.client.call("setMyState", { params: s.params, body: { state: "in", rev: b.rev } });
    expect((await s.block())).toMatchObject({ inCount: 2, inBeforeChange: 1 });
    // An app that sends no rev answers as before.
    await m.client.call("setMyState", { params: s.params, body: { state: "in" } });
    const due = await env.admin.sql<{ at: Date }[]>`select due_at as at from public.job_timers where target_id = ${s.plan.id} and kind = 'plan_expire' and fired_at is null`;
    expect(due.map((d) => d.at.getTime())).toEqual([Date.parse(b.start) + 48 * 3600_000]);
  });

  it("a member's vote from an old page does not count for the new time", async () => {
    const s = await ask();
    const m = await member(s);
    const [pitch] = (await s.a.client.call("listPitches", { params: s.params })).pitches;
    const vote = (rev?: number) => m.client.call("castVote", { params: { ...s.params, pitchId: pitch!.id }, body: { value: "in", ...(rev === undefined ? {} : { rev }) } });
    const after = (await s.a.client.call("changeIDecideTime", { params: s.params, body: { rev: s.plan.version, when: EIGHT } })).plan;
    await expectApiError(vote(s.plan.version), 409, "conflict");
    expect(await s.block()).toMatchObject({ inCount: 1, inBeforeChange: 1 });
    await vote(after.loop!.iDecide!.rev);
    expect(await s.block()).toMatchObject({ inCount: 2, inBeforeChange: 0 });
    // Today's phone app sends no rev, and its vote still counts.
    await vote();
  });

  it("a member's time answer from an old page does not count for the new time", async () => {
    const s = await ask();
    const m = await member(s);
    const answer = (rev?: number) => m.client.call("putAvailability", { params: s.params, body: { answer: "works", ...(rev === undefined ? {} : { rev }) } });
    await answer(s.plan.version);
    const after = (await s.a.client.call("changeIDecideTime", { params: s.params, body: { rev: s.plan.version, when: EIGHT } })).plan;
    await expectApiError(answer(s.plan.version), 409, "conflict");
    expect(await s.block()).toMatchObject({ inCount: 1, inBeforeChange: 1 });
    await answer(after.loop!.iDecide!.rev);
    expect(await s.block()).toMatchObject({ inCount: 2, inBeforeChange: 0 });
    // An app without the change sends no rev, and its answer still counts.
    await answer();
  });

  it("through the app's older time routes too, on its own", async () => {
    const s = await ask();
    const g = await guest(s, { state: "in" });
    const w = { start: instantOf(EIGHT, "Africa/Nairobi").toISOString(), end: instantOf({ ...EIGHT, time: "22:00" }, "Africa/Nairobi").toISOString() };
    await expectApiError(s.a.client.call("updatePlan", { params: s.params, body: { proposedWindow: w, title: "x" } }), 400);
    await s.a.client.call("updatePlan", { params: s.params, body: { proposedWindow: w } });
    expect(await s.block()).toMatchObject({ start: w.start, end: w.end, changed: "time", inBeforeChange: 1 });
    expect((await g.read()).iDecide!.askAgain).toBe(true);
  });

  it("is refused while a booking stands", async () => {
    const s = await ask();
    const on = (await s.a.client.call("confirmIDecide", { params: s.params, body: { rev: s.plan.version } })).plan;
    await env.admin.sql`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code)
      values (${s.plan.id}, ${s.places[0]!}, ${s.a.userId}, 1, 'call_self', 'handed_off', ${on.proposedWindow!.start}, 4, ${testCode()})`;
    await expectApiError(s.a.client.call("changeIDecideTime", { params: s.params, body: { rev: on.version, when: EIGHT } }), 409, "conflict");
  });
});

describe("off, back on, over", () => {
  it("everyone who opened the link sees that it is off, without names, and nothing more can be answered", async () => {
    const s = await ask();
    const g = await guest(s, { firstName: "Baraka", state: "in" });
    await s.a.client.call("cancelPlan", { params: s.params });
    const card = await g.read();
    expect(card).toMatchObject({ status: "cancelled", names: null, iDecide: { phase: "off" } });
    expect((await caller(env).client.call("getGuestPlan", { params: s.link })).iDecide!.phase).toBe("off");
    await expectApiError(g.client.call("answerGuestPlan", { params: s.link, body: { state: "in" } }), 409, "plan_closed");
    await expectApiError(guest(s), 409, "plan_closed");
    await expectApiError(s.a.client.call("confirmIDecide", { params: s.params, body: { rev: s.plan.version } }), 409, "plan_closed");
    const back = await s.a.client.call("restorePlan", { params: s.params });
    expect(back.plan).toMatchObject({ status: "voting", deadline: null, loop: { cutoff: null, iDecide: { phase: "asking", inCount: 2 } } });
    expect(card.iDecide!.rev).toBeLessThan(back.plan.version);
  });

  it("after its time the page says it is over, and two days later the link is gone", async () => {
    const s = await ask();
    const g = await guest(s, { state: "in" });
    const end = (ago: string) => env.admin.sql`update public.plans set agreed_window = null,
      proposed_window = tstzrange(now() - ${ago}::interval - interval '3 hours', now() - ${ago}::interval, '[)') where id = ${s.plan.id}`;
    await end("1 minute");
    expect((await g.read()).iDecide!.phase).toBe("over");
    await expectApiError(g.client.call("answerGuestPlan", { params: s.link, body: { state: "out" } }), 409, "plan_closed");
    await expectApiError(guest(s), 409, "plan_closed");
    await expectApiError(s.a.client.call("confirmIDecide", { params: s.params, body: { rev: s.plan.version } }), 409, "plan_closed");
    await end("49 hours");
    await expectApiError(g.read(), 404, "link_gone");
    // One nobody confirmed does not stay open for ever.
    expect(await env.admin.service(null, (tx) => expirePlan(tx, s.plan.id))).toMatchObject({ action: "expired" });
    expect((await s.now()).status).toBe("expired");
  });

  it("after its time a signed-in person can neither join nor answer", async () => {
    const s = await ask();
    const m = await member(s);
    await env.admin.sql`update public.plans set agreed_window = null,
      proposed_window = tstzrange(now() - interval '3 hours', now() - interval '1 minute', '[)') where id = ${s.plan.id}`;
    const late = await signIn(env);
    await expectApiError(late.client.call("joinPlan", { body: { linkCode: s.link.linkCode } }), 409, "plan_closed");
    await expectApiError(m.client.call("setMyState", { params: s.params, body: { state: "out" } }), 409, "plan_closed");
    // Someone already on it can still open it from the link.
    expect((await m.client.call("joinPlan", { body: { linkCode: s.link.linkCode } })).planId).toBe(s.plan.id);
  });

  it("after its time no other call answers for a member: a vote, a time answer or an offered seat", async () => {
    const s = await ask();
    const m = await member(s);
    const [pitch] = (await s.a.client.call("listPitches", { params: s.params })).pitches;
    const before = (await s.block()).inCount;
    await env.admin.sql`update public.plans set agreed_window = null,
      proposed_window = tstzrange(now() - interval '3 hours', now() - interval '1 minute', '[)') where id = ${s.plan.id}`;
    await expectApiError(m.client.call("castVote", { params: { ...s.params, pitchId: pitch!.id }, body: { value: "in" } }), 409, "plan_closed");
    await expectApiError(m.client.call("putAvailability", { params: s.params, body: { answer: "cant" } }), 409, "plan_closed");
    await expectApiError(m.client.call("takePlanSeat", { params: s.params }), 409, "plan_closed");
    expect((await s.block()).inCount).toBe(before);
  });

  it("after its time \"Still coming?\" from a member changes nothing", async () => {
    const s = await ask();
    const m = await member(s);
    await m.client.call("setMyState", { params: s.params, body: { state: "in" } });
    await s.a.client.call("confirmIDecide", { params: s.params, body: { rev: (await s.now()).version } });
    await env.admin.sql`update public.plans set agreed_window = null,
      proposed_window = tstzrange(now() - interval '3 hours', now() - interval '1 minute', '[)') where id = ${s.plan.id}`;
    await expectApiError(m.client.call("answerStillComing", { params: s.params, body: { answer: "no" } }), 409, "plan_closed");
    expect((await s.block()).inCount).toBe(2);
  });

  it("the link ends two days after the start; a called-off plan keeps its page until two days after its end", async () => {
    // A three-hour plan, 46 hours after its end: 49 hours after its start.
    const past = async (s: Asked, ended: number) => env.admin.sql`update public.plans set agreed_window = null,
      proposed_window = tstzrange(now() - make_interval(hours => ${ended + 3}), now() - make_interval(hours => ${ended}), '[)') where id = ${s.plan.id}`;
    const open = await ask();
    await past(open, 46);
    expect(await env.admin.service(null, (tx) => expirePlan(tx, open.plan.id))).toMatchObject({ action: "expired" });
    await expectApiError(caller(env).client.call("getGuestPlan", { params: open.link }), 404, "link_gone");
    const off = await ask();
    await off.a.client.call("cancelPlan", { params: off.params });
    await past(off, 46);
    expect((await caller(env).client.call("getGuestPlan", { params: off.link })).status).toBe("cancelled");
    await past(off, 49);
    await expectApiError(caller(env).client.call("getGuestPlan", { params: off.link }), 404, "link_gone");
  });

  it("a plan that happened keeps its page after the two days", async () => {
    const s = await ask();
    await env.admin.sql`update public.plans set status = 'happened', agreed_window = null,
      proposed_window = tstzrange(now() - interval '53 hours', now() - interval '50 hours', '[)') where id = ${s.plan.id}`;
    expect((await caller(env).client.call("getGuestPlan", { params: s.link })).status).toBe("happened");
  });

  it("a called-off plan of any other kind says so too, with no places", async () => {
    const a = await signIn(env);
    const d = day(2);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", planDate: d, proposedWindow: { start: `${d}T16:00:00.000Z`, end: `${d}T19:00:00.000Z` }, preset: "simple" } });
    await a.client.call("cancelPlan", { params: { planId: plan.id } });
    expect(await caller(env).client.call("getGuestPlan", { params: { linkCode: plan.linkCode! } })).toMatchObject({ status: "cancelled", options: [], names: null });
  });
});

it("reads a day and time on the wall clock of the plan's city, also across a clock change", () => {
  expect(instantOf({ day: "2026-12-25", time: "19:00" }, "Africa/Nairobi").toISOString()).toBe("2026-12-25T16:00:00.000Z");
  expect(instantOf({ day: "2026-03-29", time: "19:00" }, "Europe/London").toISOString()).toBe("2026-03-29T18:00:00.000Z");
  expect(instantOf({ day: "2026-03-29", time: "00:30" }, "Europe/London").toISOString()).toBe("2026-03-29T00:30:00.000Z");
  expect(instantOf({ day: "2026-12-31", time: "23:00" }, "America/New_York").toISOString()).toBe("2027-01-01T04:00:00.000Z");
});


describe("an event that was called off", () => {
  async function askEvent() {
    const a = await signIn(env);
    const [placeId] = await seedPlaces(env, 1);
    const eventId = await seedEvent(env, placeId!);
    const { plan } = await a.client.call("createIDecide", { body: { eventId, showName: false } });
    const g = await guest({ link: { linkCode: plan.linkCode! } } as Asked, { state: "in" });
    const callOff = () => env.admin.sql`update public.events set status = 'cancelled' where id = ${eventId}`;
    const block = async () => (await a.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.iDecide!;
    return { a, plan, eventId, g, callOff, block };
  }

  it("tells the guest and the organiser, and \"It's on\" is refused", async () => {
    const s = await askEvent();
    expect((await s.block()).calledOff).toBeUndefined();
    await s.callOff();
    expect((await s.block()).calledOff).toBe(true);
    expect((await s.g.read()).iDecide?.calledOff).toBe(true);
    await expectApiError(s.a.client.call("confirmIDecide", { params: { planId: s.plan.id }, body: { rev: s.plan.version } }), 409, "conflict");
    expect((await s.block()).phase).toBe("asking");
  });

  it("cannot be asked about", async () => {
    const s = await askEvent();
    await s.callOff();
    await expectApiError(s.a.client.call("createIDecide", { body: { eventId: s.eventId, showName: false } }), 409, "conflict");
  });
});
