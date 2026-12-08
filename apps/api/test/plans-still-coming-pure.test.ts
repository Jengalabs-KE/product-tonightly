/**
 * T35 (pt35): the parts that need no database. The time rule as the timers use it, the timer and
 * handler wiring, the contract shapes and the text to send for a resize. The rules that touch the
 * database are in contract/plans-still-coming.test.ts (run on the server).
 */
import { GuestAnswerBody, GuestCard, guestRoutes, PlanLoop, routes, StillComingBody, type RouteDef } from "@tonightly/contracts";
import { ResizeBookingBody, selfBookingRoutes } from "../src/modules/bookings/self/contract";
import { describe, expect, it } from "vitest";
import { allHandlers } from "../src/app";
import { g4Handlers } from "../src/modules/bookings/self";
import { resizeText, type BookingRow } from "../src/modules/bookings/self/routes";
import { LOOP_TIMER_KINDS, nightTimes } from "../src/modules/plans/timers";
import { jobHandlers, TIMER_JOBS } from "../src/worker/handlers";

const HOUR = 3_600_000;
const table = Date.UTC(2026, 11, 5, 17, 0); // 8pm Nairobi

describe("the check's time, as the night timers arm it", () => {
  it("3 hours before the table for a decided plan, booked or not", () => {
    for (const status of ["locked", "booking", "booked"]) {
      expect(nightTimes(status, table, table - 10 * HOUR, table - 10 * HOUR, table - 10 * HOUR).stillComing, status).toBe(table - 3 * HOUR);
    }
  });
  it("none for an open or closed plan", () => {
    for (const status of ["gathering", "voting", "cancelled", "expired", "happened"]) {
      expect(nightTimes(status, table, table - 10 * HOUR).stillComing, status).toBeUndefined();
    }
  });
  it("none when the plan was decided later than 3 hours before the table", () => {
    const late = table - 2 * HOUR;
    expect(nightTimes("locked", table, late, late, late).stillComing).toBeUndefined();
  });
  it("a moved table moves it; a time moved past the check asks at once", () => {
    const decided = table - 10 * HOUR;
    expect(nightTimes("booked", table + HOUR, decided, decided, decided).stillComing).toBe(table - 2 * HOUR);
    const now = table - 2 * HOUR;
    expect(nightTimes("booked", table, now, now, decided).stillComing).toBe(now);
  });
  it("K13 and K22 are as before", () => {
    const t = nightTimes("locked", table, table - 10 * HOUR);
    expect(t.walkIn).toBe(table - 2 * HOUR);
    expect(t.expire).toBe(table + 48 * HOUR);
  });
});

describe("wiring", () => {
  it("still_on_check is a loop timer the worker fires as plan.still_coming, with a handler", () => {
    expect(LOOP_TIMER_KINDS as readonly string[]).toContain("still_on_check");
    expect(TIMER_JOBS.still_on_check).toBe("plan.still_coming");
    expect(typeof jobHandlers["plan.still_coming"]).toBe("function");
  });
  it("the member, guest and resize routes are in the contract and have handlers", () => {
    const all = routes as unknown as Record<string, RouteDef>;
    expect(all.answerStillComing).toMatchObject({ method: "POST", path: "/plans/:planId/me/still-coming", access: "user" });
    expect(guestRoutes.stillComingGuestPlan).toMatchObject({ method: "PUT", path: "/guest/plans/:linkCode/still-coming", access: "public" });
    expect(selfBookingRoutes.resizeSelfBooking).toMatchObject({ method: "POST", path: "/plans/:planId/bookings/:bookingId/resize", access: "member" });
    expect(typeof (allHandlers as Record<string, unknown>).answerStillComing).toBe("function");
    expect(typeof (allHandlers as Record<string, unknown>).stillComingGuestPlan).toBe("function");
    expect(typeof (g4Handlers as Record<string, unknown>).resizeSelfBooking).toBe("function");
  });
});

describe("contract shapes (only added fields, values and routes)", () => {
  it("answers are yes, no or late", () => {
    for (const answer of ["yes", "no", "late"]) expect(StillComingBody.safeParse({ answer }).success, answer).toBe(true);
    expect(StillComingBody.safeParse({ answer: "maybe" }).success).toBe(false);
  });
  it("a guest can answer Going, Maybe or Can't go", () => {
    for (const state of ["in", "maybe", "out"]) expect(GuestAnswerBody.safeParse({ state }).success, state).toBe(true);
    expect(GuestAnswerBody.safeParse({ state: "invited" }).success).toBe(false);
  });
  it("a resize names a party size from 1", () => {
    expect(ResizeBookingBody.safeParse({ partySize: 0 }).success).toBe(false);
    expect(ResizeBookingBody.safeParse({ partySize: 4 }).success).toBe(true);
  });
  it("a card or plan view without the new fields still parses", () => {
    const card = {
      planId: "p", status: "locked", mode: "simple", shape: "pick_place", title: null, area: null, date: null, window: null,
      cutoff: null, organiser: null, inCount: 2, options: [], winner: null, you: { firstName: "Test", state: "maybe" },
      names: null, plusGuests: 0,
    };
    expect(GuestCard.safeParse(card).success).toBe(true);
    expect(GuestCard.safeParse({ ...card, stillComing: { askedFor: new Date(table).toISOString(), answer: "late" } }).success).toBe(true);
    const loop = { mode: "simple", shape: "pick_place", headCount: null, cutoff: null, lockAt: null, rsvpBy: null, lockReason: null, decidedPitchId: null, slots: [] };
    expect(PlanLoop.safeParse(loop).success).toBe(true);
    expect(PlanLoop.safeParse({ ...loop, stillComing: { askedFor: null, myAnswer: null }, resizeOffer: null }).success).toBe(true);
  });
});

describe("the text to send for a resize", () => {
  it("names both numbers, the day, the time and the reference, and nothing else", () => {
    const b = {
      partySize: 6, code: "TNL-TEST01", tableName: null, confirmedSlot: new Date(table), requestedSlot: new Date(table),
    } as unknown as BookingRow;
    expect(resizeText(b, 4, "Africa/Nairobi")).toBe("Hi, we're now 4, not 6, for the table on Sat 5 Dec at 8:00pm. Ref TNL-TEST01. Thank you.");
  });
});
