/**
 * Contract tests: the group loop (plan/12 G3, first part) on huddle engine v2 and the G2 schema.
 * Create in Simple mode by preset, add options and slots, pick and vote, open the vote, lock
 * ("Lock on X?", "Just pick", "We decided in the chat", the K2 timer), re-pick, and "Let Tilly
 * pick" (plg3d). Every name and place here is made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PLAN_NOTIFICATION_TYPES } from "@tonightly/contracts";
import { isKnownType } from "../../../../services/notify/src/catalogue";
import { seedTagged } from "../../src/modules/ask/test/helpers";
import { readPick, signPick } from "../../src/modules/plans/tilly-pick";
import { expectApiError, nairobi, seedPlaces,signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

/** An organiser and friends who joined by the link; a group-loop Plan with these places. */
async function loopPlan(opts: { friends?: number; places?: number; mode?: "simple" | "open"; options?: number } = {}) {
  const places = await seedPlaces(env, opts.places ?? 3);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", ...(opts.mode ? { mode: opts.mode } : {}),
      options: places.slice(0, opts.options ?? places.length) },
  });
  const friends: Who[] = [];
  for (let i = 0; i < (opts.friends ?? 3); i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    friends.push(f);
  }
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const pitch = (placeId: string) => pitches.find((p) => p.placeId === placeId)!.id;
  return { org, friends, plan, places, pitches, pitch };
}

const vote = (who: Who, planId: string, pitchId: string, value: "in" | "maybe" | "pass" | "love") =>
  who.client.call("castVote", { params: { planId, pitchId }, body: { value } });

async function counts(planId: string) {
  const rows = await env.admin.sql<{ pitchId: string; value: string; kind: string; n: number }[]>`
    select pitch_id, value, kind, count(*)::int as n from public.votes where plan_id = ${planId} group by 1, 2, 3`;
  return rows;
}

describe("create: Simple mode by preset", () => {
  it("the Simple preset is the default: shape A, 2 or 3 options, K1 cutoff and K2 lock timers", async () => {
    const { org, plan, pitches } = await loopPlan({ friends: 0 });
    expect(plan.status).toBe("voting");
    expect(plan.loop).toMatchObject({ mode: "simple", shape: "pick_place", headCount: null, lockReason: null, slots: [] });
    expect(pitches).toHaveLength(3);
    const cutoff = Date.parse(plan.loop!.cutoff!);
    expect(Date.parse(plan.loop!.lockAt!) - cutoff).toBe(15 * 60_000); // K2 = K1 + 15 min
    expect(cutoff).toBeLessThan(Date.parse(tomorrowEvening().proposedWindow.start));
    expect(plan.deadline).toBe(plan.loop!.cutoff);
    const timers = await env.admin.sql<{ kind: string; due: Date }[]>`
      select kind, due_at as due from public.job_timers where target_id = ${plan.id} and fired_at is null order by kind`;
    // ps34 T34: one or two reminders, as the time of day leaves room for them before the cutoff.
    expect(timers.map((t) => t.kind).filter((k) => k !== "plan_nudge")).toEqual(["plan_deadline", "plan_lock_confirm"]);
    expect(timers.filter((t) => t.kind === "plan_nudge").length).toBeGreaterThanOrEqual(1);
    expect(timers.filter((t) => t.kind === "plan_nudge").length).toBeLessThanOrEqual(2);
    expect(timers.find((t) => t.kind === "plan_deadline")!.due.getTime()).toBe(cutoff);
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop?.mode).toBe("simple");

    // A shape alone also makes a Simple plan; a plain body keeps the older flow (today's apps).
    const s = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), shape: "pick_place" } });
    expect(s.plan.loop).toMatchObject({ mode: "simple", shape: "pick_place" });
    const old = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening() } });
    expect(old.plan.loop).toBeNull();
  });

  it("refuses a set-up the mode or shape does not allow", async () => {
    const places = await seedPlaces(env, 4);
    const org = await signIn(env);
    const t = tomorrowEvening();
    // Simple mode offers at most 3; "when?" plans are under "More options" only; RSVP has no cutoff.
    await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", ...t, preset: "simple", options: places } }), 400);
    await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", ...t, shape: "pick_time", options: [places[0]!], slots: [t.proposedWindow.start] } }), 400);
    await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", ...t, shape: "pick_both", mode: "open" } }), 400); // needs slots
    await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", ...t, shape: "rsvp", options: [places[0]!],
      deadline: new Date(Date.parse(t.proposedWindow.start) - 3600_000).toISOString() } }), 400);
    await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", ...t, shape: "rsvp", options: places.slice(0, 2) } }), 400);
    const g = await signIn(env, { guest: "Halima" });
    await expectApiError(g.client.call("createPlan", { body: { occasion: "dinner", ...t, preset: "simple" } }), 403, "guest_not_allowed");
  });

  it("shape D (RSVP) is locked at share on its one place, with K4 and no vote", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), shape: "rsvp", options: [placeId!] } });
    expect(plan.status).toBe("locked");
    expect(plan.loop).toMatchObject({ shape: "rsvp", lockReason: "organiser_pick", cutoff: null, lockAt: null });
    expect(plan.loop!.rsvpBy).not.toBeNull();
    const timers = await env.admin.sql<{ kind: string }[]>`select kind from public.job_timers where target_id = ${plan.id} and fired_at is null`;
    // K4, and K13, K22 and "Still coming?" (ps34 T35, kind reminder) for a plan that is decided at share.
    expect(timers.map((t) => t.kind).sort()).toEqual(["plan_expire", "plan_rsvp_by", "reminder", "walkin_offer"]);
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    await expectApiError(vote(org, plan.id, pitches[0]!.id, "in"), 409, "plan_closed");
    const r = await org.client.call("getResult", { params: { planId: plan.id } });
    expect(r.result).toMatchObject({ winningPitchId: pitches[0]!.id, lockReason: "organiser_pick" });
    // Friends still say "I'm in" by the link: the plan is locked, not closed.
    const f = await signIn(env);
    expect((await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } })).state).toBe("in");
    await expectApiError(vote(f, plan.id, pitches[0]!.id, "in"), 409, "plan_closed");
  });
});

