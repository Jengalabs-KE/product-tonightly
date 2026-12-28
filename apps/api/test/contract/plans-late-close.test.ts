/**
 * A plan made for soon still decides itself before it starts, also when its vote closes 15 minutes or
 * less before the start, or would close after it, or an earlier time is confirmed. A plan is never left
 * open with no timer and nobody told. Needs the database. Every name and place is made up.
 *
 * Time passes by moving the plan and its open timers back, so no test waits.
 */
import { randomUUID } from "node:crypto";
import { decidesAtClose, skipsConfirm } from "@tonightly/contracts";
import { v2 } from "@tonightly/huddle-engine";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const MIN = 60_000;
const NAIROBI = 180;
const dayAt = (t: number, offsetMin: number) => new Date(t + offsetMin * MIN).toISOString().slice(0, 10);

/** The day and a 3 hour window that starts `minutes` from now, in Nairobi unless another offset is given. */
function soon(minutes: number, offsetMin = NAIROBI, now = Date.now()) {
  const start = now + minutes * MIN;
  return { planDate: dayAt(start, offsetMin), proposedWindow: { start: new Date(start).toISOString(), end: new Date(start + 180 * MIN).toISOString() } };
}

/** Places with no opening hours, so the time of day a test runs at never rules one out. */
async function alwaysOpen(n: number): Promise<string[]> {
  const ids = await seedPlaces(env, n);
  await env.admin.sql`update public.places set hours = null where id = any(${ids}::uuid[])`;
  return ids;
}

/** A group plan that starts `starts` minutes from now, a friend in it, and the organiser's vote. */
async function groupPlan(starts: number, closes?: number, city?: City) {
  const options = await alwaysOpen(2);
  const org = await signIn(env);
  // One reading of the clock: asked to close at the start, the vote must not close a millisecond after it.
  const now = Date.now();
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...soon(starts, city?.offsetMin, now), preset: "simple", options, ...(city ? { cityId: city.id } : {}), ...(closes === undefined ? {} : { deadline: new Date(now + closes * MIN).toISOString() }) },
  });
  const friend = await signIn(env);
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  await org.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[0]!.id }, body: { value: "in" } });
  return { org, friend, planId: plan.id, pitchId: pitches[0]!.id };
}

/** `minutes` go by for this plan. */
async function pass(planId: string, minutes: number): Promise<void> {
  const by = env.admin.sql`make_interval(mins => ${minutes})`;
  await env.admin.sql`update public.plans set created_at = created_at - ${by}, deadline = deadline - ${by},
                        proposed_window = tstzrange(lower(proposed_window) - ${by}, upper(proposed_window) - ${by}, '[)'),
                        agreed_window = case when agreed_window is not null then tstzrange(lower(agreed_window) - ${by}, upper(agreed_window) - ${by}, '[)') end where id = ${planId}`;
  await env.admin.sql`update public.job_timers set due_at = due_at - ${by} where target_id = ${planId} and fired_at is null`;
}

async function row(planId: string) {
  const [r] = await env.admin.sql<{ status: string; pick: string | null; left: number; start: Date }[]>`
    select status, decided_pitch_id as pick, (extract(epoch from lower(coalesce(agreed_window, proposed_window)) - now()) / 60)::float8 as left,
           lower(coalesce(agreed_window, proposed_window)) as start from public.plans where id = ${planId}`;
  return r!;
}

const notes = (planId: string, type: string) => env.admin.sql<{ userId: string; payload: { expiresAt?: string } }[]>`
  select user_id, payload from public.notifications where type = ${type} and payload ->> 'planId' = ${planId}`;

type Plan = Awaited<ReturnType<typeof groupPlan>>;

async function openTimers(planId: string): Promise<number> {
  const [r] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.job_timers
    where target_id = ${planId} and kind in ('plan_deadline', 'plan_lock_confirm') and fired_at is null`;
  return r!.n;
}

/** How many times the plan itself says this. */
async function lines(planId: string, kind: string): Promise<number> {
  const [r] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_messages where plan_id = ${planId} and kind = ${kind}`;
  return r!.n;
}

