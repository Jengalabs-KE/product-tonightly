// "Most people" and the line (plan/17 T36) and "Hide votes until the vote closes" (T39) on the web
// plan page and the guest page. Every name here is made up.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Plan } from "@/src/consumer/plan/words";
import { HideVotes, lineWords, Seats, seatsLine } from "@/src/consumer/plan/PlanSections";
import { LinePanel } from "@/app/(guest)/_components/guest/GuestApp";
import { apiBackend } from "@/app/(guest)/_lib/guest/backend";
import { isGuestCard, type GuestCard } from "@/app/(guest)/_lib/guest/contract";

// Drawn on the server, where effects and taps do not run: the API is never called.
vi.mock("@/src/consumer/session/SessionProvider", async (original) => ({
  ...(await original<typeof import("@/src/consumer/session/SessionProvider")>()),
  useSession: () => ({ api: {} }),
}));

const ORG = "00000000-0000-4000-8000-000000000002";
const plan = (over: Partial<Plan> = {}): Plan =>
  ({
    id: "00000000-0000-4000-8000-000000000001", title: "Choma Sundays", occasion: "dinner", kind: "plan", status: "voting", crewId: null, cityId: null, areaId: null,
    planDate: "2026-12-14", proposedWindow: { start: "2026-12-14T11:00:00.000Z", end: "2026-12-14T14:00:00.000Z" }, agreedWindow: null, deadline: null, extended: false,
    settings: { anonymousPitches: false, openVoting: false, showPitchedBy: true, tillyPicks: true, pitchLimit: null, anyoneWithLink: true, approvalNeeded: false },
    linkCode: "abc123", keycode: "KTMBLA", organiserId: ORG, myRole: "organiser", myState: "in", members: [],
    pitchAllowance: { limit: 3, used: 0, left: 3 }, version: 1, createdAt: "2026-12-03T08:00:00.000Z", ...over,
  }) as Plan;

const seats = {
  limit: 8, going: 8, waiting: 2, you: null,
  line: [
    { kind: "member" as const, id: "00000000-0000-4000-8000-0000000000f1", firstName: "Faith", position: 1, offerUntil: null },
    { kind: "guest" as const, id: "00000000-0000-4000-8000-0000000000f2", firstName: "Tom", position: 2, offerUntil: null },
  ],
};
const render = (el: React.ReactElement) => renderToStaticMarkup(el);

describe("most people and the line (T36)", () => {
  it("says the counts and the place in line in plain words", () => {
    expect(seatsLine(seats)).toBe("8 of 8 going · 2 waiting");
    expect(seatsLine({ ...seats, limit: null, waiting: 0 })).toBe("8 going");
    expect(lineWords(1)).toBe("First in line");
    expect(lineWords(2)).toBe("Second in line");
    expect(lineWords(7)).toBe("7th in line");
  });

  it("shows the organiser the line, a raise to fit everyone, and the limit control", () => {
    const h = render(React.createElement(Seats, { plan: plan({ seats }), part: "line", onChange: () => undefined }));
    // The limit itself is set in "Plan settings".
    const limit = render(React.createElement(Seats, { plan: plan({ seats }), part: "limit", onChange: () => undefined }));
    expect(limit).toContain("Most people");
    expect(limit).toContain("8 of 8 going · 2 waiting");
    expect(h).toContain("8 of 8 going · 2 waiting");
    expect(h).toContain("Waiting in line · 2");
    expect(h).toContain("Faith");
    expect(h).toContain("Second in line");
    expect(h).toContain("Raise the limit to 10");
  });

  it("shows someone waiting their place, and a seat offered with Take the seat; never the line", () => {
    const member = { ...seats, line: null };
    const waiting = render(React.createElement(Seats, { plan: plan({ myRole: "member", myState: "invited", seats: { ...member, you: { position: 2, offerUntil: null } } }), part: "line", onChange: () => undefined }));
    expect(waiting).toContain("second in line");
    expect(waiting).toContain("Leave the line");
    expect(waiting).not.toContain("Faith");
    const offered = render(React.createElement(Seats, { plan: plan({ myRole: "member", myState: "invited", seats: { ...member, you: { position: 1, offerUntil: "2026-12-14T09:30:00.000Z" } } }), part: "line", onChange: () => undefined }));
    expect(offered).toContain("Take the seat");
    expect(offered).toContain("A seat came free");
  });

  it("shows nothing to a member when there is no limit", () => {
    for (const part of ["line", "limit"] as const) expect(render(React.createElement(Seats, { plan: plan({ myRole: "member", seats: null }), part, onChange: () => undefined }))).toBe("");
  });
});