describe("options and slots", () => {
  it("Simple mode: the organiser offers up to 3; friends pick, they don't add", async () => {
    const places = await seedPlaces(env, 4);
    const { org, friends, plan } = await loopPlan({ friends: 1, places: 2 });
    const [b] = friends;
    await expectApiError(b!.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]! } }), 403);
    const third = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]! } });
    expect(third.allowance).toEqual({ limit: 3, used: 3, left: 0 });
    await expectApiError(org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]! } }), 409, "already_pitched");
    await expectApiError(org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[1]! } }), 409, "pool_full");
  });

  it("the open vote: up to 6 places, one suggestion per friend, the organiser fills the rest", async () => {
    const extra = await seedPlaces(env, 5);
    const { org, friends, plan } = await loopPlan({ friends: 1, places: 2, mode: "open" });
    const [b] = friends;
    const s = await b!.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: extra[0]! } });
    expect(s.pitch.mine).toBe(true);
    expect(s.allowance).toEqual({ limit: 1, used: 1, left: 0 });
    await expectApiError(b!.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: extra[1]! } }), 409, "pitch_limit");
    for (const id of extra.slice(1, 4)) await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: id } });
    // A 7th place no longer bounces: it takes the room of the organiser's own oldest place (the list
    // rules, plans-list.test.ts). The list stays at 6.
    const seventh = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: extra[4]! } });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    expect(pitches).toHaveLength(6);
    expect(pitches.map((p) => p.id)).toContain(seventh.pitch.id);
  });

  it("slots: up to 3 on a \"when?\" plan, replaced by the organiser; refused on shape A", async () => {
    const [placeId] = await seedPlaces(env, 1);
    const org = await signIn(env);
    const t = tomorrowEvening();
    const at = (h: number) => new Date(Date.parse(t.proposedWindow.start) + h * 3600_000).toISOString();
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "dinner", ...t, mode: "open", shape: "pick_time", options: [placeId!], slots: [at(0), at(1)] },
    });
    expect(plan.loop!.slots.map((s) => s.startsAt)).toEqual([at(0), at(1)]);
    const up = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { slots: [at(2), at(0), at(1)] } });
    expect(up.plan.loop!.slots.map((s) => [s.position, s.startsAt])).toEqual([[1, at(0)], [2, at(1)], [3, at(2)]]);
    await expectApiError(org.client.call("updatePlan", { params: { planId: plan.id }, body: { slots: [at(0), at(1), at(2), at(3)] } }), 400);
    await expectApiError(org.client.call("updatePlan", { params: { planId: plan.id }, body: { slots: ["2020-01-01T10:00:00.000Z"] } }), 400);
    const a = await loopPlan({ friends: 1 });
    await expectApiError(a.org.client.call("updatePlan", { params: { planId: a.plan.id }, body: { slots: [at(0)] } }), 400);
    await expectApiError(a.friends[0]!.client.call("updatePlan", { params: { planId: a.plan.id }, body: { slots: [at(0)] } }), 403);
  });
});

