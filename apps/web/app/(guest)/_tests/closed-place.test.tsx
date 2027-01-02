// Walk 4, M5: the place closes after the decision. A guest has no account and gets no message, so the
// link page is all they have: it says so.
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../_components/guest/SquareUp", () => ({ GuestSquareUpSection: () => null }));

import { ItsOn } from "../_components/guest/GuestApp";
import { isGuestCard, type GuestCard } from "../_lib/guest/contract";

const card = (placeStatus: string | null, over: Partial<GuestCard> = {}): GuestCard => ({
  planId: "p", status: "booked", mode: "simple", shape: "pick_place", title: "Dinner", area: "Westlands", date: "2026-12-25", window: null, cutoff: null, organiser: "Amani", inCount: 3,
  options: [], winner: { pitchId: "a", name: "Saffron Yard", meta: null, photoUrl: null, why: null, placeStatus }, you: null, names: null, plusGuests: 0, ...over,
});
const nothing = () => undefined;
const draw = (c: GuestCard) =>
  renderToStaticMarkup(<ItsOn code="CLOSEDPL1" card={c} busy={null} error={null} name="" setName={nothing} onAnswer={nothing} onSaveName={nothing} />)
    .replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("the guest's page when the place closed after the decision", () => {
  // Three weeks before the made-up plan's day.
  beforeAll(() => { vi.setSystemTime(new Date("2026-12-04T12:00:00Z")); });
  afterAll(() => { vi.useRealTimers(); });
  it.each([["closed_temporarily", "closed for now"], ["closed_permanently", "closed for good"], ["opening_soon", "not open yet"]])("%s: says so, and no longer \"It's on\"", (status, word) => {
    expect(isGuestCard(card(status))).toBe(true);
    const out = draw(card(status));
    expect(out).toContain(`This place is ${word}`);
    expect(out).toContain(`We have Saffron Yard as ${word}. Check with Amani before you go.`);
    expect(out).not.toContain("It's on");
  });

  it("an invite says it too, and with no organiser named it says who to ask", () => {
    const out = draw(card("closed_permanently", { shape: "rsvp", organiser: null }));
    expect(out).toContain("This place is closed for good");
    expect(out).toContain("Check with the organiser before you go.");
    expect(out).not.toContain("You're invited");
  });

  it.each(["open", "unverified", null])("%s: nothing is said", (status) => {
    const out = draw(card(status));
    expect(out).toContain("It's on");
    expect(out).not.toMatch(/closed for/);
  });

  it("after the night the warning goes away", () => {
    vi.setSystemTime(new Date("2026-12-26T12:00:00Z"));
    const out = draw(card("closed_permanently", { status: "happened" }));
    expect(out).toContain("That was the night.");
    expect(out).not.toMatch(/closed for/);
  });
});
