/** The vote reminder (plan/17 T33): a free wa.me link with the plan link, only while votes can still come in. */
import { describe, expect, it } from "vitest";
import { planLink, voteIsOpen, voteReminderMessage, whatsappShareUrl } from "../logic/invite";
import type { PlanStatus } from "../logic/types";

const DAY = "2027-02-05"; // a Friday
const win = { start: `${DAY}T16:30:00.000Z`, end: `${DAY}T19:00:00.000Z` };

describe("vote reminder", () => {
  it("says what the plan is, asks for the vote, and carries the plan link", () => {
    const m = voteReminderMessage({ occasion: "dinner", planDate: DAY, window: win, linkCode: "abc123" });
    expect(m).toBe("Quick reminder: we still need your vote for Dinner on Friday 7:30 – 10pm. It takes a minute: http://127.0.0.1:5180/p/abc123");
    expect(m).toContain(planLink("abc123"));
  });

  it("works with no date yet, and names nobody", () => {
    const m = voteReminderMessage({ occasion: "dinner", planDate: null, window: null, linkCode: "abc123" });
    expect(m).toBe("Quick reminder: we still need your vote for Dinner. It takes a minute: http://127.0.0.1:5180/p/abc123");
    expect(m).not.toMatch(/\+?\d{9,}/);
  });

  it("opens with a free wa.me link and no number", () => {
    const m = voteReminderMessage({ occasion: "dinner", planDate: DAY, window: win, linkCode: "abc123" });
    const url = whatsappShareUrl(m);
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(url.slice("https://wa.me/?text=".length))).toBe(m);
  });

  it("is offered only while answers and votes can still come in", () => {
    const status: Record<PlanStatus, boolean> = { draft: false, gathering: true, voting: true, locked: false, booking: false, booked: false, happened: false, cancelled: false, expired: false };
    for (const [s, want] of Object.entries(status)) expect(voteIsOpen(s as PlanStatus), s).toBe(want);
  });
});