describe("picks and votes", () => {
  it("Simple mode: one pick each, a new pick replaces the old one, and only In is a pick", async () => {
    const { friends, plan, places, pitch } = await loopPlan({ friends: 1 });
    const [b] = friends;
    const first = await vote(b!, plan.id, pitch(places[0]!), "in");
    expect(first.vote).toMatchObject({ value: "in", kind: "pick" });
    await vote(b!, plan.id, pitch(places[1]!), "in");
    const mine = await b!.client.call("myVotes", { params: { planId: plan.id } });
    expect(mine.votes).toEqual([expect.objectContaining({ pitchId: pitch(places[1]!), value: "in", kind: "pick" })]);
    await expectApiError(vote(b!, plan.id, pitch(places[0]!), "pass"), 409);
    await expectApiError(vote(b!, plan.id, pitch(places[0]!), "maybe"), 409);
  });

  it("a pick is also \"I'm in\"", async () => {
    const { org, plan, pitch, places } = await loopPlan({ friends: 0 });
    const c = await signIn(env);
    await org.client.call("follow", { params: { userId: c.userId } }).catch(() => undefined);
    await c.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await env.admin.sql`update public.plan_members set state = 'invited' where plan_id = ${plan.id} and user_id = ${c.userId}`;
    await vote(c, plan.id, pitch(places[0]!), "in");
    const v = await org.client.call("getPlan", { params: { planId: plan.id } });
    expect(v.plan.members.find((m) => m.userId === c.userId)!.state).toBe("in");
  });

  it("opening the vote turns picks into In votes; nobody is counted twice", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan({ friends: 5 });
    const [b, c, d, e] = friends;
    const B = pitch(places[1]!);
    const C = pitch(places[2]!);
    // 3 friends pick B in Simple mode.
    for (const f of [b!, c!, d!]) await vote(f, plan.id, B, "in");
    await expectApiError(friends[0]!.client.call("updatePlan", { params: { planId: plan.id }, body: { mode: "open" } }), 403);
    const opened = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { mode: "open" } });
    expect(opened.plan.loop!.mode).toBe("open");
    expect(await counts(plan.id)).toEqual([{ pitchId: B, value: "in", kind: "vote", n: 3 }]);

    // e votes In on C; c (a B picker) votes In on C too: c holds one In on B and one on C.
    await vote(e!, plan.id, C, "in");
    await vote(c!, plan.id, C, "in");
    // b votes In on B again: the same one In, not a second.
    const again = await vote(b!, plan.id, B, "in");
    expect(again.vote.kind).toBe("vote");
    const after = await counts(plan.id);
    expect(after.find((r) => r.pitchId === B)).toEqual({ pitchId: B, value: "in", kind: "vote", n: 3 });
    expect(after.find((r) => r.pitchId === C)).toEqual({ pitchId: C, value: "in", kind: "vote", n: 2 });
    const [perPerson] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.votes where plan_id = ${plan.id} and user_id = ${b!.userId} and pitch_id = ${B}`;
    expect(perPerson!.n).toBe(1);
    // Read by someone who has voted: before your own vote there are no totals (GD-10).
    const totals = await b!.client.call("planTotals", { params: { planId: plan.id } });
    expect(totals.totals.pitches.find((p) => p.pitchId === B)!.in).toBe(3);

    // d passes on B: that replaces d's In. B 2, C 2; B has a Pass, so C wins on fewest Pass.
    await vote(d!, plan.id, B, "pass");
    // Opening twice changes nothing; Love is not offered in the open vote.
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { mode: "open" } });
    await expectApiError(vote(e!, plan.id, B, "love"), 400);
    const locked = await org.client.call("lockPlan", { params: { planId: plan.id } });
    expect(locked.result).toMatchObject({ winningPitchId: C, lockReason: "organiser_pick" });
    expect(locked.result.counts!.find((x) => x.pitchId === B)).toMatchObject({ in: 2, pass: 1 });
    expect(locked.result.counts!.find((x) => x.pitchId === C)).toMatchObject({ in: 2, pass: 0 });
  });
});

describe("lock", () => {
  it("everyone passing on everything gives no winner: the lock is refused and the K2 timer does not lock", async () => {
    const { org, friends, plan, pitches } = await loopPlan({ friends: 2, mode: "open", places: 2 });
    for (const who of [org, ...friends]) for (const p of pitches) await vote(who, plan.id, p.id, "pass");
    await expectApiError(org.client.call("lockPlan", { params: { planId: plan.id } }), 409, "conflict");
    await expectApiError(org.client.call("getResult", { params: { planId: plan.id } }), 404);
    // Past K2: the timer asks the organiser and never locks.
    await env.admin.sql`update public.plans set deadline = now() - interval '20 minutes',
                          settings = settings || '{"custom_deadline": true}'::jsonb where id = ${plan.id}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${plan.id} and fired_at is null`;
    await env.worker.tick();
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.status).toBe("voting");
    const asked = await env.admin.sql`select 1 from public.notifications where user_id = ${org.userId} and type = 'plan_lock_prompt'
                                         and payload ->> 'planId' = ${plan.id}`;
    expect(asked.length).toBeGreaterThan(0);
  });

  it("a tie in Simple mode goes to the organiser's pick", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan({ friends: 2 });
    const [b] = friends;
    // A 1 (b), B 1 (the organiser): a tie, and the organiser picked B.
    await vote(b!, plan.id, pitch(places[0]!), "in");
    await vote(org, plan.id, pitch(places[1]!), "in");
    const r = await org.client.call("lockPlan", { params: { planId: plan.id } });
    expect(r.result.winningPitchId).toBe(pitch(places[1]!));
    expect(r.result.why).toMatchObject({ code: "tie_organiser_pick" });
    expect(r.result.why!.line).toContain("A tie, 1 each");
  });

  it("a tie in the open vote goes to fewest Pass; the line says why", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan({ friends: 3, mode: "open", places: 2 });
    const [b, c, d] = friends;
    const A = pitch(places[0]!);
    const B = pitch(places[1]!);
    await vote(b!, plan.id, A, "in");
    await vote(c!, plan.id, B, "in");
    await vote(d!, plan.id, A, "pass");
    const r = await org.client.call("lockPlan", { params: { planId: plan.id } });
    expect(r.result).toMatchObject({ winningPitchId: B, lockReason: "organiser_pick" });
    expect(r.result.why!.code).toBe("fewest_pass");
    const rows = await env.admin.sql<{ why: { code: string } }[]>`select why from public.plan_results where plan_id = ${plan.id}`;
    expect(rows).toHaveLength(1);
  });

  it("a vote after the lock is refused, and so is a second lock", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan({ friends: 2 });
    const [b, c] = friends;
    await vote(b!, plan.id, pitch(places[0]!), "in");
    await expectApiError(b!.client.call("lockPlan", { params: { planId: plan.id } }), 403);
    const r = await org.client.call("lockPlan", { params: { planId: plan.id } });
    expect(r.result).toMatchObject({ winningPitchId: pitch(places[0]!), lockedHow: "organiser_pick" });
    expect(r.result.why!.line).toContain("1 of 3 picked it");
    await expectApiError(vote(c!, plan.id, pitch(places[1]!), "in"), 409, "plan_closed");
    await expectApiError(vote(b!, plan.id, pitch(places[1]!), "in"), 409, "plan_closed");
    await expectApiError(org.client.call("lockPlan", { params: { planId: plan.id } }), 409, "plan_closed");
    await expectApiError(org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[2]! } }), 409);
    const v = await org.client.call("getPlan", { params: { planId: plan.id } });
    expect(v.plan.status).toBe("locked");
    expect(v.plan.loop).toMatchObject({ lockReason: "organiser_pick", decidedPitchId: pitch(places[0]!) });
    const timers = await env.admin.sql`select 1 from public.job_timers where target_id = ${plan.id} and fired_at is null
                                          and kind in ('plan_deadline', 'plan_lock_confirm')`;
    expect(timers).toHaveLength(0);
    const changes = await env.admin.sql<{ what: string }[]>`select what from public.plan_changes where plan_id = ${plan.id} and what = 'lock'`;
    expect(changes).toHaveLength(1);
  });

  it("\"Just pick\" against the vote shows the vote; \"We decided in the chat\" is the organiser's", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan({ friends: 2 });
    const [b, c] = friends;
    await vote(b!, plan.id, pitch(places[0]!), "in");
    await vote(c!, plan.id, pitch(places[0]!), "in");
    await expectApiError(b!.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitch(places[2]!), how: "pick" } } }), 403);
    await expectApiError(b!.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitch(places[2]!), how: "outside" } } }), 403);
    const r = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitch(places[2]!), how: "pick" } } });
    expect(r.plan.loop).toMatchObject({ lockReason: "organiser_pick", decidedPitchId: pitch(places[2]!) });
    const res = await org.client.call("getResult", { params: { planId: plan.id } });
    expect(res.result.why!.line).toMatch(/The vote had .* ahead, 2 to 0/);

    const o = await loopPlan({ friends: 1 });
    const done = await o.org.client.call("updatePlan", { params: { planId: o.plan.id }, body: { lock: { pitchId: o.pitch(o.places[1]!), how: "outside" } } });
    expect(done.plan.loop!.lockReason).toBe("outside");
    expect((await o.org.client.call("getResult", { params: { planId: o.plan.id } })).result.why!.line).toBe("Decided in the group chat.");
    // lock goes alone, and only on group-loop Plans.
    await expectApiError(o.org.client.call("updatePlan", { params: { planId: o.plan.id }, body: { title: "x", lock: { pitchId: o.pitch(o.places[1]!), how: "pick" } } as never }), 400);
    const old = await o.org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await expectApiError(o.org.client.call("updatePlan", { params: { planId: old.plan.id }, body: { mode: "open" } }), 400);
  });

  it("at K2 the timer locks on the leader: default_pick when nobody but the organiser replied", async () => {
    const { org, plan, places, pitch } = await loopPlan({ friends: 2 });
    await vote(org, plan.id, pitch(places[1]!), "in");
    await env.admin.sql`update public.plans set deadline = now() - interval '20 minutes',
                          settings = settings || '{"custom_deadline": true}'::jsonb where id = ${plan.id}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 minute' where target_id = ${plan.id} and fired_at is null`;
    await env.worker.tick();
    const v = await org.client.call("getPlan", { params: { planId: plan.id } });
    expect(v.plan.status).toBe("locked");
    expect(v.plan.loop).toMatchObject({ lockReason: "default_pick", decidedPitchId: pitch(places[1]!) });
  });
});

