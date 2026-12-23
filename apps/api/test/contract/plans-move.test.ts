/**
 * Contract tests: "Move to another day" (plan/12 T13; part plg3m1b). The organiser gives a live
 * group-loop plan a new date and window; people are asked again; places and votes stay; a booking
 * is never moved or cancelled silently. Every name and place here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, caller, type TestEnv } from "../helpers";
import { ok, planStatus, sentCounts, testCode } from "./bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const LOOP_KINDS = ["plan_deadline", "plan_nudge", "plan_lock_confirm", "plan_rsvp_by", "walkin_offer", "plan_expire"];

type Who = Awaited<ReturnType<typeof signIn>>;

/** The same evening, `days` later (the plan's own window shape: 16:30 to 19:00 UTC). */
function shifted(days: number) {
  const t = tomorrowEvening();
  const move = (iso: string) => new Date(Date.parse(iso) + days * DAY).toISOString();
  return { planDate: move(`${t.planDate}T00:00:00.000Z`).slice(0, 10), proposedWindow: { start: move(t.proposedWindow.start), end: move(t.proposedWindow.end) } };
}

async function loopPlan(opts: { friends?: number; places?: number; shape?: "rsvp" } = {}) {
  const places = await seedPlaces(env, opts.shape === "rsvp" ? 1 : opts.places ?? 2);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), ...(opts.shape ? { shape: opts.shape } : { preset: "simple" }), options: places },
  });
  const friends: Who[] = [];
  for (let i = 0; i < (opts.friends ?? 1); i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    friends.push(f);
  }
  return { org, friends, plan, places };
}

/** The "something changed" messages queued for a plan, of either type. */
const changeNotes = (planId: string) => env.admin.sql<{ userId: string; type: string; change: string }[]>`
  select user_id, type, payload ->> 'change' as change from public.notifications
   where payload ->> 'planId' = ${planId} and type in ('plan_changed', 'plan_place_changed')`.then((r) => [...r]);

/** Locks the plan on its first place (the organiser's own pick). Returns that place's pitch id. */
async function lock(org: Who, planId: string): Promise<string> {
  const { pitches } = await org.client.call("listPitches", { params: { planId } });
  await org.client.call("castVote", { params: { planId, pitchId: pitches[0]!.id }, body: { value: "in" } });
  await org.client.call("lockPlan", { params: { planId } });
  return pitches[0]!.id;
}

const move = (who: Who, planId: string, body: ReturnType<typeof shifted> & { venueSaid?: "yes" | "no" }) =>
  who.client.call("movePlan", { params: { planId }, body });

interface PlanSql {
  status: string;
  version: number;
  planDate: string;
  start: Date;
  end: Date;
  agreedStart: Date | null;
  deadline: Date | null;
  rsvpBy: Date | null;
  custom: unknown;
  decided: string | null;
}
async function planSql(planId: string): Promise<PlanSql> {
  const [r] = await env.admin.sql<PlanSql[]>`
    select status, state_version as version, to_char(plan_date, 'YYYY-MM-DD') as plan_date, lower(proposed_window) as start,
           upper(proposed_window) as "end", lower(agreed_window) as agreed_start, deadline, rsvp_by,
           settings -> 'custom_deadline' as custom, decided_pitch_id as decided
      from public.plans where id = ${planId}`;
  return r!;
}

async function pending(planId: string, kinds: string[] = LOOP_KINDS) {
  return env.admin.sql<{ kind: string; dueAt: Date }[]>`
    select kind, due_at from public.job_timers where target_id = ${planId} and kind = any(${kinds}::text[]) and fired_at is null order by kind`;
}

async function replacedCount(planId: string): Promise<number> {
  const [r] = await env.admin.sql<{ n: number }[]>`
    select count(*)::int as n from public.job_timers where target_id = ${planId} and result = 'replaced' and kind = any(${LOOP_KINDS}::text[])`;
  return r!.n;
}

async function memberStates(planId: string): Promise<Record<string, { state: string; answered: boolean }>> {
  const rows = await env.admin.sql<{ userId: string; state: string; answered: boolean }[]>`
    select user_id, state, answered_at is not null as answered from public.plan_members where plan_id = ${planId}`;
  return Object.fromEntries(rows.map((r) => [r.userId, { state: r.state, answered: r.answered }]));
}

async function dateChanges(planId: string): Promise<number> {
  const [r] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_changes where plan_id = ${planId} and what = 'date'`;
  return r!.n;
}

async function counts(planId: string) {
  const [r] = await env.admin.sql<{ pitches: number; votes: number }[]>`
    select (select count(*)::int from public.pitches where plan_id = ${planId}) as pitches,
           (select count(*)::int from public.votes where plan_id = ${planId}) as votes`;
  return r!;
}

/** Everything a refused move must leave alone, in one comparable value. */
async function snapshot(planId: string) {
  const bookings = await env.admin.sql<{ id: string; state: string; requestedSlot: Date; confirmedSlot: Date | null }[]>`
    select id, state, requested_slot, confirmed_slot from public.bookings where plan_id = ${planId} order by created_at, id`;
  const [events] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.booking_events where plan_id = ${planId}`;
  return {
    plan: await planSql(planId),
    members: await memberStates(planId),
    bookings,
    bookingEvents: events!.n,
    dateChanges: await dateChanges(planId),
    timers: (await pending(planId)).map((t) => `${t.kind}@${t.dueAt.toISOString()}`),
    sent: await sentCounts(env),
  };
}

