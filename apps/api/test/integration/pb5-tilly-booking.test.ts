/**
 * pb5: Tilly recommends and books, and the booking agent runs end to end on demo venues (F9, F14, F24).
 * On the throw-away database, through the real routes and the real worker. Made-up places and people
 * only; nothing reaches a real venue. No model key: the one reply the rules cannot read is recorded.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Worker } from "../../src/worker/worker";
import { deliverDemo } from "../../src/modules/bookings/agent/jobs";
import { replyModel, setReplyModelForTests } from "../../src/modules/bookings/agent/store";
import { nairobi, signIn, testEnv, type TestEnv } from "../helpers";
import { call, lockedPlan, ok, planStatus, refused, type Crew, type Person } from "../contract/bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());
beforeEach(async () => {
  await env.admin.sql`delete from public.rate_limits`;
});

afterEach(() => {
  vi.useRealTimers();
});

/**
 * The agent sends to a venue only from 09:00 to 21:00 Nairobi (K6; the API's rules do not apply desk hours): at night a
 * first request is queued for 09:00 and a cancel is not sent at all (the organiser is told to call the venue). A test that
 * counts those messages must therefore run inside the window, whatever the real time. Outside 10:00 to 19:00 Nairobi
 * (the margin is for the agent's own timers, which move its clock forward) this moves `Date` (nothing else: no timers)
 * back to 12:00 the same or the day before, never forward, so rows the database stamps with its own clock are never
 * later than the test's clock. While pinned, timers the agent schedules are already due by the database clock, so one
 * worker tick may run more than the one `fireNext` meant; their order is kept.
 */
function inSendingHours() {
  const real = new Date();
  const hour = (real.getUTCHours() + 3) % 24;
  if (hour >= 10 && hour < 19) return;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(real.getTime() - ((hour - 12 + 24) % 24) * 3600_000) });
}

type Script = "confirms" | "counter" | "full" | "asks_name" | "unsure" | "silent";

/** A made-up demo venue: a "(demo)" place on the demo list with its script. */
async function demoVenue(script: Script, name = `Test Rooftop ${randomUUID().slice(0, 6)} (demo)`): Promise<string> {
  const city = await nairobi(env);
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, subcategory, location, city_id, listing_status, price_per_head_minor, currency, booking_method)
    values (${name}, 'drinks', 'Rooftop bar', extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography,
            ${city}, 'live', 180000, 'KES', 'whatsapp') returning id`;
  await env.admin.sql`insert into public.demo_venues (place_id, script, added_by) values (${p!.id}, ${script}, 'script')`;
  return p!.id;
}

const base = (planId: string) => `/plans/${planId}/tilly-booking`;

async function draft(c: Crew, placeId: string, over: Record<string, unknown> = {}) {
  const r = await ok(c.org, "POST", base(c.planId), { placeId, slot: c.slot, partySize: 4, tableName: "Testname", ...over }, 201);
  return r.booking;
}

async function tap(who: Person, action: string, bookingId: string, details: unknown): Promise<string> {
  const r = await ok(who, "POST", "/approvals", { action, targetTable: "bookings", targetId: bookingId, details }, 201);
  return r.approval.id;
}
/** A tap the API would not take, put on record by hand: what the gate does with it is what counts. */
async function onRecord(who: Person, action: string, bookingId: string, details: Record<string, unknown>): Promise<string> {
  const [r] = await env.admin.sql<{ id: string }[]>`
    insert into public.user_approvals (user_id, action, target_table, target_id, details, details_hash, expires_at)
    values (${who.userId}, ${action}, 'bookings', ${bookingId}, ${env.admin.sql.json(details as never)}, '', now() + interval '30 minutes') returning id`;
  return r!.id;
}


/** Sends the draft after the organiser's tap. */
async function send(c: Crew, b: { id: string; approvalDetails: { booking_send: unknown } }) {
  const approvalId = await tap(c.org, "booking_send", b.id, b.approvalDetails.booking_send);
  return (await ok(c.org, "POST", `${base(c.planId)}/${b.id}/send`, { approvalId })).booking;
}

/** Fires this booking's next pending timer (its time has come), through the real worker. Returns its kind, or null. */
async function fireNext(bookingId: string): Promise<string | null> {
  const [t] = await env.admin.sql<{ id: string; kind: string }[]>`select id, kind from public.job_timers
    where target_id = ${bookingId} and fired_at is null and kind in ('booking_agent', 'demo_venue_delivery')
    order by due_at, created_at limit 1`;
  if (!t) return null;
  await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where id = ${t.id}`;
  await new Worker(env.deps).tick();
  return t.kind;
}

