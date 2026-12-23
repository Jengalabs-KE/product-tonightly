/** The signed-in guest's "It's on" card says only what the plan holds (screen claims U2, U14, U15, U17). Made-up people only. */
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ItsOn } from "../_components/plan/ItsOn";
import { Message } from "../_components/guest/Message";
import { ItsOn as LinkItsOn } from "../_components/guest/GuestApp";

const id = (n: number) => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, "0")}`;
const who = (n: number, firstName: string, state: string) => ({ userId: id(100 + n), firstName, role: n === 0 ? "organiser" : "member", state, joinApproved: true, answered: true });

function draw(status: string, eventStatus: string | null = null, going?: number): string {
  const plan = { id: id(1), status, ...(going === undefined ? {} : { coming: { count: going, maybe: 1, setByHand: false, names: [] } }), myRole: "member", myState: "in", title: "Dinner", occasion: "dinner", loop: null, pitchAllowance: { limit: 3, used: 0, left: 3 },
    members: [who(0, "Amani", "in"), who(1, "Wanjiru", "in"), who(2, "Otieno", "maybe"), who(3, "Achieng", "invited")] };
  const target = { name: "Test Kitchen One", category: "music", startsAt: null, eventStatus };
  const data = { plan, pitches: [{ id: id(2), status: "active", mine: false, flags: [], target }], votes: {}, totals: null, needs: null, availability: null, resultFailed: false,
    result: { status: "decided", winningPitchId: id(2), runnerUpIds: [], reasons: [], needsOrganiserConfirm: false, organiserConfirmed: true, tieMessage: null } };
  return renderToStaticMarkup(React.createElement(ItsOn, { data: data as never, planId: id(1) })).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
}

describe("It's on, for a guest", () => {
  it.each([["cancelled", "Cancelled"], ["postponed", "Postponed"], ["sold_out", "Sold out"]])("an event that is %s says so (U2)", (status, word) => {
    expect(draw("locked", status)).toContain(`${word}. The event page says so now.`);
    expect(draw("locked", "scheduled")).not.toContain("The event page says so now.");
  });

  it("never says Tilly is booking, or that the venue will answer (U14)", () => {
    const out = draw("booking");
    expect(out).toContain("The booking at Test Kitchen One is being sorted.");
    expect(out).not.toMatch(/Tilly is booking|when they answer/);
  });

  it("'booked' is the plan's mark, not the venue's word (U15)", () => {
    const out = draw("booked");
    expect(out).toContain("This plan is marked as booked at Test Kitchen One. Ask Amani for the booking details.");
    expect(out).not.toContain("is confirmed");
  });

  it("counts only people who said they are in; a maybe is apart (U17)", () => {
    expect(draw("locked")).toMatch(/2 going · 1 maybe/);
  });

  it("a called-off plan says who called it off, or only that it is off when the link may not name them", () => {
    const html = (by: string | null) => renderToStaticMarkup(React.createElement(Message, { kind: "called_off", code: "FRIDINNER", by }));
    expect(html("Zawadi")).toContain("Zawadi called it off. There&#x27;s nothing left to answer.");
    expect(html(null)).toContain("This plan was called off");
    expect(html(null)).not.toMatch(/called it off|expired/);
  });

  it("a plan called off never says that nothing is booked (U16)", () => {
    const page = readFileSync(join(import.meta.dirname, "../_components/plan/PlanHome.tsx"), "utf8");
    expect(page).not.toContain("Nothing is booked, and nobody pays anything");
    expect(page).toContain("If you booked a table, cancel it with the venue.");
  });
});

describe("pf20-fix2: an event that is off, and guests in the count", () => {
  it.each([["cancelled", "This event was cancelled"], ["postponed", "This event was postponed"]])("no \"It's on\" over an event that is %s", (status, headline) => {
    const out = draw("locked", status);
    expect(out).toContain(headline);
    expect(out).not.toContain("It's on");
  });

  it("the going count includes guests", () => {
    expect(draw("locked", null, 5)).toMatch(/5 going · 1 maybe/);
  });

  const link = (eventStatus: string | null) => {
    const card = { planId: id(1), status: "locked", mode: "open", shape: "pick_place", title: "Dinner", area: null, date: null, window: null, cutoff: null, organiser: "Amani", inCount: 2, options: [],
      winner: { pitchId: id(2), name: "Test Night", meta: null, photoUrl: null, why: null, eventStatus }, you: null, names: null, plusGuests: 0 };
    return renderToStaticMarkup(React.createElement(LinkItsOn, { code: "c", card: card as never, busy: null, error: null, name: "", setName: () => {}, onAnswer: () => {}, onSaveName: () => {} })).replace(/&#x27;/g, "'");
  };
  it("the guest link drops the tick and the headline, and shows the warning", () => {
    const off = link("cancelled");
    expect(off).toContain("This event was cancelled");
    expect(off).not.toContain("It's on");
    expect(off).not.toContain("pg-tick");
    expect(off).toContain("Cancelled. The event page says so now.");
    const on = link("scheduled");
    expect(on).toContain("It's on.");
    expect(on).toContain("pg-tick");
  });
});
