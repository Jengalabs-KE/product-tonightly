/**
 * pf25: booking hand-offs. A person on the desk takes over from the booking agent, a new organiser
 * takes over from the one who left, and the organiser is told. On the throw-away database, through
 * the real routes, the real worker and the desk's own SQL actions. Made-up places and people only;
 * the venue is a demo venue with a script, so nothing reaches anyone.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Worker } from "../../src/worker/worker";
import { nairobi, signIn, testEnv, type TestEnv } from "../helpers";
import { call, lockedPlan, ok, planStatus, refused, type Crew, type Person } from "../contract/bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());
beforeEach(async () => {
  await env.admin.sql`delete from public.rate_limits`;
  inSendingHours();
});
afterEach(() => {
  vi.useRealTimers();
});

/** The agent sends only from 09:00 to 21:00 Nairobi (see pb5's tests): move `Date` back into the day. */
function inSendingHours() {
  const real = new Date();
  const hour = (real.getUTCHours() + 3) % 24;
  if (hour >= 10 && hour < 19) return;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(real.getTime() - ((hour - 12 + 24) % 24) * 3600_000) });
}

type Script = "confirms" | "silent" | "counter" | "full" | "asks_name";
const NEW_NAME = "Newlead";

async function demoVenue(script: Script): Promise<string> {
  const city = await nairobi(env);
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, subcategory, location, city_id, listing_status, price_per_head_minor, currency, booking_method)
    values (${`Test Terrace ${randomUUID().slice(0, 6)} (demo)`}, 'drinks', 'Rooftop bar',
            extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography, ${city}, 'live', 180000, 'KES', 'whatsapp')
    returning id`;
  await env.admin.sql`insert into public.demo_venues (place_id, script, added_by) values (${p!.id}, ${script}, 'script')`;
  return p!.id;
}

const base = (planId: string) => `/plans/${planId}/tilly-booking`;

async function crew(): Promise<Crew> {
  const c = await lockedPlan(env);
  await c.member.client.call("updateMe", { body: { firstName: NEW_NAME } });
  return c;
}

async function draft(c: Crew, script: Script = "silent") {
  const placeId = await demoVenue(script);
  return (await ok(c.org, "POST", base(c.planId), { placeId, slot: c.slot, partySize: 4, tableName: "Oldname" }, 201)).booking;
}

async function tap(who: Person, action: string, bookingId: string, details: unknown): Promise<string> {
  return (await ok(who, "POST", "/approvals", { action, targetTable: "bookings", targetId: bookingId, details }, 201)).approval.id;
}

/** A request that has gone out to the demo venue. */
async function sent(c: Crew, script: Script = "silent"): Promise<string> {
  const d = await draft(c, script);
  const approvalId = await tap(c.org, "booking_send", d.id, d.approvalDetails.booking_send);
  await ok(c.org, "POST", `${base(c.planId)}/${d.id}/send`, { approvalId });
  return d.id;
}

const get = async (who: Person, planId: string) => (await ok(who, "GET", base(planId))).booking;
const leave = (w: Person, planId: string) => w.client.call("removeMember", { params: { planId, userId: w.userId } });

/** Fires this booking's next pending timer through the real worker. Returns its kind, or null. */
async function fireNext(bookingId: string, only?: string): Promise<string | null> {
  const [t] = await env.admin.sql<{ id: string; kind: string }[]>`select id, kind from public.job_timers
    where target_id = ${bookingId} and fired_at is null and kind in ('booking_agent', 'demo_venue_delivery')
      ${only ? env.admin.sql`and payload ->> 'kind' = ${only}` : env.admin.sql``}
    order by due_at, created_at limit 1`;
  if (!t) return null;
  await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where id = ${t.id}`;
  await new Worker(env.deps).tick();
  return t.kind;
}

