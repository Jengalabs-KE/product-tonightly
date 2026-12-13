/** The table status on a suggestion (pt44): only what the data holds. All made-up people and places. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tableStatus } from "../../src/modules/pitches/table-status";
import { testEnv, type TestEnv } from "../helpers";
import { lockedPlan, ok, testCode } from "./bookings-self-helpers";

const NOW = Date.parse("2027-01-04T09:00:00Z"); // a Monday
const EVENING = { start: Date.parse("2027-01-04T16:30:00Z"), end: Date.parse("2027-01-04T19:00:00Z") };
const HOURS = { "0": ["12:00-23:00"] };
const asked = (state: string, atMs = EVENING.start) => ({ state, requestedSlot: new Date(atMs) });
const of = (over: Partial<Parameters<typeof tableStatus>[0]> = {}) =>
  tableStatus({ bookings: [], hours: HOURS, placeStatus: "open", zone: "Africa/Nairobi", window: EVENING, now: NOW, ...over });

describe("tableStatus", () => {
  it("says typical hours only when the place is normally open for the whole time, else unknown", () => {
    expect(of()).toBe("typical_hours");
    expect(of({ hours: null })).toBe("unknown");
    expect(of({ hours: { "0": ["08:00-12:00"] } })).toBe("unknown");
    expect(of({ hours: { "0": ["12:00-20:00"] } })).toBe("unknown");
    expect(of({ window: undefined })).toBe("unknown");
  });

  it("never says typical hours for a closed place", () => {
    for (const placeStatus of ["closed_temporarily", "closed_permanently"]) expect(of({ placeStatus })).toBe("unknown");
  });

  it("says asked venue only while a request waits; a closed or stale one falls back to hours", () => {
    for (const s of ["sent", "waiting", "counter_offered"]) expect(of({ bookings: [asked(s)] })).toBe("asked_venue");
    for (const s of ["handed_off", "draft", "approved", "declined", "no_reply", "expired", "withdrawn", "cancelled_by_user", "send_failed"])
      expect(of({ bookings: [asked(s)] })).toBe("typical_hours");
    expect(of({ bookings: [asked("waiting", NOW - 3 * 3600_000)] })).toBe("typical_hours");
  });

  it("says nothing once there is a table", () => {
    for (const s of ["confirmed", "held", "completed"]) expect(of({ bookings: [asked(s)] })).toBeUndefined();
  });
});

describe("pitches carry the table status", () => {
  let env: TestEnv;
  beforeAll(async () => {
    env = await testEnv();
  });
  afterAll(async () => env.close());

  it("follows the plan's own request for that place", async () => {
    const c = await lockedPlan(env);
    await env.admin.sql`update public.plans set status = 'voting' where id = ${c.planId}`;
    const made = await ok(c.org, "POST", `/plans/${c.planId}/pitches`, { placeId: c.placeId, source: "search" }, 201);
    expect(made.pitch.tableStatus).toBe("typical_hours");
    const status = async () => (await ok(c.member, "GET", `/plans/${c.planId}/pitches`)).pitches[0].tableStatus;

    await env.admin.sql`insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code)
      values (${c.planId}, ${c.placeId}, ${c.org.userId}, 1, 'call_self', 'handed_off', ${c.slot}, 4, ${testCode()})`;
    expect(await status()).toBe("typical_hours");

    await env.admin.sql`update public.bookings set state = 'waiting' where plan_id = ${c.planId}`;
    expect(await status()).toBe("asked_venue");

    await env.admin.sql`update public.bookings set state = 'declined' where plan_id = ${c.planId}`;
    expect(await status()).toBe("typical_hours");

    await env.admin.sql`update public.places set status = 'closed_temporarily' where id = ${c.placeId}`;
    expect(await status()).toBe("unknown");
    await env.admin.sql`update public.places set status = 'open' where id = ${c.placeId}`;

    await env.admin.sql`update public.places set hours = null where id = ${c.placeId}`;
    expect(await status()).toBe("unknown");

    await env.admin.sql`update public.bookings set state = 'confirmed', confirmed_by = 'user_reported', confirmed_slot = requested_slot
      where plan_id = ${c.planId}`;
    expect(await status()).toBeUndefined();
  });
});
