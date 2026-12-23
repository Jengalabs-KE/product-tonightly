/**
 * Plan rules from the first review round, each written to fail without its fix: removed members
 * stay out, hand-over skips people who are out, invites need the person's link to you, a Plan with
 * no winner can be opened again, the organiser confirms or picks the other after a coin flip, an
 * event inside the window can win, pitches survive their pitcher leaving after the lock, a stale
 * pitch gives way, withdrawing a pitch can complete the vote, chat pages by ID.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, passDeadline, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function planOf(n: number) {
  const a = await signIn(env);
  const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
  const others = [];
  for (let i = 1; i < n; i++) {
    const m = await signIn(env);
    await m.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    others.push(m);
  }
  return { a, plan, others };
}

describe("members", () => {
  it("someone the organiser removed can't come back by the link, but can be invited back", async () => {
    const { a, plan, others } = await planOf(2);
    const x = others[0]!;
    await a.client.call("removeMember", { params: { planId: plan.id, userId: x.userId } });
    await expectApiError(x.client.call("joinPlan", { body: { linkCode: plan.linkCode! } }), 403);
    await x.client.call("follow", { params: { userId: a.userId } });
    await a.client.call("addPlanMembers", { params: { planId: plan.id }, body: { userIds: [x.userId] } });
    expect((await x.client.call("getPlan", { params: { planId: plan.id } })).plan.myState).toBe("invited");
  });

  it("someone who leaves by themselves can rejoin", async () => {
    const { plan, others } = await planOf(2);
    const x = others[0]!;
    await x.client.call("removeMember", { params: { planId: plan.id, userId: x.userId } });
    expect((await x.client.call("joinPlan", { body: { linkCode: plan.linkCode! } })).joinApproved).toBe(true);
  });

  it("the organiser role passes to the earliest member who is still in", async () => {
    const { a, plan, others } = await planOf(3);
    await others[0]!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    await a.client.call("removeMember", { params: { planId: plan.id, userId: a.userId } });
    expect((await others[1]!.client.call("getPlan", { params: { planId: plan.id } })).plan.organiserId).toBe(others[1]!.userId);
  });

  it("following someone does not let you pull them into a Plan", async () => {
    const a = await signIn(env);
    const victim = await signIn(env);
    await a.client.call("follow", { params: { userId: victim.userId } });
    await expectApiError(a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), memberIds: [victim.userId] } }), 400);
    await expectApiError(a.client.call("createCrew", { body: { name: "x", memberIds: [victim.userId] } }), 400);
  });

  it("groups over 12 vote privately", async () => {
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "party", ...tomorrowEvening(), settings: { openVoting: true } } });
    for (let i = 0; i < 12; i++) {
      const m = await signIn(env);
      await m.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    }
    expect((await a.client.call("getPlan", { params: { planId: plan.id } })).plan.settings.openVoting).toBe(false);
  });
});

describe("after the lock", () => {
  it("a Plan where nothing could win can be opened again with a new deadline", async () => {
    const [p1] = await seedPlaces(env, 1);
    const { a, plan, others } = await planOf(2);
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    for (const m of [a, ...others]) await m.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "pass" } });
    await env.worker.tick();
    const { result } = await a.client.call("getResult", { params: { planId: plan.id } });
    expect(result.status).toBe("all_vetoed");
    expect(result.winningPitchId).toBeNull();
    await expectApiError(others[0]!.client.call("reopenPlan", { params: { planId: plan.id }, body: {} }), 403);
    const re = await a.client.call("reopenPlan", { params: { planId: plan.id }, body: {} });
    expect(re.plan.status).toBe("voting");
    expect(Date.parse(re.plan.deadline!)).toBeGreaterThan(Date.now());
    const [p2] = await seedPlaces(env, 1);
    await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p2! } });
    await expectApiError(a.client.call("reopenPlan", { params: { planId: plan.id }, body: {} }), 409);
  });

  it("a Plan opened again nudges half-way and at 85% of its new time, as a new Plan does", async () => {
    const [p1] = await seedPlaces(env, 1);
    const { a, plan, others } = await planOf(2);
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    for (const m of [a, ...others]) await m.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "in" } });
    await env.worker.tick();
    // The Plan is three days old by the time the organiser opens it again.
    await env.admin.sql`update public.plans set created_at = now() - interval '3 days' where id = ${plan.id}`;
    const from = Date.now();
    await a.client.call("reopenPlan", { params: { planId: plan.id }, body: { deadline: new Date(from + 100 * 60_000).toISOString() } });
    const due = await env.admin.sql<{ id: string; dueAt: Date }[]>`
      select id, due_at from public.job_timers where target_id = ${plan.id} and kind = 'plan_nudge' and fired_at is null order by due_at`;
    expect(due.map((t) => Math.round((t.dueAt.getTime() - from) / 60_000))).toEqual([50, 85]);
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where id = ${due[0]!.id}`;
    await env.worker.tick();
    const notes = await env.admin.sql<{ userId: string }[]>`
      select user_id from public.notifications where type = 'plan_nudge' and payload ->> 'planId' = ${plan.id}`;
    expect(notes.map((n) => n.userId)).toContain(others[0]!.userId);
  });

  it("the organiser confirms a decision made without quorum, once", async () => {
    const [p1] = await seedPlaces(env, 1);
    const { a, plan, others } = await planOf(3);
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    await a.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "in" } });
    await passDeadline(env, plan.id);
    await env.worker.tick();
    await env.admin.sql`update public.plans set deadline = now() - interval '31 minutes' where id = ${plan.id}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${plan.id} and fired_at is null and kind = 'plan_deadline'`;
    await env.worker.tick();
    const r0 = await a.client.call("getResult", { params: { planId: plan.id } });
    expect(r0.result).toMatchObject({ needsOrganiserConfirm: true, organiserConfirmed: false });
    await expectApiError(others[0]!.client.call("confirmResult", { params: { planId: plan.id } }), 403);
    const r1 = await a.client.call("confirmResult", { params: { planId: plan.id } });
    expect(r1.result.organiserConfirmed).toBe(true);
    await expectApiError(a.client.call("pickOtherWinner", { params: { planId: plan.id } }), 409);
  });

  it("after a coin flip the organiser may pick the other place, once", async () => {
    const [p1, p2] = await seedPlaces(env, 2, { priceMinor: 150000 });
    await env.admin.sql`update public.places set location = (select location from public.places where id = ${p1!}) where id = ${p2!}`;
    const { a, plan, others } = await planOf(2);
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    const y = await others[0]!.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p2! } });
    for (const m of [a, ...others]) {
      await m.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "in" } });
      await m.client.call("castVote", { params: { planId: plan.id, pitchId: y.pitch.id }, body: { value: "in" } });
    }
    await env.worker.tick();
    const r0 = (await a.client.call("getResult", { params: { planId: plan.id } })).result;
    expect(r0.tieBreak).toBe("coin_flip");
    expect(r0.tieMessage).toMatch(/coin/);
    expect(r0.canPickOther).toBe(true);
    const r1 = (await a.client.call("pickOtherWinner", { params: { planId: plan.id } })).result;
    expect(r1.winningPitchId).not.toBe(r0.winningPitchId);
    expect([x.pitch.id, y.pitch.id]).toContain(r1.winningPitchId);
    expect(r1.canPickOther).toBe(false);
    await expectApiError(a.client.call("pickOtherWinner", { params: { planId: plan.id } }), 409);
    expect(r0.scores[0]!.votes).toMatchObject({ in: 2, maybe: 0, pass: 0 });
  });

  it("the winner stays when its pitcher leaves after the lock", async () => {
    const [p1] = await seedPlaces(env, 1);
    const { a, plan, others } = await planOf(2);
    const b = others[0]!;
    const x = await b.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    for (const m of [a, b]) await m.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "in" } });
    await env.worker.tick();
    expect((await a.client.call("getResult", { params: { planId: plan.id } })).result.winningPitchId).toBe(x.pitch.id);
    await b.client.call("removeMember", { params: { planId: plan.id, userId: b.userId } });
    expect((await a.client.call("listPitches", { params: { planId: plan.id } })).pitches.map((p) => p.id)).toEqual([x.pitch.id]);
  });
});

describe("pitches", () => {
  it("an event that starts inside the window can win", async () => {
    const [venue] = await seedPlaces(env, 1);
    const eventId = await seedEvent(env, venue!);
    // The window covers the event's start (seedEvent starts tomorrow, 2 hours from now's time of day).
    const [e] = await env.admin.sql<{ s: Date }[]>`select starts_at as s from public.events where id = ${eventId}`;
    const a = await signIn(env);
    const start = new Date(e!.s.getTime() - 3600_000);
    const end = new Date(e!.s.getTime() + 2 * 3600_000);
    const { plan } = await a.client.call("createPlan", {
      body: { occasion: "event", planDate: start.toISOString().slice(0, 10), proposedWindow: { start: start.toISOString(), end: end.toISOString() } },
    });
    const p = await a.client.call("createPitch", { params: { planId: plan.id }, body: { eventId } });
    expect(p.pitch.flags).not.toContain("closed for part of the time");
    expect(p.pitch.target).toMatchObject({ category: "events", label: "verified" });
    await a.client.call("castVote", { params: { planId: plan.id, pitchId: p.pitch.id }, body: { value: "love" } });
    await env.worker.tick();
    expect((await a.client.call("getResult", { params: { planId: plan.id } })).result.winningPitchId).toBe(p.pitch.id);
  });

  it("a pitch by someone who said they can't make it gives way to a new pitch of the same place", async () => {
    const [p1] = await seedPlaces(env, 1);
    const { a, plan, others } = await planOf(2);
    const b = others[0]!;
    const old = await b.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    await b.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    const fresh = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    const list = await a.client.call("listPitches", { params: { planId: plan.id } });
    expect(list.pitches.map((p) => p.id)).toEqual([fresh.pitch.id]);
    expect(fresh.pitch.id).not.toBe(old.pitch.id);
  });

  it("withdrawing a pitch can complete the vote and lock the Plan", async () => {
    const [p1, p2] = await seedPlaces(env, 2);
    const { a, plan, others } = await planOf(2);
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    const y = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p2! } });
    for (const m of [a, ...others]) await m.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "in" } });
    await env.worker.tick();
    expect((await a.client.call("getPlan", { params: { planId: plan.id } })).plan.status).toBe("voting");
    await a.client.call("withdrawPitch", { params: { planId: plan.id, pitchId: y.pitch.id } });
    await env.worker.tick();
    expect((await a.client.call("getPlan", { params: { planId: plan.id } })).plan.status).toBe("locked");
  });
});

describe("chat paging", () => {
  it("never skips messages written at the same moment", async () => {
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await env.admin.sql`insert into public.plan_messages (plan_id, author_kind, kind, body)
                         select ${plan.id}, 'system', 'test', 'same moment ' || g from generate_series(1, 5) g`;
    const seen: string[] = [];
    let before: string | undefined;
    for (;;) {
      const page = await a.client.call("listMessages", { params: { planId: plan.id }, query: before ? { limit: 2, before } : { limit: 2 } });
      if (page.messages.length === 0) break;
      seen.push(...page.messages.map((m) => m.id));
      before = page.messages.at(-1)!.id;
    }
    expect(seen).toHaveLength(6); // 5 + the opening question
    expect(new Set(seen).size).toBe(6);
  });
});

describe("review round 2", () => {
  it("a shared Plan is not enough to pull someone into your Crew or Plan", async () => {
    const o = await signIn(env);
    const b = await signIn(env);
    const c = await signIn(env);
    await b.client.call("follow", { params: { userId: o.userId } });
    await c.client.call("follow", { params: { userId: o.userId } });
    await o.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), memberIds: [b.userId, c.userId] } });
    await expectApiError(b.client.call("createCrew", { body: { name: "x", memberIds: [c.userId] } }), 400);
    await expectApiError(b.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), memberIds: [c.userId] } }), 400);
  });

  it("a re-opened Plan starts its vote again and does not lock at once", async () => {
    const [p1] = await seedPlaces(env, 1);
    const { a, plan, others } = await planOf(3);
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    for (const m of [a, ...others]) await m.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "pass" } });
    await env.worker.tick();
    expect((await a.client.call("getResult", { params: { planId: plan.id } })).result.status).toBe("all_vetoed");
    await a.client.call("reopenPlan", { params: { planId: plan.id }, body: {} });
    await expectApiError(a.client.call("getResult", { params: { planId: plan.id } }), 404);
    expect((await a.client.call("myVotes", { params: { planId: plan.id } })).votes).toEqual([]);
    await others[0]!.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "in" } });
    await env.worker.tick();
    expect((await a.client.call("getPlan", { params: { planId: plan.id } })).plan.status).toBe("voting");
    const totals = await others[0]!.client.call("planTotals", { params: { planId: plan.id } });
    expect(totals.totals.voters).toBe(1);
  });

  it("after pick-other the result's words name the new winner", async () => {
    const [p1, p2] = await seedPlaces(env, 2, { priceMinor: 150000 });
    await env.admin.sql`update public.places set location = (select location from public.places where id = ${p1!}) where id = ${p2!}`;
    const { a, plan, others } = await planOf(2);
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    const y = await others[0]!.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p2! } });
    for (const m of [a, ...others]) for (const p of [x, y]) await m.client.call("castVote", { params: { planId: plan.id, pitchId: p.pitch.id }, body: { value: "in" } });
    await env.worker.tick();
    const before = (await a.client.call("getResult", { params: { planId: plan.id } })).result;
    const after = (await a.client.call("pickOtherWinner", { params: { planId: plan.id } })).result;
    const names = (await a.client.call("listPitches", { params: { planId: plan.id } })).pitches;
    const winnerName = names.find((p) => p.id === after.winningPitchId)!.target!.name;
    const loserName = names.find((p) => p.id === before.winningPitchId)!.target!.name;
    expect(after.summary).toContain(winnerName);
    expect(after.summary).not.toContain(loserName);
    expect(after.reasons[0]).toMatch(/organiser picked/);
    expect(after.tieMessage).toMatch(/organiser picked/);
    expect(after.scores[0]!.pitchId).toBe(after.winningPitchId);
  });

  it("saying \"can't make it\" changes nothing the group can see in the totals or the pitch list", async () => {
    // Dropping their votes and pitches at that moment would show everyone exactly how they voted and
    // what they pitched. The engine leaves them out when it decides.
    const [p1, p2] = await seedPlaces(env, 2);
    const { a, plan, others } = await planOf(3);
    const b = others[0]!;
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    const y = await b.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p2! } });
    await b.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "pass" } });
    await a.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "in" } });
    const before = await a.client.call("planTotals", { params: { planId: plan.id } });
    const [n0] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from realtime.messages where topic = ${"plan:" + plan.id}`;
    await b.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    const after = await a.client.call("planTotals", { params: { planId: plan.id } });
    expect(after.totals).toEqual(before.totals);
    expect((await a.client.call("listPitches", { params: { planId: plan.id } })).pitches.map((p) => p.id)).toEqual([x.pitch.id, y.pitch.id]);
    const [n1] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from realtime.messages where topic = ${"plan:" + plan.id} and event = 'totals'`;
    expect(n1!.n).toBeLessThanOrEqual(n0!.n);
  });

  it("the winner stays listed when its pitcher says \"can't make it\" after the lock", async () => {
    const [p1] = await seedPlaces(env, 1);
    const { a, plan, others } = await planOf(2);
    const b = others[0]!;
    const x = await b.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    for (const m of [a, b]) await m.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "in" } });
    await env.worker.tick();
    await b.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    expect((await a.client.call("listPitches", { params: { planId: plan.id } })).pitches.map((p) => p.id)).toEqual([x.pitch.id]);
    expect((await a.client.call("getResult", { params: { planId: plan.id } })).result.winningPitchId).toBe(x.pitch.id);
  });

  it("pick-other only ever swaps the two tied places, even if who is in changed since the lock", async () => {
    const [p1, p2, p3] = await seedPlaces(env, 3, { priceMinor: 150000 });
    await env.admin.sql`update public.places set location = (select location from public.places where id = ${p1!}) where id in (${p2!}, ${p3!})`;
    const { a, plan, others } = await planOf(2);
    const b = others[0]!;
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    const y = await b.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p2! } });
    const z = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p3! } });
    for (const m of [a, b]) for (const p of [x, y]) await m.client.call("castVote", { params: { planId: plan.id, pitchId: p.pitch.id }, body: { value: "in" } });
    await a.client.call("castVote", { params: { planId: plan.id, pitchId: z.pitch.id }, body: { value: "in" } });
    await b.client.call("castVote", { params: { planId: plan.id, pitchId: z.pitch.id }, body: { value: "pass" } });
    await env.worker.tick();
    const before = (await a.client.call("getResult", { params: { planId: plan.id } })).result;
    expect(before.canPickOther).toBe(true);
    await b.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    const after = (await a.client.call("pickOtherWinner", { params: { planId: plan.id } })).result;
    const tied = [x.pitch.id, y.pitch.id];
    expect(tied).toContain(before.winningPitchId);
    expect(after.winningPitchId).toBe(tied.find((t) => t !== before.winningPitchId));
    expect(after.scores[0]!.pitchId).toBe(after.winningPitchId);
  });

  it("the \"nothing fits\" line never names a personal need", async () => {
    const [p1] = await seedPlaces(env, 1, { priceMinor: 150000 });
    const { a, plan, others } = await planOf(2);
    await others[0]!.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 100000 } });
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    for (const m of [a, ...others]) await m.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "love" } });
    await env.worker.tick();
    const r = (await a.client.call("getResult", { params: { planId: plan.id } })).result;
    expect(r.status).toBe("no_eligible");
    expect(r.help).toBe("Nothing pitched works for everyone (everyone's needs). Pitch other places, or change the time or the area.");
    const chat = await a.client.call("listMessages", { params: { planId: plan.id } });
    expect(JSON.stringify(chat)).not.toMatch(/budget/i);
  });

  it("pitchers stay hidden once anyone has pitched", async () => {
    const [p1] = await seedPlaces(env, 1);
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    await expectApiError(a.client.call("updatePlan", { params: { planId: plan.id }, body: { settings: { showPitchedBy: true } } }), 409);
  });

  it("joins by the 6-letter keycode, with its own guess limit", async () => {
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening() } });
    expect(plan.keycode).toMatch(/^[A-HJ-NP-Z]{6}$/);
    const b = await signIn(env);
    const j = await b.client.call("joinPlan", { body: { keycode: plan.keycode!.toLowerCase() } });
    expect(j.planId).toBe(plan.id);
    const view = await a.client.call("getPlan", { params: { planId: plan.id } });
    expect(view.plan.members.find((m) => m.userId === b.userId)!.joinedVia).toBe("keycode");
    const c = await signIn(env);
    for (let i = 0; i < 20; i++) await c.client.call("joinPlan", { body: { keycode: "ZZZZZZ" } }).catch(() => undefined);
    await expectApiError(c.client.call("joinPlan", { body: { keycode: plan.keycode! } }), 429, "rate_limited");
  });

  it("a sensitive profile written without consent is not used for matching", async () => {
    const [p1] = await seedPlaces(env, 1);
    await env.admin.sql`insert into public.tags (slug, label, tag_group, status) values ('vegetarian', 'Vegetarian', 'diet', 'shared') on conflict do nothing`;
    const { a, plan, others } = await planOf(2);
    const b = others[0]!;
    // Written straight to the table as b (what PostgREST allows), with no consent.
    await env.deps.db.asUser(b.userId, (tx) => tx`insert into public.user_sensitive (user_id, diet) values (${b.userId}, '{vegan}')`);
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    expect(x.pitch.flags).not.toContain("needs not confirmed for everyone");
    await b.client.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "v1", surface: "test" } });
    await a.client.call("withdrawPitch", { params: { planId: plan.id, pitchId: x.pitch.id } });
    const y = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p1! } });
    expect(y.pitch.flags).toContain("needs not confirmed for everyone");
  });
});