describe("hide votes until the vote closes (T39)", () => {
  it("is a switch for the organiser only, while the vote is open", () => {
    const on = render(React.createElement(HideVotes, { plan: plan({ settings: { ...plan().settings, hideVotes: true } }), onChange: () => undefined }));
    expect(on).toContain("Hide votes until the vote closes");
    expect(on).toContain("checked");
    expect(render(React.createElement(HideVotes, { plan: plan({ myRole: "member" }), onChange: () => undefined }))).toBe("");
    expect(render(React.createElement(HideVotes, { plan: plan({ status: "locked" }), onChange: () => undefined }))).toBe("");
  });
});

describe("the guest page", () => {
  const card: GuestCard = {
    planId: "p1", status: "voting", mode: "open", shape: "pick_place", title: "Dinner", area: null, date: null, window: null, cutoff: null,
    organiser: "Amani", inCount: 8, options: [{ pitchId: "x", name: "Test Grill", meta: null, photoUrl: null, counts: null, mine: "in", picked: false }],
    winner: null, you: { firstName: "Chiku", state: "invited" }, names: null, plusGuests: 0,
    votesHidden: true, seats: { limit: 8, going: 8, waiting: 2, you: { position: 2, offerUntil: null } },
  };

  it("takes a card with hidden votes and a place in line, and refuses a broken one", () => {
    expect(isGuestCard(card)).toBe(true);
    expect(isGuestCard({ ...card, seats: { ...card.seats, going: -1 } })).toBe(false);
    expect(isGuestCard({ ...card, votesHidden: "yes" })).toBe(false);
  });

  it("tells a guest in line where they are, and offers the seat when it comes free", () => {
    const busy = null;
    expect(render(React.createElement(LinePanel, { card, busy, onTake: () => undefined, onLeave: () => undefined }))).toContain("second in line");
    const offered = { ...card, seats: { ...card.seats!, you: { position: 1, offerUntil: "2026-12-14T09:30:00.000Z" } } };
    expect(render(React.createElement(LinePanel, { card: offered, busy, onTake: () => undefined, onLeave: () => undefined }))).toContain("Take the seat");
    expect(render(React.createElement(LinePanel, { card: { ...card, seats: undefined }, busy, onTake: () => undefined, onLeave: () => undefined }))).toBe("");
  });

  it("calls the API's seat and line routes with the guest's token", async () => {
    const seen: string[] = [];
    const f = vi.fn(async (u: string | URL | Request, init?: RequestInit) => {
      seen.push(`${init?.method} ${String(u).replace(/^.*\/guest\/plans/, "")} ${(init?.headers as Record<string, string>)["x-guest-token"]}`);
      return new Response(JSON.stringify(card), { status: 200, headers: { "content-type": "application/json" } });
    });
    const be = apiBackend(f as unknown as typeof fetch);
    expect((await be.takeSeat("ABCDEFGHJK", "gst_token_0123456789abcdef")).ok).toBe(true);
    expect((await be.leaveLine("ABCDEFGHJK", "gst_token_0123456789abcdef")).ok).toBe(true);
    expect(seen).toEqual(["POST /ABCDEFGHJK/seat gst_token_0123456789abcdef", "DELETE /ABCDEFGHJK/line gst_token_0123456789abcdef"]);
  });
});
