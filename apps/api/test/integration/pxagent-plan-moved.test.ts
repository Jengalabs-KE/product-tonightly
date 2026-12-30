/**
 * pxagent: the booking agent confirms only the table the plan still wants, by the desk's own rule
 * (`private.pf25_plan_moved`), and the small gaps left by pf25 (.review/pf25-c2.md findings 1 to 3,
 * .review/pf25-r1.md minors 10 and 13). On the throw-away database, through the real routes, the real
 * worker and the desk's SQL actions. Made-up places and people; demo venues only, nothing reaches anyone.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as handover from "../../src/modules/bookings/agent/handover";
import { fireAgentTimer } from "../../src/modules/bookings/agent/jobs";
import { Worker } from "../../src/worker/worker";
import { nairobi, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { lift, pause } from "../pause";
import { lockedPlan, ok, planStatus, refused, type Crew, type Person } from "../contract/bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());
beforeEach(async () => {
  await env.admin.sql`delete from public.rate_limits`;
  atHour(12);
});
afterEach(() => {
  vi.useRealTimers();
});

/** The agent sends only from 09:00 to 21:00 Nairobi: move `Date` back to this hour there. */
function atHour(h: number) {
  vi.useRealTimers();
  const real = new Date();
  const hour = (real.getUTCHours() + 3) % 24;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(real.getTime() - ((hour - h + 24) % 24) * 3600_000) });
}

/** The demo venue's own words: the recorded reader knows them. */
const YES = "Yes, booked!";
const base = (planId: string) => `/plans/${planId}/tilly-booking`;

