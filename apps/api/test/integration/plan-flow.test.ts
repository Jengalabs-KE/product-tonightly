/**
 * A whole Plan against the real local database (plan/04 B09 "Done"): create, join as a web guest
 * by link with a code from the mock SMS provider, answer the time, set private needs, pitch,
 * vote, pass the deadline, and the worker locks it with the Huddle engine.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, passDeadline, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

describe("a whole Plan", () => {
  it("goes from create to locked at the deadline, with a web guest", async () => {
    const places = await seedPlaces(env, 3);
    const wanjiru = await signIn(env);
    await wanjiru.client.call("updateMe", { body: { firstName: "Wanjiru" } });

    // 1. Create.
    const { plan } = await wanjiru.client.call("createPlan", {
      body: { occasion: "dinner", title: "Friday dinner", ...tomorrowEvening() },
    });
    expect(plan.status).toBe("gathering");
    expect(plan.myRole).toBe("organiser");
    expect(plan.linkCode).toBeTruthy();
    expect(plan.deadline).toBeTruthy();
    expect(plan.settings.showPitchedBy).toBe(false);
    const [timers] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.job_timers where target_id = ${plan.id} and kind = 'plan_deadline' and fired_at is null`;
    expect(timers!.n).toBe(1);
    const chat = await wanjiru.client.call("listMessages", { params: { planId: plan.id } });
    expect(chat.messages[0]!.body).toMatch(/^Hey, does Dinner on .* work for you\?$/);

    // 2. A web guest opens the link, signs in with a code, and joins.
    const visitor = caller(env);
    const preview = await visitor.client.call("planPreview", { params: { linkCode: plan.linkCode! } });
    expect(preview).toMatchObject({ organiserFirstName: "Wanjiru", joinable: true, memberCount: 1 });
    const guest = await signIn(env, { guest: "Brian" });
    expect(guest.session.user.kind).toBe("guest");
    const joined = await guest.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    expect(joined).toEqual({ planId: plan.id, joinApproved: true, state: "in" });
    // A third member joins and never votes, so the vote is not complete before the deadline.
    const amani = await signIn(env);
    await amani.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });

    // A guest's session lives as long as the Plan plus 7 days.
    const [s] = await env.admin.sql<{ ok: boolean }[]>`
      select expires_at >= (${plan.planDate}::date + 8)::timestamptz as ok from public.api_sessions where id = ${guest.session.sessionId}`;
    expect(s!.ok).toBe(true);

    // 3. Answers and private needs.
    await wanjiru.client.call("putAvailability", { params: { planId: plan.id }, body: { answer: "works" } });
    const w = tomorrowEvening().proposedWindow;
    await guest.client.call("putAvailability", {
      params: { planId: plan.id },
      body: { answer: "other_time", ranges: [{ start: w.start, end: new Date(Date.parse(w.end) + 3600_000).toISOString() }] },
    });
    await guest.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 250000, currency: "KES", notTonight: ["club"] } });
    const avail = await wanjiru.client.call("listAvailability", { params: { planId: plan.id } });
    expect(avail.answers).toHaveLength(2);
    expect(avail.options[0]!.available.sort()).toEqual([guest.userId, wanjiru.userId].sort());

    // 4. Pitches: two from the organiser, one from the guest.
    const p1 = await wanjiru.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]!, source: "search" } });
    const p2 = await wanjiru.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[1]!, source: "feed" } });
    const p3 = await guest.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[2]!, source: "search" } });
    expect(p1.allowance).toEqual({ limit: 3, used: 1, left: 2 });
    expect(p2.allowance.left).toBe(1);
    expect(p3.pitch.mine).toBe(true);
    const pitches = await guest.client.call("listPitches", { params: { planId: plan.id } });
    expect(pitches.pitches).toHaveLength(3);
    expect(pitches.pitches.every((p) => p.pitchedBy === null)).toBe(true); // anonymous by default
    expect((await guest.client.call("getPlan", { params: { planId: plan.id } })).plan.status).toBe("voting");

    // 5. Votes. Not everyone votes on everything, so the Plan stays open until the deadline.
    await wanjiru.client.call("castVote", { params: { planId: plan.id, pitchId: p1.pitch.id }, body: { value: "love" } });
    await wanjiru.client.call("castVote", { params: { planId: plan.id, pitchId: p2.pitch.id }, body: { value: "in" } });
    await wanjiru.client.call("castVote", { params: { planId: plan.id, pitchId: p3.pitch.id }, body: { value: "maybe" } });
    await guest.client.call("castVote", { params: { planId: plan.id, pitchId: p1.pitch.id }, body: { value: "in" } });
    await guest.client.call("castVote", { params: { planId: plan.id, pitchId: p3.pitch.id }, body: { value: "maybe" } });
    const totals = await guest.client.call("planTotals", { params: { planId: plan.id } });
    expect(totals.totals.voters).toBe(2);
    expect(totals.totals.pitches.find((t) => t.pitchId === p1.pitch.id)).toMatchObject({ love: 1, in: 1, total: 2 });
    expect(totals.totals.pitches.find((t) => t.pitchId === p3.pitch.id)).toMatchObject({ maybe: 2, total: 2 });
    expect(totals.realtime.topic).toBe(`plan:${plan.id}`);

    // The vote queued a lock check; the worker runs it and the Plan stays open.
    let tick = await env.worker.tick();
    expect(tick.jobs.some((j) => j.kind === "plan.check_lock" && j.outcome === "done")).toBe(true);
    expect((await wanjiru.client.call("getPlan", { params: { planId: plan.id } })).plan.status).toBe("voting");

    // 6. The deadline passes. Quorum is met (2 of 3 voted on all 3 pitches), so it locks.
    await guest.client.call("castVote", { params: { planId: plan.id, pitchId: p2.pitch.id }, body: { value: "pass" } });
    await env.worker.tick();
    expect((await wanjiru.client.call("getPlan", { params: { planId: plan.id } })).plan.status).toBe("voting");
    await passDeadline(env, plan.id);
    tick = await env.worker.tick();
    expect(tick.timers).toBe(1);
    expect(tick.jobs.find((j) => j.kind === "plan.deadline")?.outcome).toBe("done");

    // 7. Locked: the decision is there for everyone, with group-level parts only.
    const after = await guest.client.call("getPlan", { params: { planId: plan.id } });
    expect(after.plan.status).toBe("locked");
    const { result } = await guest.client.call("getResult", { params: { planId: plan.id } });
    expect(result.lockedHow).toBe("deadline");
    expect(result.status).toBe("decided");
    expect(result.winningPitchId).toBe(p1.pitch.id); // Love + In beats Maybe + Maybe and In + Pass
    expect(result.tieBreak).toBeNull();
    expect(result.scores).toHaveLength(3);
    expect(result.summary).toMatch(/won/);
    const text = JSON.stringify(result);
    expect(text).not.toContain(guest.userId);
    expect(text).not.toContain(wanjiru.userId);
    expect(text).not.toContain(amani.userId);

    const [n] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.notifications where type = 'plan_locked' and payload ->> 'planId' = ${plan.id}`;
    expect(n!.n).toBe(3);
    const msgs = await guest.client.call("listMessages", { params: { planId: plan.id } });
    expect(msgs.messages[0]!.kind).toBe("locked");

    // After the lock, voting and pitching are closed.
    await expect(guest.client.call("castVote", { params: { planId: plan.id, pitchId: p2.pitch.id }, body: { value: "in" } })).rejects.toMatchObject({ code: "plan_closed" });

    // Live totals went out on the Plan's private topic, counts only.
    const sent = await env.admin.sql<{ payload: Record<string, unknown>; event: string }[]>`
      select payload, event from realtime.messages where topic = ${"plan:" + plan.id} order by inserted_at`;
    expect(sent.some((m) => m.event === "totals")).toBe(true);
    expect(sent.some((m) => m.event === "status" && m.payload.status === "locked")).toBe(true);
    const all = JSON.stringify(sent);
    expect(all).not.toContain(guest.userId);
    expect(all).not.toContain(wanjiru.userId);
  });

  it("locks as soon as everyone in has voted on every pitch", async () => {
    const places = await seedPlaces(env, 2);
    const a = await signIn(env);
    const b = await signIn(env, { guest: "Chebet" });
    const { plan } = await a.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening() } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]! } });
    const y = await b.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[1]! } });
    for (const c of [a, b]) {
      await c.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "in" } });
      await c.client.call("castVote", { params: { planId: plan.id, pitchId: y.pitch.id }, body: { value: c === a ? "pass" : "maybe" } });
    }
    await env.worker.tick();
    const { result } = await a.client.call("getResult", { params: { planId: plan.id } });
    expect(result.lockedHow).toBe("all_voted");
    expect(result.winningPitchId).toBe(x.pitch.id);
    const [t] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.job_timers where target_id = ${plan.id} and fired_at is null`;
    expect(t!.n).toBe(0);
  });

  it("extends once without quorum, then locks and asks the organiser to confirm", async () => {
    const places = await seedPlaces(env, 1);
    const a = await signIn(env);
    const b = await signIn(env);
    const c = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "lunch", ...tomorrowEvening() } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await c.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]! } });
    await a.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "in" } });

    await passDeadline(env, plan.id);
    await env.worker.tick();
    const ext = await a.client.call("getPlan", { params: { planId: plan.id } });
    expect(ext.plan.status).toBe("voting");
    expect(ext.plan.extended).toBe(true);
    expect(Date.parse(ext.plan.deadline!)).toBeGreaterThan(Date.now());

    // The old timer is stale; the new one fires after the extension.
    await env.admin.sql`update public.plans set deadline = now() - interval '31 minutes' where id = ${plan.id}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${plan.id} and fired_at is null and kind = 'plan_deadline'`;
    await env.worker.tick();
    const { result } = await a.client.call("getResult", { params: { planId: plan.id } });
    expect(result.lockedHow).toBe("extension");
    expect(result.needsOrganiserConfirm).toBe(true);
  });

  it("lets the organiser lock early with quorum, and refuses without", async () => {
    const places = await seedPlaces(env, 1);
    const a = await signIn(env);
    const b = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "coffee", ...tomorrowEvening() } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const x = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]! } });
    await a.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "in" } });
    await expect(a.client.call("lockPlan", { params: { planId: plan.id } })).rejects.toMatchObject({ code: "quorum_not_met" });
    await expect(b.client.call("lockPlan", { params: { planId: plan.id } })).rejects.toMatchObject({ status: 403 });
    // b votes Maybe on the only pitch: now everyone voted on everything, but a lock check has not run yet.
    await env.admin.sql`update public.job_schedules set enabled = false`;
    await b.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "maybe" } });
    const locked = await a.client.call("lockPlan", { params: { planId: plan.id } });
    expect(locked.result.lockedHow).toBe("organiser");
    await env.admin.sql`update public.job_schedules set enabled = true`;
  });
});