interface City {
  id: string;
  offsetMin: number;
}

/**
 * A made-up city where the clock now reads between `hour`:00 and `hour`:59, so a case that depends on the
 * time of day gets the same one whenever it runs.
 */
async function cityWhereItIs(hour: number): Promise<City> {
  return cityAhead(hour - new Date().getUTCHours());
}

/** A made-up city `hours` ahead of UTC. A whole day more or less is the same clock, so any number will do. */
async function cityAhead(hours: number): Promise<City> {
  const ahead = ((hours + 35) % 24) - 11;
  const zone = `Etc/GMT${ahead > 0 ? "-" : "+"}${Math.abs(ahead)}`;
  const [c] = await env.admin.sql<{ id: string }[]>`
    insert into public.cities (slug, name, country, time_zone, currency)
    values (${`clock-${randomUUID().slice(0, 8)}`}, 'Clocktown', 'KE', ${zone}, 'KES') returning id`;
  return { id: c!.id, offsetMin: ahead * 60 };
}

/** Puts the plan in a made-up city where it is between 9 and 10 in the morning now. */
async function nineInTheMorning(planId: string): Promise<void> {
  const { id } = await cityWhereItIs(9);
  await env.admin.sql`update public.plans set city_id = ${id} where id = ${planId}`;
}

/** Runs the worker minute by minute until the plan locks or starts. Says how long before the start it locked. */
async function runToStart(planId: string): Promise<{ status: string; pick: string | null; left: number }> {
  for (;;) {
    await env.worker.tick();
    const r = await row(planId);
    if (r.status === "locked" || r.left <= 0) return r;
    await pass(planId, 1);
  }
}

async function locksInTime(p: Plan): Promise<number> {
  const end = await runToStart(p.planId);
  expect(end).toMatchObject({ status: "locked", pick: p.pitchId });
  expect(end.left).toBeGreaterThan(0);
  const told = await notes(p.planId, "plan_locked");
  expect(told.filter((n) => n.userId === p.friend.userId)).toHaveLength(1);
  // "It's on" is worth nothing once the plan has started, so the message ends there.
  const { start } = await row(p.planId);
  for (const n of told) expect(n.payload.expiresAt).toBe(start.toISOString());
  return end.left;
}

/** The worker runs once a minute here, so a lock can be up to a minute (and the test's own seconds) late. */
function around(left: number, before: number): void {
  expect(left).toBeLessThanOrEqual(before + 0.1);
  expect(left).toBeGreaterThan(before - 1.5);
}

