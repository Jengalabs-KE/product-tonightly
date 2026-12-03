/**
 * Every booking timer kind fires through the worker at its due time, and does nothing once the state
 * moved on (DESIGN.md "Part 3", "Done when"). Also the two more writers and the one index.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { testEnv, type TestEnv } from "../../../../test/helpers";
import { TIMER_JOBS } from "../../../worker/handlers";
import { BOOKING_TIMER_JOB, BOOKING_TIMER_KINDS } from "../jobs";
import { configureBookingAgent } from "../store";
import { TIMERS } from "../../../../../../services/agents/src/booking/state-machine";
import {
  approve, CLOSED_RULES, decidedPlan, draft, fire, ok, openTimers, refused, send, state, useFakes, venueSays, OPEN_RULES,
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

async function result(bookingId: string, kind: string): Promise<string[]> {
  const rows = await env.admin.sql<{ result: string }[]>`
    select result from public.job_timers where target_id = ${bookingId} and kind = ${kind} and fired_at is not null order by updated_at`;
  return rows.map((r) => r.result);
}

async function sent(c: Crew): Promise<string> {
  const b = await draft(c);
  await send(c, b.id);
  return b.id;
}

async function notices(c: Crew, id: string): Promise<string[]> {
  const v = await ok(c.org, "GET", `/bookings/${id}`);
  return v.booking.notices.map((n: { notice: string }) => n.notice);
}

describe("the worker knows every booking timer", () => {
  it("each kind the agent's requests use maps to the booking job, and each is a machine timer kind", () => {
    const machineKinds = new Set(Object.values(TIMERS).map((t) => t.jobKind));
    for (const k of BOOKING_TIMER_KINDS) {
      expect(TIMER_JOBS[k], k).toBe(BOOKING_TIMER_JOB);
      expect(machineKinds.has(k), k).toBe(true);
    }
    // The self-route check and the hold's confirm-by stay with G4 and G8 for now.
    expect(TIMER_JOBS.booking_selfcheck).toBeUndefined();
    expect(TIMER_JOBS.hold_confirm_by).toBeUndefined();
  });
});

describe("each timer kind fires through the worker", () => {
  it("booking_followup: one follow-up, followed_up", async () => {
    const c = await decidedPlan(env);
    const id = await sent(c);
    await fire(env, id, "booking_followup");
    expect(await state(env, id)).toBe("followed_up");
    expect(gateway.steps(id)).toEqual(["request", "followup"]);
    expect(await result(id, "booking_followup")).toEqual(["fired"]);
  });

  it("booking_noreply (the 45-minute window, then keep waiting once): no_reply twice", async () => {
    const c = await decidedPlan(env);
    const id = await sent(c);
    await fire(env, id, "booking_noreply");
    expect(await state(env, id)).toBe("no_reply");
    expect(await notices(c, id)).toContain("no_reply");
    await ok(c.org, "POST", `/bookings/${id}/keep-waiting`);
    expect(await state(env, id)).toBe("waiting");
    await fire(env, id, "booking_noreply");
    expect(await state(env, id)).toBe("no_reply");
    await refused(c.org, "POST", `/bookings/${id}/keep-waiting`, 409);
  });

  it("booking_hardstop: expired", async () => {
    const c = await decidedPlan(env);
    const id = await sent(c);
    await fire(env, id, "booking_hardstop");
    expect(await state(env, id)).toBe("expired");
  });

  it("booking_not_delivered: the state stays, the organiser is told", async () => {
    const c = await decidedPlan(env);
    const id = await sent(c);
    await fire(env, id, "booking_not_delivered");
    expect(await state(env, id)).toBe("sent");
    expect(await notices(c, id)).toContain("may_be_offline");
  });

  it("booking_send_retry: a temporary failure is sent again under the same key", async () => {
    const c = await decidedPlan(env);
    gateway.answers.push("temp");
    const b = await draft(c);
    await send(c, b.id);
    expect(await state(env, b.id)).toBe("sending");
    expect(await openTimers(env, b.id)).toContain("booking_send_retry");
    await fire(env, b.id, "booking_send_retry");
    expect(await state(env, b.id)).toBe("sent");
    const keys = gateway.sent.filter((s) => s.bookingId === b.id).map((s) => s.key);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    const acts = await env.admin.sql<{ action: string }[]>`select action from public.agent_actions where target_id = ${b.id} order by seq`;
    expect(acts.map((a) => a.action)).toEqual(["booking.send.request", "booking.send.request.retry"]);
  });

  it("booking_queued_send: a tap outside the sending window goes out at the next opening", async () => {
    const c = await decidedPlan(env);
    // A day later than usual, so the next opening (local midnight) is always more than 2 hours before it.
    const b = await draft(c, { slot: new Date(new Date(c.slot).getTime() + 86_400_000).toISOString() });
    configureBookingAgent({ rules: CLOSED_RULES });
    const v = await ok(c.org, "GET", `/bookings/${b.id}`);
    const approvalId = await approve(c.org, b.id, "booking_send", v.booking.sheets.send);
    const r = await ok(c.org, "POST", `/bookings/${b.id}/send`, { approvalId });
    expect(r.booking.state).toBe("approved");
    expect(r.booking.notices.map((n: { notice: string }) => n.notice)).toContain("queued_until");
    expect(gateway.sent).toEqual([]);
    configureBookingAgent({ rules: OPEN_RULES });
    await fire(env, b.id, "booking_queued_send");
    expect(await state(env, b.id)).toBe("sent");
    expect(gateway.steps(b.id)).toEqual(["request"]);
    const [a] = await env.admin.sql<{ used: boolean }[]>`select used_at is not null as used from public.user_approvals where id = ${approvalId}`;
    expect(a!.used).toBe(true);
  });

  it("booking_counter_reminder and counter_expiry: one reminder, then no_reply and the release note", async () => {
    const c = await decidedPlan(env);
    const id = await sent(c);
    const later = new Date(new Date(c.slot).getTime() + 3_600_000).toISOString();
    await venueSays(env, c, id, `TIME ${later}`);
    expect(await state(env, id)).toBe("counter_offered");
    const v = await ok(c.org, "GET", `/bookings/${id}`);
    expect(v.booking.counter).toMatchObject({ slot: later, partySize: 4 });
    expect(v.booking.sheets.acceptCounter).toEqual({ placeId: c.placeId, slot: later, partySize: 4, tableName: "Testname" });
    await fire(env, id, "booking_counter_reminder");
    expect(await state(env, id)).toBe("counter_offered");
    expect(await notices(c, id)).toContain("counter_reminder");
    await fire(env, id, "counter_expiry");
    expect(await state(env, id)).toBe("no_reply");
    expect(gateway.steps(id)).toEqual(["request", "counter_release"]);
  });

  it("booking_clarify: no answer to the one-word check goes to the desk (desk hours)", async () => {
    const c = await decidedPlan(env);
    const id = await sent(c);
    await venueSays(env, c, id, "MAYBE");
    expect(await state(env, id)).toBe("clarifying");
    expect(gateway.steps(id)).toEqual(["request", "clarify"]);
    await fire(env, id, "booking_clarify");
    expect(await state(env, id)).toBe("human_review");
  });

  it("booking_ask_window: a change the venue never answers is not applied", async () => {
    const c = await decidedPlan(env);
    const id = await sent(c);
    await venueSays(env, c, id, "YES");
    const approvalId = await approve(c.org, id, "booking_change", { placeId: c.placeId, slot: c.slot, partySize: 7 });
    await ok(c.org, "POST", `/bookings/${id}/change`, { approvalId, partySize: 7 });
    expect(gateway.steps(id)).toEqual(["request", "change"]);
    await fire(env, id, "booking_ask_window");
    const v = await ok(c.org, "GET", `/bookings/${id}`);
    expect(v.booking).toMatchObject({ state: "confirmed", confirmed: { partySize: 4 } });
    expect(v.booking.notices.map((n: { notice: string }) => n.notice)).toContain("change_unanswered");
  });

  it("booking_complete: completed (checked with the confirmed flow too)", async () => {
    const c = await decidedPlan(env);
    const id = await sent(c);
    await venueSays(env, c, id, "YES");
    await fire(env, id, "booking_complete");
    expect(await state(env, id)).toBe("completed");
  });
});

describe("a timer does nothing once the state moved on", () => {
  it("timers the machine cancelled are closed, and one that fires after the state moved on is ignored", async () => {
    const c = await decidedPlan(env);
    const id = await sent(c);
    await venueSays(env, c, id, "YES");
    // The reply windows and the hard stop were cancelled with the yes.
    const cancelled = await env.admin.sql<{ kind: string }[]>`
      select kind from public.job_timers where target_id = ${id} and result = 'cancelled' order by kind`;
    expect(cancelled.map((r) => r.kind)).toEqual(expect.arrayContaining(["booking_followup", "booking_hardstop", "booking_noreply"]));
    // A row the machine no longer holds (as if a cancel was lost) fires and does nothing.
    await env.admin.sql`
      insert into public.job_timers (kind, target_id, due_at, expected_version) values ('booking_hardstop', ${id}, now() - interval '1 second', 999)`;
    await env.worker.tick();
    expect(await state(env, id)).toBe("confirmed");
    expect(await result(id, "booking_hardstop")).toContain("ignored");
  });

  it("another writer moved the state: the timer is ignored", async () => {
    const c = await decidedPlan(env);
    const id = await sent(c);
    // G4's self route withdraws an agent attempt without the machine.
    await env.admin.sql`update public.bookings set state = 'withdrawn', state_version = state_version + 1 where id = ${id}`;
    await env.admin.sql`update public.job_timers set due_at = now() - interval '1 second' where target_id = ${id} and kind = 'booking_followup' and fired_at is null`;
    await env.worker.tick();
    expect(await state(env, id)).toBe("withdrawn");
    expect(gateway.steps(id)).toEqual(["request"]);
    expect(await openTimers(env, id)).toEqual([]);
  });
});

describe("two more writers and one index", () => {
  it("a booking B21's desk function confirmed is rebuilt from confirmed_slot, gets its complete timer, and can be cancelled", async () => {
    const c = await decidedPlan(env);
    const id = await sent(c);
    // What private.admin_booking_resolve does: state, version, confirmed_slot and confirmed_by, no machine.
    await env.admin.sql`
      update public.bookings set state = 'confirmed', state_version = state_version + 1, confirmed_slot = requested_slot, confirmed_by = 'human'
       where id = ${id}`;
    const v = await ok(c.org, "GET", `/bookings/${id}`);
    expect(v.booking.state).toBe("confirmed");
    // The first input after it rebuilds the machine's facts.
    await venueSays(env, c, id, "??");
    expect(await openTimers(env, id)).toEqual(["booking_complete"]);
    const after = await ok(c.org, "GET", `/bookings/${id}`);
    expect(after.booking.confirmed).toEqual({ slot: c.slot, partySize: 4, by: "human" });
    const approvalId = await approve(c.org, id, "booking_cancel", after.booking.sheets.cancel);
    const r = await ok(c.org, "POST", `/bookings/${id}/cancel`, { approvalId });
    expect(r.booking.state).toBe("cancelled_by_user");
    expect(gateway.steps(id)).toEqual(["request", "cancel"]);
  });

  it("a left-behind draft is withdrawn before a new one is made", async () => {
    const c = await decidedPlan(env);
    const first = await draft(c);
    const second = await draft(c, { partySize: 5 });
    expect(await state(env, first.id)).toBe("withdrawn");
    expect(second.state).toBe("draft");
  });

  it("an open attempt blocks a new draft; a no_reply one does not, and is not woken while the newer one is open", async () => {
    const c = await decidedPlan(env);
    const id = await sent(c);
    await refused(c.org, "POST", "/bookings", 409, "conflict", { planId: c.planId, placeId: c.placeId, slot: c.slot, partySize: 4, tableName: "Testname" });
    await fire(env, id, "booking_noreply");
    expect(await state(env, id)).toBe("no_reply");
    const newer = await draft(c);
    await refused(c.org, "POST", `/bookings/${id}/keep-waiting`, 409, "conflict");
    await refused(c.org, "POST", `/bookings/${id}/they-said-yes`, 409, "conflict");
    // A late yes from the first venue is kept and shown, not acted on.
    await venueSays(env, c, id, "YES");
    expect(await state(env, id)).toBe("no_reply");
    expect(await notices(c, id)).toContain("reply_after_close");
    const [m] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.booking_messages where booking_id = ${id} and direction = 'inbound'`;
    expect(m!.n).toBe(1);
    // Withdrawing the first one still works (with its "no longer needed" note).
    await ok(c.org, "POST", `/bookings/${id}/withdraw`);
    expect(await state(env, id)).toBe("withdrawn");
    expect(await state(env, newer.id)).toBe("draft");
  });
});
