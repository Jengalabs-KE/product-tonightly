/**
 * Contract tests: the group loop's timers that flag or close a plan (plan/12 1.6; part plg3t).
 * K3 closes friends' suggestions, K4 prompts the organiser on shape D, K13 offers walk-in places,
 * K22 expires a plan nobody closed. Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { lockedPlan, mountG4, ok, planStatus, record, refused, testCode, type Crew } from "./bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
  mountG4(env);
});
afterAll(async () => env.close());

const HOUR = 3_600_000;
const NIGHT = ["walkin_offer", "plan_expire"];
const LOOP_KINDS = ["plan_deadline", "plan_nudge", "plan_lock_confirm", "plan_rsvp_by", "walkin_offer", "plan_expire"];

type Who = Awaited<ReturnType<typeof signIn>>;

/** An organiser and friends in a group-loop Plan. Simple mode by default; "open" lets a friend suggest. */
async function loopPlan(opts: { friends?: number; places?: number; mode?: "simple" | "open"; shape?: "rsvp" } = {}) {
  const places = await seedPlaces(env, opts.shape === "rsvp" ? 1 : opts.places ?? 2);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), ...(opts.shape ? { shape: opts.shape } : { preset: "simple" }),
      ...(opts.mode ? { mode: opts.mode } : {}), options: places },
  });
  const friends: Who[] = [];
  for (let i = 0; i < (opts.friends ?? 1); i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    friends.push(f);
  }
  return { org, friends, plan, places };
}

/** Locks the Plan on its first place (the organiser's own pick). */
async function lock(org: Who, planId: string): Promise<void> {
  const { pitches } = await org.client.call("listPitches", { params: { planId } });
  await org.client.call("castVote", { params: { planId, pitchId: pitches[0]!.id }, body: { value: "in" } });
  await org.client.call("lockPlan", { params: { planId } });
}

/** Moves the table time: the plan's proposed window starts at `startMs`. */
async function setTable(planId: string, startMs: number): Promise<void> {
  await env.admin.sql`update public.plans set proposed_window = tstzrange(${new Date(startMs)}, ${new Date(startMs + 3 * HOUR)}, '[)') where id = ${planId}`;
}

async function tableOf(planId: string): Promise<number> {
  const [r] = await env.admin.sql<{ start: Date }[]>`select lower(proposed_window) as start from public.plans where id = ${planId}`;
  return r!.start.getTime();
}

/** The Plan's group-loop timers that are still pending. */
async function pending(planId: string, kinds: string[] = LOOP_KINDS) {
  return env.admin.sql<{ kind: string; dueAt: Date }[]>`
    select kind, due_at from public.job_timers where target_id = ${planId} and kind = any(${kinds}::text[]) and fired_at is null order by kind`;
}

