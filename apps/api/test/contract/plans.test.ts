/** Contract tests: Plans, members, availability, needs, pitches, votes, chat. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

describe("plans", () => {
  it("create checks the window and deadline; listPlans and getPlan", async () => {
    const a = await signIn(env);
    const t = tomorrowEvening();
    await expectApiError(a.client.call("createPlan", { body: { occasion: "dinner", planDate: "2020-01-01", proposedWindow: { start: "2020-01-01T16:00:00Z", end: "2020-01-01T18:00:00Z" } } }), 400);
    await expectApiError(a.client.call("createPlan", { body: { occasion: "dinner", ...t, proposedWindow: { start: t.proposedWindow.start, end: new Date(Date.parse(t.proposedWindow.start) + 20 * 3600_000).toISOString() } } }), 400);
    await expectApiError(a.client.call("createPlan", { body: { occasion: "dinner", ...t, deadline: new Date(Date.parse(t.proposedWindow.end) + 60_000).toISOString() } }), 400);
    await expectApiError(a.client.call("createPlan", { body: { occasion: "dinner", ...t, proposedWindow: { start: t.proposedWindow.end, end: t.proposedWindow.start } } }), 400);
    const deadline = new Date(Date.parse(t.proposedWindow.start) - 3 * 3600_000).toISOString();
    const { plan } = await a.client.call("createPlan", { body: { occasion: "brunch", title: "Birthday brunch", ...t, deadline, settings: { pitchLimit: 5 } } });
    expect(plan).toMatchObject({ title: "Birthday brunch", occasion: "brunch", status: "gathering", deadline, settings: { pitchLimit: 5 } });
    expect(plan.pitchAllowance).toEqual({ limit: 5, used: 0, left: 5 });
    expect((await a.client.call("listPlans")).plans.some((p) => p.id === plan.id)).toBe(true);
    expect((await a.client.call("listPlans", { query: { status: "locked" } })).plans.some((p) => p.id === plan.id)).toBe(false);
    expect((await a.client.call("getPlan", { params: { planId: plan.id } })).plan.id).toBe(plan.id);
    const g = await signIn(env, { guest: "Halima" });
    await expectApiError(g.client.call("createPlan", { body: { occasion: "dinner", ...t } }), 403, "guest_not_allowed");
  });

  it("updatePlan, confirmWindow and cancelPlan are the organiser's", async () => {
    const a = await signIn(env);
    const b = await signIn(env);
    const t = tomorrowEvening();
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...t } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await expectApiError(b.client.call("updatePlan", { params: { planId: plan.id }, body: { title: "Mine" } }), 403);
    const later = { start: new Date(Date.parse(t.proposedWindow.start) + 3600_000).toISOString(), end: new Date(Date.parse(t.proposedWindow.end) + 3600_000).toISOString() };
    const up = await a.client.call("updatePlan", { params: { planId: plan.id }, body: { title: "Late dinner", proposedWindow: later, settings: { showPitchedBy: true } } });
    expect(up.plan).toMatchObject({ title: "Late dinner", proposedWindow: later, settings: { showPitchedBy: true } });
    expect(up.plan.version).toBeGreaterThan(plan.version);
    // Timers follow the new version: exactly one open deadline timer.
    const timers = await env.admin.sql<{ v: number }[]>`select expected_version as v from public.job_timers where target_id = ${plan.id} and kind = 'plan_deadline' and fired_at is null`;
    expect(timers).toEqual([{ v: up.plan.version }]);
    const dl = new Date(Date.now() + 2 * 3600_000).toISOString();
    expect((await a.client.call("updatePlan", { params: { planId: plan.id }, body: { deadline: dl } })).plan.deadline).toBe(dl);
    await expectApiError(a.client.call("updatePlan", { params: { planId: plan.id }, body: { deadline: "2020-01-01T00:00:00Z" } }), 400);

    await expectApiError(b.client.call("confirmWindow", { params: { planId: plan.id }, body: later }), 403);
    expect((await a.client.call("confirmWindow", { params: { planId: plan.id }, body: later })).plan.agreedWindow).toEqual(later);

    await expectApiError(b.client.call("cancelPlan", { params: { planId: plan.id } }), 403);
    const c = await a.client.call("cancelPlan", { params: { planId: plan.id } });
    expect(c.plan.status).toBe("cancelled");
    await expectApiError(a.client.call("cancelPlan", { params: { planId: plan.id } }), 409, "plan_closed");
    await expectApiError(caller(env).client.call("planPreview", { params: { linkCode: plan.linkCode! } }), 404);
    const open = await env.admin.sql`select 1 from public.job_timers where target_id = ${plan.id} and fired_at is null`;
    expect(open).toHaveLength(0);
  });

  it("joining: approval needed, link off, full Plan, invites, removing and leaving", async () => {
    const a = await signIn(env);
    const b = await signIn(env);
    const c = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), settings: { approvalNeeded: true } } });
    expect((await caller(env).client.call("planPreview", { params: { linkCode: plan.linkCode! } })).approvalNeeded).toBe(true);
    const j = await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    expect(j.joinApproved).toBe(false);
    await expectApiError(b.client.call("getPlan", { params: { planId: plan.id } }), 404);
    expect((await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } })).joinApproved).toBe(false);
    await expectApiError(c.client.call("approveMember", { params: { planId: plan.id, userId: b.userId } }), 404);
    const ok = await a.client.call("approveMember", { params: { planId: plan.id, userId: b.userId } });
    expect(ok.member).toMatchObject({ userId: b.userId, joinApproved: true });
    // Tapped again after an answer that got lost: the same answer, and they are told once.
    const again = await a.client.call("approveMember", { params: { planId: plan.id, userId: b.userId } });
    expect(again.member).toMatchObject({ userId: b.userId, joinApproved: true });
    expect(await env.admin.sql`select 1 from public.notifications where user_id = ${b.userId} and type = 'plan_join_approved'`).toHaveLength(1);
    await expectApiError(a.client.call("approveMember", { params: { planId: plan.id, userId: c.userId } }), 404);

    await a.client.call("updatePlan", { params: { planId: plan.id }, body: { settings: { anyoneWithLink: false } } });
    await expectApiError(c.client.call("joinPlan", { body: { linkCode: plan.linkCode! } }), 403);
    await expectApiError(c.client.call("joinPlan", { body: { linkCode: "nosuchcode1" } }), 404);

    // Invite: only people you know (c follows a).
    await expectApiError(a.client.call("addPlanMembers", { params: { planId: plan.id }, body: { userIds: [c.userId] } }), 400);
    await c.client.call("follow", { params: { userId: a.userId } });
    const inv = await a.client.call("addPlanMembers", { params: { planId: plan.id }, body: { userIds: [c.userId] } });
    expect(inv.plan.members.find((m) => m.userId === c.userId)).toMatchObject({ state: "invited" });

    // The organiser removes c; b leaves; then the organiser leaves and b... is gone, so c? Hand-over to the earliest.
    await expectApiError(b.client.call("removeMember", { params: { planId: plan.id, userId: c.userId } }), 403);
    await a.client.call("removeMember", { params: { planId: plan.id, userId: c.userId } });
    await expectApiError(c.client.call("getPlan", { params: { planId: plan.id } }), 404);
    await a.client.call("removeMember", { params: { planId: plan.id, userId: a.userId } });
    const handed = await b.client.call("getPlan", { params: { planId: plan.id } });
    expect(handed.plan.organiserId).toBe(b.userId);
    expect(handed.plan.myRole).toBe("organiser");
  });

  it("open voting can't be turned on after a private vote", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const p = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: placeId! } });
    await a.client.call("castVote", { params: { planId: plan.id, pitchId: p.pitch.id }, body: { value: "in" } });
    await expectApiError(a.client.call("updatePlan", { params: { planId: plan.id }, body: { settings: { openVoting: true } } }), 409);
    const fresh = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const on = await a.client.call("updatePlan", { params: { planId: fresh.plan.id }, body: { settings: { openVoting: true } } });
    expect(on.plan.settings.openVoting).toBe(true);
  });

  it("a Plan has at most 40 people", async () => {
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "party", ...tomorrowEvening() } });
    await env.admin.sql`update public.plans set max_members = 2 where id = ${plan.id}`;
    const b = await signIn(env);
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const c = await signIn(env);
    await expectApiError(c.client.call("joinPlan", { body: { linkCode: plan.linkCode! } }), 409, "plan_full");
  });

  it("setMyState: out, then back in; out members can't pitch or vote", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const a = await signIn(env);
    const b = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const p = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: placeId! } });
    const out = await b.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    expect(out.member.state).toBe("out");
    await expectApiError(b.client.call("castVote", { params: { planId: plan.id, pitchId: p.pitch.id }, body: { value: "in" } }), 409);
    const avail = await a.client.call("listAvailability", { params: { planId: plan.id } });
    expect(avail.answers.find((x) => x.userId === b.userId)!.answer).toBe("cant");
    expect((await b.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } })).member.state).toBe("in");
    await b.client.call("castVote", { params: { planId: plan.id, pitchId: p.pitch.id }, body: { value: "in" } });
  });

  it("availability: other_time needs ranges; needs: set, read own, clear", async () => {
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await expectApiError(a.client.call("putAvailability", { params: { planId: plan.id }, body: { answer: "other_time" } }), 400);
    const w = tomorrowEvening().proposedWindow;
    const r = await a.client.call("putAvailability", { params: { planId: plan.id }, body: { answer: "other_time", ranges: [w] } });
    expect(r.availability).toEqual({ userId: a.userId, answer: "other_time", ranges: [w] });
    await a.client.call("recordConsent", { body: { type: "location", granted: true, wordingVersion: "v1", surface: "plan" } });
    const n = await a.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 300000, currency: "KES", notTonight: ["club"], startPoint: { lat: -1.2633, lng: 36.8045 } } });
    expect(n.needs).toMatchObject({ budgetCapMinor: 300000, currency: "KES", notTonight: ["club"] });
    // Stored rounded to about 500 m.
    expect(Math.abs(n.needs!.startPoint!.lat - -1.2633)).toBeLessThan(0.005);
    expect(n.needs!.startPoint!.lat).not.toBe(-1.2633);
    const n2 = await a.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: null } });
    expect(n2.needs).toMatchObject({ budgetCapMinor: null, notTonight: ["club"] });
    await a.client.call("deleteNeeds", { params: { planId: plan.id } });
    expect((await a.client.call("getNeeds", { params: { planId: plan.id } })).needs).toBeNull();
  });
});

describe("pitches and votes", () => {
  it("limit, duplicate, withdraw, one Love, clear vote, open votes refused", async () => {
    const places = await seedPlaces(env, 5);
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const p1 = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]!, note: "Great ribs" } });
    expect(p1.pitch).toMatchObject({ placeId: places[0], note: "Great ribs", source: "search", status: "active", mine: true });
    expect(p1.pitch.target).toMatchObject({ category: "food", currency: "KES", pricePerHeadMinor: 150000 });
    expect(p1.pitch.target!.name).toMatch(/^Test Place/);
    await expectApiError(a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]! } }), 409, "already_pitched");
    const p2 = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[1]! } });
    await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[2]! } });
    await expectApiError(a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[3]! } }), 409, "pitch_limit");
    await a.client.call("withdrawPitch", { params: { planId: plan.id, pitchId: p2.pitch.id } });
    await expectApiError(a.client.call("withdrawPitch", { params: { planId: plan.id, pitchId: p2.pitch.id } }), 404);
    expect((await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[3]! } })).allowance.left).toBe(0);
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${places[4]!}`;
    await expectApiError(a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[4]! } }), 404, "not_listed");

    const list = await a.client.call("listPitches", { params: { planId: plan.id } });
    expect(list.pitches.map((p) => p.placeId).sort()).toEqual([places[0], places[2], places[3]].sort());

    const love1 = await a.client.call("castVote", { params: { planId: plan.id, pitchId: p1.pitch.id }, body: { value: "love" } });
    expect(love1).toMatchObject({ vote: { pitchId: p1.pitch.id, value: "love", via: "list" }, downgradedPitchId: null });
    const other = list.pitches.find((p) => p.placeId === places[2])!;
    const love2 = await a.client.call("castVote", { params: { planId: plan.id, pitchId: other.id }, body: { value: "love", via: "swipe" } });
    expect(love2.downgradedPitchId).toBe(p1.pitch.id);
    const mine = await a.client.call("myVotes", { params: { planId: plan.id } });
    expect(mine.votes.find((v) => v.pitchId === p1.pitch.id)!.value).toBe("in");
    await a.client.call("clearVote", { params: { planId: plan.id, pitchId: p1.pitch.id } });
    expect((await a.client.call("myVotes", { params: { planId: plan.id } })).votes).toHaveLength(1);
    await expectApiError(a.client.call("castVote", { params: { planId: plan.id, pitchId: p2.pitch.id }, body: { value: "in" } }), 404);
    await expectApiError(a.client.call("openVotes", { params: { planId: plan.id } }), 403, "votes_are_private");
  });

  it("a full pool of 12 replaces the pitcher's own oldest pitch", async () => {
    const places = await seedPlaces(env, 14);
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), settings: { pitchLimit: 5 } } });
    const others = [];
    for (let i = 0; i < 3; i++) {
      const m = await signIn(env);
      await m.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      others.push(m);
    }
    // 4 people, limit raised to 5: 3 people pitch 4 each = 12.
    const firsts: string[] = [];
    let k = 0;
    for (const m of [a, ...others.slice(0, 2)]) {
      for (let i = 0; i < 4; i++) {
        const r = await m.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[k++]! } });
        if (i === 0) firsts.push(r.pitch.id);
      }
    }
    const r = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[k++]! } });
    expect(r.replacedPitchId).toBe(firsts[0]);
    await expectApiError(others[2]!.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[k++]! } }), 409, "pool_full");
  });
});

/**
 * The chat limit counts in fixed clock minutes by the database's clock. Waits for the next minute when
 * this one has less than `seconds` left, so that the posts which follow are all counted in one window.
 */
