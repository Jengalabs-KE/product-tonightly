/**
 * pxagent3 (.review/pxagent2-chk.md minors 1 and 2): when a request ends, the venue is told once, or nobody says it was.
 * How it ends, against what stands in the note's way, through the real routes and worker on the throw-away database.
 * The booking machine's own table is in services/agents/src/booking/venue-told.test.ts. Made-up places and people; the
 * stand-in sender only, nothing reaches anyone.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { tillyBooking as TB } from "../../src/modules/ask/agents";
import { fireAgentTimer } from "../../src/modules/bookings/agent/jobs";
import { loadAgentBooking, runAgentEvent } from "../../src/modules/bookings/agent/store";
import { handOverGoneOrganisers } from "../../src/modules/plans/organiser-gone";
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
const sentActions = async (id: string) => (await env.admin.sql`select 1 from public.agent_actions where target_id = ${id} and result = 'done'
  and action in ('send:closing', 'send:counter_release', 'send:counter_decline', 'send:cancel')`).length;
const refusals = async (id: string) => (await env.admin.sql<{ r: string }[]>`select refusal_reason as r from public.agent_actions
  where target_id = ${id} and result = 'refused' order by seq`).map((x) => x.r);
const notices = async (c: Night) => (await env.admin.sql`select 1 from public.notifications where user_id = ${c.org.userId} and type = 'plan_booking_handoff'`).length;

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
async function booked(): Promise<{ c: Night; id: string }> {
  const c = await night("confirms");
  const id = await ask(c);
  await until(id, "confirmed");
  return { c, id };
}
async function takeOver(id: string): Promise<void> {
  const s = await signIn(env);
  await env.admin.sql`insert into public.staff_roles (user_id, role) values (${s.userId}, 'ops')`;
  await env.admin.sql`select private.admin_booking_take_over(${s.userId}, ${id}, (select state_version from public.bookings where id = ${id}))`;
}
const cancelTable = async (c: Night, id: string) =>
  ok(c.org, "POST", `${base(c)}/${id}/cancel`, { approvalId: await tap(c, "booking_cancel", id, (await get(c)).approvalDetails.booking_cancel) });

interface End { how: string; start: () => Promise<{ c: Night; id: string }>; end: (c: Night, id: string) => Promise<unknown>; state: string; gone?: true }
const ENDS: End[] = [
  { how: "the person withdraws", start: asked, end: (c, id) => ok(c.org, "POST", `${base(c)}/${id}/withdraw`), state: "withdrawn" },
  { how: "the person withdraws while the desk has it", start: async () => { const x = await asked(); await takeOver(x.id); return x; }, end: (c, id) => ok(c.org, "POST", `${base(c)}/${id}/withdraw`), state: "withdrawn" },
  { how: "the person cancels the table", start: booked, end: cancelTable, state: "cancelled_by_user" },
  { how: "too old", start: unanswered, end: (_c, id) => fireNext(id, "hard_stop"), state: "expired" },
  { how: "the plan changed", start: async () => { const x = await unanswered(); await ok(x.c.org, "POST", `/plans/${x.c.planId}/reopen`, {}); return x; }, end: (_c, id) => fireNext(id, "hard_stop"), state: "expired" },
  { how: "the plan is called off", start: unanswered, end: (c) => ok(c.org, "POST", `/plans/${c.planId}/cancel`, {}), state: "withdrawn" },
  {
    how: "the account is gone", start: unanswered, state: "withdrawn", gone: true,
    end: async (c) => {
      await c.member.client.call("removeMember", { params: { planId: c.planId, userId: c.member.userId } });
      await env.admin.sql`update public.users set deleted_at = now() - interval '1 minute' where id = ${c.org.userId}`;
      expect((await handOverGoneOrganisers(env.deps)).failed).toBe(0);
    },
  },
  { how: "another table is taken while the venue is asked", start: asked, end: (c) => self(c, c.elsewhere), state: "withdrawn" },
  { how: "another table is taken after no answer", start: unanswered, end: (c) => self(c, c.elsewhere), state: "no_reply" },
  { how: "another table is taken after no answer, and the desk has it", start: async () => { const x = await unanswered(); await takeOver(x.id); return x; }, end: (c) => self(c, c.elsewhere), state: "no_reply" },
];

describe.each(ENDS.map((e) => [e.how, e] as const))("%s", (_how, { start, end, state, gone }) => {
  /** What the app shows: the route's answer, or for a plan with nobody left the words the booking holds. */
  const words = async (c: Night, id: string): Promise<string> => (gone ? TB.bookingStatus((await memory(id)).m).detail : (await get(c)).status.detail);
  // The desk's line stands on a booking it has; the booking's own words are under it.
  const own = async (id: string) => TB.bookingStatus((await memory(id)).m).detail;

  async function told(c: Night, id: string) {
    expect((await memory(id)).m.closingNote).toMatchObject({ state: "sent" });
    expect(await notes(id)).toBe(1);
    expect(await sentActions(id)).toBe(1);
    // Handed over, and the host has not said that it arrived: nothing says "told".
    if (state === "withdrawn" || state === "cancelled_by_user") expect(await own(id)).toBe("We wrote to the venue that you no longer need the table.");
    expect(await words(c, id)).not.toMatch(/told/);
    await drain(id); // the host says that it arrived
    if (state === "withdrawn" || state === "cancelled_by_user") expect(await own(id)).toMatch(/^The venue was told/);
    expect(await words(c, id)).not.toMatch(/not been told/);
    while (await fireNext(id, "hard_stop"));
    await drain(id);
    expect(await notes(id)).toBe(1);
    expect(await sentActions(id)).toBe(1);
  }
  async function notTold(c: Night, id: string, line: RegExp) {
    expect(await notes(id)).toBe(0);
    expect(await sentActions(id)).toBe(0);
    expect(await own(id)).toMatch(line);
    expect(await words(c, id)).not.toMatch(/was told|We told/);
  }
  const YET = /has not been told yet\. We tell them as soon as we can/;
  const NEVER = /has not been told( yet)?\. Call them/;

  it("the agent runs: told once", async () => {
    const { c, id } = await start();
    await end(c, id);
    expect((await memory(id)).state).toBe(state);
    await told(c, id);
  });

  it("paused: not told, and it says so; lifted: told once", async () => {
    const { c, id } = await start();
    const heard = await notices(c);
    await pause(env, "agent", "booking");
    await end(c, id);
    expect((await memory(id)).state).toBe(state);
    await notTold(c, id, YET);
    expect((await refusals(id)).some((r) => /agent_paused/.test(r))).toBe(true);
    const after = await notices(c);
    // Asked again while still paused: nothing goes, nothing more is logged.
    const logged = (await refusals(id)).length;
    for (let i = 0; i < 2; i++) expect(await fireNext(id, "closing_note")).toBe(true);
    await notTold(c, id, YET);
    expect(await refusals(id)).toHaveLength(logged);

    await lift(env);
    expect(await fireNext(id, "closing_note")).toBe(true);
    if (!gone) expect(await notices(c)).toBe(after); // the late note is not a second end
    await told(c, id);
    expect(await fireNext(id, "closing_note")).toBe(false);
    expect(after).toBeGreaterThanOrEqual(heard);
  });

  it("all messages are used: not told, and it says so", async () => {
    const { c, id } = await start();
    await env.admin.sql`update public.bookings set agent_memory = jsonb_set(agent_memory, '{messagesSent}', '6'), message_count = 6 where id = ${id}`;
    await end(c, id);
    expect((await memory(id)).state).toBe(state);
    await notTold(c, id, NEVER);
    expect((await refusals(id)).some((r) => /^message_budget/.test(r))).toBe(true);
    await drain(id);
    await notTold(c, id, NEVER);
  });
});