async function demoVenue(script: string): Promise<string> {
  const city = await nairobi(env);
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, subcategory, location, city_id, listing_status, price_per_head_minor, currency, booking_method)
    values (${`Test Terrace ${randomUUID().slice(0, 6)} (demo)`}, 'drinks', 'Rooftop bar',
            extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, ${city}, 'live', 180000, 'KES', 'whatsapp')
    returning id`;
  await env.admin.sql`insert into public.demo_venues (place_id, script, added_by) values (${p!.id}, ${script}, 'script')`;
  return p!.id;
}

async function pitch(c: Crew, placeId: string): Promise<string> {
  const [p] = await env.admin.sql<{ id: string }[]>`insert into public.pitches (plan_id, place_id) values (${c.planId}, ${placeId}) returning id`;
  return p!.id;
}
/** The group's pick, locked. */
const lockOn = (c: Crew, pitchId: string) =>
  env.admin.sql`update public.plans set decided_pitch_id = ${pitchId}, status = 'locked' where id = ${c.planId}`;

interface Night extends Crew {
  venueId: string;
  picked: string;
}
async function night(script = "silent"): Promise<Night> {
  const c = await lockedPlan(env);
  await c.member.client.call("updateMe", { body: { firstName: "Newlead" } });
  const venueId = await demoVenue(script);
  const picked = await pitch(c, venueId);
  await lockOn(c, picked);
  return { ...c, venueId, picked };
}

const tap = async (who: Person, action: string, id: string, details: unknown): Promise<string> =>
  (await ok(who, "POST", "/approvals", { action, targetTable: "bookings", targetId: id, details }, 201)).approval.id;

async function draft(c: Night) {
  return (await ok(c.org, "POST", base(c.planId), { placeId: c.venueId, slot: c.slot, partySize: 4, tableName: "Oldname" }, 201)).booking;
}
async function sent(c: Night): Promise<string> {
  const d = await draft(c);
  const approvalId = await tap(c.org, "booking_send", d.id, d.approvalDetails.booking_send);
  await ok(c.org, "POST", `${base(c.planId)}/${d.id}/send`, { approvalId });
  return d.id;
}

const get = async (who: Person, planId: string) => (await ok(who, "GET", base(planId))).booking;
const leave = (w: Person, planId: string) => w.client.call("removeMember", { params: { planId, userId: w.userId } });

async function fireNext(id: string, kind?: string): Promise<boolean> {
  const [t] = await env.admin.sql<{ id: string }[]>`select id from public.job_timers
    where target_id = ${id} and fired_at is null
      and ${kind ? env.admin.sql`payload ->> 'kind' = ${kind}` : env.admin.sql`(kind = 'demo_venue_delivery' or payload ->> 'kind' not in ('hard_stop', 'complete'))`}
    order by due_at, created_at limit 1`;
  if (!t) return false;
  await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where id = ${t.id}`;
  await new Worker(env.deps).tick();
  return true;
}
async function drain(id: string): Promise<void> {
  for (let i = 0; i < 20; i++) if (!(await fireNext(id))) return;
  throw new Error("timers did not run out");
}
async function deliver(id: string, delivery: Record<string, unknown>): Promise<void> {
  await env.admin.sql`insert into public.job_timers (kind, target_id, due_at, payload)
    values ('demo_venue_delivery', ${id}, now() - interval '1 second', ${env.admin.sql.json({ delivery: { at: new Date().toISOString(), ...delivery } } as never)})`;
  await new Worker(env.deps).tick();
  const [left] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.jobs
    where payload ->> 'planId' = ${id} and kind = 'booking.demo_delivery' and last_error is not null`;
  expect(left!.n).toBe(0);
}
const WROTE = "We wrote to the venue that you no longer need the table.";
/** The host says that the note arrived. Until then nothing says that the venue was told. */
async function noteArrives(id: string): Promise<void> {
  const [m] = await env.admin.sql<{ k: string }[]>`select dedupe_key as k from public.booking_messages
    where booking_id = ${id} and direction = 'outbound' and split_part(dedupe_key, ':', 2) = 'closing'`;
  await deliver(id, { kind: "status", key: m!.k, status: "delivered" });
}
const venueSays = (id: string, text: string) => deliver(id, { kind: "reply", messageId: `test:${randomUUID()}`, text });

/** Asked, no answer in 45 minutes: the plan is free to change. */
async function unanswered(): Promise<{ c: Night; id: string }> {
  const c = await night();
  const id = await sent(c);
  await drain(id);
  expect((await row(id)).state).toBe("no_reply");
  return { c, id };
}
/** The message left us and came back as failed: the venue never got it. */
async function bounced(c: Night): Promise<string> {
  const id = await sent(c);
  await env.admin.sql`update public.job_timers set fired_at = now() where target_id = ${id} and kind = 'demo_venue_delivery' and fired_at is null`;
  // `Date` is moved back, so the agent's own timers are already due: they wait, only the failure arrives.
  await env.admin.sql`update public.job_timers set due_at = now() + interval '1 day' where target_id = ${id} and fired_at is null`;
  const [m] = await env.admin.sql<{ k: string }[]>`select dedupe_key as k from public.booking_messages where booking_id = ${id} and direction = 'outbound'`;
  await deliver(id, { kind: "status", key: m!.k, status: "failed" });
  expect((await row(id)).state).toBe("send_failed");
  return id;
}

async function row(id: string) {
  const [r] = await env.admin.sql<{ state: string; tableName: string; v: number; askedAt: Date | null; due: boolean | null }[]>`
    select b.state, b.table_name, b.state_version as v, h.asked_at, h.name_change_due as due
      from public.bookings b left join public.booking_handoffs h on h.booking_id = b.id where b.id = ${id}`;
  return r!;
}
const notices = async (who: Person) =>
  (await env.admin.sql<{ h: string }[]>`select payload ->> 'handoff' as h from public.notifications
     where user_id = ${who.userId} and type = 'plan_booking_handoff' order by created_at, id`).map((r) => r.h);
const outbound = async (id: string) =>
  (await env.admin.sql<{ k: string }[]>`select dedupe_key as k from public.booking_messages
     where booking_id = ${id} and direction = 'outbound' order by created_at, id`).map((r) => r.k.split(":").at(-2));
const bookedNotices = async (planId: string) =>
  (await env.admin.sql`select 1 from public.notifications where payload ->> 'planId' = ${planId} and payload ->> 'bookingState' = 'confirmed'`).length;

async function staff(): Promise<string> {
  const s = await signIn(env);
  await env.admin.sql`insert into public.staff_roles (user_id, role) values (${s.userId}, 'ops')`;
  return s.userId;
}
const takeOver = async (who: string, id: string) =>
  env.admin.sql`select private.admin_booking_take_over(${who}, ${id}, ${(await row(id)).v})`;
async function resolve(who: string, id: string, outcome: "confirm" | "decline" | "needs_info", v?: number, note = "Rang the venue (made up)") {
  return env.admin.sql`select private.admin_booking_resolve(${who}, ${id}, ${outcome}, ${v ?? (await row(id)).v},
    case when ${outcome} = 'confirm' then (select requested_slot from public.bookings where id = ${id}) end, ${note})`;
}

const reopen = (c: Night) => ok(c.org, "POST", `/plans/${c.planId}/reopen`, {});
const shift = (c: Night, by: string, days: number) => env.admin.sql`update public.plans set plan_date = plan_date + ${days}::int,
    proposed_window = tstzrange(lower(proposed_window) + ${by}::interval, upper(proposed_window) + ${by}::interval, '[)'),
    agreed_window = case when agreed_window is null then null
      else tstzrange(lower(agreed_window) + ${by}::interval, upper(agreed_window) + ${by}::interval, '[)') end
    where id = ${c.planId}`;

describe("a venue's late yes books nothing once the plan has moved", () => {
  /** Kept for the desk, nothing booked, nothing said to the venue, the organiser told. */
  async function keptOnly(c: Night, id: string, status: string) {
    const before = await outbound(id);
    await venueSays(id, YES);
    expect((await row(id)).state).toBe("no_reply");
    expect((await row(id)).askedAt).not.toBeNull();
    expect(await planStatus(env, c.planId)).toBe(status);
    expect(await bookedNotices(c.planId)).toBe(0);
    expect(await outbound(id)).toEqual(before);
    expect(await notices(c.org)).toEqual(["plan_moved_yes"]);
    const mine = await get(c.org, c.planId);
    expect(mine.status.detail).toMatch(/said yes.*[Nn]othing is booked/);
    expect(mine.handoff.line).toBe(mine.status.detail);
    expect(mine.status.actions).toEqual(["withdraw"]);
    expect(mine.status.confirmed).toBeNull();
  }

  it("while the group votes again; the desk is refused by the same rule", async () => {
    const { c, id } = await unanswered();
    await reopen(c);
    await keptOnly(c, id, "voting");
    await expect(resolve(await staff(), id, "confirm")).rejects.toThrow(/voting again/);
  });

  it("after a re-vote for another place", async () => {
    const { c, id } = await unanswered();
    await reopen(c);
    await lockOn(c, await pitch(c, await demoVenue("silent")));
    await keptOnly(c, id, "locked");
    await expect(resolve(await staff(), id, "confirm")).rejects.toThrow(/place or time changed/);
    // Withdrawing tells the venue the truth: the table is not needed.
    await ok(c.org, "POST", `${base(c.planId)}/${id}/withdraw`);
    expect((await outbound(id)).at(-1)).toBe("closing");
    expect(await planStatus(env, c.planId)).toBe("locked");
  });

  it("after a move to another day", async () => {
    const { c, id } = await unanswered();
    await shift(c, "7 days", 7);
    await keptOnly(c, id, "locked");
  });

  it("after a move to another time the same day", async () => {
    const { c, id } = await unanswered();
    await shift(c, "2 hours", 0);
    await keptOnly(c, id, "locked");
  });

  it("after a cancel: the request is closed and the venue hears the table is not needed", async () => {
    const { c, id } = await unanswered();
    await ok(c.org, "POST", `/plans/${c.planId}/cancel`, {});
    await venueSays(id, YES);
    expect((await row(id)).state).toBe("withdrawn");
    expect((await outbound(id)).at(-1)).toBe("closing");
    expect(await planStatus(env, c.planId)).toBe("cancelled");
    expect(await bookedNotices(c.planId)).toBe(0);
    expect(await notices(c.org)).toEqual([]);
  });

  it("the same place and time picked again: a later yes books it", async () => {
    const { c, id } = await unanswered();
    await reopen(c);
    await lockOn(c, c.picked);
    await venueSays(id, YES);
    expect((await row(id)).state).toBe("confirmed");
    expect(await planStatus(env, c.planId)).toBe("booked");
  });

  it("the same place and time picked again after the yes: the desk can confirm it", async () => {
    const { c, id } = await unanswered();
    await reopen(c);
    await venueSays(id, YES);
    await lockOn(c, c.picked);
    expect((await get(c.org, c.planId)).status.detail).toMatch(/said yes while your plan was changing.*[Nn]othing is booked/);
    await resolve(await staff(), id, "confirm");
    expect((await row(id)).state).toBe("confirmed");
    expect(await planStatus(env, c.planId)).toBe("booked");
  });

  it("an open desk page is out of date after the kept yes, and one yes is told once", async () => {
    const { c, id } = await unanswered();
    await shift(c, "7 days", 7);
    const seen = (await row(id)).v;
    await venueSays(id, YES);
    await venueSays(id, YES);
    await expect(resolve(await staff(), id, "decline", seen)).rejects.toThrow(/reload/);
    expect(await notices(c.org)).toEqual(["plan_moved_yes"]);
  });

  it("race: the vote is opened again as the yes arrives; the table and the plan never disagree", async () => {
    for (let i = 0; i < 4; i++) {
      const { c, id } = await unanswered();
      const [opened] = await Promise.all([c.org.raw("POST", `/plans/${c.planId}/reopen`, {}), venueSays(id, YES)]);
      const { state } = await row(id);
      expect(state).toBe(opened.status === 200 ? "no_reply" : "confirmed");
      expect(await planStatus(env, c.planId)).toBe(opened.status === 200 ? "voting" : "booked");
    }
  });

  it("a plan with a table elsewhere keeps it, whatever the old venue says", async () => {
    const { c, id } = await unanswered();
    await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, { route: "call", placeId: c.placeId, slot: c.slot, partySize: 4, saidYes: true }, 201);
    expect(await planStatus(env, c.planId)).toBe("booked");
    await venueSays(id, YES);
    expect((await row(id)).state).toBe("no_reply");
    await ok(c.org, "POST", `${base(c.planId)}/${id}/withdraw`);
    expect(await planStatus(env, c.planId)).toBe("booked");
  });

  it("no, and stop, still count", async () => {
    const a = await unanswered();
    await shift(a.c, "7 days", 7);
    await venueSays(a.id, "Sorry, we are full");
    expect((await row(a.id)).state).toBe("declined");
    const b = await unanswered();
    await shift(b.c, "7 days", 7);
    await venueSays(b.id, "STOP");
    expect((await row(b.id)).state).toBe("venue_opted_out");
  });
});

describe("nothing untrue goes to the venue for a plan that moved", () => {
  it("a question is not answered, and keep waiting is refused in plain words", async () => {
    const { c, id } = await unanswered();
    await shift(c, "7 days", 7);
    const before = await outbound(id);
    await venueSays(id, "Under what name?");
    expect(await outbound(id)).toEqual(before);
    expect(await notices(c.org)).toEqual(["plan_moved_reply"]);
    await refused(c.org, "POST", `${base(c.planId)}/${id}/keep-waiting`, 409, "conflict");
  });

  it("no reminder goes out", async () => {
    const c = await night();
    const id = await sent(c);
    await shift(c, "7 days", 7);
    await drain(id);
    expect(await outbound(id)).toEqual(["request"]);
    expect((await row(id)).state).toBe("no_reply");
  });

  it("the other time: the tap is refused, and an acceptance already sent confirms nothing", async () => {
    const c = await night("counter");
    const id = await sent(c);
    for (let i = 0; i < 5 && (await row(id)).state !== "counter_offered"; i++) await fireNext(id);
    const offered = await get(c.org, c.planId);
    const approvalId = await tap(c.org, "counter_accept", id, offered.approvalDetails.counter_accept);
    await shift(c, "7 days", 7);
    await refused(c.org, "POST", `${base(c.planId)}/${id}/counter`, 409, "conflict", { accept: true, approvalId });
    expect(await outbound(id)).toEqual(["request"]);

    await shift(c, "-7 days", -7);
    await ok(c.org, "POST", `${base(c.planId)}/${id}/counter`, { accept: true, approvalId });
    await shift(c, "7 days", 7);
    for (let i = 0; i < 5; i++) {
      const [t] = await env.admin.sql`select 1 from public.job_timers where target_id = ${id} and fired_at is null and kind = 'demo_venue_delivery'`;
      if (!t) break;
      await fireNext(id);
    }
    expect((await row(id)).state).toBe("counter_offered");
    expect(await planStatus(env, c.planId)).not.toBe("booked");
    expect(await notices(c.org)).toEqual(["plan_moved_yes"]);
  });

  it("a request waiting for 9am is not sent, and the organiser is told", async () => {
    atHour(7);
    const c = await night();
    const id = await sent(c);
    expect((await row(id)).state).toBe("approved");
    await shift(c, "7 days", 7);
    // Nothing went out, so no line says that the venue was asked or may say yes.
    const waiting = await get(c.org, c.planId);
    expect(waiting.status.headline).toBe("Your request has not gone out");
    expect(waiting.handoff.line).toMatch(/has not gone out, and your plan’s place or time has changed since\. Nothing is booked\./);
    expect(waiting.handoff.line).not.toMatch(/We asked|yes from them/);
    await fireNext(id, "queued_send");
    expect((await row(id)).state).toBe("withdrawn");
    expect(await outbound(id)).toEqual([]);
    expect(await planStatus(env, c.planId)).toBe("locked");
    expect(await notices(c.org)).toEqual(["plan_moved_unsent"]);
    expect((await get(c.org, c.planId)).status.detail).toMatch(/never got the request/);
  });

  it("a request on its way when the plan changes: the words do not say that the venue has it", async () => {
    atHour(7);
    const c = await night();
    const id = await sent(c);
    await env.admin.sql`update public.bookings set state = 'sending' where id = ${id}`;
    await shift(c, "7 days", 7);
    const now = await get(c.org, c.planId);
    expect(now.status.headline).toBe("Your plan changed");
    expect(now.handoff.line).toMatch(/may have gone out, but .* A yes from them books nothing now\./);
    expect(now.handoff.line).not.toMatch(/We asked/);
  });

  it.each([["waiting for 9am", "approved"], ["on its way", "sending"], ["that the venue has", null]] as const)("a request %s: a friend is not told it is theirs, or to withdraw it", async (_n, state) => {
    atHour(state ? 7 : 12);
    const c = await night();
    const id = await sent(c);
    if (state) await env.admin.sql`update public.bookings set state = ${state} where id = ${id}`;
    await shift(c, "7 days", 7);
    const theirs = await get(c.member, c.planId);
    for (const words of [theirs.handoff.line, theirs.status.detail, theirs.status.headline]) expect(words).not.toMatch(/\bYour request|withdraw/);
    expect(theirs.handoff.line).toMatch(/plan’s place or time has changed/);
    expect((await get(c.org, c.planId)).handoff.line).toMatch(/withdraw the request/);
  });

  it("a draft is not sent while the group votes again", async () => {
    const c = await night();
    const d = await draft(c);
    const approvalId = await tap(c.org, "booking_send", d.id, d.approvalDetails.booking_send);
    await env.admin.sql`update public.plans set status = 'voting', decided_pitch_id = null where id = ${c.planId}`;
    await refused(c.org, "POST", `${base(c.planId)}/${d.id}/send`, 409, "conflict", { approvalId });
    expect(await outbound(d.id)).toEqual([]);
  });
});

describe("a request that failed after sending", () => {
  it("goes under the new organiser's name, with nothing to tell the venue; an open desk page is out of date", async () => {
    const c = await night();
    const id = await bounced(c);
    const seen = (await row(id)).v;
    await leave(c.org, c.planId);
    expect(await row(id)).toMatchObject({ tableName: "Newlead", due: null });
    expect((await get(c.member, c.planId)).handoff).toBeNull();
    await expect(resolve(await staff(), id, "confirm", seen)).rejects.toThrow(/reload/);
  });

  it("a name the new organiser gave the venue also makes an open desk page out of date", async () => {
    const { c, id } = await unanswered();
    await leave(c.org, c.planId);
    const seen = (await row(id)).v;
    await ok(c.member, "POST", `/plans/${c.planId}/bookings/${id}/name-told`);
    expect(await row(id)).toMatchObject({ tableName: "Newlead" });
    await expect(resolve(await staff(), id, "confirm", seen)).rejects.toThrow(/reload/);
  });

  it("the venue gets no 'no longer needed' message: hard stop, or withdrawn", async () => {
    const c = await night();
    const id = await bounced(c);
    await resolve(await staff(), id, "needs_info", undefined, "Is a high chair needed?");
    await fireNext(id, "hard_stop");
    expect((await row(id)).state).toBe("expired");
    expect(await outbound(id)).toEqual(["request"]);

    const d = await night();
    const other = await bounced(d);
    await ok(d.org, "POST", `${base(d.planId)}/${other}/withdraw`);
    expect(await outbound(other)).toEqual(["request"]);
    expect((await get(d.org, d.planId)).status.detail).toMatch(/never got the request/);
  });
});

describe("one request at a time while the desk holds a failed one", () => {
  it("a new draft, and an older draft's send, are refused in plain words", async () => {
    const c = await night();
    const failed = await bounced(c);
    const d = await draft(c);
    const approvalId = await tap(c.org, "booking_send", d.id, d.approvalDetails.booking_send);
    const ops = await staff();
    await takeOver(ops, failed);
    const send = await c.org.raw("POST", `${base(c.planId)}/${d.id}/send`, { approvalId });
    expect(send.status).toBe(409);
    expect(await send.text()).toMatch(/desk/);
    // The desk's question is refused in words, not by the database's index.
    await expect(resolve(ops, failed, "needs_info")).rejects.toThrow(/another attempt/);
    await ok(c.org, "POST", `${base(c.planId)}/${d.id}/withdraw`);
    const again = await c.org.raw("POST", base(c.planId), { placeId: c.venueId, slot: c.slot, partySize: 4, tableName: "Oldname" });
    expect(again.status).toBe(409);
    expect(await again.text()).toMatch(/desk/);
    await resolve(ops, failed, "needs_info");
    await ok(c.org, "POST", `${base(c.planId)}/${failed}/withdraw`);
    await draft(c);
  });
});

describe("the desk's question is for the organiser", () => {
  const readable = (who: Person, id: string) =>
    env.deps.db.asUser(who.userId, (tx) => tx<{ detail: Record<string, unknown> }[]>`select detail from public.booking_events where booking_id = ${id}`);

  it("is not in the log friends can read, old rows included", async () => {
    const { c, id } = await unanswered();
    await resolve(await staff(), id, "needs_info", undefined, "Is a high chair needed?");
    expect((await get(c.org, c.planId)).handoff.line).toMatch(/high chair/);
    const [{ n } = { n: 0 }] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.booking_events where booking_id = ${id} and detail ? 'question'`;
    expect(n).toBe(0);
    // A row written before this change: the log is append-only, so it is hidden instead.
    await env.admin.sql`insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
      values (${id}, ${c.planId}, 'no_reply', 'needs_info', 'staff', '{"question": "Old question?"}')`;
    const friend = await readable(c.member, id);
    expect(friend.length).toBeGreaterThan(0);
    expect(JSON.stringify(friend)).not.toMatch(/question/i);
    expect(JSON.stringify(await readable(c.org, id))).toMatch(/Old question/);
  });
});

