/**
 * pxagent3-fix1 (.review/pxagent3-r1.md majors 1 and 2, minors 1, 2, 5 and 6): a venue's stop holds for the venue, and
 * what it wrote is read before anything goes to it. Through the real routes and worker on the throw-away database.
 * Made-up places, people and numbers; the stand-in sender only, nothing reaches anyone.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { tillyBooking as TB } from "../../src/modules/ask/agents";
import { setReplyModelForTests } from "../../src/modules/bookings/agent/store";
import { Worker } from "../../src/worker/worker";
import { nairobi, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { lift, pause } from "../pause";
import { ok, type Person } from "../contract/bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());
beforeEach(async () => {
  await env.admin.sql`delete from public.rate_limits`;
  // The agent sends requests from 09:00 to 21:00 Nairobi: `Date` moves back to 12:00 there.
  const real = new Date();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(real.getTime() - ((((real.getUTCHours() + 3) % 24) - 12 + 24) % 24) * 3600_000) });
});
afterEach(async () => {
  vi.useRealTimers();
  setReplyModelForTests(null);
  await lift(env);
});

interface Night { org: Person; member: Person; planId: string; slot: string; venueId: string; elsewhere: string }

async function demoVenue(script: string): Promise<string> {
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, subcategory, location, city_id, listing_status, price_per_head_minor, currency, booking_method)
    values (${`Test Garden ${randomUUID().slice(0, 6)} (demo)`}, 'drinks', 'Rooftop bar',
            extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, ${await nairobi(env)}, 'live', 180000, 'KES', 'whatsapp')
    returning id`;
  await env.admin.sql`insert into public.demo_venues (place_id, script, added_by) values (${p!.id}, ${script}, 'script')`;
  return p!.id;
}
/** Two places, one friend, locked on the first by the group's own vote. */
async function night(script = "silent"): Promise<Night> {
  const [org, member, venueId, elsewhere] = [await signIn(env), await signIn(env), await demoVenue(script), await demoVenue("silent")];
  const t = tomorrowEvening();
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...t, preset: "simple", options: [venueId, elsewhere] } });
  await member.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const pick = pitches.find((p) => p.placeId === venueId)!.id;
  await member.client.call("castVote", { params: { planId: plan.id, pitchId: pick }, body: { value: "in" } });
  await org.client.call("lockPlan", { params: { planId: plan.id } });
  return { org, member, planId: plan.id, slot: t.proposedWindow.start, venueId, elsewhere };
}

const base = (c: Night) => `/plans/${c.planId}/tilly-booking`;
const get = async (c: Night) => (await ok(c.org, "GET", base(c))).booking;
const tap = async (c: Night, action: string, id: string, details: unknown): Promise<string> =>
  (await ok(c.org, "POST", "/approvals", { action, targetTable: "bookings", targetId: id, details }, 201)).approval.id;
async function ask(c: Night): Promise<string> {
  const d = (await ok(c.org, "POST", base(c), { placeId: c.venueId, slot: c.slot, partySize: 4, tableName: "Testname" }, 201)).booking;
  await ok(c.org, "POST", `${base(c)}/${d.id}/send`, { approvalId: await tap(c, "booking_send", d.id, d.approvalDetails.booking_send) });
  return d.id;
}
const self = (c: Night, placeId: string) =>
  ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, { route: "call", placeId, slot: c.slot, partySize: 4, saidYes: true }, 201);

const memory = async (id: string) =>
  (await env.admin.sql<{ m: TB.Booking; state: string }[]>`select agent_memory as m, state from public.bookings where id = ${id}`)[0]!;
const notes = async (id: string) => (await env.admin.sql`select 1 from public.booking_messages where booking_id = ${id} and direction = 'outbound'
  and split_part(dedupe_key, ':', 2) in ('closing', 'counter_release', 'counter_decline', 'cancel')`).length;
const refusals = async (id: string) => (await env.admin.sql<{ r: string }[]>`select refusal_reason as r from public.agent_actions
  where target_id = ${id} and result = 'refused' order by seq`).map((x) => x.r);