/** Fires timers in time order until the booking reaches `state` (or nothing is left). */
async function runUntil(c: Crew, bookingId: string, state: string, max = 30): Promise<{ state: string; status: Record<string, unknown> }> {
  for (let i = 0; i < max; i++) {
    const g = await ok(c.org, "GET", base(c.planId));
    if (g.booking.state === state) return g.booking;
    if (!(await fireNext(bookingId))) return g.booking;
  }
  throw new Error(`did not reach ${state}`);
}

async function rows(bookingId: string) {
  const [r] = await env.admin.sql<{ outbound: number; inbound: number; events: number; sent: number; refused: number }[]>`
    select (select count(*)::int from public.booking_messages where booking_id = ${bookingId} and direction = 'outbound') as outbound,
           (select count(*)::int from public.booking_messages where booking_id = ${bookingId} and direction = 'inbound') as inbound,
           (select count(*)::int from public.booking_events where booking_id = ${bookingId}) as events,
           (select count(*)::int from public.agent_actions where target_id = ${bookingId} and result = 'done') as sent,
           (select count(*)::int from public.agent_actions where target_id = ${bookingId} and result = 'refused') as refused`;
  return r!;
}

describe("who may use Tilly's booking routes", () => {
  it("lists demo venues only; web guests and strangers are kept out", async () => {
    const c = await lockedPlan(env);
    const demo = await demoVenue("confirms");
    const r = await ok(c.org, "GET", "/tilly/booking/places");
    const ids = r.places.map((p: { placeId: string }) => p.placeId);
    expect(ids).toContain(demo);
    expect(ids).not.toContain(c.placeId);
    expect(r.places.every((p: { demo: boolean; name: string }) => p.demo && p.name.endsWith("(demo)"))).toBe(true);
    await refused(c.guest, "GET", "/tilly/booking/places", 403, "guest_not_allowed");
    await refused(c.outsider, "GET", base(c.planId), 404);
    await refused(c.member, "POST", base(c.planId), 403, undefined, { placeId: demo, slot: c.slot, partySize: 4, tableName: "Testname" });
    await refused(c.org, "POST", base(c.planId), 404, undefined, { placeId: c.placeId, slot: c.slot, partySize: 4, tableName: "Testname" });
    await refused(c.org, "POST", base(c.planId), 400, undefined, { placeId: demo, slot: new Date(Date.now() + 3600_000).toISOString(), partySize: 4, tableName: "Testname" });
  });

  it("Tilly suggests and prepares a request, books nothing, and fills the head count from the plan", async () => {
    const c = await lockedPlan(env);
    const demo = await demoVenue("confirms", `Test Skyline ${randomUUID().slice(0, 6)} (demo)`);
    await env.admin.sql`delete from public.demo_venues where place_id <> ${demo}`;
    const before = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.bookings`;
    const s = await ok(c.org, "POST", "/tilly/booking/suggest", { text: "a table tomorrow at 7:30pm", planId: c.planId });
    expect(s.picks[0].placeId).toBe(demo);
    expect(s.needsTap).toBe(true);
    expect(s.draft).toMatchObject({ placeId: demo, partySize: 3 });
    // Guests who are in count too (pf20-fix3).
    await env.admin.sql`insert into public.plan_guests (plan_id, first_name, kind, state, join_approved) values (${c.planId}, 'Made-up One', 'named', 'in', true), (${c.planId}, 'Made-up Two', 'named', 'in', true)`;
    expect((await ok(c.org, "POST", "/tilly/booking/suggest", { text: "a table tomorrow at 7:30pm", planId: c.planId })).draft.partySize).toBe(5);
    expect(s.reply).toContain("Nothing is booked until you do.");
    const after = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.bookings`;
    expect(after[0]!.n).toBe(before[0]!.n);
    await refused(c.outsider, "POST", "/tilly/booking/suggest", 404, undefined, { text: "rooftop for 4", planId: c.planId });
  });
});