describe("K1 then K2 timers", () => {
  it("K1 only asks the organiser and the plan stays open; K2 then locks (default_pick)", async () => {
    const { org, plan, places, pitch } = await loopPlan({ friends: 2 });
    await vote(org, plan.id, pitch(places[1]!), "in");
    // K1 passed one minute ago, K2 (K1 + 15 min) not yet: only the deadline timer is due.
    await env.admin.sql`update public.plans set deadline = now() - interval '1 minute',
                          settings = settings || '{"custom_deadline": true}'::jsonb where id = ${plan.id}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where target_id = ${plan.id} and kind = 'plan_deadline' and fired_at is null`;
    await env.worker.tick();
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.status).not.toBe("locked");
    const prompts = await env.admin.sql`select 1 from public.notifications where type = 'plan_lock_prompt' and payload->>'planId' = ${plan.id}`;
    expect(prompts.length).toBeGreaterThan(0);
    // Now K2 is due: the plan_lock_confirm timer must be fired by the worker and lock.
    await env.admin.sql`update public.plans set deadline = now() - interval '16 minutes' where id = ${plan.id}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where target_id = ${plan.id} and kind = 'plan_lock_confirm' and fired_at is null`;
    await env.worker.tick();
    const v = await org.client.call("getPlan", { params: { planId: plan.id } });
    expect(v.plan.status).toBe("locked");
    expect(v.plan.loop).toMatchObject({ lockReason: "default_pick" });

    // Every notification row the API wrote for this plan (the K1 prompt, the lock) has a type notify
    // knows (U2 guard). The worker's tick does not drain notify's queue, so the rows are still
    // `queued` here and nothing is said about their delivery; that is notify's own database tests.
    // A type is either in the shared list, or an older type already on main that the catalogue knows.
    const rows = await env.admin.sql<{ type: string; state: string }[]>`
      select type, state from public.notifications where payload->>'planId' = ${plan.id}`;
    expect(rows.length).toBeGreaterThan(0);
    const shared = new Set<string>(PLAN_NOTIFICATION_TYPES);
    for (const r of rows) {
      expect(shared.has(r.type) || isKnownType(r.type), `${r.type} is in the shared list or known to the catalogue`).toBe(true);
    }
    // The K1 prompt is among them, and it is in the shared list.
    expect(rows.map((r) => r.type)).toContain("plan_lock_prompt");
    expect(shared.has("plan_lock_prompt")).toBe(true);
  });
});