describe("a group plan for soon locks before it starts", () => {
  it.each([
    ["voting closes 15 minutes before the start", 60, 45, 15],
    ["voting closes 5 minutes before the start", 65, 60, 5],
    ["voting is asked to close at the start", 60, 60, 5],
    ["no closing time chosen, table in 30 minutes", 30, undefined, 10],
    ["no closing time chosen, table in 15 minutes", 15, undefined, 5],
    ["no closing time chosen, table in 4 minutes", 4, undefined, 2],
  ])("%s", async (_name, starts, closes, before) => {
    around(await locksInTime(await groupPlan(starts, closes)), before);
  });

  // Nilay, 23 Dec 2026 (DECISIONS #58). The web and the phone read `loop` to say so beforehand.
  it.each([
    ["19 minutes before the start: decided as it closes", 60, 41, true],
    ["21 minutes before the start: the organiser is asked first", 60, 39, false],
  ])("voting closes %s", async (_name, starts, closes, straightAway) => {
    const p = await groupPlan(starts, closes);
    const { plan } = await p.org.client.call("getPlan", { params: { planId: p.planId } });
    const start = plan.proposedWindow!.start;
    expect(skipsConfirm(plan.loop)).toBe(straightAway);
    expect(decidesAtClose(plan.loop!.cutoff!, start)).toBe(straightAway);
    await pass(p.planId, closes);
    await env.worker.tick();
    expect((await row(p.planId)).status === "locked").toBe(straightAway);
    expect(await notes(p.planId, "plan_lock_prompt")).toHaveLength(straightAway ? 0 : 1);
    const told = (await notes(p.planId, "plan_locked")).map((n) => n.userId);
    expect(told.sort()).toEqual(straightAway ? [p.org.userId, p.friend.userId].sort() : []);
  });

  it("the words' rule is the engine's rule, at every minute", () => {
    const start = Date.UTC(2026, 11, 4, 17);
    for (let before = 0; before <= 60; before++) {
      const closes = start - before * MIN;
      expect(decidesAtClose(closes, start), `${before} minutes before`).toBe(v2.lockAtFor(closes, start) === closes);
    }
  });

  it("called off, then brought back 50 minutes before", async () => {
    const p = await groupPlan(180);
    await p.org.client.call("cancelPlan", { params: { planId: p.planId } });
    await pass(p.planId, 130);
    await p.org.client.call("restorePlan", { params: { planId: p.planId } });
    around(await locksInTime(p), 15);
  });

  it("called off, then brought back 4 minutes before", async () => {
    const p = await groupPlan(180);
    await p.org.client.call("cancelPlan", { params: { planId: p.planId } });
    await pass(p.planId, 176);
    await p.org.client.call("restorePlan", { params: { planId: p.planId } });
    expect((await row(p.planId)).status).not.toBe("locked");
    await locksInTime(p);
  });

  it("the start moves to before the closing time the organiser chose", async () => {
    const p = await groupPlan(180, 120);
    await p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { proposedWindow: soon(90).proposedWindow } });
    await locksInTime(p);
  });

  it("with time to spare, the organiser still gets 15 minutes to confirm", async () => {
    const p = await groupPlan(180, 60);
    await pass(p.planId, 61);
    await env.worker.tick();
    expect((await row(p.planId)).status).not.toBe("locked");
    expect(await notes(p.planId, "plan_lock_prompt")).toHaveLength(1);
    await pass(p.planId, 15);
    await env.worker.tick();
    expect((await row(p.planId)).status).toBe("locked");
  });

  it("asks the organiser once when no place can win", async () => {
    const p = await groupPlan(30);
    await p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { mode: "open" } });
    const { pitches } = await p.org.client.call("listPitches", { params: { planId: p.planId } });
    for (const who of [p.org, p.friend])
      for (const { id } of pitches) await who.client.call("castVote", { params: { planId: p.planId, pitchId: id }, body: { value: "pass" } });
    expect((await runToStart(p.planId)).status).toBe("voting");
    expect(await notes(p.planId, "plan_lock_prompt")).toHaveLength(1);
    expect(await notes(p.planId, "plan_locked")).toHaveLength(0);
  });
});

describe("the organiser confirms an earlier time, with no closing time chosen", () => {
  const confirm = (p: Plan, minutes: number) =>
    p.org.client.call("confirmWindow", { params: { planId: p.planId }, body: soon(minutes).proposedWindow });

  it.each([
    ["made 4 hours before, one hour earlier after 75 minutes", 240, 75, 105],
    ["made 8 hours before, 2 hours from now after 90 minutes", 480, 90, 120],
    ["15 minutes from now, after the vote closed", 240, 121, 15],
  ])("%s", async (_name, starts, gone, confirmed) => {
    const p = await groupPlan(starts);
    await pass(p.planId, gone);
    await confirm(p, confirmed);
    expect(await openTimers(p.planId)).toBeGreaterThan(0);
    await locksInTime(p);
  });

  it("made yesterday for 19:00 today, 14:00 confirmed this morning", async () => {
    const p = await groupPlan(10 * 60);
    await nineInTheMorning(p.planId);
    await env.admin.sql`update public.plans set created_at = created_at - interval '1 day' where id = ${p.planId}`;
    await confirm(p, 5 * 60);
    expect(await openTimers(p.planId)).toBeGreaterThan(0);
    await locksInTime(p);
  });

  it("a time that has already started: the plan says so, once, and nothing is announced", async () => {
    const p = await groupPlan(240);
    await pass(p.planId, 75);
    await confirm(p, -10);
    await env.worker.tick();
    await p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { settings: { openVoting: false } } });
    await env.worker.tick();
    expect((await row(p.planId)).status).not.toBe("locked");
    expect(await notes(p.planId, "plan_locked")).toHaveLength(0);
    expect(await lines(p.planId, "started_undecided")).toBe(1);
  });
});