/** Makes the next timer (of this kind) due and lets the real worker run it. */
async function fireNext(id: string, kind?: string): Promise<boolean> {
  const [t] = await env.admin.sql<{ id: string }[]>`select id from public.job_timers where target_id = ${id} and fired_at is null
      and ${kind ? env.admin.sql`payload ->> 'kind' = ${kind}` : env.admin.sql`(kind = 'demo_venue_delivery' or payload ->> 'kind' not in ('hard_stop', 'complete'))`}
    order by due_at, created_at limit 1`;
  if (!t) return false;
  await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where id = ${t.id}`;
  await new Worker(env.deps).tick();
  const [bad] = await env.admin.sql<{ e: string }[]>`select last_error as e from public.jobs where payload ->> 'planId' = ${id} and last_error is not null limit 1`;
  expect(bad?.e).toBeUndefined();
  return true;
}
async function drain(id: string): Promise<void> {
  for (let i = 0; i < 20; i++) if (!(await fireNext(id))) return;
  throw new Error("timers did not run out");
}
async function until(id: string, state: string): Promise<void> {
  for (let i = 0; i < 10 && (await memory(id)).state !== state; i++) await fireNext(id);
  expect((await memory(id)).state).toBe(state);
}
async function unanswered(): Promise<{ c: Night; id: string }> {
  const c = await night();
  const id = await ask(c);
  await drain(id);
  expect((await memory(id)).state).toBe("no_reply");
  return { c, id };
}
async function asked(): Promise<{ c: Night; id: string }> {
  const c = await night();
  return { c, id: await ask(c) };
}
async function takeOver(id: string): Promise<void> {
  const s = await signIn(env);
  await env.admin.sql`insert into public.staff_roles (user_id, role) values (${s.userId}, 'ops')`;
  await env.admin.sql`select private.admin_booking_take_over(${s.userId}, ${id}, (select state_version from public.bookings where id = ${id}))`;
}

/** A stop in words the fixed rules do not know: only the reader sees that it is one. */
const PLEASE_STOP = "Kindly do not write to this place any more, thank you";
type Reader = Parameters<typeof setReplyModelForTests>[0];
/** The reader: down, or it finds the stop in those words. */
const reader = (up: () => boolean): Reader => ({
  name: "made-up reader",
  complete: async () => {
    if (!up()) throw new Error("the reader is down");
    return { text: JSON.stringify({ kind: "stop", confidence: 0.95 }), usage: { inputTokens: 0, outputTokens: 0 }, model: "made-up", tier: "small", costUsd: 0 };
  },
}) as unknown as Reader;

const outbound = async (id: string) => (await env.admin.sql`select 1 from public.booking_messages where booking_id = ${id} and direction = 'outbound'`).length;
const answers = async (id: string) => (await env.admin.sql<{ a: string | null }[]>`select parsed_answer as a from public.booking_messages
  where booking_id = ${id} and direction = 'inbound' order by created_at`).map((x) => x.a);
const asked2desk = async (id: string) => (await env.admin.sql`select 1 from public.booking_handoffs where booking_id = ${id} and asked_at is not null`).length === 1;
const own = async (id: string) => TB.bookingStatus((await memory(id)).m).detail;
const NEVER = /has not been told( yet)?\. Call them/;

async function says(id: string, text: string): Promise<void> {
  await env.admin.sql`insert into public.job_timers (kind, target_id, due_at, payload)
    values ('demo_venue_delivery', ${id}, now() - interval '1 second', ${env.admin.sql.json({ delivery: { kind: "reply", messageId: `test:${randomUUID()}`, text, at: new Date().toISOString() } })})`;
  await new Worker(env.deps).tick();
}
/** Runs the timer that waits to read a kept reply. */
async function readAgain(id: string): Promise<void> {
  await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where target_id = ${id} and kind = 'demo_venue_delivery' and fired_at is null`;
  await new Worker(env.deps).tick();
}
/** Another group's night at the same venue. */
async function anotherGroup(venueId: string): Promise<{ c: Night; id: string }> {
  const c = { ...(await night()), venueId };
  return { c, id: await ask(c) };
}
/** The number a venue agreed to be written to. (A made-up venue may have none of its own: the stand-in sender refuses it.) */
const number = (placeId: string, n: string) => env.admin.sql`insert into public.venue_messaging_optins (place_id, whatsapp_number, opted_in_at, how, evidence_ref)
  values (${placeId}, ${n}, now() - interval '2 days', 'inbound_message', 'test')`;