describe("re-pick", () => {
  it("Swap to the runner-up, or Pick another; the organiser's, not a friend's; logged as a change", async () => {
    const { org, friends, plan, places, pitch } = await loopPlan({ friends: 3, mode: "open" });
    const [b, c, d] = friends;
    const [A, B, C] = places.map((p) => pitch(p));
    await vote(b!, plan.id, A!, "in");
    await vote(c!, plan.id, A!, "in");
    await vote(d!, plan.id, B!, "in");
    // Not before the lock.
    await expectApiError(org.client.call("pickOtherWinner", { params: { planId: plan.id } }), 409, "plan_closed");
    const locked = await org.client.call("lockPlan", { params: { planId: plan.id } });
    expect(locked.result.winningPitchId).toBe(A);

    await expectApiError(b!.client.call("pickOtherWinner", { params: { planId: plan.id } }), 403);
    const swapped = await org.client.call("pickOtherWinner", { params: { planId: plan.id } });
    expect(swapped.result).toMatchObject({ winningPitchId: B, lockReason: "repick_swap" });

    await expectApiError(org.client.call("updatePlan", { params: { planId: plan.id }, body: { repick: { pitchId: B! } } }), 409);
    await expectApiError(b!.client.call("updatePlan", { params: { planId: plan.id }, body: { repick: { pitchId: C! } } }), 403);
    const other = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { repick: { pitchId: C! } } });
    expect(other.plan).toMatchObject({ status: "locked", loop: { lockReason: "repick_swap", decidedPitchId: C } });
    const changes = await env.admin.sql<{ what: string }[]>`select what from public.plan_changes where plan_id = ${plan.id} and what = 'place'`;
    expect(changes).toHaveLength(2);
    // Still no votes after the lock.
    await expectApiError(vote(b!, plan.id, C!, "in"), 409, "plan_closed");
    // Not while a booking is under way (bookings follow plan/12 2.5, G4).
    await env.admin.sql`update public.plans set status = 'booking' where id = ${plan.id}`;
    await expectApiError(org.client.call("updatePlan", { params: { planId: plan.id }, body: { repick: { pitchId: A! } } }), 409, "plan_closed");
  });
});