describe("a plan that is still open after its vote closed", () => {
  it("the organiser saves a setting before the worker's next look", async () => {
    const p = await groupPlan(60, 60);
    await pass(p.planId, 56);
    await p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { settings: { openVoting: false } } });
    expect(await openTimers(p.planId)).toBeGreaterThan(0);
    await locksInTime(p);
  });

  it("every option turned down, then opened to a vote with 9 minutes to go", async () => {
    const p = await groupPlan(30);
    const { pitches } = await p.org.client.call("listPitches", { params: { planId: p.planId } });
    for (const { id } of pitches) await p.org.client.call("rejectOption", { params: { planId: p.planId, pitchId: id } });
    await pass(p.planId, 21);
    await env.worker.tick();
    expect(await notes(p.planId, "plan_lock_prompt")).toHaveLength(1);
    await p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { mode: "open" } });
    for (const who of [p.org, p.friend]) await who.client.call("castVote", { params: { planId: p.planId, pitchId: p.pitchId }, body: { value: "in" } });
    await locksInTime(p);
  });

  it("every option passed, then a vote changes and nothing else does", async () => {
    const p = await groupPlan(30);
    await p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { mode: "open" } });
    const { pitches } = await p.org.client.call("listPitches", { params: { planId: p.planId } });
    for (const who of [p.org, p.friend])
      for (const { id } of pitches) await who.client.call("castVote", { params: { planId: p.planId, pitchId: id }, body: { value: "pass" } });
    await pass(p.planId, 21);
    await env.worker.tick();
    expect(await notes(p.planId, "plan_lock_prompt")).toHaveLength(1);
    for (const who of [p.org, p.friend]) await who.client.call("castVote", { params: { planId: p.planId, pitchId: p.pitchId }, body: { value: "in" } });
    await locksInTime(p);
  });

  it("its time starts before the worker looks: the plan says so", async () => {
    const p = await groupPlan(30);
    await pass(p.planId, 31);
    await env.worker.tick();
    expect((await row(p.planId)).status).not.toBe("locked");
    expect(await lines(p.planId, "started_undecided")).toBe(1);
  });
});