describe("a note that waits for the lift", () => {
  async function waiting(): Promise<{ c: Night; id: string }> {
    const { c, id } = await asked();
    await pause(env, "all");
    await ok(c.org, "POST", `${base(c)}/${id}/withdraw`);
    return { c, id };
  }

  it("the same venue is asked again after the lift: it does not hear the table is not needed", async () => {
    const { c, id } = await waiting();
    await lift(env);
    const again = await ask(c);
    expect(await fireNext(id, "closing_note")).toBe(true);
    expect(await notes(id)).toBe(0);
    expect(TB.bookingStatus((await memory(id)).m).detail).toBe("The venue has not been told. Call them if they expect you.");
    expect((await refusals(id)).at(-1)).toMatch(/^table_wanted_again/);
    expect(await notes(again)).toBe(0);
  });

  it("the organiser's own table at that venue that night: the same", async () => {
    const { c, id } = await waiting();
    await lift(env);
    await self(c, c.venueId);
    expect(await fireNext(id, "closing_note")).toBe(true);
    expect(await notes(id)).toBe(0);
  });

  it("never lifted: at the table's time it is given up, and it still says the venue was not told", async () => {
    const { c, id } = await waiting();
    const noon = new Date();
    vi.setSystemTime(new Date(new Date(c.slot).getTime() + 60_000));
    expect(await fireNext(id, "closing_note")).toBe(true);
    vi.setSystemTime(noon);
    expect(await fireNext(id, "closing_note")).toBe(false);
    expect(await notes(id)).toBe(0);
    expect((await get(c)).status.detail).toBe("The venue has not been told. Call them if they expect you.");
    expect((await refusals(id)).at(-1)).toMatch(/^too_late/);
  });

  it("a crash after the lift sends nothing; the next run tells the venue once", async () => {
    const { id } = await waiting();
    await lift(env);
    const [t] = await env.admin.sql<{ id: string }[]>`select id from public.job_timers where target_id = ${id} and fired_at is null and payload ->> 'kind' = 'closing_note'`;
    const run = (crash: boolean) => env.deps.db.service(null, async (tx) => {
      const r = await fireAgentTimer(tx, id, t!.id);
      if (crash) throw new Error("the worker died");
      return r;
    });
    await expect(run(true)).rejects.toThrow(/worker died/);
    expect(await notes(id)).toBe(0);
    await run(false);
    expect(await run(false)).toEqual({ action: "not_held" });
    expect(await notes(id)).toBe(1);
  });

  it("a send that failed for a moment is tried again though the plan has another table by then", async () => {
    const { c, id } = await unanswered();
    await self(c, c.elsewhere);
    // The stand-in sender never fails: take its message back and give the machine the answer a real one could.
    const key = (await memory(id)).m.closingNote!.action!.key;
    await env.admin.sql`delete from public.booking_messages where dedupe_key = ${key}`;
    await env.admin.sql`update public.job_timers set fired_at = now() where target_id = ${id} and kind = 'demo_venue_delivery' and fired_at is null`;
    await env.deps.db.service(null, async (tx) => runAgentEvent(tx, await loadAgentBooking(tx, c.planId, id, true), { type: "send_failed_temp", key }, { cause: "agent", by: null }));
    expect(TB.bookingStatus((await memory(id)).m).detail).toMatch(/has not been told yet/);
    expect(await fireNext(id, "send_retry")).toBe(true);
    expect(await notes(id)).toBe(1);
    expect((await memory(id)).m.closingNote).toMatchObject({ state: "sent" });
  });

  it("the cancel that waits uses its tap, so the tap is not good for anything else", async () => {
    const { c, id } = await booked();
    await pause(env, "all");
    await cancelTable(c, id);
    const [a] = await env.admin.sql<{ used: boolean }[]>`select used_at is not null as used from public.user_approvals where target_id = ${id} and action = 'booking_cancel'`;
    expect(a!.used).toBe(true);
  });

  it("the note comes back as failed while the desk has the booking: it no longer says the venue was told", async () => {
    const { c, id } = await unanswered();
    await takeOver(id);
    await self(c, c.elsewhere);
    const key = (await memory(id)).m.closingNote!.action!.key;
    await env.admin.sql`update public.job_timers set fired_at = now() where target_id = ${id} and kind = 'demo_venue_delivery' and fired_at is null`;
    await env.admin.sql`insert into public.job_timers (kind, target_id, due_at, payload)
      values ('demo_venue_delivery', ${id}, now(), ${env.admin.sql.json({ delivery: { kind: "status", key, status: "failed", at: new Date().toISOString() } })})`;
    await fireNext(id);
    expect(TB.bookingStatus((await memory(id)).m).detail).toMatch(/The venue has not been told\. Call them if they expect you\.$/);
  });
});