describe("Let Tilly pick (plg3d)", () => {
  // The places that were live before these tests must still be live after them, pass or fail.
  let liveBefore: string[] = [];
  beforeAll(async () => {
    liveBefore = (await env.admin.sql<{ id: string }[]>`select id from public.places where listing_status = 'live'`).map((r) => r.id);
  });
  afterAll(async () => {
    const [still] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.places where id = any(${liveBefore}::uuid[]) and listing_status = 'live'`;
    expect(still!.n).toBe(liveBefore.length);
  });

  /** A made-up area no other test uses. Its tiny shape is far from every seeded place. */
  async function ownArea() {
    const id = randomUUID().slice(0, 8);
    const name = `Madeup ${id}`;
    const [a] = await env.admin.sql<{ id: string }[]>`
      insert into public.areas (city_id, slug, name, polygon)
      values (${await nairobi(env)}, ${`madeup-${id}`}, ${name},
              extensions.st_multi(extensions.st_makeenvelope(36.6, -1.45, 36.601, -1.449, 4326))::extensions.geography)
      returning id`;
    return { id: a!.id, name };
  }

  /**
   * An organiser (declared 18+, first name Wanjiru) and a friend who follows them (so they can be
   * invited), and five made-up places in an area of their own. A decoy in another
   * area is a better fit (it books faster), so a pick that leaves the chosen area picks it. The
   * organiser likes a tag only these six carry, which keeps them in the search's first page among
   * other files' places, even when the search ignores the area.
   */
  async function pickWorld(label: string, opts: { adultsOnly?: number } = {}) {
    const org = await signIn(env);
    const friend = await signIn(env);
    await friend.client.call("follow", { params: { userId: org.userId } });
    await env.admin.sql`update public.users set first_name = 'Wanjiru' where id = ${org.userId}`;
    const tag = `pick-${label.toLowerCase()}-${randomUUID().slice(0, 8)}`;
    // The consent record is the personalisation switch; without a yes the tag counts for nothing.
    await env.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface)
                        values (${org.userId}, 'personalisation', true, 'v1', 'test')`;
    await env.admin.sql`
      insert into public.taste_profiles (user_id, top_tags) values (${org.userId}, ${[tag]})
      on conflict (user_id) do update set top_tags = excluded.top_tags`;
    const a = await ownArea();
    const places = await seedTagged(env, { area: a.name, tag, category: "food", n: 5 });
    const [decoy] = await seedTagged(env, { area: (await ownArea()).name, tag, category: "food", n: 1 });
    await env.admin.sql`update public.places set booking_method = 'whatsapp' where id = ${decoy!}`;
    await env.admin.sql`select ranking.refresh_places(${[decoy!]}::uuid[])`;
    const adults = places.slice(0, opts.adultsOnly ?? 0);
    if (adults.length) {
      await env.admin.sql`update public.places set age_limit = 18 where id = any(${adults}::uuid[])`;
      await env.admin.sql`select ranking.refresh_places(${places}::uuid[])`;
    }
    if (adults.length) await env.admin.sql`update public.users set said_under_18 = true where id = ${friend.userId}`;
    const body = { occasion: "dinner" as const, ...tomorrowEvening(), areaId: a.id, memberIds: [friend.userId] };
    return { org, friend, places, adults, body };
  }
  type World = Awaited<ReturnType<typeof pickWorld>>;
  const plansOf = async (userId: string) =>
    (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plans where organiser_id = ${userId}`)[0]!.n;
  const propose = async (w: World) => {
    const r = await w.org.client.call("tillyPick", { body: w.body });
    if (r.kind !== "proposal") throw new Error(`expected a proposal, got ${r.kind}`);
    return r;
  };

  it("\"Let Tilly pick\" shows one place, stores nothing, and one tap makes a locked shape D plan", async () => {
    // Karen: the plain test places other tests seed fall in Kilimani, and the search covers the whole area.
    const w = await pickWorld("Karen");
    const before = await plansOf(w.org.userId);
    const p = await propose(w);
    expect(w.places).toContain(p.place.id);
    expect(p.time).toEqual(w.body.proposedWindow);
    expect(p.why.length).toBeGreaterThan(0);
    expect(Date.parse(p.expiresAt) - Date.now()).toBeGreaterThan(14 * 60_000);
    expect(Date.parse(p.expiresAt) - Date.now()).toBeLessThanOrEqual(15 * 60_000);
    // Nothing is stored until the tap: no plan, no member row, no invitation for the friend.
    expect(await plansOf(w.org.userId)).toBe(before);
    const [m] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_members where user_id = ${w.friend.userId}`;
    expect(m!.n).toBe(0);
    const [inv] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.notifications where user_id = ${w.friend.userId} and type = 'plan_invite'`;
    expect(inv!.n).toBe(0);
    // The token holds what was asked, the place, and about 15 minutes.
    const claims = readPick(env.config.jwtSecret, p.token)!;
    expect(claims).toMatchObject({ u: w.org.userId, p: p.place.id });

    const done = await w.org.client.call("confirmTillyPick", { body: { token: p.token } });
    if (done.kind !== "created") throw new Error(`expected a plan, got ${done.kind}`);
    const plan = done.plan;
    expect(plan.id).toBe(claims.id);
    expect(plan.status).toBe("locked");
    expect(plan.loop).toMatchObject({ shape: "rsvp", mode: "simple", lockReason: "concierge_pick", cutoff: null, lockAt: null });
    expect(plan.loop!.rsvpBy).not.toBeNull();
    expect(plan.loop!.decidedPitchId).not.toBeNull();
    expect(plan.members.map((x) => x.userId).sort()).toEqual([w.org.userId, w.friend.userId].sort());
    expect(await plansOf(w.org.userId)).toBe(before + 1);

    // Tilly's pitch, the one place, and the line.
    const [pitch] = await env.admin.sql<{ id: string; placeId: string; byTilly: boolean; source: string; pitchedBy: string | null }[]>`
      select id, place_id, by_tilly, source, pitched_by from public.pitches where plan_id = ${plan.id}`;
    expect(pitch).toMatchObject({ placeId: p.place.id, byTilly: true, source: "tilly", pitchedBy: null });
    expect(plan.loop!.decidedPitchId).toBe(pitch!.id);
    const r = await w.org.client.call("getResult", { params: { planId: plan.id } });
    expect(r.result).toMatchObject({ winningPitchId: pitch!.id, lockReason: "concierge_pick" });
    expect(r.result.why).toMatchObject({ code: "concierge_pick", line: "Plansy's pick, confirmed by Wanjiru." });
    const [stored] = await env.admin.sql<{ lockReason: string }[]>`select lock_reason from public.plan_results where plan_id = ${plan.id}`;
    expect(stored!.lockReason).toBe("concierge_pick");
    const chat = await env.admin.sql<{ body: string }[]>`select body from public.plan_messages where plan_id = ${plan.id} and kind = 'locked'`;
    expect(chat.map((c) => c.body)).toEqual(["Plansy's pick, confirmed by Wanjiru."]);
    // Plan rule: K4, K13 and K22 are armed on a shape D plan locked at share (Tilly's pick has no exemption),
    // and "Still coming?" (ps34 T35, kind reminder).
    const timers = await env.admin.sql<{ kind: string; due: Date }[]>`select kind, due_at as due from public.job_timers where target_id = ${plan.id} and fired_at is null`;
    expect(timers.map((t) => t.kind).sort()).toEqual(["plan_expire", "plan_rsvp_by", "reminder", "walkin_offer"]);
    const table = Date.parse(p.time.start);
    const due = (k: string) => timers.find((t) => t.kind === k)!.due.getTime();
    expect(due("walkin_offer")).toBe(table - 2 * 3600_000); // K13: 2 hours before the table (the table is a day away)
    expect(due("plan_expire")).toBe(table + 48 * 3600_000);
    // It is a plan like any other shape D plan: the vote is closed, a friend still joins by the link.
    await expectApiError(vote(w.org, plan.id, pitch!.id, "in"), 409, "plan_closed");
    const late = await signIn(env);
    expect((await late.client.call("joinPlan", { body: { linkCode: plan.linkCode! } })).state).toBe("in");
  });

  it("limit-breaking pick: a place that breaks anyone's limit is never offered, and is refused at the tap", async () => {
    // Four of the five places are 18+ only and the friend has said they are under 18: only one place fits.
    const w = await pickWorld("Lavington", { adultsOnly: 4 });
    const fits = w.places[4]!;
    for (let i = 0; i < 3; i++) expect((await propose(w)).place.id).toBe(fits);
    const before = await plansOf(w.org.userId);
    const p = await propose(w);
    // The place changes between the proposal and the tap: it is checked again, with everyone's limits.
    await env.admin.sql`update public.places set age_limit = 18 where id = ${fits}`;
    await expectApiError(w.org.client.call("confirmTillyPick", { body: { token: p.token } }), 409, "conflict");
    expect(await plansOf(w.org.userId)).toBe(before);
    // Nothing in the places the tap refused was kept: no pitch, no invitation.
    const [kept] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.pitches where place_id = ${fits} and by_tilly`;
    expect(kept!.n).toBe(0);
    // With the friend's limit out of the way (they took it back), the same place is fine again.
    await env.admin.sql`update public.users set said_under_18 = false where id = ${w.friend.userId}`;
    expect((await propose(w)).place.id).toBeDefined();
  });

  it.each(["closed_temporarily", "closed_permanently", "opening_soon"])("a place that turned %s after the offer is not locked: the tap gets a fresh pick", async (status) => {
    const w = await pickWorld("Lavington");
    const before = await plansOf(w.org.userId);
    const p = await propose(w);
    await env.admin.sql`update public.places set status = ${status} where id = ${p.place.id}`;
    const r = await w.org.client.call("confirmTillyPick", { body: { token: p.token } });
    if (r.kind !== "proposal") throw new Error(`expected a fresh pick, got ${r.kind}`);
    expect(r.place.id).not.toBe(p.place.id);
    // Nothing of the refused tap was kept: no plan, no pitch, no invitation.
    expect(await plansOf(w.org.userId)).toBe(before);
    const [kept] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.pitches where place_id = ${p.place.id}`;
    expect(kept!.n).toBe(0);
    const [inv] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.notifications where user_id = ${w.friend.userId} and type = 'plan_invite'`;
    expect(inv!.n).toBe(0);
    // The fresh pick can be confirmed.
    const done = await w.org.client.call("confirmTillyPick", { body: { token: r.token } });
    if (done.kind !== "created") throw new Error(`expected a plan, got ${done.kind}`);
    expect(done.plan.status).toBe("locked");
  });

  it("forged pick: a place Tilly did not propose cannot be recorded as concierge_pick", async () => {
    const w = await pickWorld("Parklands");
    const p = await propose(w);
    const before = await plansOf(w.org.userId);
    const secret = env.config.jwtSecret;
    const claims = readPick(secret, p.token)!;
    const other = w.places.find((id) => id !== p.place.id)!;
    const [payload, sig] = p.token.split(".") as [string, string];
    const reSigned = (c: typeof claims, key: string) => signPick(key, c);
    const forged = [
      "x".repeat(60), // not a token at all
      `${payload}.${"0".repeat(sig.length)}`, // the right body, a made-up signature
      reSigned({ ...claims, p: other }, "a-different-secret"), // another place, signed by someone else
      `${reSigned({ ...claims, p: other }, secret).split(".")[0]}.${sig}`, // another place under Tilly's old signature
      `${payload}.${sig}.extra`,
    ];
    for (const token of forged) await expectApiError(w.org.client.call("confirmTillyPick", { body: { token } }), 400);
    // A real pick belongs to the person it was made for.
    const stranger = await signIn(env);
    await expectApiError(stranger.client.call("confirmTillyPick", { body: { token: p.token } }), 403);
    // No other way in: a plan made by hand on a place is `organiser_pick`, and a body cannot name the reason.
    const hand = await w.org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), shape: "rsvp", options: [other] } });
    expect(hand.plan.loop).toMatchObject({ lockReason: "organiser_pick" });
    await expectApiError(w.org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), shape: "rsvp", options: [other], lockReason: "concierge_pick" } as never }), 400);
    expect(await plansOf(w.org.userId)).toBe(before + 1); // only the hand-made plan
    const [any] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plans where organiser_id = ${w.org.userId} and lock_reason = 'concierge_pick'`;
    expect(any!.n).toBe(0);
    // The real token still works, once.
    expect((await w.org.client.call("confirmTillyPick", { body: { token: p.token } })).kind).toBe("created");
  });

  it("nothing to pick: a plain message and no plan", async () => {
    // Every place is 18+ only and the friend has said they are under 18: that rules them all out.
    const w = await pickWorld("Gigiri", { adultsOnly: 5 });
    const before = await plansOf(w.org.userId);
    const r = await w.org.client.call("tillyPick", { body: w.body });
    expect(r.kind).toBe("nothing");
    if (r.kind === "nothing") expect(r.message).toMatch(/^Nothing fits everyone/);
    expect(await plansOf(w.org.userId)).toBe(before);
    // A request that could not become a plan fails the way creating it would.
    await expectApiError(w.org.client.call("tillyPick", { body: { ...w.body, proposedWindow: { start: "2020-01-01T10:00:00.000Z", end: "2020-01-01T12:00:00.000Z" } } }), 400);
    await expectApiError(w.org.client.call("tillyPick", { body: { ...w.body, settings: { tillyPicks: false } } }), 400);
    const g = await signIn(env, { guest: "Halima" });
    await expectApiError(g.client.call("tillyPick", { body: w.body }), 403, "guest_not_allowed");
    expect(await plansOf(w.org.userId)).toBe(before);
  });

  it("an expired or used token gets a fresh pick and never a lock", async () => {
    const w = await pickWorld("Kileleshwa");
    const secret = env.config.jwtSecret;
    const before = await plansOf(w.org.userId);

    // Expired: the claims are Tilly's own, signed, but past their time.
    const p = await propose(w);
    const old = signPick(secret, { ...readPick(secret, p.token)!, exp: Date.now() - 1000 });
    const again = await w.org.client.call("confirmTillyPick", { body: { token: old } });
    if (again.kind !== "proposal") throw new Error(`expected a fresh pick, got ${again.kind}`);
    expect(again.token).not.toBe(old);
    expect(await plansOf(w.org.userId)).toBe(before);

    // The fresh pick works, once. Using it again gets another fresh pick, and the plan count stays.
    const made = await w.org.client.call("confirmTillyPick", { body: { token: again.token } });
    expect(made.kind).toBe("created");
    expect(await plansOf(w.org.userId)).toBe(before + 1);
    const reused = await w.org.client.call("confirmTillyPick", { body: { token: again.token } });
    expect(reused.kind).toBe("proposal");
    expect(await plansOf(w.org.userId)).toBe(before + 1);

    // Two taps at once make one plan; the other tap gets a fresh pick.
    const q = await propose(w);
    const both = await Promise.all([
      w.org.client.call("confirmTillyPick", { body: { token: q.token } }),
      w.org.client.call("confirmTillyPick", { body: { token: q.token } }),
    ]);
    expect(both.map((b) => b.kind).sort()).toEqual(["created", "proposal"]);
    expect(await plansOf(w.org.userId)).toBe(before + 2);
  });
});