describe("no place could win when the vote closed, with hours to spare", () => {
  const tick = async (planId: string, minutes: number) => {
    await pass(planId, minutes);
    await env.worker.tick();
  };
  const say = (p: Plan, who: Plan["org"], pitchId: string, value: "in" | "pass") =>
    who.client.call("castVote", { params: { planId: p.planId, pitchId }, body: { value } });
  const add = async (p: Plan) =>
    (await p.org.client.call("createPitch", { params: { planId: p.planId }, body: { placeId: (await alwaysOpen(1))[0]!, source: "search" } })).pitch.id;

  /**
   * Dinner in 8 hours, later the same day: made at 9 something in the plan's city. A dinner that falls on
   * the next day closes its vote by another rule (K1), so these cases do not take the hour they run at.
   */
  const dinnerToday = async () => groupPlan(480, undefined, await cityWhereItIs(9));

  /** Dinner in 8 hours. Every option is turned down, the vote closes, and the organiser is asked twice. */
  async function nobodyWon(mode: "open" | "simple"): Promise<Plan> {
    const p = await dinnerToday();
    if (mode === "open") await p.org.client.call("updatePlan", { params: { planId: p.planId }, body: { mode } });
    const { pitches } = await p.org.client.call("listPitches", { params: { planId: p.planId } });
    for (const { id } of pitches) {
      if (mode === "open") for (const who of [p.org, p.friend]) await say(p, who, id, "pass");
      else await p.org.client.call("rejectOption", { params: { planId: p.planId, pitchId: id } });
    }
    await tick(p.planId, 121);
    await tick(p.planId, 15);
    expect((await row(p.planId)).status).not.toBe("locked");
    expect(await notes(p.planId, "plan_lock_prompt")).toHaveLength(2);
    return p;
  }

  /** Five minutes at a time until the plan locks or starts. It is never open with no timer before its start. */
  async function runOn(planId: string) {
    for (;;) {
      await env.worker.tick();
      const r = await row(planId);
      if (r.status === "locked" || r.left <= 0) return r;
      expect(await openTimers(planId), `timers ${Math.round(r.left)} minutes before the start`).toBeGreaterThan(0);
      await pass(planId, 5);
    }
  }

  /** The vote closes again within the hour, the organiser gets 15 minutes, and each person is told once. */
  async function locksSoon(p: Plan, pick: string) {
    const from = (await row(p.planId)).left;
    const end = await runOn(p.planId);
    expect(end).toMatchObject({ status: "locked", pick });
    expect(from - end.left).toBeGreaterThan(60);
    expect(from - end.left).toBeLessThan(90);
    expect((await notes(p.planId, "plan_locked")).filter((n) => n.userId === p.friend.userId)).toHaveLength(1);
    expect(await notes(p.planId, "plan_lock_prompt")).toHaveLength(3);
  }

  it("the organiser adds a place and both say In", async () => {
    const p = await nobodyWon("open");
    const pick = await add(p);
    for (const who of [p.org, p.friend]) await say(p, who, pick, "in");
    await locksSoon(p, pick);
  });

  it("only the votes change to In", async () => {
    const p = await nobodyWon("open");
    for (const who of [p.org, p.friend]) await say(p, who, p.pitchId, "in");
    await locksSoon(p, p.pitchId);
  });

  it("Simple mode: both options turned down, then both pick a new place", async () => {
    const p = await nobodyWon("simple");
    const pick = await add(p);
    for (const who of [p.org, p.friend]) await say(p, who, pick, "in");
    await locksSoon(p, pick);
  });

  it("the organiser adds a place and nobody votes on it: it is offered to the organiser, then locks", async () => {
    const p = await nobodyWon("open");
    await locksSoon(p, await add(p));
  });

  it("a guest with no account says In on the guest page", async () => {
    const p = await nobodyWon("open");
    const linkCode = (await p.org.client.call("getPlan", { params: { planId: p.planId } })).plan.linkCode!;
    const { token } = await caller(env).client.call("joinGuestPlan", { params: { linkCode }, body: { firstName: "Test Guest" } });
    const guest = caller(env, { headers: { "x-guest-token": token } });
    await guest.client.call("voteGuestPlan", { params: { linkCode }, body: { pitchId: p.pitchId, value: "in" } });
    await locksSoon(p, p.pitchId);
  });

  it("people take back their Pass", async () => {
    const p = await nobodyWon("open");
    for (const who of [p.org, p.friend]) await who.client.call("clearVote", { params: { planId: p.planId, pitchId: p.pitchId } });
    await locksSoon(p, p.pitchId);
  });

  it("a second vote later does not put the lock off again", async () => {
    const p = await nobodyWon("open");
    await say(p, p.friend, p.pitchId, "in");
    await say(p, p.org, p.pitchId, "in");
    await tick(p.planId, 0);
    await tick(p.planId, 61);
    await say(p, p.org, p.pitchId, "in");
    await tick(p.planId, 15);
    expect((await row(p.planId)).status).toBe("locked");
  });

  it("a vote that lands before the worker's lock look does not put it off", async () => {
    const p = await dinnerToday();
    await tick(p.planId, 121);
    await pass(p.planId, 15);
    await say(p, p.friend, p.pitchId, "in");
    await env.worker.tick();
    expect((await row(p.planId)).status).toBe("locked");
  });

  it("the plan changes in a way no tap reports: the last look before the start locks it", async () => {
    const p = await nobodyWon("open");
    await env.admin.sql`update public.votes set value = 'in' where plan_id = ${p.planId} and pitch_id = ${p.pitchId}`;
    const end = await runOn(p.planId);
    expect(end).toMatchObject({ status: "locked", pick: p.pitchId });
  });

  it("nothing changes: a timer waits until the start, then the plan says its time came, once", async () => {
    const p = await nobodyWon("open");
    expect((await runOn(p.planId)).status).not.toBe("locked");
    await env.worker.tick();
    expect(await lines(p.planId, "started_undecided")).toBe(1);
    expect(await notes(p.planId, "plan_lock_prompt")).toHaveLength(2);
    expect(await notes(p.planId, "plan_locked")).toHaveLength(0);
  });
});