const madeUpNumber = () => `7${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;

describe("major 1: a stop holds for the venue", () => {
  it("said in another group's request: the note that waited does not go, and the booking says not told", async () => {
    const { c, id } = await asked();
    const other = await anotherGroup(c.venueId);
    await pause(env, "all");
    await ok(c.org, "POST", `${base(c)}/${id}/withdraw`);
    await says(other.id, "STOP");
    await lift(env);
    await fireNext(id, "closing_note");
    expect(await notes(id)).toBe(0);
    expect(await own(id)).toMatch(NEVER);
    expect(await fireNext(id, "closing_note")).toBe(false);
  });

  it("said in another group's request, nothing paused: no note at the tap, no nudge by timer, no new request", async () => {
    const { c, id } = await asked();
    const second = await anotherGroup(c.venueId);
    const other = await anotherGroup(c.venueId);
    await says(other.id, "STOP");
    const [one, two] = [await outbound(id), await outbound(second.id)];
    await ok(c.org, "POST", `${base(c)}/${id}/withdraw`);
    expect(await outbound(id)).toBe(one);
    expect(await own(id)).toMatch(NEVER);
    await drain(second.id);
    while (await fireNext(second.id, "hard_stop"));
    await drain(second.id);
    expect(await outbound(second.id)).toBe(two);
    const again = { ...(await night()), venueId: c.venueId };
    await expect(ask(again)).rejects.toThrow();
  });

  it("two places with one number, written in two ways: the stop holds for both", async () => {
    const { c, id } = await asked();
    const n = madeUpNumber();
    const other = await anotherGroup(await demoVenue("silent"));
    await number(c.venueId, `+254 ${n}`);
    await number(other.c.venueId, `0${n}`);
    await says(other.id, "STOP");
    await ok(c.org, "POST", `${base(c)}/${id}/withdraw`);
    expect(await notes(id)).toBe(0);
    expect(await own(id)).toMatch(NEVER);
  });

  it("places with another number do not share a stop", async () => {
    const { c, id } = await asked();
    const other = await anotherGroup(await demoVenue("silent"));
    await number(c.venueId, `+254 ${madeUpNumber()}`);
    await number(other.c.venueId, `0${madeUpNumber()}`);
    await says(other.id, "STOP");
    await ok(c.org, "POST", `${base(c)}/${id}/withdraw`);
    expect(await notes(id)).toBe(1);
  });

  it("a START after the stop frees the venue; one from before does not", async () => {
    const first = await asked();
    const second = await anotherGroup(first.c.venueId);
    const other = await anotherGroup(first.c.venueId);
    const optedIn = (when: string) => env.admin.sql`
      insert into public.venue_messaging_optins (place_id, whatsapp_number, opted_in_at, how, evidence_ref)
      values (${first.c.venueId}, ${`+254${madeUpNumber()}`}, now() + ${when}::interval, 'inbound_message', 'test')
      on conflict (place_id, channel) do update set opted_in_at = excluded.opted_in_at, opted_out_at = null`;
    await optedIn("-2 days");
    await says(other.id, "STOP");
    await ok(first.c.org, "POST", `${base(first.c)}/${first.id}/withdraw`);
    expect(await notes(first.id)).toBe(0);
    await optedIn("1 minute");
    await ok(second.c.org, "POST", `${base(second.c)}/${second.id}/withdraw`);
    expect(await notes(second.id)).toBe(1);
  });
});

describe("major 2: a kept reply is read before anything goes to that venue", () => {
  /** The request is over, its note waits, and the venue wrote words nobody could read. */
  async function keptAfterEnd(): Promise<{ c: Night; id: string }> {
    const x = await asked();
    await pause(env, "all");
    await ok(x.c.org, "POST", `${base(x.c)}/${x.id}/withdraw`);
    await says(x.id, PLEASE_STOP);
    expect(await answers(x.id)).toEqual([null]);
    return x;
  }

  it("a request that is over: the note's own timer reads it first, and it was a stop", async () => {
    const { id } = await keptAfterEnd();
    setReplyModelForTests(reader(() => true));
    await lift(env);
    await fireNext(id, "closing_note");
    expect(await answers(id)).toEqual(["stop"]);
    expect(await notes(id)).toBe(0);
    expect(await own(id)).toMatch(NEVER);
    await drain(id);
    expect(await notes(id)).toBe(0);
  });

  it("the reader fails for hours: nothing goes and the desk is asked; when it is back the stop is obeyed", async () => {
    const { id } = await keptAfterEnd();
    let up = false;
    setReplyModelForTests(reader(() => up));
    await lift(env);
    for (let i = 0; i < 4; i++) {
      expect(await fireNext(id, "closing_note")).toBe(true);
      await readAgain(id);
    }
    expect(await notes(id)).toBe(0);
    expect(await answers(id)).toEqual([null]);
    expect(await asked2desk(id)).toBe(true);
    up = true;
    await fireNext(id, "closing_note");
    expect(await answers(id)).toEqual(["stop"]);
    expect(await notes(id)).toBe(0);
  });

  it("the kept words are another group's: no nudge, no note and no new request go while they are unread", async () => {
    const { c } = await keptAfterEnd();
    setReplyModelForTests(reader(() => false));
    await lift(env);
    const free = { ...(await night()), venueId: c.venueId };
    await expect(ask(free)).rejects.toThrow();
  });

  it("another group's open request waits too, and its desk is asked", async () => {
    const { c, id } = await asked();
    const other = await anotherGroup(c.venueId);
    await pause(env, "all");
    await says(other.id, PLEASE_STOP);
    setReplyModelForTests(reader(() => false));
    await lift(env);
    const before = await outbound(id);
    for (let i = 0; i < 3; i++) await fireNext(id, "reply_window");
    expect(await outbound(id)).toBe(before);
    expect((await memory(id)).m.followUpSent).toBe(false);
    expect(await asked2desk(id)).toBe(true);
    // A tap while it is unread: the note waits, and it says so.
    await ok(c.org, "POST", `${base(c)}/${id}/withdraw`);
    expect(await notes(id)).toBe(0);
    expect(await own(id)).toMatch(/not been told yet\. We tell them as soon as we can/);
  });

  it("nothing paused, the reader is down: the reply waits, and is acted on when the reader is back", async () => {
    const { id } = await asked();
    let up = false;
    setReplyModelForTests(reader(() => up));
    await says(id, PLEASE_STOP);
    expect(await answers(id)).toEqual([null]);
    expect(await asked2desk(id)).toBe(true);
    up = true;
    await readAgain(id);
    expect(await answers(id)).toEqual(["stop"]);
    expect((await memory(id)).state).toBe("venue_opted_out");
  });

  it("the desk took the booking while the words waited: they are still read, and the stop is obeyed", async () => {
    const { id } = await asked();
    await pause(env, "all");
    await says(id, PLEASE_STOP);
    await takeOver(id);
    setReplyModelForTests(reader(() => true));
    await lift(env);
    await readAgain(id);
    expect(await answers(id)).toEqual(["stop"]);
    expect((await memory(id)).state).toBe("venue_opted_out");
  });

  it("the plan is called off while the words wait: they are still read, so the venue is not shut for good", async () => {
    const { c, id } = await asked();
    await pause(env, "all");
    await says(id, PLEASE_STOP);
    await ok(c.org, "POST", `/plans/${c.planId}/cancel`, {});
    setReplyModelForTests(reader(() => true));
    await lift(env);
    await readAgain(id);
    expect(await answers(id)).toEqual(["stop"]);
    expect(await notes(id)).toBe(0);
  });
});

describe("minors", () => {
  it("1: the desk was asked for a table there again: no note says it is not needed", async () => {
    const { c, id } = await asked();
    await pause(env, "all");
    await ok(c.org, "POST", `${base(c)}/${id}/withdraw`);
    await ok(c.org, "POST", `/plans/${c.planId}/desk-requests`, { kind: "hold", placeId: c.venueId, slot: c.slot, partySize: 4 }, 201);
    await lift(env);
    await fireNext(id, "closing_note");
    expect(await notes(id)).toBe(0);
    expect((await refusals(id)).at(-1)).toMatch(/^table_wanted_again/);
  });

  it("2: a note is owed on a request with no answer: the desk is told, and the hard stop sends it after a take-over", async () => {
    const { c, id } = await unanswered();
    await env.admin.sql`delete from public.booking_handoffs where booking_id = ${id}`; // no answer came outside the desk's hours
    await pause(env, "all");
    await self(c, c.elsewhere);
    expect(await asked2desk(id)).toBe(true);
    await takeOver(id);
    await lift(env);
    expect(await notes(id)).toBe(0);
    await fireNext(id, "hard_stop");
    expect(await notes(id)).toBe(1);
  });

  it("5: a promised note is given up: one row in the organiser's Activity", async () => {
    const { c, id } = await asked();
    await pause(env, "all");
    await ok(c.org, "POST", `${base(c)}/${id}/withdraw`);
    const heard = async () => (await env.admin.sql`select 1 from public.notifications where user_id = ${c.org.userId} and type = 'plan_changed' and payload ->> 'change' = 'booking'`).length;
    expect(await heard()).toBe(0);
    vi.setSystemTime(new Date(new Date(c.slot).getTime() + 60_000));
    await fireNext(id, "closing_note");
    expect(await heard()).toBe(1);
  });

  it("6: their own table at the same venue, then the old request is withdrawn: the venue does not hear it is not needed", async () => {
    const { c, id } = await unanswered();
    await self(c, c.venueId);
    await ok(c.org, "POST", `${base(c)}/${id}/withdraw`);
    expect((await memory(id)).state).toBe("withdrawn");
    expect(await notes(id)).toBe(0);
    expect(await own(id)).not.toMatch(/was told/);
  });
});