/** Every venue answer and agent timer before the table, in order. */
async function drain(bookingId: string): Promise<void> {
  for (let i = 0; i < 20; i++) {
    const [t] = await env.admin.sql<{ id: string }[]>`select id from public.job_timers
      where target_id = ${bookingId} and fired_at is null
        and (kind = 'demo_venue_delivery' or (kind = 'booking_agent' and payload ->> 'kind' not in ('hard_stop', 'complete')))
      order by due_at, created_at limit 1`;
    if (!t) return;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where id = ${t.id}`;
    await new Worker(env.deps).tick();
  }
  throw new Error("timers did not run out");
}

// ---------- the desk, through its own SQL actions (the console's runner calls these) ----------

async function staff(): Promise<string> {
  const s = await signIn(env);
  await env.admin.sql`insert into public.staff_roles (user_id, role) values (${s.userId}, 'ops')`;
  return s.userId;
}
const versionOf = async (id: string) =>
  (await env.admin.sql<{ v: number }[]>`select state_version as v from public.bookings where id = ${id}`)[0]!.v;
const takeOver = async (who: string, id: string, v?: number) =>
  env.admin.sql`select private.admin_booking_take_over(${who}, ${id}, ${v ?? (await versionOf(id))})`;
const release = async (who: string, id: string) =>
  env.admin.sql`select private.admin_booking_release(${who}, ${id}, ${await versionOf(id)})`;
async function resolve(who: string, id: string, outcome: "confirm" | "decline" | "needs_info", v?: number, note = "Rang the venue (made up)") {
  const version = v ?? (await versionOf(id));
  return env.admin.sql`select private.admin_booking_resolve(${who}, ${id}, ${outcome}, ${version},
    case when ${outcome} = 'confirm' then (select requested_slot from public.bookings where id = ${id}) end, ${note})`;
}

async function row(id: string) {
  const [r] = await env.admin.sql<{ state: string; confirmedBy: string | null; tableName: string; holder: string | null; nameChangeDue: boolean | null }[]>`
    select b.state, b.confirmed_by, b.table_name, h.holder, h.name_change_due
      from public.bookings b left join public.booking_handoffs h on h.booking_id = b.id where b.id = ${id}`;
  return r!;
}

/** The hand-off notices a person has, oldest first. */
const notices = async (who: Person) =>
  (await env.admin.sql<{ h: string }[]>`select payload ->> 'handoff' as h from public.notifications
     where user_id = ${who.userId} and type = 'plan_booking_handoff' order by created_at, id`).map((r) => r.h);

const count = async (query: Promise<{ n: number }[]>) => (await query)[0]!.n;
const outbound = (id: string) =>
  count(env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.booking_messages where booking_id = ${id} and direction = 'outbound'`);
const refusedSends = (id: string) =>
  count(env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.agent_actions where target_id = ${id} and result = 'refused'`);

describe("a person on the desk takes over from the booking agent", () => {
  it("normal: the agent stops, the organiser is told, and only the desk's venue yes confirms", async () => {
    const c = await crew();
    const id = await sent(c, "confirms");
    const ops = await staff();
    await takeOver(ops, id);
    expect((await row(id)).holder).toBe(ops);
    expect(await notices(c.org)).toEqual(["desk"]);

    const org = await get(c.org, c.planId);
    expect(org.handoff).toMatchObject({ withDesk: true, nameChange: null });
    expect(org.status).toMatchObject({ headline: "Our desk has this booking", actions: ["withdraw"] });
    expect(org.approvalDetails).toBeNull();
    const friend = await get(c.member, c.planId);
    expect(friend.status.actions).toEqual([]);
    expect(friend.handoff.line).toMatch(/Nothing is booked until the venue says yes/);
    // Two people never act on one booking: the organiser's agent buttons are refused.
    await refused(c.org, "POST", `${base(c.planId)}/${id}/keep-waiting`, 409, "conflict");

    // The venue's scripted yes arrives. The agent keeps it for the desk and confirms nothing.
    await drain(id);
    expect((await row(id)).state).not.toBe("confirmed");
    expect(await outbound(id)).toBe(1);
    expect(await planStatus(env, c.planId)).toBe("booking");

    await resolve(ops, id, "confirm");
    expect(await row(id)).toMatchObject({ state: "confirmed", confirmedBy: "human", holder: null });
    expect(await planStatus(env, c.planId)).toBe("booked");
    const done = await get(c.org, c.planId);
    expect(done.status).toMatchObject({ tone: "good", actions: ["cancel"] });
    expect(done.status.detail).toMatch(/Our desk got a yes/);
    expect(done.handoff).toBeNull();
    expect(await notices(c.org)).toEqual(["desk", "desk_confirmed"]);
    const friends = await env.admin.sql`select 1 from public.notifications where user_id = ${c.member.userId} and type = 'plan_changed'
      and payload ->> 'bookingState' = 'confirmed'`;
    expect(friends).toHaveLength(1);
    // The agent carries on from the desk's answer: the organiser can cancel with their own tap.
    const approvalId = await tap(c.org, "booking_cancel", id, done.approvalDetails.booking_cancel);
    expect((await ok(c.org, "POST", `${base(c.planId)}/${id}/cancel`, { approvalId })).booking.state).toBe("cancelled_by_user");
  });

  it("a table the desk confirmed closes after the night, like any other", async () => {
    const c = await crew();
    const id = await sent(c);
    const ops = await staff();
    await takeOver(ops, id);
    await resolve(ops, id, "confirm");
    expect(await fireNext(id, "complete")).toBe("booking_agent");
    expect((await row(id)).state).toBe("completed");
  });

  it("the desk's no sends the plan back; its question reaches the organiser only", async () => {
    const c = await crew();
    const id = await sent(c);
    const ops = await staff();
    await takeOver(ops, id);
    await resolve(ops, id, "needs_info", undefined, "Is a high chair needed?");
    expect((await get(c.org, c.planId)).handoff.line).toBe("Our desk asks: Is a high chair needed?");
    expect((await get(c.member, c.planId)).handoff.line).not.toMatch(/high chair/);
    expect((await row(id)).holder).toBe(ops);
    await resolve(ops, id, "decline");
    expect(await row(id)).toMatchObject({ state: "declined", holder: null });
    expect(await planStatus(env, c.planId)).toBe("locked");
    expect(await notices(c.org)).toEqual(["desk", "desk_question", "desk_declined"]);
    expect((await get(c.org, c.planId)).status.actions).toContain("replan");
  });

  it("a booking the desk forgets still ends at the hard stop, and the organiser is told", async () => {
    const c = await crew();
    const id = await sent(c);
    await takeOver(await staff(), id);
    expect(await fireNext(id, "hard_stop")).toBe("booking_agent");
    expect(await row(id)).toMatchObject({ state: "expired", holder: null });
    expect(await notices(c.org)).toEqual(["desk", "desk_expired"]);
  });

  it("put back: another person can take it, the agent stays off", async () => {
    const c = await crew();
    const id = await sent(c);
    const [first, second] = [await staff(), await staff()];
    await takeOver(first, id);
    await expect(release(second, id)).rejects.toThrow(/someone else/);
    await release(first, id);
    await takeOver(second, id);
    expect((await row(id)).holder).toBe(second);
    await drain(id);
    expect(await outbound(id)).toBe(1);
  });

  it("race: two people take it at once, one gets it; only that person can resolve it", async () => {
    const c = await crew();
    const id = await sent(c);
    const [a, b] = [await staff(), await staff()];
    const v = await versionOf(id);
    const both = await Promise.allSettled([takeOver(a, id, v), takeOver(b, id, v)]);
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const holder = (await row(id)).holder!;
    expect([a, b]).toContain(holder);
    await expect(resolve(holder === a ? b : a, id, "decline")).rejects.toThrow(/someone else on the desk/);
    await expect(takeOver(holder === a ? b : a, id)).rejects.toThrow(/someone else on the desk/);
    expect(await notices(c.org)).toEqual(["desk"]);
  });

  it("race: the desk confirms while the organiser withdraws; exactly one of them happens", async () => {
    for (let i = 0; i < 3; i++) {
      const c = await crew();
      const id = await sent(c);
      const ops = await staff();
      await takeOver(ops, id);
      const [desk, organiser] = await Promise.allSettled([
        resolve(ops, id, "confirm", await versionOf(id)),
        call(c.org, "POST", `${base(c.planId)}/${id}/withdraw`),
      ]);
      const state = (await row(id)).state;
      const withdrew = organiser.status === "fulfilled" && organiser.value.status === 200;
      expect(desk.status === "fulfilled").not.toBe(withdrew);
      expect(state).toBe(withdrew ? "withdrawn" : "confirmed");
      expect(await planStatus(env, c.planId)).toBe(withdrew ? "locked" : "booked");
      expect((await get(c.org, c.planId)).state).toBe(state);
    }
  });

  it("cancelled plan: nothing to take over, no confirming, and no notice", async () => {
    const c = await crew();
    const free = await sent(c);
    const ops = await staff();
    await env.admin.sql`update public.plans set status = 'cancelled' where id = ${c.planId}`;
    await expect(takeOver(ops, free)).rejects.toThrow(/called off or over/);
    await expect(resolve(ops, free, "confirm")).rejects.toThrow();
    expect((await row(free)).state).not.toBe("confirmed");

    // Taken over first, cancelled after: still no confirm; a no closes it without telling anyone.
    const d = await crew();
    const id = await sent(d);
    await takeOver(ops, id);
    await env.admin.sql`update public.plans set status = 'cancelled' where id = ${d.planId}`;
    await expect(resolve(ops, id, "confirm")).rejects.toThrow(/called off or over/);
    await expect(resolve(ops, id, "needs_info")).rejects.toThrow(/called off or over/);
    await resolve(ops, id, "decline");
    expect(await row(id)).toMatchObject({ state: "declined", holder: null });
    expect(await planStatus(env, d.planId)).toBe("cancelled");
    expect(await notices(d.org)).toEqual(["desk"]);
  });
});

describe("a new organiser takes over a booking", () => {
  it("normal: they are told, the agent answers to them, and they give the venue their name", async () => {
    const c = await crew();
    const id = await sent(c, "confirms");
    await leave(c.org, c.planId);
    expect(await notices(c.member)).toEqual(["you_organise"]);
    const mine = await get(c.member, c.planId);
    expect(mine.status.actions).toContain("withdraw");
    expect(mine.handoff).toMatchObject({ withDesk: false, nameChange: { name: NEW_NAME } });
    expect(mine.handoff.nameChange.messageToSend).toContain(`put it under ${NEW_NAME}`);
    // Not booked: the venue has not said yes yet.
    expect((await row(id)).state).not.toBe("confirmed");

    await drain(id);
    expect((await row(id)).state).toBe("confirmed");
    expect(await refusedSends(id)).toBe(0);

    await ok(c.member, "POST", `/plans/${c.planId}/bookings/${id}/name-told`);
    expect(await row(id)).toMatchObject({ tableName: NEW_NAME, nameChangeDue: false });
    const after = await get(c.member, c.planId);
    expect(after.handoff).toBeNull();
    await refused(c.member, "POST", `/plans/${c.planId}/bookings/${id}/name-told`, 409, "conflict");
    // Their own tap now cancels; before pf25 it was refused as the wrong person.
    const approvalId = await tap(c.member, "booking_cancel", id, after.approvalDetails.booking_cancel);
    expect((await ok(c.member, "POST", `${base(c.planId)}/${id}/cancel`, { approvalId })).booking.state).toBe("cancelled_by_user");
  });

  it("the agent's follow-up still goes out under the tap the old organiser already gave", async () => {
    const c = await crew();
    const id = await sent(c, "silent");
    await leave(c.org, c.planId);
    await drain(id);
    expect(await outbound(id)).toBe(2);
    expect(await refusedSends(id)).toBe(0);
    expect((await row(id)).state).toBe("no_reply");
  });

  it("a request not sent yet goes under the new organiser's name, for their tap", async () => {
    const c = await crew();
    const d = await draft(c);
    await leave(c.org, c.planId);
    const mine = await get(c.member, c.planId);
    expect(mine.approvalDetails.booking_send.tableName).toBe(NEW_NAME);
    expect((await row(d.id)).nameChangeDue ?? false).toBe(false);
    const approvalId = await tap(c.member, "booking_send", d.id, mine.approvalDetails.booking_send);
    await ok(c.member, "POST", `${base(c.planId)}/${d.id}/send`, { approvalId });
    expect(await outbound(d.id)).toBe(1);
  });

  it("race: the organiser leaves while the desk takes the booking over; both hand-offs hold", async () => {
    for (let i = 0; i < 3; i++) {
      const c = await crew();
      const id = await sent(c);
      const ops = await staff();
      const [left, took] = await Promise.allSettled([leave(c.org, c.planId), takeOver(ops, id, await versionOf(id))]);
      expect(left.status).toBe("fulfilled");
      expect(took.status).toBe("fulfilled");
      expect((await row(id)).holder).toBe(ops);
      const mine = await get(c.member, c.planId);
      expect(mine.handoff).toMatchObject({ withDesk: true, nameChange: { name: NEW_NAME } });
      expect(mine.status.actions).toEqual(["withdraw"]);
      expect(await notices(c.member)).toContain("you_organise");
    }
  });

  it("race: two taps on the name change at once; one counts", async () => {
    const c = await crew();
    const id = await sent(c);
    await leave(c.org, c.planId);
    const path = `/plans/${c.planId}/bookings/${id}/name-told`;
    const both = await Promise.all([call(c.member, "POST", path), call(c.member, "POST", path)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const logs = await env.admin.sql`select 1 from public.booking_events where booking_id = ${id} and detail ->> 'what' = 'name_change_told'`;
    expect(logs).toHaveLength(1);
  });

  it("cancelled plan: no notice, no name to give, and the tap is refused", async () => {
    const c = await crew();
    const id = await sent(c);
    await env.admin.sql`update public.plans set status = 'cancelled' where id = ${c.planId}`;
    await leave(c.org, c.planId);
    expect(await notices(c.member)).toEqual([]);
    expect((await get(c.member, c.planId)).handoff).toBeNull();
    await refused(c.member, "POST", `/plans/${c.planId}/bookings/${id}/name-told`, 409, "plan_closed");
    expect((await row(id)).state).not.toBe("confirmed");
  });

  it("cancelled because nobody is left: the open request is withdrawn, never left or confirmed", async () => {
    const c = await crew();
    const id = await sent(c, "confirms");
    // The organiser is the only account left in the plan.
    await env.admin.sql`delete from public.plan_members where plan_id = ${c.planId} and user_id <> ${c.org.userId}`;
    await leave(c.org, c.planId);
    expect(await planStatus(env, c.planId)).toBe("cancelled");
    expect((await row(id)).state).toBe("withdrawn");
    await drain(id);
    expect((await row(id)).state).toBe("withdrawn");
    expect(await refusedSends(id)).toBe(0);
  });
});

// ---------- pf25 fix round 1 (.review/pf25-r1.md) ----------

/** 07:00 Nairobi: before the agent's sending hours, so a tapped request waits for 9am. */
function beforeSendingHours() {
  const real = new Date();
  const hour = (real.getUTCHours() + 3) % 24;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(real.getTime() - ((hour - 7 + 24) % 24) * 3600_000) });
}

/** A request the organiser tapped before 9am: approved, nothing sent yet. */
async function queued(c: Crew): Promise<{ id: string; placeId: string }> {
  beforeSendingHours();
  const d = await draft(c);
  const approvalId = await tap(c.org, "booking_send", d.id, d.approvalDetails.booking_send);
  await ok(c.org, "POST", `${base(c.planId)}/${d.id}/send`, { approvalId });
  expect((await row(d.id)).state).toBe("approved");
  return { id: d.id, placeId: d.placeId };
}

/** The queued request fails at 9am: the venue has left the list. */
async function failedToSend(c: Crew): Promise<string> {
  const q = await queued(c);
  await env.admin.sql`delete from public.demo_venues where place_id = ${q.placeId}`;
  await fireNext(q.id, "queued_send");
  expect((await row(q.id)).state).toBe("send_failed");
  return q.id;
}

const whats = async (id: string) =>
  (await env.admin.sql<{ w: string }[]>`select detail ->> 'what' as w from public.booking_events where booking_id = ${id} order by seq`).map((r) => r.w);

/** Only what the demo venue sends back: the agent's own timers (a counter's hold) do not run. */
async function venueAnswers(bookingId: string): Promise<void> {
  for (let i = 0; i < 10; i++) if (!(await fireDelivery(bookingId))) return;
}
async function fireDelivery(bookingId: string): Promise<boolean> {
  const [t] = await env.admin.sql<{ id: string }[]>`select id from public.job_timers
    where target_id = ${bookingId} and fired_at is null and kind = 'demo_venue_delivery' order by due_at, created_at limit 1`;
  if (!t) return false;
  await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where id = ${t.id}`;
  await new Worker(env.deps).tick();
  return true;
}

/** A reply from the venue with these words, brought in by the worker. */
async function venueSays(id: string, text: string): Promise<void> {
  const delivery = { kind: "reply", at: new Date().toISOString(), messageId: `test:${randomUUID()}`, text };
  await env.admin.sql`insert into public.job_timers (kind, target_id, due_at, payload)
    values ('demo_venue_delivery', ${id}, now() - interval '1 second', ${env.admin.sql.json({ delivery })})`;
  await new Worker(env.deps).tick();
}

describe("pf25 fix 1: the venue's reply kept for the desk is seen", () => {
  it("logs one row, and at the hard stop a kept yes is not called unconfirmed", async () => {
    const c = await crew();
    const id = await sent(c, "confirms");
    await takeOver(await staff(), id);
    await drain(id);
    expect((await whats(id)).filter((w) => w === "venue_reply_kept")).toHaveLength(1);
    await fireNext(id, "hard_stop");
    expect((await row(id)).state).toBe("expired");
    expect(await notices(c.org)).toEqual(["desk", "desk_expired_yes"]);
  });

  it("a kept no is still a table not confirmed", async () => {
    const c = await crew();
    const id = await sent(c, "full");
    await takeOver(await staff(), id);
    await drain(id);
    expect((await whats(id)).filter((w) => w === "venue_reply_kept")).toHaveLength(1);
    await fireNext(id, "hard_stop");
    expect(await notices(c.org)).toEqual(["desk", "desk_expired"]);
  });
});

describe("pf25 fix 2: put back does not start the agent again", () => {
  it("the venue's question is kept, not answered", async () => {
    const c = await crew();
    const id = await sent(c, "asks_name");
    const ops = await staff();
    await takeOver(ops, id);
    await release(ops, id);
    await drain(id);
    expect(await outbound(id)).toBe(1);
    expect((await row(id)).state).not.toBe("confirmed");
    const mine = await get(c.org, c.planId);
    expect(mine.handoff).toMatchObject({ withDesk: true });
    expect(mine.status.headline).toBe("Our desk has this booking");
  });

  it("the organiser cannot take the venue's other time", async () => {
    const c = await crew();
    const id = await sent(c, "counter");
    await venueAnswers(id);
    const offered = await get(c.org, c.planId);
    expect(offered.state).toBe("counter_offered");
    const ops = await staff();
    await takeOver(ops, id);
    await release(ops, id);
    const approvalId = await tap(c.org, "counter_accept", id, offered.approvalDetails.counter_accept);
    const before = await outbound(id);
    await refused(c.org, "POST", `${base(c.planId)}/${id}/counter`, 409, "conflict", { accept: true, approvalId });
    expect(await outbound(id)).toBe(before);
    expect((await get(c.org, c.planId)).status.actions).toEqual(["withdraw"]);
  });

  it("a request queued for the morning is shown as with the desk", async () => {
    const c = await crew();
    const { id } = await queued(c);
    const ops = await staff();
    await takeOver(ops, id);
    await release(ops, id);
    const mine = await get(c.org, c.planId);
    expect(mine.status.headline).toBe("Our desk has this booking");
    expect(await outbound(id)).toBe(0);
  });
});

describe("pf25 fix 3: the desk confirms only the plan it was asked for", () => {
  it("not while the group is voting again", async () => {
    const c = await crew();
    const id = await sent(c);
    await drain(id);
    const ops = await staff();
    await takeOver(ops, id);
    await env.admin.sql`update public.plans set status = 'voting' where id = ${c.planId}`;
    await expect(resolve(ops, id, "confirm")).rejects.toThrow(/voting again/);
    await expect(resolve(ops, id, "needs_info")).rejects.toThrow(/voting again/);
    expect((await row(id)).state).toBe("no_reply");
    expect(await notices(c.org)).toEqual(["desk"]);
    await resolve(ops, id, "decline");
    expect((await row(id)).state).toBe("declined");
  });

  it("not after the plan moved to another day", async () => {
    const c = await crew();
    const id = await sent(c);
    await drain(id);
    const ops = await staff();
    await takeOver(ops, id);
    await env.admin.sql`update public.plans set plan_date = plan_date + 7,
      proposed_window = tstzrange(lower(proposed_window) + interval '7 days', upper(proposed_window) + interval '7 days', '[)'),
      agreed_window = null where id = ${c.planId}`;
    await expect(resolve(ops, id, "confirm")).rejects.toThrow(/place or time changed/);
    await expect(resolve(ops, id, "needs_info")).rejects.toThrow(/place or time changed/);
    expect((await row(id)).state).toBe("no_reply");
  });
});

describe("pf25 fix 4: a held booking that failed to send still ends", () => {
  it("gets a hard stop on take-over, ends at it, and the organiser is told", async () => {
    const c = await crew();
    const id = await failedToSend(c);
    const ops = await staff();
    await takeOver(ops, id);
    await release(ops, id);
    await takeOver(ops, id);
    expect(await fireNext(id, "hard_stop")).toBe("booking_agent");
    expect(await row(id)).toMatchObject({ state: "expired", holder: null });
    expect(await planStatus(env, c.planId)).toBe("locked");
    expect(await notices(c.org)).toEqual(["desk", "desk", "desk_expired"]);
    expect(await fireNext(id, "hard_stop")).toBeNull();
  });

  it("ending the failed one leaves a newer request's plan alone", async () => {
    const c = await crew();
    const failed = await failedToSend(c);
    vi.useRealTimers();
    inSendingHours();
    // The newer request goes out first: none can start once the desk has the failed one (pxagent).
    const next = await sent(c);
    await takeOver(await staff(), failed);
    // Park the new request's own timers, so this tick runs the old one's hard stop and nothing else.
    await env.admin.sql`update public.job_timers set due_at = now() + interval '1 day' where target_id = ${next} and fired_at is null`;
    await fireNext(failed, "hard_stop");
    expect((await row(next)).state).toBe("sent");
    expect((await row(failed)).state).toBe("expired");
    expect(await planStatus(env, c.planId)).toBe("booking");
  });

  it("cannot be taken over after the hard stop", async () => {
    const c = await crew();
    const id = await failedToSend(c);
    await env.admin.sql`update public.bookings set hard_stop_at = now() - interval '1 minute' where id = ${id}`;
    await expect(takeOver(await staff(), id)).rejects.toThrow(/hard stop/);
    expect((await row(id)).holder).toBeNull();
  });
});

describe("pf25 fix 5: no table is confirmed under the old name with nobody told", () => {
  it("no reply: the new organiser gets the words, and keeps them when the desk confirms", async () => {
    const c = await crew();
    const id = await sent(c);
    await drain(id);
    await leave(c.org, c.planId);
    expect((await get(c.member, c.planId)).handoff?.nameChange).toMatchObject({ name: NEW_NAME });
    const ops = await staff();
    await takeOver(ops, id);
    await resolve(ops, id, "confirm");
    expect(await row(id)).toMatchObject({ state: "confirmed", nameChangeDue: true });
    expect((await get(c.member, c.planId)).handoff?.nameChange).toMatchObject({ name: NEW_NAME });
  });

  it("send failed, with the desk: the same", async () => {
    const c = await crew();
    const id = await failedToSend(c);
    const ops = await staff();
    await takeOver(ops, id);
    await leave(c.org, c.planId);
    await resolve(ops, id, "confirm");
    expect(await row(id)).toMatchObject({ state: "confirmed", nameChangeDue: true });
    expect((await get(c.member, c.planId)).handoff?.nameChange).toMatchObject({ name: NEW_NAME });
  });
});

describe("pf25 small fixes", () => {
  it("a queued request goes under the new organiser's name, with nothing to tell the venue", async () => {
    const c = await crew();
    const { id } = await queued(c);
    await leave(c.org, c.planId);
    expect(await row(id)).toMatchObject({ tableName: NEW_NAME, nameChangeDue: null });
    expect((await get(c.member, c.planId)).handoff).toBeNull();
  });

  it("the organiser can call the venue about the desk's question, and the desk can ask another", async () => {
    const c = await crew();
    const id = await sent(c);
    const ops = await staff();
    await takeOver(ops, id);
    await resolve(ops, id, "needs_info", undefined, "They can do 9pm. Take it?");
    expect((await get(c.org, c.planId)).status.actions).toEqual(["call_yourself", "withdraw"]);
    expect((await get(c.member, c.planId)).status.actions).toEqual([]);
    await resolve(ops, id, "needs_info", undefined, "Is 9:30pm fine instead?");
    expect((await get(c.org, c.planId)).handoff.line).toBe("Our desk asks: Is 9:30pm fine instead?");
    expect(await notices(c.org)).toEqual(["desk", "desk_question", "desk_question"]);
  });

  it("a counter-offer the desk holds is not sent to old screens as one to answer", async () => {
    const c = await crew();
    const id = await sent(c, "counter");
    await venueAnswers(id);
    await takeOver(await staff(), id);
    expect((await get(c.org, c.planId)).state).toBe("human_review");
  });

  it("a venue's STOP while the desk holds the booking is told to the organiser", async () => {
    const c = await crew();
    const id = await sent(c);
    await takeOver(await staff(), id);
    await venueSays(id, "STOP");
    expect((await row(id)).state).toBe("venue_opted_out");
    expect(await notices(c.org)).toEqual(["desk", "desk_venue_stop"]);
  });
});

// ---------- pf25 fix 2 (.review/pf25-c1.md) ----------

const hardStops = (id: string) =>
  count(env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.job_timers
    where target_id = ${id} and fired_at is null and payload ->> 'kind' = 'hard_stop'`);

describe("pf25 check 1: asking the organiser without a take-over still ends", () => {
  it("a failed send gets a hard stop, ends at it, and the organiser is told", async () => {
    const c = await crew();
    const id = await failedToSend(c);
    const ops = await staff();
    await resolve(ops, id, "needs_info", undefined, "Is a high chair needed?");
    expect(await hardStops(id)).toBe(1);
    await release(ops, id);
    await takeOver(ops, id);
    expect(await hardStops(id)).toBe(1);
    expect(await fireNext(id, "hard_stop")).toBe("booking_agent");
    expect(await row(id)).toMatchObject({ state: "expired", holder: null });
    expect(await planStatus(env, c.planId)).toBe("locked");
    expect(await notices(c.org)).toEqual(["desk_question", "desk", "desk_expired"]);
    expect(await outbound(id)).toBe(0);
  });
});

/** The plan has moved since the request: the desk may only close it. */
async function onlyNo(ops: string, c: Crew, id: string): Promise<void> {
  await expect(resolve(ops, id, "confirm")).rejects.toThrow(/place or time changed/);
  await expect(resolve(ops, id, "needs_info")).rejects.toThrow(/place or time changed/);
  expect((await row(id)).state).toBe("no_reply");
  expect(await planStatus(env, c.planId)).toBe("locked");
  await resolve(ops, id, "decline");
  expect((await row(id)).state).toBe("declined");
}

describe("pf25 check 2: the desk does not confirm a table the plan has moved away from", () => {
  /** The group's pick: a pitch for a made-up place, decided. */
  async function pick(c: Crew): Promise<void> {
    const place = await demoVenue("silent");
    const [p] = await env.admin.sql<{ id: string }[]>`insert into public.pitches (plan_id, place_id) values (${c.planId}, ${place}) returning id`;
    await env.admin.sql`update public.plans set decided_pitch_id = ${p!.id} where id = ${c.planId}`;
  }

  async function held(): Promise<{ c: Crew; id: string; ops: string }> {
    const c = await crew();
    await pick(c);
    const id = await sent(c);
    await drain(id);
    const ops = await staff();
    await takeOver(ops, id);
    return { c, id, ops };
  }

  it("another place", async () => {
    const { c, id, ops } = await held();
    await pick(c);
    await onlyNo(ops, c, id);
  });

  it("another time the same day", async () => {
    const { c, id, ops } = await held();
    await env.admin.sql`update public.plans set
      proposed_window = tstzrange(lower(proposed_window) + interval '2 hours', upper(proposed_window) + interval '2 hours', '[)'),
      agreed_window = case when agreed_window is null then null
        else tstzrange(lower(agreed_window) + interval '2 hours', upper(agreed_window) + interval '2 hours', '[)') end
      where id = ${c.planId}`;
    await onlyNo(ops, c, id);
  });

  it("a request for another day than the plan's is still good while the plan stays put", async () => {
    const c = await crew();
    const id = await sent({ ...c, slot: new Date(new Date(c.slot).getTime() + 7 * 24 * 3600_000).toISOString() });
    const ops = await staff();
    await takeOver(ops, id);
    await resolve(ops, id, "confirm");
    expect((await row(id)).state).toBe("confirmed");
  });
});

describe("pf25 check, small fixes", () => {
  it("a failed send goes under the new organiser's name, with nothing to tell the venue", async () => {
    const c = await crew();
    const id = await failedToSend(c);
    await leave(c.org, c.planId);
    expect(await row(id)).toMatchObject({ tableName: NEW_NAME, nameChangeDue: null });
    expect((await get(c.member, c.planId)).handoff).toBeNull();
    const lines = await env.admin.sql`select 1 from public.plan_changes where plan_id = ${c.planId} and what = 'booking'`;
    expect(lines).toHaveLength(0);
  });

  it("a waiting request the desk holds keeps the old name and is flagged", async () => {
    const c = await crew();
    const { id } = await queued(c);
    const ops = await staff();
    await takeOver(ops, id);
    await leave(c.org, c.planId);
    expect(await row(id)).toMatchObject({ tableName: "Oldname", nameChangeDue: true });
    expect((await get(c.member, c.planId)).handoff?.nameChange).toMatchObject({ name: NEW_NAME });
  });

  it("a reply kept for the desk makes an open desk page out of date", async () => {
    const c = await crew();
    const id = await sent(c);
    const ops = await staff();
    await takeOver(ops, id);
    const seen = await versionOf(id);
    await venueSays(id, "Sorry, we are full");
    await expect(resolve(ops, id, "confirm", seen)).rejects.toThrow(/reload/);
    expect((await row(id)).state).not.toBe("confirmed");
  });
});