describe("a dinner for tomorrow evening, planned this evening", () => {
  /**
   * `hours` go by. This rule reads the plan's local clock, so the city's clock turns with the plan: the
   * dinner stays at the same time of day, and only now comes closer to it.
   */
  async function hoursPass(planId: string, city: City, hours: number): Promise<City> {
    await pass(planId, hours * 60);
    const turned = await cityAhead(city.offsetMin / 60 + hours);
    await env.admin.sql`update public.plans set city_id = ${turned.id} where id = ${planId}`;
    return turned;
  }

  it("voting closes at noon on the day, and the plan locks 15 minutes later", async () => {
    const city = await cityWhereItIs(19);
    const p = await groupPlan(24 * 60, undefined, city);
    const [set] = await env.admin.sql<{ deadline: Date; start: Date; lock: Date }[]>`
      select deadline, lower(proposed_window) as start,
             (select due_at from public.job_timers where target_id = plans.id and kind = 'plan_lock_confirm' and fired_at is null) as lock
        from public.plans where id = ${p.planId}`;
    const local = (t: Date) => new Date(t.getTime() + city.offsetMin * MIN).toISOString().slice(0, 16);
    const day = local(set!.start).slice(0, 10);
    expect(local(set!.deadline)).toBe(`${day}T12:00`);
    expect(local(set!.lock)).toBe(`${day}T12:15`);

    // Some time after 11:00 on the day: the vote is still open.
    const morning = await hoursPass(p.planId, city, 16);
    await env.worker.tick();
    expect((await row(p.planId)).status).not.toBe("locked");
    expect(await notes(p.planId, "plan_lock_prompt")).toHaveLength(0);

    // Some time after 13:00: it has locked.
    await hoursPass(p.planId, morning, 2);
    await env.worker.tick();
    expect(await row(p.planId)).toMatchObject({ status: "locked", pick: p.pitchId });
    expect((await notes(p.planId, "plan_locked")).filter((n) => n.userId === p.friend.userId)).toHaveLength(1);
  });
});

describe("an older plan (no group loop) for soon", () => {
  /** Two friends in and one vote: too few to decide without the extra 30 minutes. */
  async function olderPlan(starts: number, closes?: number) {
    const places = await alwaysOpen(2);
    const org = await signIn(env);
    // One reading of the clock, as in groupPlan.
    const now = Date.now();
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "dinner", ...soon(starts, NAIROBI, now), ...(closes === undefined ? {} : { deadline: new Date(now + closes * MIN).toISOString() }) },
    });
    const friend = await signIn(env);
    await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const ids: string[] = [];
    for (const placeId of places) ids.push((await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId, source: "search" } })).pitch.id);
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: ids[0]! }, body: { value: "in" } });
    return plan.id;
  }

  it.each([
    ["the closing time is at the start", 60, 60],
    ["the extra 30 minutes would pass the start", 60, 45],
    ["no closing time chosen, starts in 20 minutes", 20, undefined],
  ])("locks before it starts: %s", async (_name, starts, closes) => {
    const planId = await olderPlan(starts, closes);
    const end = await runToStart(planId);
    expect(end.status).toBe("locked");
    expect(end.left).toBeGreaterThan(0);
  });
});