async function minuteWithRoom(seconds: number): Promise<void> {
  const [row] = await env.admin.sql<{ left: number }[]>`select (60 - mod(extract(epoch from clock_timestamp()), 60))::float8 as left`;
  if (row!.left < seconds) await new Promise((r) => setTimeout(r, row!.left * 1000 + 100));
}

describe("chat", () => {
  it("post, page backwards, members only, limit 30 a minute", { timeout: 60_000 }, async () => {
    const a = await signIn(env);
    const stranger = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await minuteWithRoom(20); // before the first post that counts
    const m = await a.client.call("postMessage", { params: { planId: plan.id }, body: { body: "Who's in?" } });
    expect(m.message).toMatchObject({ authorId: a.userId, authorKind: "user", kind: "text", body: "Who's in?" });
    const page = await a.client.call("listMessages", { params: { planId: plan.id }, query: { limit: 1 } });
    expect(page.messages).toHaveLength(1);
    const older = await a.client.call("listMessages", { params: { planId: plan.id }, query: { before: page.messages[0]!.id } });
    expect(older.messages.length).toBeGreaterThan(0);
    expect(older.messages.every((x) => x.createdAt <= page.messages[0]!.createdAt && x.id !== page.messages[0]!.id)).toBe(true);
    await expectApiError(stranger.client.call("postMessage", { params: { planId: plan.id }, body: { body: "hi" } }), 404);
    await expectApiError(a.client.call("postMessage", { params: { planId: plan.id }, body: { body: "" } }), 400);
    // 30 a minute, counting the refused empty message above.
    for (let i = 2; i < 30; i++) await a.client.call("postMessage", { params: { planId: plan.id }, body: { body: `line ${i}` } });
    const e = await expectApiError(a.client.call("postMessage", { params: { planId: plan.id }, body: { body: "one too many" } }), 429, "rate_limited");
    expect(e.retryAfterSeconds).toBeGreaterThan(0);
  });
});
