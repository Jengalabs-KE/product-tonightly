// The vote reminder on the web plan page (plan/17 T33): a free wa.me link with the plan link,
// shown only while votes can still come in. Nothing is sent by the page itself.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Plan } from "@/src/consumer/plan/words";
import { Invite, voteIsOpen, voteReminderMessage, waShareUrl } from "@/src/consumer/plan/PlanSections";

const plan = (over: Partial<Plan> = {}): Plan =>
  ({
    id: "00000000-0000-4000-8000-000000000001", title: "Saturday dinner", occasion: "dinner", kind: "plan", status: "voting", crewId: null, cityId: null, areaId: null,
    planDate: "2026-12-05", proposedWindow: { start: "2026-12-05T16:00:00.000Z", end: "2026-12-05T19:00:00.000Z" }, agreedWindow: null, deadline: null, extended: false,
    settings: { anonymousPitches: false, openVoting: true, showPitchedBy: true, tillyPicks: true, pitchLimit: null, anyoneWithLink: true, approvalNeeded: false },
    linkCode: "abc123", keycode: "KTMBLA", organiserId: "00000000-0000-4000-8000-000000000002", myRole: "organiser", myState: "in", members: [],
    pitchAllowance: { limit: 3, used: 0, left: 3 }, version: 1, createdAt: "2026-12-03T08:00:00.000Z", ...over,
  }) as Plan;

const html = (p: Plan) => renderToStaticMarkup(React.createElement(Invite, { plan: p }));
const waLinks = (h: string) => [...h.matchAll(/href="(https:\/\/wa\.me\/\?text=[^"]*)"/g)].map((m) => (m[1] as string).replaceAll("&amp;", "&"));

describe("vote reminder message and link", () => {
  it("asks for the vote in plain words and carries the plan link", () => {
    const m = voteReminderMessage("Saturday dinner", "https://plansy.example/p/abc123");
    expect(m).toBe("Quick reminder: we still need your vote for Saturday dinner. It takes a minute: https://plansy.example/p/abc123");
  });

  it("opens with wa.me and no number, and the text comes back whole", () => {
    const m = voteReminderMessage("Saturday dinner", "https://plansy.example/p/abc123");
    const url = waShareUrl(m);
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(url.slice("https://wa.me/?text=".length))).toBe(m);
  });

  it("is offered only while answers and votes can still come in", () => {
    const want: Record<Plan["status"], boolean> = { draft: false, gathering: true, voting: true, locked: false, booking: false, booked: false, happened: false, cancelled: false, expired: false };
    for (const [s, v] of Object.entries(want)) expect(voteIsOpen(s as Plan["status"]), s).toBe(v);
  });
});

describe("the invite card on the plan page", () => {
  const friends = [{ userId: "u1", firstName: "Zawadi", state: "in", joinApproved: true }, { userId: "u2", firstName: "Baraka", state: "in", joinApproved: true }] as unknown as Plan["members"];
  it("shows no reminder while nobody else is in: there is nobody to remind", () => {
    expect(html(plan())).toContain("Share on WhatsApp");
    expect(html(plan())).not.toContain("Remind them to vote");
  });
  it("shows both the invite and the reminder while voting is open", () => {
    const h = html(plan({ members: friends }));
    expect(h).toContain("Share on WhatsApp");
    expect(h).toContain("Remind them to vote");
    const links = waLinks(h);
    expect(links).toHaveLength(2);
    const reminder = decodeURIComponent((links[1] as string).slice("https://wa.me/?text=".length));
    expect(reminder).toMatch(/^Quick reminder: we still need your vote for .+\. It takes a minute: https?:\/\/.+\/p\/abc123$/);
  });

  it("hides the reminder once the plan is decided or called off", () => {
    for (const status of ["locked", "booked", "cancelled"] as const) {
      const h = html(plan({ status, members: friends }));
      expect(h, status).toContain("Share on WhatsApp");
      expect(h, status).not.toContain("Remind them to vote");
    }
  });

  it("names no member in the reminder", () => {
    const links = waLinks(html(plan({ members: friends })));
    const reminder = decodeURIComponent((links[1] as string).slice("https://wa.me/?text=".length));
    expect(reminder).not.toMatch(/Zawadi|Baraka|\+?\d{9,}/);
  });
});