describe("the booking agent on demo venues", () => {
  it("confirms: draft, the tap, sent, seen, booked; the group hears; the tap is spent once", async () => {
    const c = await lockedPlan(env);
    const demo = await demoVenue("confirms");
    const d = await draft(c, demo);
    expect(d.status).toMatchObject({ tone: "ready", actions: ["send"] });
    expect(d.approvalDetails.booking_send).toMatchObject({ placeId: demo, partySize: 4, tableName: "Testname" });

    // A member sees the status, never the buttons or what to tap.
    const seen = await ok(c.member, "GET", base(c.planId));
    expect(seen.booking.status.actions).toEqual([]);
    expect(seen.booking.approvalDetails).toBeNull();

    // No tap, or a tap for other details: nothing is sent.
    await refused(c.org, "POST", `${base(c.planId)}/${d.id}/send`, 409, "conflict", { approvalId: randomUUID() });
    // The tap itself is refused since pxL2; one that is on record all the same does not pass the gate.
    const other = { ...d.approvalDetails.booking_send, partySize: 9 };
    await refused(c.org, "POST", "/approvals", 409, "conflict", { action: "booking_send", targetTable: "bookings", targetId: d.id, details: other });
    const wrong = await onRecord(c.org, "booking_send", d.id, other);
    await refused(c.org, "POST", `${base(c.planId)}/${d.id}/send`, 409, "conflict", { approvalId: wrong });
    expect((await rows(d.id)).outbound).toBe(0);

    const approvalId = await tap(c.org, "booking_send", d.id, d.approvalDetails.booking_send);
    const s = (await ok(c.org, "POST", `${base(c.planId)}/${d.id}/send`, { approvalId })).booking;
    expect(["sent", "approved"]).toContain(s.state);
    const [used] = await env.admin.sql<{ usedAt: Date | null }[]>`select used_at from public.user_approvals where id = ${approvalId}`;
    expect(used!.usedAt).not.toBeNull();
    // The same tap again: refused, nothing more sent.
    await refused(c.org, "POST", `${base(c.planId)}/${d.id}/send`, 409, "conflict", { approvalId });

    const end = await runUntil(c, d.id, "confirmed");
    expect(end.state).toBe("confirmed");
    expect(end.status).toMatchObject({ tone: "good", actions: ["cancel"] });
    expect(await planStatus(env, c.planId)).toBe("booked");
    expect(await rows(d.id)).toMatchObject({ outbound: 1, inbound: 1, sent: 1 });
    const [msg] = await env.admin.sql<{ parsedAnswer: string; status: string }[]>`
      select (select parsed_answer from public.booking_messages where booking_id = ${d.id} and direction = 'inbound') as parsed_answer,
             (select status from public.booking_messages where booking_id = ${d.id} and direction = 'outbound') as status`;
    expect(msg).toEqual({ parsedAnswer: "yes", status: "read" });
    const notes = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.notifications
      where type = 'plan_changed' and payload ->> 'planId' = ${c.planId} and payload ->> 'bookingState' = 'confirmed'`;
    expect(notes[0]!.n).toBeGreaterThan(0);
    // The log holds ids and states only: never the venue's words or the name for the table.
    const log = await env.admin.sql<{ detail: unknown }[]>`select detail from public.booking_events where booking_id = ${d.id}`;
    expect(JSON.stringify(log)).not.toMatch(/Testname|booked!/i);
  });

  it("counter: the other time needs its own tap, then books at that time", async () => {
    const c = await lockedPlan(env);
    const d = await draft(c, await demoVenue("counter"));
    await send(c, d);
    const offered = await runUntil(c, d.id, "counter_offered");
    expect(offered.state).toBe("counter_offered");
    const g = (await ok(c.org, "GET", base(c.planId))).booking;
    expect(g.status.actions).toEqual(["accept_counter", "decline_counter", "withdraw"]);
    const details = g.approvalDetails.counter_accept;
    expect(details.slot).toBe(new Date(Date.parse(c.slot) + 90 * 60_000).toISOString());
    // A send tap does not take the other time.
    await refused(c.org, "POST", "/approvals", 409, "conflict", { action: "booking_send", targetTable: "bookings", targetId: d.id, details });
    const sendTap = await onRecord(c.org, "booking_send", d.id, details);
    await refused(c.org, "POST", `${base(c.planId)}/${d.id}/counter`, 409, "conflict", { accept: true, approvalId: sendTap });
    const approvalId = await tap(c.org, "counter_accept", d.id, details);
    await ok(c.org, "POST", `${base(c.planId)}/${d.id}/counter`, { accept: true, approvalId });
    const end = await runUntil(c, d.id, "confirmed");
    expect(end.status).toMatchObject({ confirmed: { slot: details.slot, partySize: 4, by: "venue" } });
    expect((await rows(d.id)).outbound).toBe(2);
  });

  it("full: declined, the plan goes back to locked, and Tilly can try a second place", async () => {
    const c = await lockedPlan(env);
    const d = await draft(c, await demoVenue("full"));
    await send(c, d);
    expect(await planStatus(env, c.planId)).toBe("booking");
    const end = await runUntil(c, d.id, "declined");
    expect(end.status).toMatchObject({ tone: "ended", actions: ["replan"], final: true });
    expect(await planStatus(env, c.planId)).toBe("locked");
    const d2 = await draft(c, await demoVenue("confirms"));
    const [a] = await env.admin.sql<{ attempt: number }[]>`select attempt from public.bookings where id = ${d2.id}`;
    expect(a!.attempt).toBe(2);
  });

  it("asks_name and unsure: Tilly answers from the approved details, asks for a clear yes, and books", async () => {
    const c = await lockedPlan(env);
    const d = await draft(c, await demoVenue("asks_name"));
    await send(c, d);
    expect((await runUntil(c, d.id, "confirmed")).state).toBe("confirmed");
    expect((await rows(d.id)).outbound).toBe(2);

    const c2 = await lockedPlan(env);
    const d2 = await draft(c2, await demoVenue("unsure"));
    await send(c2, d2);
    expect((await runUntil(c2, d2.id, "clarifying")).state).toBe("clarifying");
    const [first] = await env.admin.sql<{ parsedAnswer: string }[]>`select parsed_answer from public.booking_messages
      where booking_id = ${d2.id} and direction = 'inbound' order by created_at limit 1`;
    expect(first!.parsedAnswer).toBe("yes_unsure");
    expect((await runUntil(c2, d2.id, "confirmed")).state).toBe("confirmed");
  });

  it("silent: one nudge, then options; keep waiting once; withdraw sends one closing note", async () => {
    const c = await lockedPlan(env);
    const d = await draft(c, await demoVenue("silent"));
    await send(c, d);
    expect((await runUntil(c, d.id, "no_reply")).state).toBe("no_reply");
    expect((await rows(d.id)).outbound).toBe(2);
    let g = (await ok(c.org, "GET", base(c.planId))).booking;
    expect(g.status.actions).toContain("keep_waiting");
    g = (await ok(c.org, "POST", `${base(c.planId)}/${d.id}/keep-waiting`)).booking;
    expect(g.state).toBe("waiting");
    await refused(c.org, "POST", `${base(c.planId)}/${d.id}/keep-waiting`, 409);
    await refused(c.member, "POST", `${base(c.planId)}/${d.id}/withdraw`, 403);
    g = (await ok(c.org, "POST", `${base(c.planId)}/${d.id}/withdraw`)).booking;
    expect(g.state).toBe("withdrawn");
    expect((await rows(d.id)).outbound).toBe(3);
    expect(await planStatus(env, c.planId)).toBe("locked");
  });

  it("cancel a confirmed table: only with its own tap; the venue is told and the plan goes back", async () => {
    inSendingHours();
    const c = await lockedPlan(env);
    const d = await draft(c, await demoVenue("confirms"));
    await send(c, d);
    await runUntil(c, d.id, "confirmed");
    const g = (await ok(c.org, "GET", base(c.planId))).booking;
    await refused(c.org, "POST", `${base(c.planId)}/${d.id}/cancel`, 409, "conflict", { approvalId: randomUUID() });
    const approvalId = await tap(c.org, "booking_cancel", d.id, g.approvalDetails.booking_cancel);
    const x = (await ok(c.org, "POST", `${base(c.planId)}/${d.id}/cancel`, { approvalId })).booking;
    expect(x.state).toBe("cancelled_by_user");
    expect(await planStatus(env, c.planId)).toBe("locked");
    expect((await rows(d.id)).outbound).toBe(2);
  });

  it("a new draft replaces an unsent one; a live request blocks another", async () => {
    const c = await lockedPlan(env);
    const a = await draft(c, await demoVenue("confirms"));
    const b = await draft(c, await demoVenue("confirms"));
    const [old] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${a.id}`;
    expect(old!.state).toBe("withdrawn");
    await send(c, b);
    await refused(c.org, "POST", base(c.planId), 409, "conflict", { placeId: await demoVenue("confirms"), slot: c.slot, partySize: 4, tableName: "Testname" });
  });

  it("another module moves the booking (a self booking withdraws it): the agent stops and never writes it back", async () => {
    const c = await lockedPlan(env);
    const d = await draft(c, await demoVenue("confirms"));
    await send(c, d);
    // What G4's self booking does to a live request: the row changes, the agent's memory does not.
    await env.admin.sql`update public.bookings set state = 'withdrawn', state_version = state_version + 1 where id = ${d.id}`;
    for (let i = 0; i < 10 && (await fireNext(d.id)); i++);
    const [b] = await env.admin.sql<{ state: string; memoryState: string }[]>`
      select state, agent_memory ->> 'state' as memory_state from public.bookings where id = ${d.id}`;
    expect(b).toEqual({ state: "withdrawn", memoryState: "withdrawn" });
    const [t] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.job_timers where target_id = ${d.id} and fired_at is null`;
    expect(t!.n).toBe(0);
    expect(await planStatus(env, c.planId)).not.toBe("booked");
    expect((await ok(c.org, "GET", base(c.planId))).booking.status.final).toBe(true);
  });

  it("no new draft while the venue may still answer, or before the plan has its pick", async () => {
    const c = await lockedPlan(env);
    const d = await draft(c, await demoVenue("silent"));
    await send(c, d);
    expect((await runUntil(c, d.id, "no_reply")).state).toBe("no_reply");
    await refused(c.org, "POST", base(c.planId), 409, "conflict", { placeId: await demoVenue("confirms"), slot: c.slot, partySize: 4, tableName: "Testname" });
    expect((await ok(c.org, "GET", base(c.planId))).booking.id).toBe(d.id);

    const c2 = await lockedPlan(env);
    await env.admin.sql`update public.plans set status = 'voting' where id = ${c2.planId}`;
    await refused(c2.org, "POST", base(c2.planId), 409, "conflict", { placeId: await demoVenue("confirms"), slot: c2.slot, partySize: 4, tableName: "Testname" });
  });

  it("a demo venue taken off the list mid-booking: the guard stops the next message", async () => {
    inSendingHours();
    const c = await lockedPlan(env);
    const demo = await demoVenue("silent");
    const d = await draft(c, demo);
    await send(c, d);
    await env.admin.sql`delete from public.demo_venues where place_id = ${demo}`;
    await runUntil(c, d.id, "no_reply");
    const r = await rows(d.id);
    expect(r.outbound).toBe(1);
    expect(r.refused).toBeGreaterThan(0);
  });

  it("a repeated demo reply changes nothing", async () => {
    const c = await lockedPlan(env);
    const d = await draft(c, await demoVenue("confirms"));
    await send(c, d);
    await runUntil(c, d.id, "confirmed");
    const [t] = await env.admin.sql<{ id: string }[]>`select id from public.job_timers where target_id = ${d.id}
      and kind = 'demo_venue_delivery' and payload -> 'delivery' ->> 'kind' = 'reply'`;
    const before = await rows(d.id);
    const again = await env.deps.db.service(null, (tx) => deliverDemo(tx, d.id, t!.id));
    expect(again).toEqual({ action: "repeat" });
    expect(await rows(d.id)).toEqual(before);
  });
});

describe("the live reply reader and hosts that have not passed (PF30)", () => {
  /** A free-host chain with a made-up key and nobody on the booking list. No call leaves the server. */
  function liveReaderWithNoPassedHost() {
    setReplyModelForTests(null);
    vi.stubEnv("TILLY_BOOKING_READER", "live");
    vi.stubEnv("TILLY_MODEL_PROVIDER", "openai-compat");
    vi.stubEnv("TILLY_MODEL_CHAIN", "groq");
    vi.stubEnv("GROQ_API_KEY", "made-up-key");
    vi.stubEnv("TILLY_GROQ_MODEL", "made-up-model");
    vi.stubEnv("TILLY_BOOKING_HOSTS", "");
  }
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    setReplyModelForTests(null);
  });

  it("is built once, so what the chain learns about a host is kept", () => {
    liveReaderWithNoPassedHost();
    expect(replyModel()).toBe(replyModel());
  });

  it("keeps a reply it cannot read as unread, asks the desk, sends nothing back, and calls no host", async () => {
    liveReaderWithNoPassedHost();
    const fetched = vi.spyOn(globalThis, "fetch");
    const c = await lockedPlan(env);
    const d = await draft(c, await demoVenue("unsure"));
    await send(c, d);
    const inbound = async () => (await env.admin.sql<{ parsedAnswer: string | null }[]>`select parsed_answer from public.booking_messages
      where booking_id = ${d.id} and direction = 'inbound'`).map((m) => m.parsedAnswer);
    const outbound = async () => (await env.admin.sql`select 1 from public.booking_messages where booking_id = ${d.id} and direction = 'outbound'`).length;
    for (let i = 0; i < 8 && !(await inbound()).length; i++) await fireNext(d.id);
    // Nobody has read it: it may be a stop, so it is not "unclear", and the venue is not written to.
    expect(await inbound()).toEqual([null]);
    expect(await outbound()).toBe(1);
    expect(await env.admin.sql`select 1 from public.booking_handoffs where booking_id = ${d.id} and asked_at is not null`).toHaveLength(1);
    for (let i = 0; i < 4; i++) await fireNext(d.id);
    expect(await inbound()).toEqual([null]);
    expect(await outbound()).toBe(1);
    expect(fetched).not.toHaveBeenCalled();
  });
});

describe("the database keeps the agent on demo venues", () => {
  it("refuses an agent booking at a real place", async () => {
    const c = await lockedPlan(env);
    const someone = await signIn(env);
    await expect(env.admin.sql`insert into public.bookings (plan_id, place_id, requested_by, attempt, route, requested_slot, party_size, code, agent_memory)
      values (${c.planId}, ${c.placeId}, ${someone.userId}, 1, 'whatsapp', now() + interval '1 day', 4, 'TNL-PB5X01', '{}')`).rejects.toThrow(/demo venues only/);
    const r = await call(c.org, "GET", base(c.planId));
    expect(r.json.booking).toBeNull();
  });
});
