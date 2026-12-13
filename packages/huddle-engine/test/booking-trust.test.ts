import { describe, expect, it } from "vitest";
import { BOOKING_TRUST, mayBook, venueRecord } from "../src/index.js";

const t0 = new Date("2026-12-11T15:00:00Z");
const ask = (replyMin: number | null) => ({
  sentAt: t0,
  repliedAt: replyMin === null ? null : new Date(t0.getTime() + replyMin * 60_000),
});

describe("mayBook (B1, B2)", () => {
  it("lets a clean organiser book", () => {
    expect(mayBook({ openBookings: 0, noShows: 0 }, false)).toEqual({ ok: true });
    expect(mayBook({ openBookings: BOOKING_TRUST.maxOpenBookings - 1, noShows: 1 }, false)).toEqual({ ok: true });
  });
  it("caps the tables held at once", () => {
    const r = mayBook({ openBookings: BOOKING_TRUST.maxOpenBookings, noShows: 0 }, true);
    expect(r).toMatchObject({ ok: false, reason: "too_many_open" });
  });
  it("walk-in only after two no-shows, nothing after three", () => {
    expect(mayBook({ openBookings: 0, noShows: 2 }, false)).toMatchObject({ ok: false, reason: "no_shows_walk_in_only" });
    expect(mayBook({ openBookings: 0, noShows: 2 }, true)).toEqual({ ok: true });
    expect(mayBook({ openBookings: 0, noShows: 3 }, true)).toMatchObject({ ok: false, reason: "no_shows_blocked" });
  });
});

describe("venueRecord (B3, B4)", () => {
  it("a new venue is bookable with a plain line", () => {
    const r = venueRecord([ask(null), ask(null)]);
    expect(r).toMatchObject({ asked: 2, replied: 0, isNew: true, bookable: true });
    expect(r.line).toMatch(/New to Plansy/);
  });
  it("counts the reply rate and the median time", () => {
    const r = venueRecord([ask(10), ask(20), ask(30), ask(null)]);
    expect(r).toMatchObject({ asked: 4, replied: 3, replyRate: 0.75, medianReplyMin: 20, isNew: false, bookable: true });
    expect(r.line).toBe("Plansy can ask for a table here. Answers 3 of 4 requests, usually in 20 min.");
  });
  it("a venue that rarely answers is not bookable", () => {
    const r = venueRecord([ask(10), ask(null), ask(null), ask(null)]);
    expect(r).toMatchObject({ replyRate: 0.25, bookable: false });
    expect(r.line).toMatch(/^Call them yourself: they answer 1 of 4/);
  });
  it("a venue that answers too slowly is not bookable", () => {
    const r = venueRecord([ask(90), ask(120), ask(100)]);
    expect(r).toMatchObject({ replyRate: 1, medianReplyMin: 100, bookable: false });
  });
  it("a reply inside a minute reads as such", () => {
    expect(venueRecord([ask(0), ask(0.4), ask(0.2)]).line).toBe("Plansy can ask for a table here. Answers 3 of 3 requests, usually within a minute.");
  });
  it("a venue that never answered says so", () => {
    expect(venueRecord([ask(null), ask(null), ask(null)]).line).toBe("Call them yourself: they have not answered any of 3 requests.");
  });
});
