// pt28: where the table and ticket alerts are offered, and the words on the place and event pages.
import { takesPlansyBookings, ticketAlertOffered } from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import { alertLine, clockWords, dayWords, TIMES } from "../lib/freed-alert";

describe("where the alert is offered", () => {
  it("only places that take Plansy bookings: open or not yet checked, booked by WhatsApp or phone", () => {
    expect(takesPlansyBookings({ status: "open", bookingMethod: "whatsapp" })).toBe(true);
    expect(takesPlansyBookings({ status: "unverified", bookingMethod: "call" })).toBe(true);
    for (const m of ["walk_in", "partner", "tickets", null]) expect(takesPlansyBookings({ status: "open", bookingMethod: m }), String(m)).toBe(false);
    for (const s of ["closed_temporarily", "closed_permanently", "opening_soon"]) expect(takesPlansyBookings({ status: s, bookingMethod: "whatsapp" }), s).toBe(false);
  });
  it("only sold-out events that have not started", () => {
    const now = new Date("2026-12-12T12:00:00Z");
    expect(ticketAlertOffered({ status: "sold_out", startsAt: "2026-12-12T18:00:00Z" }, now)).toBe(true);
    expect(ticketAlertOffered({ status: "scheduled", startsAt: "2026-12-12T18:00:00Z" }, now)).toBe(false);
    expect(ticketAlertOffered({ status: "sold_out", startsAt: "2026-12-12T11:00:00Z" }, now)).toBe(false);
  });
});

describe("the alert's words", () => {
  it("as the prototype says them", () => {
    expect(clockWords("19:00")).toBe("7pm");
    expect(clockWords("12:30")).toBe("12:30pm");
    expect(dayWords("2026-12-12")).toBe("Sat 12 Dec");
    expect(alertLine({ kind: "table", day: "2026-12-11", from: "19:00", to: "21:00", partySize: 6 })).toBe("Fri 11 Dec, 7pm to 9pm, for 6");
    expect(alertLine({ kind: "ticket", day: null, from: null, to: null, partySize: null })).toBe("Tickets for this event");
  });
  it("offers quarter hours that the API accepts", () => {
    for (const t of TIMES) expect(t).toMatch(/^([01]\d|2[0-3]):(00|15|30|45)$/);
    expect(TIMES[0]).toBe("10:00");
    expect(TIMES.at(-1)).toBe("23:45");
  });
});