/**
 * pxagent-fix1 (.review/pxagent-r1.md finding 1): the plans the "New plan" screen makes. There, opening the
 * vote again and calling off used to stop every timer of the plan's bookings, the hard stop too.
 */
describe("a group-loop plan: a request always ends by itself, and the venue is told", () => {
  type Loop = Night & { other: string };
  const vote = (who: Person, planId: string, pitchId: string, value: "in") =>
    who.client.call("castVote", { params: { planId, pitchId }, body: { value } });
  const lock = (c: Night) => c.org.client.call("lockPlan", { params: { planId: c.planId } });
  const decided = async (planId: string) =>
    (await env.admin.sql<{ id: string | null }[]>`select decided_pitch_id as id from public.plans where id = ${planId}`)[0]!.id;

  /** Two places, one friend, locked on the first by the group's own vote. */
  async function loopNight(script = "silent"): Promise<Loop> {
    const [org, member, guest, outsider] = [await signIn(env), await signIn(env), await signIn(env, { guest: "Test Guest" }), await signIn(env)];
    const [venueId, elsewhere] = [await demoVenue(script), await demoVenue("silent")];
    const t = tomorrowEvening();
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...t, preset: "simple", options: [venueId, elsewhere] } });
    await member.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    const at = (id: string) => pitches.find((p) => p.placeId === id)!.id;
    const c: Loop = { org, member, guest, outsider, planId: plan.id, placeId: elsewhere, slot: t.proposedWindow.start, venueId, picked: at(venueId), other: at(elsewhere) };
    await vote(member, c.planId, c.picked, "in");
    await lock(c);
    expect(await decided(c.planId)).toBe(c.picked);
    return c;
  }
  async function unansweredLoop(): Promise<{ c: Loop; id: string }> {
    const c = await loopNight();
    const id = await sent(c);
    await drain(id);
    expect((await row(id)).state).toBe("no_reply");
    return { c, id };
  }
  async function pickElsewhere(c: Loop) {
    await vote(c.member, c.planId, c.other, "in");
    await lock(c);
    expect(await decided(c.planId)).toBe(c.other);
  }
  /** Nobody taps anything: the worker alone ends it. Nothing is left to fire, and the venue has the note once. */
  async function endsByItself(c: Loop, id: string, plan: string) {
    expect(await fireNext(id, "hard_stop")).toBe(true);
    expect((await row(id)).state).toBe("expired");
    expect((await outbound(id)).filter((k) => k === "closing")).toHaveLength(1);
    expect(await planStatus(env, c.planId)).toBe(plan);
    expect(await fireNext(id, "hard_stop")).toBe(false);
    expect(await bookedNotices(c.planId)).toBe(0);
  }

  it("the vote opened again: a kept yes ends at the hard stop", async () => {
    const { c, id } = await unansweredLoop();
    await reopen(c);
    await venueSays(id, YES);
    expect((await row(id)).state).toBe("no_reply");
    await endsByItself(c, id, "voting");
  });

  it("the vote opened again, and the venue never answers: it still ends", async () => {
    const { c, id } = await unansweredLoop();
    await reopen(c);
    await endsByItself(c, id, "voting");
  });

  it("another place picked: the kept yes ends at the hard stop", async () => {
    const { c, id } = await unansweredLoop();
    await reopen(c);
    await venueSays(id, YES);
    await pickElsewhere(c);
    await endsByItself(c, id, "locked");
    // They were told of the yes when it came; the group wants another place, so there is nothing to call about.
    expect(await notices(c.org)).toEqual(["plan_moved_yes"]);
  });

  it("the same place picked again after the yes: it ends, and the organiser is told to check", async () => {
    const { c, id } = await unansweredLoop();
    await reopen(c);
    await venueSays(id, YES);
    await lock(c);
    expect(await decided(c.planId)).toBe(c.picked);
    expect((await get(c.org, c.planId)).status.headline).toMatch(/desk is checking/);
    await endsByItself(c, id, "locked");
    expect((await get(c.org, c.planId)).status.headline).not.toMatch(/desk is checking/);
    expect(await notices(c.org)).toEqual(["plan_moved_yes", "desk_expired_yes"]);
  });

  it("the desk takes it over after the vote is opened again, then forgets it", async () => {
    for (const yes of [true, false]) {
      const { c, id } = await unansweredLoop();
      await reopen(c);
      if (yes) await venueSays(id, YES);
      await takeOver(await staff(), id);
      await endsByItself(c, id, "voting");
    }
  });

  it("the desk had it before the vote was opened again", async () => {
    const { c, id } = await unansweredLoop();
    await takeOver(await staff(), id);
    await reopen(c);
    await venueSays(id, YES);
    await endsByItself(c, id, "voting");
  });

  it("a request whose hard stop was lost before this fix gets it back when the desk takes it over", async () => {
    const { c, id } = await unansweredLoop();
    await env.admin.sql`update public.job_timers set fired_at = now(), result = 'replaced' where target_id = ${id} and fired_at is null`;
    await takeOver(await staff(), id);
    await endsByItself(c, id, "locked");
  });

  it("a yes from a venue that had asked something first: it is told too", async () => {
    const { c, id } = await unansweredLoop();
    await venueSays(id, "Under what name?");
    expect((await outbound(id)).at(-1)).toBe("answer");
    await drain(id);
    expect((await row(id)).state).toBe("no_reply");
    await reopen(c);
    await venueSays(id, YES);
    await endsByItself(c, id, "voting");
  });

  it("the plan called off after a kept yes: the request closes at once and the venue is told", async () => {
    const { c, id } = await unansweredLoop();
    await reopen(c);
    await venueSays(id, YES);
    const r = await ok(c.org, "POST", `/plans/${c.planId}/cancel`, {});
    expect(r.toSend).toEqual([]);
    expect((await row(id)).state).toBe("withdrawn");
    expect((await outbound(id)).filter((k) => k === "closing")).toHaveLength(1);
    expect(await planStatus(env, c.planId)).toBe("cancelled");
    expect((await get(c.org, c.planId)).status.detail).toBe(WROTE);
    await noteArrives(id);
    expect((await get(c.org, c.planId)).status.detail).toMatch(/venue was told/);
    // A later yes books nothing, and the note is not sent twice.
    await venueSays(id, YES);
    expect((await row(id)).state).toBe("withdrawn");
    expect((await outbound(id)).filter((k) => k === "closing")).toHaveLength(1);
  });

  it("the plan called off with no vote in between, also while the desk has it", async () => {
    for (const desk of [false, true]) {
      const { c, id } = await unansweredLoop();
      if (desk) await takeOver(await staff(), id);
      await ok(c.org, "POST", `/plans/${c.planId}/cancel`, {});
      expect((await row(id)).state).toBe("withdrawn");
      expect((await outbound(id)).at(-1)).toBe("closing");
      expect(await planStatus(env, c.planId)).toBe("cancelled");
      const [h] = await env.admin.sql`select 1 from public.booking_handoffs where booking_id = ${id} and holder is not null`;
      expect(h).toBeUndefined();
    }
  });

  it("the plan called off when the request never reached the venue: closed, and no note goes out", async () => {
    const c = await loopNight();
    const id = await bounced(c);
    await ok(c.org, "POST", `/plans/${c.planId}/cancel`, {});
    expect((await row(id)).state).toBe("withdrawn");
    expect(await outbound(id)).toEqual(["request"]);
  });
});