async function makeDue(planId: string, kinds: string[]): Promise<void> {
  await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where target_id = ${planId} and kind = any(${kinds}::text[]) and fired_at is null`;
}

/** Inserts a timer that is already due (a stand-in for a timer the sweep would find). */
async function dueTimer(planId: string, kind: string): Promise<void> {
  await env.admin.sql`insert into public.job_timers (kind, target_id, due_at, expected_version) values (${kind}, ${planId}, now() - interval '1 second', 1)`;
}

async function notes(planId: string, type?: string) {
  return env.admin.sql<{ userId: string; type: string; payload: Record<string, unknown> }[]>`
    select user_id, type, payload from public.notifications where payload ->> 'planId' = ${planId}
       and (${type ?? null}::text is null or type = ${type ?? null}) order by created_at, id`;
}

/** The dedupe keys of a Plan's notifications of one type (K4 and K13 write `<type>:<planId>`). */
async function dedupeKeys(planId: string, type: string): Promise<string[]> {
  const rows = await env.admin.sql<{ dedupeKey: string | null }[]>`
    select dedupe_key from public.notifications where payload ->> 'planId' = ${planId} and type = ${type} order by created_at, id`;
  return rows.map((r) => r.dedupeKey as string);
}

async function snapshot(planId: string) {
  const [r] = await env.admin.sql<{ status: string; version: number }[]>`select status, state_version as version from public.plans where id = ${planId}`;
  return r!;
}

/** The result of the last job of this kind for the Plan. */
async function lastResult(kind: string): Promise<Record<string, unknown>> {
  const [r] = await env.admin.sql<{ result: Record<string, unknown> }[]>`select result from public.jobs where kind = ${kind} order by id desc limit 1`;
  return r!.result;
}

describe("K13 walk-in offer", () => {
  it("is set at the lock for 2 hours before the table (6:00pm for an 8:00pm table), with K22 48 hours after", async () => {
    const { org, plan } = await loopPlan();
    expect(await pending(plan.id, NIGHT)).toHaveLength(0); // an open plan has neither
    await lock(org, plan.id);
    const table = await tableOf(plan.id);
    const t = await pending(plan.id, NIGHT);
    expect(t.map((x) => x.kind)).toEqual(["plan_expire", "walkin_offer"]);
    expect(t.find((x) => x.kind === "walkin_offer")!.dueAt.getTime()).toBe(table - 2 * HOUR);
    expect(t.find((x) => x.kind === "plan_expire")!.dueAt.getTime()).toBe(table + 48 * HOUR);
  });

  it("does not fire on an open plan", async () => {
    const { org, plan } = await loopPlan();
    await setTable(plan.id, Date.now() + 90 * 60_000);
    await dueTimer(plan.id, "walkin_offer");
    await env.worker.tick();
    expect(await notes(plan.id, "plan_walkin_offer")).toHaveLength(0);
    expect(await lastResult("plan.walkin_offer")).toMatchObject({ action: "not_applicable" });
    expect(await pending(plan.id, ["walkin_offer"])).toHaveLength(0);
    expect((await snapshot(plan.id)).status).toBe("voting");
    void org;
  });

  it("fires from locked at 6:00pm for an 8:00pm table, once, and changes no state", async () => {
    const { org, plan } = await loopPlan();
    await lock(org, plan.id);
    // The clock has reached 2 hours before the table.
    await setTable(plan.id, Date.now() + 2 * HOUR - 30_000);
    await makeDue(plan.id, ["walkin_offer"]);
    const before = await snapshot(plan.id);
    await env.worker.tick();
    const n = await notes(plan.id, "plan_walkin_offer");
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ userId: org.userId, payload: { planId: plan.id } });
    expect(await snapshot(plan.id)).toEqual(before);
    // A second timer finds the offer already made.
    await dueTimer(plan.id, "walkin_offer");
    await env.worker.tick();
    expect(await notes(plan.id, "plan_walkin_offer")).toHaveLength(1);
    expect(await dedupeKeys(plan.id, "plan_walkin_offer")).toEqual([`plan_walkin_offer:${plan.id}`]);
    expect(await lastResult("plan.walkin_offer")).toMatchObject({ action: "already_sent" });
  });

  it("fires from booking, and not from booked, happened or cancelled", async () => {
    for (const [status, offered] of [["booking", 1], ["booked", 0], ["happened", 0], ["cancelled", 0]] as const) {
      const { org, plan } = await loopPlan();
      await lock(org, plan.id);
      await setTable(plan.id, Date.now() + HOUR);
      await env.admin.sql`update public.plans set status = ${status} where id = ${plan.id}`;
      await makeDue(plan.id, ["walkin_offer"]);
      await env.worker.tick();
      expect(await notes(plan.id, "plan_walkin_offer"), status).toHaveLength(offered);
      expect(await pending(plan.id, ["walkin_offer"]), status).toHaveLength(0);
    }
  });

  it("a plan locked inside 2 hours of the table gets the offer at the lock", async () => {
    const { org, plan } = await loopPlan();
    await setTable(plan.id, Date.now() + 90 * 60_000);
    // "We decided in the chat" (T5) locks on a listed place without the opening-hours check.
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitches[0]!.id, how: "outside" } } });
    expect((await snapshot(plan.id)).status).toBe("locked");
    const [walk] = await pending(plan.id, ["walkin_offer"]);
    expect(walk).toBeDefined(); // a due time of "now" is not skipped
    expect(walk!.dueAt.getTime()).toBeLessThanOrEqual(Date.now());
    await env.worker.tick();
    expect(await notes(plan.id, "plan_walkin_offer")).toHaveLength(1);
  });

  it("a table that moved later is not offered early, and the right timer is armed", async () => {
    const { org, plan } = await loopPlan();
    await lock(org, plan.id);
    await makeDue(plan.id, ["walkin_offer"]); // due now, but the table is still tomorrow evening
    await env.worker.tick();
    expect(await notes(plan.id, "plan_walkin_offer")).toHaveLength(0);
    expect(await lastResult("plan.walkin_offer")).toMatchObject({ action: "early" });
    const table = await tableOf(plan.id);
    const t = await pending(plan.id, NIGHT);
    expect(t.map((x) => x.kind)).toEqual(["plan_expire", "walkin_offer"]);
    expect(t.find((x) => x.kind === "walkin_offer")!.dueAt.getTime()).toBe(table - 2 * HOUR);
  });
});

describe("K22 plan expires", () => {
  it("moves locked, booking and booked to expired 48 hours after the table, also after booking steps bumped the version", async () => {
    for (const status of ["locked", "booking", "booked"]) {
      const { org, plan } = await loopPlan();
      await lock(org, plan.id);
      await env.admin.sql`update public.plans set status = ${status}, state_version = state_version + 3 where id = ${plan.id}`;
      await setTable(plan.id, Date.now() - 49 * HOUR);
      await makeDue(plan.id, NIGHT);
      const before = await snapshot(plan.id);
      await env.worker.tick();
      const after = await snapshot(plan.id);
      expect(after.status, status).toBe("expired");
      expect(after.version, status).toBe(before.version + 1);
      expect(await pending(plan.id), status).toHaveLength(0);
    }
  });

  it("is not yet due before 48 hours after the table: the plan stays and K22 is armed again", async () => {
    const { org, plan } = await loopPlan();
    await lock(org, plan.id);
    await setTable(plan.id, Date.now() - 40 * HOUR);
    await makeDue(plan.id, ["plan_expire"]);
    await env.worker.tick();
    expect((await snapshot(plan.id)).status).toBe("locked");
    const [next] = await pending(plan.id, ["plan_expire"]);
    expect(next!.dueAt.getTime()).toBe((await tableOf(plan.id)) + 48 * HOUR);
  });

  it("an unanswered self booking ends expired, with a booking-log row and its self checks stopped", async () => {
    const { org, friends, plan, places } = await loopPlan();
    await lock(org, plan.id);
    const slot = tomorrowEvening().proposedWindow.start;
    const crew = { placeId: places[0]!, slot } as Crew;
    const r = await ok(org, "POST", `/plans/${plan.id}/bookings/self`, record(crew, { route: "message" }), 201);
    expect(r.booking.state).toBe("handed_off");
    expect(await planStatus(env, plan.id)).toBe("booking");
    expect((await pending(r.booking.id, ["booking_selfcheck"])).length).toBeGreaterThanOrEqual(1);
    const before = await snapshot(plan.id);
    await setTable(plan.id, Date.now() - 49 * HOUR);
    await makeDue(plan.id, NIGHT);
    await env.worker.tick();
    expect((await snapshot(plan.id)).status).toBe("expired");
    const [b] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${r.booking.id}`;
    expect(b!.state).toBe("expired");
    const log = await env.admin.sql<{ fromState: string; toState: string; what: string }[]>`
      select from_state, to_state, detail ->> 'what' as what from public.booking_events where booking_id = ${r.booking.id} order by seq`;
    expect(log.at(-1)).toEqual({ fromState: "handed_off", toState: "expired", what: "plan_expired" });
    expect(await pending(r.booking.id, ["booking_selfcheck"])).toHaveLength(0);
    expect((await snapshot(plan.id)).version).toBeGreaterThan(before.version);
    void friends;
  });

  /** A locked plan with a standing approval for 2 people, so a self booking for 4 waits for the OK. */
  async function withStandingApproval() {
    const c = await lockedPlan(env, { priceMinor: 200_000 });
    await ok(c.org, "PUT", `/plans/${c.planId}/standing-approval`, {
      maxPartySize: 2, maxSpendPerHeadMinor: 250_000, currency: "KES",
      earliest: new Date(Date.parse(c.slot) - HOUR).toISOString(), latest: new Date(Date.parse(c.slot) + 2 * HOUR).toISOString() });
    return c;
  }

  async function bookingRow(id: string) {
    const [b] = await env.admin.sql<{ state: string; awaitingApproval: string | null; approvalReasons: unknown }[]>`
      select state, awaiting_approval, approval_reasons from public.bookings where id = ${id}`;
    return b!;
  }

  async function runExpiry(planId: string): Promise<void> {
    await setTable(planId, Date.now() - 49 * HOUR);
    await dueTimer(planId, "plan_expire");
    await env.worker.tick();
  }

  it("a draft waiting for the organiser's OK ends expired with both approval columns cleared, and approve is then refused", async () => {
    const c = await withStandingApproval();
    const d = await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { saidYes: true }), 201);
    expect(d.booking.state).toBe("draft");
    const waiting = await bookingRow(d.booking.id);
    expect(waiting.awaitingApproval).not.toBeNull();
    expect(waiting.approvalReasons).not.toBeNull();
    // A draft that waits for nothing is not touched (a stray row, inserted directly).
    const [plain] = await env.admin.sql<{ id: string }[]>`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code)
      values (${c.planId}, ${c.placeId}, ${c.org.userId}, 2, 'call', 'draft', ${c.slot}, 2, ${testCode()}) returning id`;
    await runExpiry(c.planId);
    expect((await snapshot(c.planId)).status).toBe("expired");
    expect(await bookingRow(d.booking.id)).toEqual({ state: "expired", awaitingApproval: null, approvalReasons: null });
    expect((await bookingRow(plain!.id)).state).toBe("draft");
    await refused(c.org, "POST", `/plans/${c.planId}/bookings/${d.booking.id}/approve`, 409, "plan_closed");
  });

  it("a counter-offered booking waiting for the OK ends expired too, and approve is then refused", async () => {
    const c = await withStandingApproval();
    const r = await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { route: "message", partySize: 2 }), 201);
    expect(r.booking.state).toBe("handed_off");
    const later = new Date(Date.parse(c.slot) + 5 * HOUR).toISOString(); // outside the standing approval's window
    const a = await ok(c.org, "POST", `/plans/${c.planId}/bookings/${r.booking.id}/answer`, { answer: "another_time", slot: later });
    expect(a.booking.state).toBe("counter_offered");
    expect((await bookingRow(r.booking.id)).awaitingApproval).toBe("confirmed");
    await runExpiry(c.planId);
    expect((await snapshot(c.planId)).status).toBe("expired");
    expect(await bookingRow(r.booking.id)).toEqual({ state: "expired", awaitingApproval: null, approvalReasons: null });
    await refused(c.org, "POST", `/plans/${c.planId}/bookings/${r.booking.id}/approve`, 409, "plan_closed");
  });

  it("leaves a confirmed table alone but still expires the plan", async () => {
    const { org, plan, places } = await loopPlan();
    await lock(org, plan.id);
    const crew = { placeId: places[0]!, slot: tomorrowEvening().proposedWindow.start } as Crew;
    const r = await ok(org, "POST", `/plans/${plan.id}/bookings/self`, record(crew, { saidYes: true }), 201);
    expect(r.booking.state).toBe("confirmed");
    await setTable(plan.id, Date.now() - 49 * HOUR);
    await makeDue(plan.id, NIGHT);
    await env.worker.tick();
    expect((await snapshot(plan.id)).status).toBe("expired");
    const [b] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${r.booking.id}`;
    expect(b!.state).toBe("confirmed"); // K21 owns it
  });

  it("does nothing to a happened or cancelled plan, or to one with a checked-in booking", async () => {
    for (const status of ["happened", "cancelled"]) {
      const { org, plan } = await loopPlan();
      await lock(org, plan.id);
      await env.admin.sql`update public.plans set status = ${status} where id = ${plan.id}`;
      await setTable(plan.id, Date.now() - 49 * HOUR);
      await makeDue(plan.id, NIGHT);
      await env.worker.tick();
      expect((await snapshot(plan.id)).status, status).toBe(status);
      expect(await pending(plan.id), status).toHaveLength(0);
    }
    const { org, plan, places } = await loopPlan();
    await lock(org, plan.id);
    const crew = { placeId: places[0]!, slot: tomorrowEvening().proposedWindow.start } as Crew;
    const r = await ok(org, "POST", `/plans/${plan.id}/bookings/self`, record(crew, { saidYes: true }), 201);
    await env.admin.sql`update public.bookings set arrived_at = now() where id = ${r.booking.id}`;
    await setTable(plan.id, Date.now() - 49 * HOUR);
    await makeDue(plan.id, NIGHT);
    await env.worker.tick();
    expect((await snapshot(plan.id)).status).toBe("booked");
    expect(await lastResult("plan.expire")).toMatchObject({ action: "checked_in" });
  });
});

describe("K4 RSVP by (shape D)", () => {
  it("prompts the organiser once and changes no state", async () => {
    const { org, plan } = await loopPlan({ shape: "rsvp", friends: 2 });
    expect((await snapshot(plan.id)).status).toBe("locked");
    expect((await pending(plan.id, ["plan_rsvp_by"])).length).toBe(1);
    await makeDue(plan.id, ["plan_rsvp_by"]);
    const before = await snapshot(plan.id);
    await env.worker.tick();
    const n = await notes(plan.id, "plan_rsvp_prompt");
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ userId: org.userId, payload: { planId: plan.id } });
    expect(await snapshot(plan.id)).toEqual(before);
    await dueTimer(plan.id, "plan_rsvp_by");
    await env.worker.tick();
    expect(await notes(plan.id, "plan_rsvp_prompt")).toHaveLength(1);
    expect(await dedupeKeys(plan.id, "plan_rsvp_prompt")).toEqual([`plan_rsvp_prompt:${plan.id}`]);
    expect(await lastResult("plan.rsvp_by")).toMatchObject({ action: "already_sent" });
  });

  it("is not sent for a closed plan", async () => {
    const { plan } = await loopPlan({ shape: "rsvp", friends: 0 });
    await env.admin.sql`update public.plans set status = 'cancelled' where id = ${plan.id}`;
    await makeDue(plan.id, ["plan_rsvp_by"]);
    await env.worker.tick();
    expect(await notes(plan.id, "plan_rsvp_prompt")).toHaveLength(0);
    expect(await pending(plan.id, ["plan_rsvp_by"])).toHaveLength(0);
  });

  it("a shape D plan has K4, K13 and K22 set at share, and each ends once run", async () => {
    const { plan } = await loopPlan({ shape: "rsvp", friends: 0 });
    const kinds = (await pending(plan.id)).map((t) => t.kind);
    expect(kinds).toEqual(["plan_expire", "plan_rsvp_by", "walkin_offer"]);
    await setTable(plan.id, Date.now() - 49 * HOUR);
    await makeDue(plan.id, LOOP_KINDS);
    await env.worker.tick();
    expect((await snapshot(plan.id)).status).toBe("expired");
    expect(await pending(plan.id)).toHaveLength(0);
  });
});

describe("K3 suggestions close", () => {
  it("before K3 a friend's suggestion is accepted; after K3 it is refused and the organiser's is not", async () => {
    const extra = await seedPlaces(env, 4);
    const { org, friends, plan } = await loopPlan({ friends: 2, mode: "open" });
    const [b, c] = friends;
    const ok1 = await b!.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: extra[0]!, source: "search" } });
    expect(ok1.pitch.placeId).toBe(extra[0]);
    // The clock passes K3: made 5 hours ago for a table 3 hours from now, the cutoff is long past.
    await env.admin.sql`update public.plans set created_at = now() - interval '5 hours' where id = ${plan.id}`;
    await setTable(plan.id, Date.now() + 3 * HOUR);
    const refused = await expectApiError(c!.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: extra[1]!, source: "search" } }), 409, "plan_closed");
    expect(refused.message).toContain("Suggestions are closed");
    const host = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: extra[2]!, source: "search" } });
    expect(host.pitch.placeId).toBe(extra[2]);
  });

  it("closes 30 minutes before the cutoff, and at the cutoff when it is under 45 minutes away", async () => {
    const extra = await seedPlaces(env, 4);
    const places = await seedPlaces(env, 2);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", mode: "open", options: places, deadline: new Date(Date.now() + 2 * HOUR).toISOString() },
    });
    const friend = async () => {
      const f = await signIn(env);
      await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
      return f;
    };
    const suggest = async (who: Who, placeId: string) => who.client.call("createPitch", { params: { planId: plan.id }, body: { placeId, source: "search" } });
    const clock = async (createdAgoMin: number, cutoffInMin: number) =>
      env.admin.sql`update public.plans set created_at = now() - make_interval(mins => ${createdAgoMin}),
                      deadline = now() + make_interval(mins => ${cutoffInMin}) where id = ${plan.id}`;
    // Made 3 hours ago, the cutoff in 20 minutes: K3 was 10 minutes ago.
    await clock(180, 20);
    await expectApiError(suggest(await friend(), extra[0]!), 409, "plan_closed");
    // Made 3 hours ago, the cutoff in 40 minutes: K3 is in 10 minutes, so it is still open.
    await clock(180, 40);
    expect((await suggest(await friend(), extra[1]!)).pitch.placeId).toBe(extra[1]);
    // Made 10 minutes ago, the cutoff in 20 minutes (under 45 minutes in all): K3 is the cutoff, still open.
    await clock(10, 20);
    expect((await suggest(await friend(), extra[2]!)).pitch.placeId).toBe(extra[2]);
    // The cutoff has passed: closed.
    await clock(10, -1);
    await expectApiError(suggest(await friend(), extra[3]!), 409, "plan_closed");
  });
});

describe("a re-pick or a time change", () => {
  it("a re-pick leaves one pending K13 and one K22, the old ones replaced", async () => {
    const { org, friends, plan } = await loopPlan({ friends: 1, mode: "open" });
    await lock(org, plan.id);
    const first = await pending(plan.id, NIGHT);
    expect(first).toHaveLength(2);
    const swapped = await org.client.call("pickOtherWinner", { params: { planId: plan.id } });
    expect(swapped.result.lockReason).toBe("repick_swap");
    const now = await pending(plan.id, NIGHT);
    expect(now.map((x) => x.kind)).toEqual(["plan_expire", "walkin_offer"]);
    const replaced = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.job_timers where target_id = ${plan.id} and kind = any(${NIGHT}::text[]) and result = 'replaced'`;
    expect(replaced[0]!.n).toBe(2);
    void friends;
  });

  it("a time change before the lock leaves K13 and K22 on the new time", async () => {
    const { org, plan } = await loopPlan();
    const t = tomorrowEvening();
    const start = Date.parse(t.proposedWindow.start) + 2 * HOUR;
    await org.client.call("updatePlan", {
      params: { planId: plan.id },
      body: { proposedWindow: { start: new Date(start).toISOString(), end: new Date(start + 2 * HOUR).toISOString() } },
    });
    expect(await pending(plan.id, NIGHT)).toHaveLength(0);
    await lock(org, plan.id);
    const walk = (await pending(plan.id, ["walkin_offer"]))[0]!;
    const expire = (await pending(plan.id, ["plan_expire"]))[0]!;
    expect(walk.dueAt.getTime()).toBe(start - 2 * HOUR);
    expect(expire.dueAt.getTime()).toBe(start + 48 * HOUR);
  });
});