/** Records a self booking on the plan's first place for the plan's own table time. */
async function selfBooking(org: Who, planId: string, placeId: string, over: Record<string, unknown> = {}) {
  const p = await planSql(planId);
  return ok(org, "POST", `/plans/${planId}/bookings/self`,
    { route: "call", placeId, slot: p.start.toISOString(), partySize: 4, tableName: "Test table", ...over }, 201);
}

describe("move: open plan", () => {
  it("open plan moves", async () => {
    const { org, friends, plan } = await loopPlan({ friends: 2 });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[0]!.id }, body: { value: "in" } });
    await friends[0]!.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[1]!.id }, body: { value: "in" } });
    const before = await planSql(plan.id);
    const kept = await counts(plan.id);
    const oldTimers = await pending(plan.id);
    expect(oldTimers.map((t) => t.kind)).toEqual(expect.arrayContaining(["plan_deadline", "plan_lock_confirm"]));

    const target = shifted(3);
    const r = await move(org, plan.id, target);
    expect(r).toMatchObject({ moved: true, messageToSend: null });
    expect(r.plan.planDate).toBe(target.planDate);
    expect(Date.parse(r.plan.proposedWindow!.start)).toBe(Date.parse(target.proposedWindow.start));
    expect(Date.parse(r.plan.proposedWindow!.end)).toBe(Date.parse(target.proposedWindow.end));
    expect(r.plan.status).toBe(plan.status);
    expect(await counts(plan.id)).toEqual(kept); // places and votes stay

    const after = await planSql(plan.id);
    expect(after.version).toBeGreaterThan(before.version);
    // The cutoff is new, in the future, and K1 and K2 are set for it with nothing left for the old day.
    expect(after.deadline!.getTime()).toBeGreaterThan(Date.now());
    expect(after.deadline!.getTime()).toBeGreaterThan(before.deadline!.getTime());
    const t = await pending(plan.id);
    expect(t.map((x) => x.kind)).toEqual(["plan_deadline", "plan_lock_confirm", "plan_nudge", "plan_nudge"]);
    expect(t.find((x) => x.kind === "plan_deadline")!.dueAt.getTime()).toBe(after.deadline!.getTime());
    for (const x of t) {
      expect(x.dueAt.getTime()).toBeGreaterThan(Date.now());
      expect(x.dueAt.getTime()).toBeLessThan(after.start.getTime());
    }
    // The reminders (plan_nudge) fall part of the way to the new cutoff, so only the other two must be later.
    const oldLast = Math.max(...oldTimers.map((o) => o.dueAt.getTime()));
    expect(t.filter((x) => x.kind !== "plan_nudge").every((x) => x.dueAt.getTime() > oldLast)).toBe(true);
    expect(await replacedCount(plan.id)).toBeGreaterThanOrEqual(oldTimers.length);
    expect(await dateChanges(plan.id)).toBe(1);
    const [msg] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_messages where plan_id = ${plan.id} and kind = 'moved'`;
    expect(msg!.n).toBe(1);
  });

  it("everyone is asked again", async () => {
    const { org, friends, plan } = await loopPlan({ friends: 3 });
    const [co, inFriend, outFriend] = friends as [Who, Who, Who];
    await env.admin.sql`update public.plan_members set role = 'co_organiser' where plan_id = ${plan.id} and user_id = ${co.userId}`;
    await env.admin.sql`update public.plans set co_organiser_id = ${co.userId} where id = ${plan.id}`;
    await co.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });
    await inFriend.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });
    await outFriend.client.call("setMyState", { params: { planId: plan.id }, body: { state: "out" } });
    // A light guest who said In, and a named guest the organiser added (no link, so no way to answer).
    const g = await caller(env).client.call("joinGuestPlan", { params: { linkCode: plan.linkCode! }, body: { firstName: "Amani" } });
    const guest = caller(env, { headers: { "x-guest-token": g.token } });
    await guest.client.call("answerGuestPlan", { params: { linkCode: plan.linkCode! }, body: { state: "in" } });
    await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: "Baraka" } });
    const [cant] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_availability where plan_id = ${plan.id}`;
    expect(cant!.n).toBeGreaterThan(0); // the "can't make it" of the old day

    const before = await memberStates(plan.id);
    expect(before[outFriend.userId]).toMatchObject({ state: "out", answered: true });
    await move(org, plan.id, shifted(2));

    const after = await memberStates(plan.id);
    expect(after[org.userId]!.state).toBe("in");
    for (const f of friends) expect(after[f.userId], f.userId).toEqual({ state: "invited", answered: false });
    const guests = await env.admin.sql<{ firstName: string; state: string; answered: boolean }[]>`
      select first_name, state, answered_at is not null as answered from public.plan_guests where plan_id = ${plan.id} order by first_name`;
    expect(guests).toEqual([
      { firstName: "Amani", state: "invited", answered: false },
      { firstName: "Baraka", state: "in", answered: false }, // no link, no way to answer: keeps the organiser's word
    ]);
    const [stale] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_availability where plan_id = ${plan.id}`;
    expect(stale!.n).toBe(0);
    const view = await outFriend.client.call("getPlan", { params: { planId: plan.id } });
    expect(view.plan.myState).toBe("invited");
    // The group hears of it once each (organiser left out).
    const notes = await changeNotes(plan.id);
    expect(notes.map((n) => n.userId).sort()).toEqual(friends.map((f) => f.userId).sort());
    for (const n of notes) expect(n).toMatchObject({ type: "plan_changed", change: "time" });
  });

  it("the event was postponed: the group is told of the new day, by a message that is not held then (pf20-fix4)", async () => {
    const { org, friends, plan, places } = await loopPlan({ friends: 1, places: 1 });
    const eventId = await seedEvent(env, places[0]!);
    const w = tomorrowEvening().proposedWindow;
    await env.admin.sql`update public.events set starts_at = ${w.start}, ends_at = ${w.end} where id = ${eventId}`;
    const { pitch } = await org.client.call("createPitch", { params: { planId: plan.id }, body: { eventId } });
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: pitch.id }, body: { value: "in" } });
    await friends[0]!.client.call("castVote", { params: { planId: plan.id, pitchId: pitch.id }, body: { value: "in" } });
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    const { result } = await org.client.call("getResult", { params: { planId: plan.id } });
    expect(result.winningPitchId).toBe(pitch.id);
    await env.admin.sql`update public.events set status = 'postponed' where id = ${eventId}`;

    expect((await move(org, plan.id, shifted(7))).moved).toBe(true);
    expect((await memberStates(plan.id))[friends[0]!.userId]!.state).toBe("invited");
    expect(await changeNotes(plan.id)).toEqual([{ userId: friends[0]!.userId, type: "plan_changed", change: "time" }]);
  });
});

/** The Nairobi calendar date of an instant, as the Plan stores it. */
const nairobiDate = (at: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);

/** A window that starts `fromNow` ms from now and lasts `length` ms. */
function windowFromNow(fromNow: number, length: number) {
  const start = new Date(Date.now() + fromNow);
  return { planDate: nairobiDate(start), proposedWindow: { start: start.toISOString(), end: new Date(start.getTime() + length).toISOString() } };
}

describe("move: cutoff of an older plan", () => {
  it("moved to tonight gets a future cutoff", async () => {
    const { org, friends, plan } = await loopPlan({ friends: 2 });
    // The plan was made three days ago for another night.
    await env.admin.sql`update public.plans set created_at = now() - interval '3 days' where id = ${plan.id}`;
    const target = windowFromNow(HOUR, 3 * HOUR); // tonight, whatever the clock says
    const r = await move(org, plan.id, target);
    expect(r.moved).toBe(true);

    const check = async () => {
      const p = await planSql(plan.id);
      expect(p.deadline!.getTime()).toBeGreaterThan(Date.now());
      const t = await pending(plan.id);
      expect(t.map((x) => x.kind)).toEqual(["plan_deadline", "plan_lock_confirm"]);
      expect(t.find((x) => x.kind === "plan_deadline")!.dueAt.getTime()).toBe(p.deadline!.getTime());
      for (const x of t) expect(x.dueAt.getTime()).toBeGreaterThan(Date.now());
    };
    await check();

    // A later recalculation (a member answering) keeps it in the future.
    await friends[0]!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });
    await check();
    const [s] = await env.admin.sql<{ movedAt: string | null }[]>`select settings ->> 'moved_at' as moved_at from public.plans where id = ${plan.id}`;
    expect(s!.movedAt).not.toBeNull();
  });

  /** An open-vote Plan (no preset) with one friend, made three days ago. */
  async function oldOpenPlan() {
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", mode: "open", ...tomorrowEvening() } });
    const friend = await signIn(env);
    await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await env.admin.sql`update public.plans set created_at = now() - interval '3 days' where id = ${plan.id}`;
    return { org, friend, plan };
  }
  const suggest = async (who: Who, planId: string) => {
    const [placeId] = await seedPlaces(env, 1);
    return who.client.call("createPitch", { params: { planId }, body: { placeId: placeId! } });
  };

  it("a friend can still suggest after an older open-vote plan is moved to tonight", async () => {
    const { org, friend, plan } = await oldOpenPlan();
    await move(org, plan.id, windowFromNow(3 * HOUR, 3 * HOUR));
    expect((await suggest(friend, plan.id)).pitch.id).toBeTruthy();
  });

  it("suggestions are refused once the new cutoff after a move has passed", async () => {
    const { org, friend, plan } = await oldOpenPlan();
    await move(org, plan.id, windowFromNow(3 * HOUR, 3 * HOUR));
    // The new cutoff arrives (set as the organiser's own deadline, so the test does not depend on the clock).
    await env.admin.sql`update public.plans set deadline = now() - interval '1 minute', settings = settings || '{"custom_deadline": true}'::jsonb where id = ${plan.id}`;
    await expectApiError(suggest(friend, plan.id), 409);
  });

  it("a missing or unreadable moved_at falls back to the made time", async () => {
    for (const bad of ["to_jsonb('not a date'::text)", "to_jsonb(42)", "'null'::jsonb"]) {
      const { org, friend, plan } = await oldOpenPlan();
      await move(org, plan.id, windowFromNow(3 * HOUR, 3 * HOUR));
      await env.admin.sql.unsafe(`update public.plans set settings = jsonb_set(settings, '{moved_at}', ${bad}) where id = '${plan.id}'`);
      await expectApiError(suggest(friend, plan.id), 409);
    }
  });

  it("a plan never moved closes suggestions as before", async () => {
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", mode: "open", ...tomorrowEvening() } });
    const f1 = await signIn(env);
    const f2 = await signIn(env);
    await f1.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await f2.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    expect((await suggest(f1, plan.id)).pitch.id).toBeTruthy();
    await env.admin.sql`update public.plans set deadline = now() - interval '1 minute', settings = settings || '{"custom_deadline": true}'::jsonb where id = ${plan.id}`;
    await expectApiError(suggest(f2, plan.id), 409);
  });

  it("a plan never moved keeps its own cutoff", async () => {
    const { org, plan } = await loopPlan({ friends: 1 });
    const [s] = await env.admin.sql<{ movedAt: string | null }[]>`select settings ->> 'moved_at' as moved_at from public.plans where id = ${plan.id}`;
    expect(s!.movedAt).toBeNull();
    const before = await planSql(plan.id);
    await org.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });
    expect((await planSql(plan.id)).deadline!.getTime()).toBe(before.deadline!.getTime());
  });
});

describe("move: decided plan", () => {
  it("a 'Home safe?' ask from the old night is dropped", async () => {
    const { org, plan } = await loopPlan();
    await lock(org, plan.id);
    await env.admin.sql`insert into public.plan_night_asks (plan_id, asked_by) values (${plan.id}, ${org.userId})`;
    expect((await move(org, plan.id, shifted(2))).moved).toBe(true);
    expect(await env.admin.sql`select 1 from public.plan_night_asks where plan_id = ${plan.id}`).toHaveLength(0);
  });

  it("locked and rsvp plans move", async () => {
    // Shape A, locked: stays locked on the same place.
    const a = await loopPlan({ friends: 1 });
    const pitchId = await lock(a.org, a.plan.id);
    const beforeA = await planSql(a.plan.id);
    const ra = await move(a.org, a.plan.id, shifted(2));
    expect(ra.plan.status).toBe("locked");
    const afterA = await planSql(a.plan.id);
    expect(afterA.status).toBe("locked");
    expect(afterA.decided).toBe(pitchId);
    expect(afterA.start.getTime()).toBe(beforeA.start.getTime() + 2 * DAY);
    expect((await pending(a.plan.id, ["plan_deadline", "plan_lock_confirm"]))).toHaveLength(0); // a decided plan has no K1 or K2

    // Shape D (RSVP): locked from the start, gets a new RSVP-by.
    const d = await loopPlan({ shape: "rsvp", friends: 1 });
    const beforeD = await planSql(d.plan.id);
    expect(beforeD.status).toBe("locked");
    expect(beforeD.rsvpBy).not.toBeNull();
    await move(d.org, d.plan.id, shifted(3));
    const afterD = await planSql(d.plan.id);
    expect(afterD.status).toBe("locked");
    expect(afterD.decided).toBe(beforeD.decided);
    expect(afterD.rsvpBy!.getTime()).toBeGreaterThan(beforeD.rsvpBy!.getTime());
    const k4 = await pending(d.plan.id, ["plan_rsvp_by"]);
    expect(k4).toHaveLength(1);
    expect(k4[0]!.dueAt.getTime()).toBe(afterD.rsvpBy!.getTime());
  });

  it("night timers move", async () => {
    const { org, plan } = await loopPlan({ friends: 1 });
    await lock(org, plan.id);
    const old = await pending(plan.id, ["walkin_offer", "plan_expire"]);
    expect(old.map((t) => t.kind)).toEqual(["plan_expire", "walkin_offer"]);
    await move(org, plan.id, shifted(2));
    const table = (await planSql(plan.id)).start.getTime();
    const now = await pending(plan.id, ["walkin_offer", "plan_expire"]);
    expect(now.map((t) => t.kind)).toEqual(["plan_expire", "walkin_offer"]);
    expect(now.find((t) => t.kind === "walkin_offer")!.dueAt.getTime()).toBe(table - 2 * HOUR);
    expect(now.find((t) => t.kind === "plan_expire")!.dueAt.getTime()).toBe(table + 48 * HOUR);
    for (const t of old) expect(now.some((n) => n.kind === t.kind && n.dueAt.getTime() === t.dueAt.getTime())).toBe(false);
    expect(await replacedCount(plan.id)).toBeGreaterThanOrEqual(2);
  });
});

describe("move: bookings", () => {
  it("booked gives the text", async () => {
    const { org, friends, plan, places } = await loopPlan({ friends: 1 });
    await lock(org, plan.id);
    const { booking } = await selfBooking(org, plan.id, places[0]!, { saidYes: true });
    expect(await planStatus(env, plan.id)).toBe("booked");
    const before = await snapshot(plan.id);
    const r = await move(org, plan.id, shifted(1));
    expect(r.moved).toBe(false);
    expect(r.messageToSend).toContain(booking.code);
    expect(r.messageToSend).toContain("for 4");
    expect(r.messageToSend).toContain("Test table");
    expect(r.messageToSend).toMatch(/move our table/);
    expect(r.plan.status).toBe("booked");
    // Nothing changed and nothing was sent: no row, timer, message or notification, and the answers stand.
    expect(await snapshot(plan.id)).toEqual(before);
    expect(await planStatus(env, plan.id)).toBe("booked");
    expect((await memberStates(plan.id))[friends[0]!.userId]!.state).toBe("in"); // nobody is asked again until the venue agrees
  });

  it("venue answers", async () => {
    const { org, friends, plan, places } = await loopPlan({ friends: 1 });
    await lock(org, plan.id);
    await friends[0]!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });
    const { booking } = await selfBooking(org, plan.id, places[0]!, { saidYes: true });
    const target = shifted(1);

    // "They said no": nothing changes, the old day stays.
    const before = await snapshot(plan.id);
    const no = await move(org, plan.id, { ...target, venueSaid: "no" });
    expect(no).toMatchObject({ moved: false, messageToSend: null });
    expect(await snapshot(plan.id)).toEqual(before);

    // "They said yes": the plan and the booking move together, with one booking log row.
    const logBefore = before.bookingEvents;
    const yes = await move(org, plan.id, { ...target, venueSaid: "yes" });
    expect(yes).toMatchObject({ moved: true, messageToSend: null });
    expect(yes.plan.status).toBe("booked");
    const after = await planSql(plan.id);
    expect(after.start.toISOString()).toBe(new Date(target.proposedWindow.start).toISOString());
    expect(after.status).toBe("booked");
    const [b] = await env.admin.sql<{ state: string; requestedSlot: Date; confirmedSlot: Date | null; stateVersion: number }[]>`
      select state, requested_slot, confirmed_slot, state_version from public.bookings where id = ${booking.id}`;
    expect(b!.state).toBe("confirmed");
    expect(b!.requestedSlot.toISOString()).toBe(after.start.toISOString());
    expect(b!.confirmedSlot!.toISOString()).toBe(after.start.toISOString());
    const log = await env.admin.sql<{ fromState: string; toState: string; what: string; detail: Record<string, string> }[]>`
      select from_state, to_state, detail ->> 'what' as what, detail from public.booking_events where booking_id = ${booking.id} order by seq`;
    expect(log).toHaveLength(logBefore + 1);
    expect(log.at(-1)).toMatchObject({ fromState: "confirmed", toState: "confirmed", what: "moved" });
    expect(await dateChanges(plan.id)).toBe(1);
    expect((await memberStates(plan.id))[friends[0]!.userId]).toEqual({ state: "invited", answered: false });
    // K13 and K22 follow the new table time.
    const night = await pending(plan.id, ["walkin_offer", "plan_expire"]);
    expect(night.find((t) => t.kind === "plan_expire")!.dueAt.getTime()).toBe(after.start.getTime() + 48 * HOUR);
  });

  it("table keeps its time inside the window", async () => {
    const words = (at: Date) =>
      new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", hour: "numeric", minute: "2-digit", hour12: true }).format(at).replace(/\s/g, "").toLowerCase();

    // A table one hour after the window's start stays one hour after the new start.
    const a = await loopPlan({ friends: 1 });
    await lock(a.org, a.plan.id);
    const oldStart = (await planSql(a.plan.id)).start;
    const { booking } = await selfBooking(a.org, a.plan.id, a.places[0]!, { saidYes: true, slot: new Date(oldStart.getTime() + HOUR).toISOString() });
    const target = shifted(1);
    const newStart = new Date(target.proposedWindow.start);
    const want = new Date(newStart.getTime() + HOUR);
    const ask = await move(a.org, a.plan.id, target);
    expect(ask.messageToSend).toContain(`to ${new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", weekday: "short", day: "numeric", month: "short" }).format(want)}, ${words(want)}`);
    await move(a.org, a.plan.id, { ...target, venueSaid: "yes" });
    const [b] = await env.admin.sql<{ requestedSlot: Date; confirmedSlot: Date | null }[]>`
      select requested_slot, confirmed_slot from public.bookings where id = ${booking.id}`;
    expect(b!.requestedSlot.toISOString()).toBe(want.toISOString());
    expect(b!.confirmedSlot!.toISOString()).toBe(want.toISOString());
    expect((await planSql(a.plan.id)).start.toISOString()).toBe(newStart.toISOString());

    // An offset that does not fit a shorter window gives a slot inside it.
    const s = await loopPlan({ friends: 1 });
    await lock(s.org, s.plan.id);
    const sStart = (await planSql(s.plan.id)).start;
    const two = await selfBooking(s.org, s.plan.id, s.places[0]!, { saidYes: true, slot: new Date(sStart.getTime() + 2 * HOUR).toISOString() });
    const short = shifted(1);
    const shortWindow = { start: short.proposedWindow.start, end: new Date(Date.parse(short.proposedWindow.start) + HOUR / 2).toISOString() };
    await move(s.org, s.plan.id, { planDate: short.planDate, proposedWindow: shortWindow, venueSaid: "yes" });
    const [c] = await env.admin.sql<{ requestedSlot: Date; confirmedSlot: Date | null }[]>`
      select requested_slot, confirmed_slot from public.bookings where id = ${two.booking.id}`;
    for (const at of [c!.requestedSlot, c!.confirmedSlot!]) {
      expect(at.getTime()).toBeGreaterThanOrEqual(Date.parse(shortWindow.start));
      expect(at.getTime()).toBeLessThan(Date.parse(shortWindow.end));
    }
  });

  it("booking slot limits", async () => {
    const { org, plan, places } = await loopPlan({ friends: 1 });
    await lock(org, plan.id);
    await selfBooking(org, plan.id, places[0]!, { saidYes: true });
    const before = await snapshot(plan.id);
    const tooFar = shifted(100); // more than 90 days ahead
    const past = windowFromNow(-5 * HOUR, 6 * HOUR); // the window is still running, but the table time is 5 hours ago
    for (const target of [tooFar, past]) {
      for (const venueSaid of [undefined, "yes" as const, "no" as const]) {
        const e = await expectApiError(move(org, plan.id, { ...target, ...(venueSaid ? { venueSaid } : {}) }), 400);
        expect(e.message).toMatch(/2 hours ago to 90 days/);
      }
    }
    expect(await snapshot(plan.id)).toEqual(before);
  });

  it("handed off booking", async () => {
    const { org, plan, places } = await loopPlan({ friends: 1 });
    await lock(org, plan.id);
    const { booking } = await selfBooking(org, plan.id, places[0]!, { route: "message" });
    expect(booking.state).toBe("handed_off");
    expect(await planStatus(env, plan.id)).toBe("booking");
    const target = shifted(2);
    // K12: the "Did they say yes?" checks of this booking, answered or still to come.
    const checks = () => env.admin.sql<{ dueAt: Date; expectedVersion: number; result: string | null; waiting: boolean }[]>`
      select due_at, expected_version, result, fired_at is null as waiting from public.job_timers
       where target_id = ${booking.id} and kind = 'booking_selfcheck' order by due_at, expected_version`;
    const oldChecks = await checks();
    expect(oldChecks.filter((c) => c.waiting)).toHaveLength(2);

    const before = await snapshot(plan.id);
    const ask = await move(org, plan.id, target);
    expect(ask.moved).toBe(false);
    expect(ask.messageToSend).toContain(booking.code);
    expect(await snapshot(plan.id)).toEqual(before);
    const no = await move(org, plan.id, { ...target, venueSaid: "no" });
    expect(no.moved).toBe(false);
    expect(await snapshot(plan.id)).toEqual(before);
    expect(await checks()).toEqual(oldChecks);

    const movedFrom = Date.now();
    const yes = await move(org, plan.id, { ...target, venueSaid: "yes" });
    expect(yes.moved).toBe(true);
    expect(await planStatus(env, plan.id)).toBe("booking");
    const after = await planSql(plan.id);
    const [b] = await env.admin.sql<{ state: string; requestedSlot: Date; confirmedSlot: Date | null }[]>`
      select state, requested_slot, confirmed_slot from public.bookings where id = ${booking.id}`;
    expect(b).toMatchObject({ state: "handed_off", confirmedSlot: null });
    expect(b!.requestedSlot.toISOString()).toBe(after.start.toISOString());
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.booking_events where booking_id = ${booking.id}`;
    expect(n!.n).toBe(before.bookingEvents + 1);
    // K12 starts again from the move: 45 minutes after it, and 2 hours after that, on the booking's new version.
    const all = await checks();
    expect(all.filter((c) => c.result === "replaced")).toHaveLength(2);
    const [first, second, ...more] = all.filter((c) => c.waiting);
    expect(more).toHaveLength(0);
    const [v] = await env.admin.sql<{ stateVersion: number }[]>`select state_version from public.bookings where id = ${booking.id}`;
    expect([first!.expectedVersion, second!.expectedVersion]).toEqual([v!.stateVersion, v!.stateVersion]);
    expect(first!.dueAt.getTime()).toBeGreaterThanOrEqual(movedFrom + 45 * 60_000 - 5_000);
    expect(first!.dueAt.getTime()).toBeLessThanOrEqual(Date.now() + 45 * 60_000 + 5_000);
    expect(second!.dueAt.getTime() - first!.dueAt.getTime()).toBe(2 * HOUR);
    // K13 follows the new table time while the plan is still `booking`.
    const night = await pending(plan.id, ["walkin_offer", "plan_expire"]);
    expect(night.find((t) => t.kind === "walkin_offer")!.dueAt.getTime()).toBe(after.start.getTime() - 2 * HOUR);

    // A table inside 2 hours of the move gets no check at all.
    await move(org, plan.id, { ...windowFromNow(HOUR, 3 * HOUR), venueSaid: "yes" });
    expect((await checks()).filter((c) => c.waiting)).toHaveLength(0);
  });

  it("refusals by booking", async () => {
    const target = shifted(1);
    const refuse = async (c: Awaited<ReturnType<typeof loopPlan>>, status: number, words: RegExp) => {
      const before = await snapshot(c.plan.id);
      for (const venueSaid of [undefined, "yes" as const]) {
        const e = await expectApiError(move(c.org, c.plan.id, { ...target, ...(venueSaid ? { venueSaid } : {}) }), status, "conflict");
        expect(e.message).toMatch(words);
      }
      expect(await snapshot(c.plan.id)).toEqual(before);
    };
    const bookingRow = async (c: Awaited<ReturnType<typeof loopPlan>>, route: string, state: string) => {
      const slot = (await planSql(c.plan.id)).start;
      const [r] = await env.admin.sql<{ id: string }[]>`
        insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code)
        values (${c.plan.id}, ${c.places[0]!}, ${c.org.userId}, 1, ${route}, ${state}, ${slot}, 4, ${testCode()}) returning id`;
      return r!.id;
    };

    // An agent booking (the assistant's own route).
    const agent = await loopPlan({ friends: 1 });
    await lock(agent.org, agent.plan.id);
    await bookingRow(agent, "whatsapp", "sent");
    await env.admin.sql`update public.plans set status = 'booking' where id = ${agent.plan.id}`;
    await refuse(agent, 409, /booking assistant/i);

    // A hold.
    const hold = await loopPlan({ friends: 1 });
    await lock(hold.org, hold.plan.id);
    const slot = (await planSql(hold.plan.id)).start;
    await env.admin.sql`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code, intent, confirm_by)
      values (${hold.plan.id}, ${hold.places[0]!}, ${hold.org.userId}, 1, 'whatsapp', 'held', ${slot}, 6, ${testCode()}, 'hold', ${new Date(slot.getTime() - 3 * HOUR)})`;
    await refuse(hold, 409, /hold/i);

    // A walk-in.
    const walk = await loopPlan({ friends: 1 });
    await lock(walk.org, walk.plan.id);
    await selfBooking(walk.org, walk.plan.id, walk.places[0]!, { route: "walk_in" });
    await refuse(walk, 409, /walk-in/i);

    // A booking waiting for the organiser's OK.
    const waiting = await loopPlan({ friends: 1 });
    await lock(waiting.org, waiting.plan.id);
    const { booking } = await selfBooking(waiting.org, waiting.plan.id, waiting.places[0]!, { route: "message" });
    await env.admin.sql`update public.bookings set awaiting_approval = 'handed_off', approval_reasons = array['party_size']::text[] where id = ${booking.id}`;
    await refuse(waiting, 409, /waiting for your OK/i);

    // Checked in.
    const arrived = await loopPlan({ friends: 1 });
    await lock(arrived.org, arrived.plan.id);
    const done = await selfBooking(arrived.org, arrived.plan.id, arrived.places[0]!, { saidYes: true });
    await env.admin.sql`update public.bookings set arrived_at = now(), checked_in_by = ${arrived.org.userId} where id = ${done.booking.id}`;
    await refuse(arrived, 409, /checked in/i);
  });
});

describe("move: who and when", () => {
  it("only the organiser", async () => {
    const { org, friends, plan } = await loopPlan({ friends: 2 });
    const [co, member] = friends as [Who, Who];
    await env.admin.sql`update public.plan_members set role = 'co_organiser' where plan_id = ${plan.id} and user_id = ${co.userId}`;
    await env.admin.sql`update public.plans set co_organiser_id = ${co.userId} where id = ${plan.id}`;
    const stranger = await signIn(env);
    const before = await snapshot(plan.id);
    await expectApiError(move(co, plan.id, shifted(2)), 403, "forbidden");
    await expectApiError(move(member, plan.id, shifted(2)), 403, "forbidden");
    await expectApiError(move(stranger, plan.id, shifted(2)), 404);
    expect(await snapshot(plan.id)).toEqual(before);
    await move(org, plan.id, shifted(2)); // and the organiser can
    expect((await planSql(plan.id)).planDate).toBe(shifted(2).planDate);
  });

  it("refusals by plan", async () => {
    // Closed plans.
    for (const status of ["cancelled", "expired", "happened"]) {
      const { org, plan } = await loopPlan({ friends: 1 });
      await lock(org, plan.id);
      await env.admin.sql`update public.plans set status = ${status} where id = ${plan.id}`;
      const before = await snapshot(plan.id);
      await expectApiError(move(org, plan.id, shifted(2)), 409, "plan_closed");
      expect(await snapshot(plan.id), status).toEqual(before);
    }
    // A plan from before the group loop.
    const org = await signIn(env);
    const { plan: old } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    expect(old.loop).toBeNull();
    const oldBefore = await snapshot(old.id);
    await expectApiError(move(org, old.id, shifted(2)), 400);
    expect(await snapshot(old.id)).toEqual(oldBefore);
    // Shapes B and C (time choices).
    for (const shape of ["pick_time", "pick_both"] as const) {
      const t = tomorrowEvening();
      const [place] = await seedPlaces(env, 1);
      const slots = [t.proposedWindow.start, new Date(Date.parse(t.proposedWindow.start) + HOUR).toISOString()];
      const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...t, mode: "open", shape, options: [place!], slots } });
      const before = await snapshot(plan.id);
      const e = await expectApiError(move(org, plan.id, shifted(2)), 409, "conflict");
      expect(e.message).toMatch(/time choices/i);
      expect(await snapshot(plan.id), shape).toEqual(before);
    }
  });

  it("windows and old cutoff", async () => {
    const { org, plan } = await loopPlan({ friends: 1 });
    const before = await snapshot(plan.id);
    const day = shifted(2);
    const pastStart = new Date(Date.now() - 5 * HOUR).toISOString();
    const pastEnd = new Date(Date.now() - 4 * HOUR).toISOString();
    await expectApiError(move(org, plan.id, { planDate: pastStart.slice(0, 10), proposedWindow: { start: pastStart, end: pastEnd } }), 400);
    const longEnd = new Date(Date.parse(day.proposedWindow.start) + 19 * HOUR).toISOString();
    await expectApiError(move(org, plan.id, { ...day, proposedWindow: { start: day.proposedWindow.start, end: longEnd } }), 400);
    await expectApiError(move(org, plan.id, { ...day, planDate: shifted(5).planDate }), 400); // the date is not the window's day
    await expectApiError(move(org, plan.id, { planDate: before.plan.planDate, proposedWindow: { start: before.plan.start.toISOString(), end: before.plan.end.toISOString() } }), 400); // same time
    expect(await snapshot(plan.id)).toEqual(before);

    // The organiser's own cutoff was for the old day: the move drops it and K1 takes over.
    const own = new Date(Date.now() + 2 * HOUR);
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { deadline: own.toISOString() } });
    const custom = await planSql(plan.id);
    expect(custom.custom).toBe(true);
    expect(custom.deadline!.getTime()).toBe(own.getTime());
    await move(org, plan.id, shifted(3));
    const after = await planSql(plan.id);
    expect(after.custom).toBeNull();
    expect(after.deadline!.getTime()).toBeGreaterThan(Date.now());
    expect(after.deadline!.getTime()).not.toBe(own.getTime());
    expect(after.deadline!.getTime()).toBeLessThan(after.start.getTime());
    const k1 = await pending(plan.id, ["plan_deadline"]);
    expect(k1).toHaveLength(1);
    expect(k1[0]!.dueAt.getTime()).toBe(after.deadline!.getTime());
  });
});

describe("move: nothing of the old day is left", () => {
  const count = async (table: "plan_reminders_sent" | "plan_still_coming", planId: string) => {
    const [r] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from ${env.admin.sql(`public.${table}`)} where plan_id = ${planId}`;
    return r!.n;
  };

  it("open asks for another place lapse and K16 follows the new table", async () => {
    const { org, friends, plan, places } = await loopPlan({ friends: 2, places: 2 });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    const [a, b] = places.map((id) => pitches.find((p) => p.placeId === id)!.id) as [string, string];
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: a }, body: { value: "in" } });
    await friends[0]!.client.call("castVote", { params: { planId: plan.id, pitchId: b }, body: { value: "in" } });
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    await friends[0]!.client.call("createRepickAsk", { params: { planId: plan.id }, body: { reason: "too_far" } });
    const closeAt = async () => {
      const [r] = await env.admin.sql<{ at: Date | null }[]>`select repick_close_at as at from public.plans where id = ${plan.id}`;
      return r!.at!.getTime();
    };
    const before = await closeAt();
    expect(await pending(plan.id, ["repick_ask_lapse"])).toHaveLength(1);

    await move(org, plan.id, shifted(2));
    const asks = await env.admin.sql<{ status: string; closed: boolean }[]>`
      select status, closed_at is not null as closed from public.plan_repick_asks where plan_id = ${plan.id}`;
    expect(asks).toEqual([{ status: "lapsed", closed: true }]);
    expect(await pending(plan.id, ["repick_ask_lapse"])).toHaveLength(0);
    expect(await closeAt()).toBe(before + 2 * DAY);
  });

  it("join and pitch until is cleared", async () => {
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", mode: "open", ...tomorrowEvening() } });
    const friend = await signIn(env);
    await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    // A time that has passed by the move: left in place it would keep suggestions closed.
    await env.admin.sql`update public.plans set settings = settings || ${env.admin.sql.json({ pitch_until: new Date(Date.now() - 60_000).toISOString() })} where id = ${plan.id}`;
    await move(org, plan.id, shifted(2));
    const [s] = await env.admin.sql<{ until: string | null }[]>`select settings ->> 'pitch_until' as until from public.plans where id = ${plan.id}`;
    expect(s!.until).toBeNull();
    const [placeId] = await seedPlaces(env, 1);
    expect((await friend.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: placeId! } })).pitch.id).toBeTruthy();
  });

  it("reminders and Still coming answers start again", async () => {
    const { org, friends, plan } = await loopPlan({ friends: 1 });
    await lock(org, plan.id);
    const friend = friends[0]!;
    await friend.client.call("setMyState", { params: { planId: plan.id }, body: { state: "in" } });
    await friend.client.call("answerStillComing", { params: { planId: plan.id }, body: { answer: "yes" } });
    await env.admin.sql`insert into public.plan_reminders_sent (plan_id, user_id, slot) values (${plan.id}, ${friend.userId}, 'still_coming')`;
    expect(await count("plan_still_coming", plan.id)).toBe(1);

    await move(org, plan.id, shifted(2));
    expect(await count("plan_still_coming", plan.id)).toBe(0);
    expect(await count("plan_reminders_sent", plan.id)).toBe(0);
  });

  it("open desk requests are dropped", async () => {
    const { org, plan, places } = await loopPlan({ friends: 1 });
    await lock(org, plan.id);
    await ok(org, "POST", `/plans/${plan.id}/desk-requests`,
      { kind: "hold", placeId: places[0]!, slot: (await planSql(plan.id)).start.toISOString(), partySize: 4 }, 201);
    await move(org, plan.id, shifted(2));
    const rows = await env.admin.sql<{ status: string }[]>`select status from public.booking_desk_requests where plan_id = ${plan.id}`;
    expect(rows).toEqual([{ status: "dropped" }]);
  });
});
