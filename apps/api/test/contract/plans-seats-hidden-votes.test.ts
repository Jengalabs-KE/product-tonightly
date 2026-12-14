/**
 * T36 "Most people" and the line, and T39 "Hide votes until the vote closes". Needs the database:
 * run with `pnpm --filter api test:db`. Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { jobHandlers } from "../../src/worker/handlers";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function newPlan(opts: { mode?: "simple" | "open"; n?: number } = {}) {
  const options = await seedPlaces(env, opts.n ?? 3);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options, ...(opts.mode === "open" ? { mode: "open" as const } : {}) },
  });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  return { org, plan, code: plan.linkCode!, pitchIds: pitches.map((p) => p.id) };
}

async function member(code: string, name = "Friend") {
  const u = await signIn(env, { guest: name });
  const joined = await u.client.call("joinPlan", { body: { linkCode: code } });
  return { ...u, joined };
}

async function guest(code: string, firstName: string) {
  const res = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: { firstName } });
  return { ...res, who: caller(env, { headers: { "x-guest-token": res.token } }) };
}

const runSeatsJob = (planId: string) =>
  jobHandlers["plan.seats"]!(env.deps, { id: 0, kind: "plan.seats", payload: { planId }, attempts: 1, maxAttempts: 3 });

describe("T36: most people and the line", () => {
  it("the organiser sets most people; extras wait in line in order; the organiser sees the line", async () => {
    const { org, plan, code } = await newPlan();
    const a = await member(code, "Amani");
    const set = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 2 } });
    expect(set.plan.seats).toMatchObject({ limit: 2, going: 2, waiting: 0, you: null, line: [] });

    // A member who joins now waits in line, and so does a guest after them.
    const b = await member(code, "Baraka");
    expect(b.joined).toMatchObject({ state: "invited", waitingPosition: 1 });
    const g = await guest(code, "Chiku");
    expect(g.card.you?.state).toBe("invited");
    expect(g.card.seats).toMatchObject({ limit: 2, going: 2, waiting: 2, you: { position: 2, offerUntil: null } });

    const orgView = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.seats!;
    expect(orgView.line!.map((l) => [l.kind, l.firstName, l.position])).toEqual([["member", "Baraka", 1], ["guest", "Chiku", 2]]);
    // Everyone else sees counts and their own place, never the line.
    const bView = (await b.client.call("getPlan", { params: { planId: plan.id } })).plan.seats!;
    expect(bView).toMatchObject({ limit: 2, going: 2, waiting: 2, you: { position: 1, offerUntil: null }, line: null });
    const aView = (await a.client.call("getPlan", { params: { planId: plan.id } })).plan.seats!;
    expect(aView.line).toBeNull();
    expect(aView.you).toBeNull();

    // Saying "I'm in" again does not jump the line; a vote while waiting counts and keeps the place.
    const again = await b.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });
    expect(again).toMatchObject({ member: { state: "invited" }, waitingPosition: 1 });
    const { pitches } = await b.client.call("listPitches", { params: { planId: plan.id } });
    const voted = await b.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[0]!.id }, body: { value: "in", via: "list" } });
    expect(voted.vote.value).toBe("in");
    const afterVote = (await b.client.call("getPlan", { params: { planId: plan.id } })).plan;
    expect(afterVote.myState).toBe("invited");
    expect(afterVote.seats!.you).toMatchObject({ position: 1 });
    // A guest in line votes too, and stays in line.
    const gv = await g.who.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitches[0]!.id, value: "in" } });
    expect(gv.you?.state).toBe("invited");
    expect(gv.seats?.you).toMatchObject({ position: 2 });
    // The organiser cannot add a named guest past the limit.
    await expectApiError(org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: "Dalia" } }), 409, "seats_full");
  });

  it("a drop-out offers the seat to the first in line, who can take it; the guest behind still waits", async () => {
    const { org, plan, code } = await newPlan();
    const a = await member(code, "Amani");
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 2 } });
    const b = await member(code, "Baraka");
    const g = await guest(code, "Chiku");

    // Taking a seat before it is offered is refused.
    await expectApiError(b.client.call("takePlanSeat", { params: { planId: plan.id } }), 409, "conflict");

    await a.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    const offered = (await b.client.call("getPlan", { params: { planId: plan.id } })).plan.seats!;
    expect(offered.you!.position).toBe(1);
    expect(offered.you!.offerUntil).not.toBeNull();
    const [n] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.notifications where user_id = ${b.userId} and type = 'plan_seat_offer'`;
    expect(n!.n).toBe(1);

    // The held seat is not up for grabs: the guest behind cannot take it with "I'm in".
    const gc = await g.who.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "in" } });
    expect(gc.you?.state).toBe("invited");
    expect(gc.seats?.you).toMatchObject({ position: 2, offerUntil: null });

    const took = await b.client.call("takePlanSeat", { params: { planId: plan.id } });
    expect(took.plan.myState).toBe("in");
    expect(took.plan.seats).toMatchObject({ going: 2, waiting: 1, you: null });
  });

  it("a guest from the plan link takes an offered seat, and another leaves the line", async () => {
    const { org, plan, code } = await newPlan();
    const a = await member(code, "Amani");
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 2 } });
    const g = await guest(code, "Chiku");
    const h = await guest(code, "Hawi");
    await expectApiError(g.who.client.call("takeGuestSeat", { params: { linkCode: code } }), 409, "conflict");
    await a.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    const offered = await g.who.client.call("getGuestPlan", { params: { linkCode: code } });
    expect(offered.seats?.you?.offerUntil).toBeTruthy();
    const took = await g.who.client.call("takeGuestSeat", { params: { linkCode: code } });
    expect(took.you?.state).toBe("in");
    expect(took.seats).toMatchObject({ going: 2, waiting: 1, you: null });
    const left = await h.who.client.call("leaveGuestLine", { params: { linkCode: code } });
    expect(left.seats?.you ?? null).toBeNull();
    expect(left.seats?.waiting).toBe(0);
    await expectApiError(h.who.client.call("leaveGuestLine", { params: { linkCode: code } }), 404);
  });

  it("an offer that runs out goes to the next in line; turning one down does too", async () => {
    const { org, plan, code } = await newPlan();
    const a = await member(code, "Amani");
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 2 } });
    const b = await member(code, "Baraka");
    const c = await member(code, "Chui");
    const d = await member(code, "Dalia");

    await a.client.call("setMyState", { params: { planId: plan.id }, body: { state: "maybe" } });
    expect((await b.client.call("getPlan", { params: { planId: plan.id } })).plan.seats!.you!.offerUntil).not.toBeNull();

    // B lets it run out: the timer moves the seat to C, and B goes to the back of the line.
    await env.admin.sql`update public.plan_seat_line set offered_at = now() - interval '3 hours', offer_expires_at = now() - interval '1 minute'
                         where plan_id = ${plan.id} and user_id = ${b.userId}`;
    expect(await runSeatsJob(plan.id)).toEqual({ offered: 1, lapsed: 1 });
    expect((await b.client.call("getPlan", { params: { planId: plan.id } })).plan.seats!.you).toEqual({ position: 3, offerUntil: null });
    await expectApiError(b.client.call("takePlanSeat", { params: { planId: plan.id } }), 409, "conflict");
    const cSeats = (await c.client.call("getPlan", { params: { planId: plan.id } })).plan.seats!;
    expect(cSeats.you).toMatchObject({ position: 1 });
    expect(cSeats.you!.offerUntil).not.toBeNull();

    // C turns it down: D is offered it.
    await c.client.call("leavePlanLine", { params: { planId: plan.id } });
    const dSeats = (await d.client.call("getPlan", { params: { planId: plan.id } })).plan.seats!;
    expect(dSeats.you!.offerUntil).not.toBeNull();
    expect((await d.client.call("takePlanSeat", { params: { planId: plan.id } })).plan.myState).toBe("in");
  });

  it("an offer that ran out is not offered again on a loop; saying in again takes the free seat", async () => {
    const { org, plan, code } = await newPlan();
    const a = await member(code, "Amani");
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 2 } });
    const b = await member(code, "Baraka");
    await a.client.call("setMyState", { params: { planId: plan.id }, body: { state: "maybe" } });
    await env.admin.sql`update public.plan_seat_line set offered_at = now() - interval '3 hours', offer_expires_at = now() - interval '1 minute'
                         where plan_id = ${plan.id} and user_id = ${b.userId}`;
    expect(await runSeatsJob(plan.id)).toEqual({ offered: 0, lapsed: 1 });
    expect(await runSeatsJob(plan.id)).toEqual({ offered: 0, lapsed: 0 });
    const again = await b.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });
    expect(again.member.state).toBe("in");
  });

  it("someone who said Can't go and then I'm in on a full plan waits as invited, not out", async () => {
    const { org, plan, code } = await newPlan();
    const a = await member(code, "Amani");
    const b = await member(code, "Baraka");
    await b.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 2 } });
    void a;
    const r = await b.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });
    expect(r).toMatchObject({ member: { state: "invited" }, waitingPosition: 1 });
  });

  it("a seat freed by a path that does not settle the line queues the job (the database trigger)", async () => {
    const { org, plan, code } = await newPlan();
    const a = await member(code, "Amani");
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 2 } });
    const b = await member(code, "Baraka");
    await env.admin.sql`update public.plan_members set state = 'out' where plan_id = ${plan.id} and user_id = ${a.userId}`;
    const [job] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.jobs where kind = 'plan.seats' and state = 'queued' and payload ->> 'planId' = ${plan.id}`;
    expect(job!.n).toBe(1);
    await runSeatsJob(plan.id);
    expect((await b.client.call("getPlan", { params: { planId: plan.id } })).plan.seats!.you!.offerUntil).not.toBeNull();
  });

  it("raising the limit offers the new seats; it cannot go below the people going; only the organiser sets it", async () => {
    const { org, plan, code } = await newPlan();
    const a = await member(code, "Amani");
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 2 } });
    const b = await member(code, "Baraka");
    await expectApiError(org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 1 } }), 409, "conflict");
    await expectApiError(a.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 5 } }), 403);
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 3 } });
    expect((await b.client.call("getPlan", { params: { planId: plan.id } })).plan.seats!.you!.offerUntil).not.toBeNull();
    // Two going and one seat offered: 2 would take the offered seat back.
    await expectApiError(org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 2 } }), 409, "conflict");
    expect((await b.client.call("takePlanSeat", { params: { planId: plan.id } })).plan.seats).toMatchObject({ going: 3, waiting: 0 });
    // Taking the limit off: no seats view when nobody waits.
    const off = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: null } });
    expect(off.plan.seats).toBeNull();
  });

  it("a closed plan shows no seats or place in line", async () => {
    const { org, plan, code } = await newPlan();
    await member(code, "Amani");
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 2 } });
    const b = await member(code, "Baraka");
    expect((await b.client.call("getPlan", { params: { planId: plan.id } })).plan.seats!.you).toMatchObject({ position: 1 });
    await env.admin.sql`update public.plans set status = 'cancelled' where id = ${plan.id}`;
    expect((await b.client.call("getPlan", { params: { planId: plan.id } })).plan.seats).toBeNull();
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.seats).toBeNull();
  });

  it("the last seat: two people saying in at once, only one gets it", async () => {
    const { org, plan, code } = await newPlan();
    // Both joined as maybes; with the organiser in, one seat of 2 is free.
    const x = await member(code, "Xavi");
    const y = await member(code, "Yara");
    for (const u of [x, y]) await u.client.call("setMyState", { params: { planId: plan.id }, body: { state: "maybe" } });
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { seatLimit: 2 } });
    const [r1, r2] = await Promise.all([
      x.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } }),
      y.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } }),
    ]);
    const states = [r1.member.state, r2.member.state].sort();
    expect(states).toEqual(["in", "maybe"]);
    expect([r1.waitingPosition, r2.waitingPosition].filter(Boolean)).toEqual([1]);
    const [going] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.plan_members where plan_id = ${plan.id} and state = 'in'`;
    expect(going!.n).toBe(2);
  });
});

describe("T39: hide votes until the vote closes", () => {
  async function hiddenPlan() {
    const p = await newPlan({ mode: "open" });
    await p.org.client.call("updatePlan", { params: { planId: p.plan.id }, body: { settings: { openVoting: true, hideVotes: true } } });
    const m = await member(p.code, "Amani");
    await m.client.call("castVote", { params: { planId: p.plan.id, pitchId: p.pitchIds[0]! }, body: { value: "in", via: "list" } });
    await p.org.client.call("castVote", { params: { planId: p.plan.id, pitchId: p.pitchIds[0]! }, body: { value: "in", via: "list" } });
    const g = await guest(p.code, "Chiku");
    await g.who.client.call("voteGuestPlan", { params: { linkCode: p.code }, body: { pitchId: p.pitchIds[1]!, value: "in" } });
    return { ...p, m, g };
  }

  it("is the organiser's switch, and shows in the settings", async () => {
    const { plan, m, org } = await hiddenPlan();
    expect((await m.client.call("getPlan", { params: { planId: plan.id } })).plan.settings.hideVotes).toBe(true);
    await expectApiError(m.client.call("updatePlan", { params: { planId: plan.id }, body: { settings: { hideVotes: false } } }), 403);
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.settings.hideVotes).toBe(true);
  });

  it("members get no totals, no who-voted-what, no standing result; the organiser gets them", async () => {
    const { plan, m, org } = await hiddenPlan();
    const mt = await m.client.call("planTotals", { params: { planId: plan.id } });
    expect(mt.totals).toEqual({ planId: plan.id, pitches: [], voters: 0, hidden: true });
    await expectApiError(m.client.call("openVotes", { params: { planId: plan.id } }), 403, "votes_are_private");
    // Under the row policy too: as the member, only their own vote is readable.
    const rows = await env.deps.db.asUser(m.userId, (tx) => tx<{ n: number }[]>`
      select count(*)::int as n from public.votes where plan_id = ${plan.id}`);
    expect(rows[0]!.n).toBe(1);
    const viewRows = await env.deps.db.asUser(m.userId, (tx) => tx<{ n: number }[]>`
      select count(*)::int as n from public.plan_vote_totals where plan_id = ${plan.id}`);
    expect(viewRows[0]!.n).toBe(0);
    const view = (await m.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!;
    expect(view.result?.winner ?? null).toBeNull();
    expect(view.result?.runnerUp ?? null).toBeNull();
    expect(view.result?.next.pitchId ?? null).toBeNull();
    // Their own vote still shows as theirs.
    expect((await m.client.call("myVotes", { params: { planId: plan.id } })).votes).toHaveLength(1);

    const ot = await org.client.call("planTotals", { params: { planId: plan.id } });
    expect(ot.totals.hidden ?? false).toBe(false);
    expect(ot.totals.pitches.find((p) => p.in === 2)).toBeTruthy();
    expect((await org.client.call("openVotes", { params: { planId: plan.id } })).votes.length).toBeGreaterThanOrEqual(2);
  });

  it("guests on the plan link see no counts while it is open", async () => {
    const { code, g } = await hiddenPlan();
    const card = await g.who.client.call("getGuestPlan", { params: { linkCode: code } });
    expect(card.votesHidden).toBe(true);
    expect(card.options.every((o) => o.counts === null)).toBe(true);
    // A reader with the link alone sees none either.
    const anon = await caller(env).client.call("getGuestPlan", { params: { linkCode: code } });
    expect(anon.options.every((o) => o.counts === null)).toBe(true);
  });

  it("once the vote closes everyone sees the counts", async () => {
    const { plan, m, org, code, g, pitchIds } = await hiddenPlan();
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitchIds[0]!, how: "pick" } } });
    const mt = await m.client.call("planTotals", { params: { planId: plan.id } });
    expect(mt.totals.hidden ?? false).toBe(false);
    expect(mt.totals.pitches.length).toBeGreaterThan(0);
    expect((await m.client.call("openVotes", { params: { planId: plan.id } })).votes.length).toBeGreaterThanOrEqual(2);
    const card = await g.who.client.call("getGuestPlan", { params: { linkCode: code } });
    expect(card.votesHidden ?? false).toBe(false);
    expect(card.options.some((o) => o.counts !== null)).toBe(true);
  });
});