/**
 * pxagent2 (.review/pxagent-c2.md findings 1 to 4): what the venue hears when a request ends. The stand-in sender only.
 * `notes` counts what went out to the venue: a second one would be a message sent twice.
 */
describe("the venue is always told, once", () => {
  const ENDING = ["closing", "counter_release"];
  const notes = async (id: string) => (await outbound(id)).filter((k) => ENDING.includes(k!)).length;
  const sentActions = async (id: string) =>
    (await env.admin.sql`select 1 from public.agent_actions where target_id = ${id} and result = 'done' and action in ('send:closing', 'send:counter_release')`).length;
  async function ends(id: string, told = 1) {
    expect(await fireNext(id, "hard_stop")).toBe(true);
    expect((await row(id)).state).toBe("expired");
    expect(await notes(id)).toBe(told);
    expect(await sentActions(id)).toBe(told);
    expect(await fireNext(id, "hard_stop")).toBe(false);
  }
  /** The venue asked for the name and got it, then went quiet: it has the request and the name. */
  async function named(): Promise<{ c: Night; id: string }> {
    const { c, id } = await unanswered();
    await venueSays(id, "Under what name?");
    expect((await outbound(id)).at(-1)).toBe("answer");
    await drain(id);
    expect((await row(id)).state).toBe("no_reply");
    return { c, id };
  }
  const self = (c: Night, placeId: string, over: Record<string, unknown> = {}) =>
    c.org.raw("POST", `/plans/${c.planId}/bookings/self`, { route: "call", placeId, slot: c.slot, partySize: 4, saidYes: true, ...over });
  const offer = "We can do 9:30pm instead, 8pm is taken.";

  describe("at the hard stop", () => {
    it("a venue that asked something, got its answer and went quiet", async () => {
      const { c, id } = await named();
      await reopen(c);
      await ends(id);
    });

    it("the same when the plan never moved", async () => {
      const { id } = await named();
      await ends(id);
    });

    it("a venue that said yes and then asked one more question", async () => {
      const { c, id } = await named();
      await reopen(c);
      await venueSays(id, YES);
      await venueSays(id, "Under what name?");
      await ends(id);
    });

    it("a venue that offered another time", async () => {
      const { c, id } = await named();
      await reopen(c);
      await venueSays(id, offer);
      await ends(id);
    });

    it("a venue whose offer is more than a day old, with the desk", async () => {
      const c = await night("counter");
      const id = await sent(c);
      for (let i = 0; i < 5 && (await row(id)).state !== "counter_offered"; i++) await fireNext(id);
      expect((await row(id)).state).toBe("counter_offered");
      await takeOver(await staff(), id);
      await env.admin.sql`update public.bookings set agent_memory = jsonb_set(agent_memory, '{lastVenueReplyAt}', to_jsonb((now() - interval '3 days')::text)) where id = ${id}`;
      await ends(id);
    });

    it("not a venue where the organiser has their own table that night", async () => {
      const { c, id } = await unanswered();
      expect((await self(c, c.venueId)).status).toBe(201);
      expect(await notes(id)).toBe(0);
      await ends(id, 0);
      expect(await notices(c.org)).toEqual([]);
    });

    it("a crash before the end is saved sends nothing; the next run tells the venue once; a repeat adds nothing", async () => {
      const { c, id } = await named();
      await reopen(c);
      const [t] = await env.admin.sql<{ id: string }[]>`select id from public.job_timers
        where target_id = ${id} and fired_at is null and payload ->> 'kind' = 'hard_stop'`;
      const run = (crash: boolean) => env.deps.db.service(null, async (tx) => {
        const r = await fireAgentTimer(tx, id, t!.id);
        if (crash) throw new Error("the worker died");
        return r;
      });
      await expect(run(true)).rejects.toThrow(/worker died/);
      expect(await notes(id)).toBe(0);
      expect((await row(id)).state).toBe("no_reply");
      await ends(id);
      expect(await run(false)).toMatchObject({ action: "not_held" });
      expect(await notes(id)).toBe(1);
    });
  });

  describe("a second message does not hide the yes", () => {
    for (const [what, text] of [["a question", "Under what name?"], ["another time", offer]] as const) {
      it(`yes, then ${what}, then the same place picked again`, async () => {
        const { c, id } = await unanswered();
        await reopen(c);
        await venueSays(id, YES);
        await venueSays(id, text);
        expect((await get(c.org, c.planId)).status.headline).toMatch(/said yes/);
        await lockOn(c, c.picked);
        expect((await get(c.org, c.planId)).status).toMatchObject({ headline: expect.stringMatching(/checking the venue’s yes/) });
        await ends(id);
        expect((await notices(c.org)).at(-1)).toBe("desk_expired_yes");
      });
    }

    it("the plan wants the table again and the venue then offers another time: the organiser can still take it", async () => {
      const { c, id } = await unanswered();
      await reopen(c);
      await venueSays(id, YES);
      await lockOn(c, c.picked);
      await venueSays(id, offer);
      expect((await row(id)).state).toBe("counter_offered");
      expect((await get(c.org, c.planId)).status.actions).toContain("accept_counter");
    });

    it("a no after the yes still ends it", async () => {
      const { c, id } = await unanswered();
      await reopen(c);
      await venueSays(id, YES);
      await venueSays(id, "Sorry, we are full");
      expect((await row(id)).state).toBe("declined");
      expect(await notes(id)).toBe(0);
    });
  });

  describe("the organiser books a table themselves", () => {
    it("elsewhere, while the venue is still being asked: the venue is told, and a later yes books nothing", async () => {
      const c = await night();
      const id = await sent(c);
      const r = await self(c, c.placeId);
      expect(r.status).toBe(201);
      expect((await r.json() as { withdrewBookingId: string }).withdrewBookingId).toBe(id);
      expect((await row(id)).state).toBe("withdrawn");
      expect(await notes(id)).toBe(1);
      expect((await get(c.org, c.planId)).status.detail).toBe(WROTE);
      await noteArrives(id);
      expect((await get(c.org, c.planId)).status.detail).toMatch(/venue was told/);
      expect(await planStatus(env, c.planId)).toBe("booked");
      await venueSays(id, YES);
      await drain(id);
      expect(await notes(id)).toBe(1);
      expect((await row(id)).state).toBe("withdrawn");
      expect(await planStatus(env, c.planId)).toBe("booked");
      expect(await fireNext(id, "hard_stop")).toBe(false);
    });

    it("also while the desk has it", async () => {
      const c = await night();
      const id = await sent(c);
      await takeOver(await staff(), id);
      expect((await self(c, c.placeId)).status).toBe(201);
      expect((await row(id)).state).toBe("withdrawn");
      expect(await notes(id)).toBe(1);
    });

    it("elsewhere, after no answer: the venue is told at once, and not again at the hard stop", async () => {
      const { c, id } = await unanswered();
      expect((await self(c, c.placeId)).status).toBe(201);
      expect(await notes(id)).toBe(1);
      expect((await get(c.org, c.planId)).status.detail).toContain(WROTE);
      await noteArrives(id);
      expect((await get(c.org, c.planId)).status.detail).toMatch(/We told them you don’t need the table/);
      await ends(id);
    });

    it("elsewhere, not answered yet there: the first venue's late yes books nothing", async () => {
      const { c, id } = await unanswered();
      expect((await self(c, c.placeId, { saidYes: false })).status).toBe(201);
      expect(await notes(id)).toBe(1);
      await venueSays(id, YES);
      expect((await row(id)).state).toBe("no_reply");
      expect(await bookedNotices(c.planId)).toBe(0);
    });

    it("at the same venue that night: it does not hear the table is not needed", async () => {
      const c = await night();
      const id = await sent(c);
      expect((await self(c, c.venueId)).status).toBe(201);
      expect((await row(id)).state).toBe("withdrawn");
      expect(await notes(id)).toBe(0);
      expect((await get(c.org, c.planId)).status.detail).toMatch(/has not been told/);
    });

    it("at the same venue on another day: the old table is not needed, so it is told", async () => {
      const c = await night();
      const id = await sent(c);
      expect((await self(c, c.venueId, { slot: new Date(new Date(c.slot).getTime() + 7 * 86_400_000).toISOString() })).status).toBe(201);
      expect(await notes(id)).toBe(1);
    });

    it("a request the venue never got: no note", async () => {
      atHour(7);
      const c = await night();
      const id = await sent(c);
      expect((await row(id)).state).toBe("approved");
      expect((await self(c, c.placeId)).status).toBe(201);
      expect((await row(id)).state).toBe("withdrawn");
      expect(await outbound(id)).toEqual([]);
    });

    it("two taps at the same moment, and a crash before the booking is saved: one note", async () => {
      const c = await night();
      const id = await sent(c);
      await expect(env.deps.db.service(c.org.userId, async (tx) => {
        await handover.bookingsMakeWay(tx, c.planId, { placeId: c.placeId, slot: new Date(c.slot) }, c.org.userId);
        throw new Error("the API died");
      })).rejects.toThrow(/API died/);
      expect(await notes(id)).toBe(0);
      const both = await Promise.all([self(c, c.placeId), self(c, c.placeId)]);
      expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await notes(id)).toBe(1);
      expect(await sentActions(id)).toBe(1);
    });
  });
});

