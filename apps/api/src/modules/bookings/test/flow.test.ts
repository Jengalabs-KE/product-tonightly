/**
 * B29 part 3 on the database: from the tap to `confirmed` and to `expired`, the write order, the
 * approval gate, two inputs at once, the desk and who may act. DESIGN.md "Part 3", "Done when".
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { testEnv, type TestEnv } from "../../../../test/helpers";
import { bookingStoreStats, configureBookingAgent } from "../store";
import {
  approve, call, decidedPlan, draft, fire, ok, openTimers, refused, requestWaId, send, state, status, useFakes, venueSays,
  type Crew, type FakeGateway,
} from "./helpers";

let env: TestEnv;
let gateway: FakeGateway;
let restore: () => void;

beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());
beforeEach(async () => {
  ({ gateway, restore } = useFakes());
  await env.admin.sql`update public.job_schedules set next_run_at = now() + interval '1 day'`;
});
afterEach(() => restore());

async function events(bookingId: string) {
  return env.admin.sql<{ fromState: string | null; toState: string; cause: string; detail: Record<string, unknown> }[]>`
    select from_state, to_state, cause, detail from public.booking_events where booking_id = ${bookingId} order by seq`;
}

async function agentActions(bookingId: string) {
  return env.admin.sql<{ action: string; result: string; refusalReason: string | null; approvalId: string | null; responseDigest: string | null }[]>`
    select action, result, refusal_reason, approval_id, response_digest from public.agent_actions where target_id = ${bookingId} order by seq`;
}

async function approvalUsed(id: string): Promise<boolean> {
  const [a] = await env.admin.sql<{ used: boolean }[]>`select used_at is not null as used from public.user_approvals where id = ${id}`;
  return a!.used;
}

describe("from the tap to confirmed, on the database", () => {
  it("sends the request, confirms on the venue's yes, completes, and leaves every timer fired or cancelled", async () => {
    const c = await decidedPlan(env);
    const b = await draft(c);
    expect(b).toMatchObject({ state: "draft", tracker: "Ready to send", partySize: 4, attempt: 1 });
    expect(b.sheets.send).toEqual({ placeId: c.placeId, slot: c.slot, windowFrom: c.slot, windowTo: c.slot, partySize: 4, tableName: "Testname", notes: null });

    const r = await send(c, b.id);
    expect(r.booking.state).toBe("sent");
    expect(gateway.steps(b.id)).toEqual(["request"]);
    expect((await env.admin.sql`select status from public.plans where id = ${c.planId}`)[0]!.status).toBe("booking");
    expect(await openTimers(env, b.id)).toEqual(expect.arrayContaining(["booking_not_delivered", "booking_followup", "booking_noreply", "booking_hardstop"]));

    // The venue's phone reports delivery; the words of the request are dropped from the row.
    await status(env, await requestWaId(env, b.id), "delivered");
    expect(await state(env, b.id)).toBe("delivered");
    const [msg] = await env.admin.sql<{ status: string; body: string | null; templateName: string }[]>`
      select status, body, template_name from public.booking_messages where booking_id = ${b.id} and direction = 'outbound'`;
    expect(msg).toEqual({ status: "delivered", body: null, templateName: "venue_booking_request" });

    await venueSays(env, c, b.id, "YES");
    const v = await ok(c.org, "GET", `/bookings/${b.id}`);
    expect(v.booking).toMatchObject({ state: "confirmed", tracker: "Booked with Plansy + code", confirmed: { slot: c.slot, partySize: 4, by: "venue" } });
    expect(v.booking.sheets.cancel).toEqual({ placeId: c.placeId, slot: c.slot, partySize: 4 });
    expect((await env.admin.sql`select status from public.plans where id = ${c.planId}`)[0]!.status).toBe("booked");
    const [row] = await env.admin.sql<{ confirmedBy: string; confirmedSlot: Date; messageCount: number }[]>`
      select confirmed_by, confirmed_slot, message_count from public.bookings where id = ${b.id}`;
    expect(row).toMatchObject({ confirmedBy: "venue", messageCount: 1 });
    expect(await openTimers(env, b.id)).toEqual(["booking_complete"]);
    const [inbound] = await env.admin.sql`select parsed_answer, parse_confidence from public.booking_messages where booking_id = ${b.id} and direction = 'inbound'`;
    expect(inbound).toMatchObject({ parsedAnswer: "yes" });

    await fire(env, b.id, "booking_complete");
    expect(await state(env, b.id)).toBe("completed");
    expect((await env.admin.sql`select status from public.plans where id = ${c.planId}`)[0]!.status).toBe("booked");
    expect(await openTimers(env, b.id)).toEqual([]);
    const timers = await env.admin.sql<{ result: string }[]>`select result from public.job_timers where target_id = ${b.id}`;
    expect(timers.every((t) => ["fired", "cancelled", "ignored"].includes(t.result))).toBe(true);

    // The log: one row per step, in order, with the event and no words.
    const log = await events(b.id);
    expect(log.map((e) => `${e.fromState}>${e.toState}`)).toEqual([
      "null>draft", "draft>approved", "approved>sending", "sending>sent", "sent>delivered", "delivered>confirmed", "confirmed>completed",
    ]);
    expect(log.map((e) => e.cause)).toEqual(["user", "user", "agent", "agent", "agent", "venue", "timer"]);
    expect(JSON.stringify(log)).not.toContain("Testname");
    const acts = await agentActions(b.id);
    expect(acts).toEqual([expect.objectContaining({ action: "booking.send.request", result: "done", refusalReason: null })]);
    const [chain] = await env.admin.sql<{ broken: unknown }[]>`select private.verify_chain('booking_events') as broken`;
    expect(chain!.broken).toBeNull();
  });
});

describe("from the tap to expired", () => {
  it("expires at the hard stop with a closing note to a venue that never answered; no timer left open", async () => {
    const c = await decidedPlan(env);
    const b = await draft(c);
    await send(c, b.id);
    await fire(env, b.id, "booking_hardstop");
    expect(await state(env, b.id)).toBe("expired");
    expect(gateway.steps(b.id)).toEqual(["request", "closing"]);
    expect(await openTimers(env, b.id)).toEqual([]);
    const acts = await agentActions(b.id);
    // The closing note goes under the request's own tap, which was spent for the request.
    expect(acts.map((a) => a.action)).toEqual(["booking.send.request", "booking.send.closing"]);
    expect(acts[1]!.responseDigest).toMatch(/^covered_by=booking_send;approval=/);
  });
});

describe("the write order", () => {
  it("a stayed step writes one booking_events row", async () => {
    const c = await decidedPlan(env);
    const b = await draft(c);
    await send(c, b.id);
    const before = (await events(b.id)).length;
    await fire(env, b.id, "booking_not_delivered");
    expect(await state(env, b.id)).toBe("sent");
    const after = await events(b.id);
    expect(after.length).toBe(before + 1);
    expect(after.at(-1)).toMatchObject({ fromState: "sent", toState: "sent", cause: "timer", detail: expect.objectContaining({ event: "timer_fired", outcome: "stayed" }) });
    const v = await ok(c.org, "GET", `/bookings/${b.id}`);
    expect(v.booking.notices.map((n: { notice: string }) => n.notice)).toContain("may_be_offline");
  });

  it("a send the machine blocks writes a refusal and leaves its approval unspent (STOP, then a cancel)", async () => {
    const c = await decidedPlan(env);
    const b = await draft(c);
    await send(c, b.id);
    await venueSays(env, c, b.id, "YES");
    await venueSays(env, c, b.id, "STOP");
    expect(await state(env, b.id)).toBe("confirmed");
    const [opt] = await env.admin.sql`select opted_out_at is not null as out, off_reason from public.venue_messaging_optins where place_id = ${c.placeId}`;
    expect(opt).toEqual({ out: true, offReason: "stop" });

    const v = await ok(c.org, "GET", `/bookings/${b.id}`);
    const approvalId = await approve(c.org, b.id, "booking_cancel", v.booking.sheets.cancel);
    const r = await ok(c.org, "POST", `/bookings/${b.id}/cancel`, { approvalId });
    expect(r.booking).toMatchObject({ state: "cancelled_by_user", venueNotTold: true });
    expect(gateway.steps(b.id)).toEqual(["request"]);
    expect(await approvalUsed(approvalId)).toBe(false);
    const acts = await agentActions(b.id);
    expect(acts.at(-1)).toMatchObject({ action: "booking.refusal", result: "refused", approvalId, refusalReason: "venue_opted_out: cancel not sent" });
    expect((await env.admin.sql`select status from public.plans where id = ${c.planId}`)[0]!.status).toBe("locked");
  });
});

describe("the approval gate", () => {
  it("refuses and logs a send with no approval, an expired one, or one for other details; nothing is sent", async () => {
    const c = await decidedPlan(env);
    const b = await draft(c);
    const none = "00000000-0000-4000-8000-000000000000";
    await refused(c.org, "POST", `/bookings/${b.id}/send`, 409, "approval_refused", { approvalId: none });

    const other = await approve(c.org, b.id, "booking_send", { ...b.sheets.send, partySize: 6 });
    await refused(c.org, "POST", `/bookings/${b.id}/send`, 409, "approval_refused", { approvalId: other });
    expect(await approvalUsed(other)).toBe(false);

    const [old] = await env.admin.sql<{ id: string }[]>`
      insert into public.user_approvals (user_id, action, target_table, target_id, details, details_hash, expires_at)
      values (${c.org.userId}, 'booking_send', 'bookings', ${b.id}, ${env.admin.sql.json(b.sheets.send)}, '', now() + interval '1 second')
      returning id`;
    await new Promise((r) => setTimeout(r, 1300));
    await refused(c.org, "POST", `/bookings/${b.id}/send`, 409, "approval_refused", { approvalId: old!.id });

    // A tap made for another booking does not cover this one.
    const b2 = await (async () => {
      const c2 = await decidedPlan(env);
      return { c2, b: await draft(c2) };
    })();
    const elsewhere = await approve(b2.c2.org, b2.b.id, "booking_send", b2.b.sheets.send);
    await refused(c.org, "POST", `/bookings/${b.id}/send`, 409, "approval_refused", { approvalId: elsewhere });

    expect(gateway.sent).toEqual([]);
    expect(await state(env, b.id)).toBe("draft");
    const acts = await agentActions(b.id);
    expect(acts.map((a) => a.refusalReason)).toEqual(["no_approval", "details_mismatch", "expired", "wrong_target"]);
    expect(acts.every((a) => a.result === "refused" && a.action === "booking.refusal")).toBe(true);
  });

  it("spends the tap once, with the send, and a second tap with the same approval is refused", async () => {
    const c = await decidedPlan(env);
    const b = await draft(c);
    const approvalId = await approve(c.org, b.id, "booking_send", b.sheets.send);
    await ok(c.org, "POST", `/bookings/${b.id}/send`, { approvalId });
    expect(await approvalUsed(approvalId)).toBe(true);
    const [mem] = await env.admin.sql<{ key: string }[]>`select agent_memory -> 'spent' ->> ${approvalId}::text as key from public.bookings where id = ${b.id}`;
    expect(mem!.key).toMatch(/:request:1$/);
    await refused(c.org, "POST", `/bookings/${b.id}/send`, 409, undefined, { approvalId });
    expect(gateway.steps(b.id)).toEqual(["request"]);
  });
});

describe("two inputs at once", () => {
  it("one wins; the other runs again on the new version", async () => {
    const c = await decidedPlan(env);
    const b = await draft(c);
    await send(c, b.id);
    // Both inputs load the booking before either writes.
    let arrived = 0;
    let open: () => void = () => {};
    const gate = new Promise<void>((r) => (open = r));
    const undo = configureBookingAgent({
      beforeSave: async () => {
        arrived += 1;
        if (arrived === 2) open();
        if (arrived <= 2) await gate;
      },
    });
    const conflictsBefore = bookingStoreStats.conflicts;
    try {
      const [a, z] = await Promise.all([
        call(c.org, "POST", `/bookings/${b.id}/withdraw`),
        call(c.org, "POST", `/bookings/${b.id}/they-said-yes`),
      ]);
      const statuses = [a.status, z.status].sort();
      expect(statuses).toEqual([200, 409]);
    } finally {
      undo();
    }
    expect(bookingStoreStats.conflicts).toBeGreaterThan(conflictsBefore);
    const end = await state(env, b.id);
    expect(["withdrawn", "confirmed"]).toContain(end);
    const log = await events(b.id);
    expect(log.filter((e) => e.fromState === "sent").length).toBe(1);
  });
});

describe("the desk", () => {
  it("a second unclear reply hands it to the desk; the desk's confirm gives confirmed_by human", async () => {
    const c = await decidedPlan(env);
    const ops = c.member;
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${ops.userId}, 'ops')`;
    const b = await draft(c);
    await send(c, b.id);
    await venueSays(env, c, b.id, "??");
    expect(await state(env, b.id)).toBe("clarifying");
    await venueSays(env, c, b.id, "??");
    expect(await state(env, b.id)).toBe("human_review");

    await refused(c.org, "GET", "/desk/bookings", 403, "forbidden");
    const list = await ok(ops, "GET", "/desk/bookings");
    const item = list.items.find((i: { bookingId: string }) => i.bookingId === b.id);
    expect(item).toMatchObject({ state: "human_review", reason: "second unclear reply", partySize: 4 });
    expect(JSON.stringify(item)).not.toContain("Testname");

    const r = await ok(ops, "POST", `/desk/bookings/${b.id}/confirm`);
    expect(r.booking).toMatchObject({ state: "confirmed", confirmed: { by: "human" } });
    const [row] = await env.admin.sql`select confirmed_by from public.bookings where id = ${b.id}`;
    expect(row!.confirmedBy).toBe("human");
    const after = await ok(ops, "GET", "/desk/bookings");
    expect(after.items.some((i: { bookingId: string }) => i.bookingId === b.id)).toBe(false);
    const [audit] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.audit_log where target_id = ${b.id} and action = 'booking.desk_handoff'`;
    expect(audit!.n).toBeGreaterThanOrEqual(1);
    const log = await events(b.id);
    expect(log.at(-1)).toMatchObject({ fromState: "human_review", toState: "confirmed", cause: "staff" });
    // The desk cannot confirm twice.
    await refused(ops, "POST", `/desk/bookings/${b.id}/confirm`, 409);
  });
});

describe("who may act", () => {
  it("only the organiser acts; members read; strangers learn nothing; web guests are refused", async () => {
    const c = await decidedPlan(env);
    const b = await draft(c);
    await ok(c.member, "GET", `/bookings/${b.id}`);
    await refused(c.outsider, "GET", `/bookings/${b.id}`, 404, "not_found");
    await refused(c.guest, "GET", `/bookings/${b.id}`, 403, "guest_not_allowed");
    const routes: [string, unknown][] = [
      ["send", { approvalId: "00000000-0000-4000-8000-000000000001" }],
      ["counter/accept", { approvalId: "00000000-0000-4000-8000-000000000001" }],
      ["counter/decline", undefined],
      ["answer", { approvalId: "00000000-0000-4000-8000-000000000001", text: "Two need a high chair" }],
      ["deposit-paid", undefined],
      ["keep-waiting", undefined],
      ["withdraw", undefined],
      ["cancel", { approvalId: "00000000-0000-4000-8000-000000000001" }],
      ["change", { approvalId: "00000000-0000-4000-8000-000000000001", partySize: 6 }],
      ["running-late", { approvalId: "00000000-0000-4000-8000-000000000001", minutes: 30 }],
      ["they-said-yes", undefined],
      ["told-venue", undefined],
    ];
    for (const [path, body] of routes) {
      await refused(c.member, "POST", `/bookings/${b.id}/${path}`, 403, "forbidden", body);
      await refused(c.outsider, "POST", `/bookings/${b.id}/${path}`, 404, "not_found", body);
      await refused(c.guest, "POST", `/bookings/${b.id}/${path}`, 403, "guest_not_allowed", body);
    }
    // A member cannot make a draft for the Plan, and a tap can only be made by the organiser.
    await refused(c.member, "POST", "/bookings", 403, "forbidden", { planId: c.planId, placeId: c.placeId, slot: c.slot, partySize: 2, tableName: "Testname" });
    const tapByMember = await call(c.member, "POST", "/approvals", { action: "booking_send", targetTable: "bookings", targetId: b.id, details: b.sheets.send });
    expect(tapByMember.status).toBe(404);
    for (const path of ["confirm", "decline", "resume", "close"]) await refused(c.org, "POST", `/desk/bookings/${b.id}/${path}`, 403, "forbidden");
    expect(await state(env, b.id)).toBe("draft");
    expect(gateway.sent).toEqual([]);
  });
});