describe("pxagent3-fix1: the plan's line says whether the venue was told that the table is not needed", () => {
  const elsewhere = (c: Night) =>
    ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, { route: "call", placeId: c.placeId, slot: c.slot, partySize: 4, saidYes: true }, 201);

  it("told once it arrived; and once the note comes back as failed, no longer told", async () => {
    const { c, id } = await unanswered();
    await elsewhere(c);
    const before = (await get(c.org, c.planId)).status.detail;
    expect(before.endsWith(WROTE)).toBe(true);
    expect(before).not.toMatch(/told/);
    await noteArrives(id);
    expect((await get(c.org, c.planId)).status.detail).toMatch(/We told them you don’t need the table\.$/);
    const [m] = await env.admin.sql<{ k: string }[]>`select dedupe_key as k from public.booking_messages
      where booking_id = ${id} and split_part(dedupe_key, ':', 2) = 'closing'`;
    await deliver(id, { kind: "status", key: m!.k, status: "failed" });
    const line = (await get(c.org, c.planId)).status.detail;
    expect(line).toMatch(/The venue has not been told\. Call them if they expect you\.$/);
    expect(line).not.toMatch(/We told/);
  });

  it("during a pause: not told yet, after the lift: we wrote, and told once it arrived", async () => {
    const { c, id } = await unanswered();
    await pause(env, "all");
    try {
      await elsewhere(c);
      expect((await get(c.org, c.planId)).status.detail).toMatch(/The venue has not been told yet\. We tell them as soon as we can\. Call them if they expect you\.$/);
    } finally {
      await lift(env);
    }
    await fireNext(id, "closing_note");
    expect((await get(c.org, c.planId)).status.detail.endsWith(WROTE)).toBe(true);
    await noteArrives(id);
    expect((await get(c.org, c.planId)).status.detail).toMatch(/We told them you don’t need the table\.$/);
  });
});
