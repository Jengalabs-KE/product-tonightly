/**
 * pb7 Activity (prototype v3 `activity`): "Needs you" first (unread items that ask the person to do something),
 * then "Earlier". Each row's icon tile follows its kind.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { ActivityScreen } from "..";
import { needsYou, splitActivity, tileFor } from "../kinds";
import { b17Harness } from "../../me/__tests__/harness";

vi.setConfig({ testTimeout: 20_000 });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const item = (type: string, opened = false, at = "2026-12-15T17:00:00+03:00") =>
  ({ id: `33333333-3333-4333-8333-${String(Math.abs(hash(type + at + opened))).padStart(12, "0").slice(0, 12)}`, type, title: type, body: "", url: "plansy://plans", at, opened });
function hash(s: string) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return h;
}

describe("which items need you", () => {
  it("invites, votes, Still coming?, How was it? and money asks need you while unread", () => {
    for (const t of ["plan_invite", "plan_nudge", "plan_lock_prompt", "plan_rsvp_prompt", "review_nudge", "squareup_request", "plan_keep_or_cancel", "booking_counter_offer", "plan_pitch"]) {
      expect(needsYou(item(t)), t).toBe(true);
    }
  });

  it("news, confirmations and anything already opened do not", () => {
    for (const t of ["plan_locked", "booking_confirmed", "freed_up", "new_near_you", "take_comment", "thursday_plan"]) expect(needsYou(item(t)), t).toBe(false);
    expect(needsYou(item("plan_invite", true))).toBe(false);
  });

  it("splits into Needs you and Earlier, keeping the feed's order inside each", () => {
    const a = item("plan_invite", false, "2026-12-15T18:00:00+03:00");
    const b = item("plan_locked", false, "2026-12-15T17:30:00+03:00");
    const c = item("review_nudge", false, "2026-12-15T17:00:00+03:00");
    const { needs, earlier } = splitActivity([a, b, c]);
    expect(needs.map((x) => x.type)).toEqual(["plan_invite", "review_nudge"]);
    expect(earlier.map((x) => x.type)).toEqual(["plan_locked"]);
  });

  it("each kind has its own tile", () => {
    expect(tileFor("plan_invite").icon).toBe("users-three");
    expect(tileFor("plan_nudge").icon).toBe("timer");
    expect(tileFor("plan_rsvp_prompt").icon).toBe("hourglass-medium");
    expect(tileFor("review_nudge").icon).toBe("star");
    expect(tileFor("freed_up").icon).toBe("bell");
    expect(tileFor("plan_locked").icon).toBe("check-circle");
    expect(tileFor("take_reaction").icon).toBe("thumbs-up");
    expect(tileFor("something_new").icon).toBe("bell");
  });
});

describe("the Activity screen", () => {
  it("shows the unread pitch under Needs you and the read comment under Earlier", async () => {
    const h = await b17Harness();
    render(h.wrap(<ActivityScreen />));
    const needs = await screen.findByTestId("activity-needs");
    const earlier = screen.getByTestId("activity-earlier");
    // One list now: each group is its heading and then its rows, so order says which group a row is in.
    const after = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const pitch = screen.getByText("Wanjiru pitched Kiko's Kitchen.");
    const comment = screen.getByText("Wanjiru commented on your Take.");
    expect(within(needs).getByText("Needs you")).toBeTruthy();
    expect(after(needs, pitch) && after(pitch, earlier)).toBe(true);
    expect(after(earlier, comment)).toBe(true);
    expect(screen.getByText("Needs you")).toBeTruthy();
    expect(screen.getByText("Earlier")).toBeTruthy();
  });

  it("a row still opens its link and is marked read", async () => {
    const h = await b17Harness();
    render(h.wrap(<ActivityScreen />));
    const row = await screen.findByTestId("activity-33333333-3333-4333-8333-000000000001");
    expect(row.getAttribute("aria-label")).toMatch(/^New\./);
    fireEvent.click(row);
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    await waitFor(() => expect(h.world.calls.some((c) => c.method === "POST" && c.path.endsWith("/opened"))).toBe(true));
  });

  it("opened with no connection: Try again brings back the list and our notice, and its error goes (pxwalk11)", async () => {
    const h = await b17Harness();
    const list = h.hold("GET /me/activity");
    const ours = h.hold("GET /me/moderation-notices");
    render(h.wrap(<ActivityScreen />));
    list.lose();
    ours.lose();
    const retry = await screen.findByText("Try again");
    await waitFor(() => expect(screen.getAllByText(/We can't reach Plansy right now/)).toHaveLength(2));
    fireEvent.click(retry);
    expect(await screen.findByText("We hid something you posted")).toBeTruthy();
    expect(await screen.findByText("Wanjiru pitched Kiko's Kitchen.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(/We can't reach Plansy right now/)).toBeNull());
  });

  it("only our notice failed to load: it has its own Try again, which brings it (pxwalk11)", async () => {
    const h = await b17Harness();
    const ours = h.hold("GET /me/moderation-notices");
    render(h.wrap(<ActivityScreen />));
    ours.lose();
    fireEvent.click(await screen.findByTestId("notices-retry"));
    expect(await screen.findByText("We hid something you posted")).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("notices-retry")).toBeNull());
  });

  it("with nothing at all, says nothing needs you", async () => {
    const h = await b17Harness();
    h.world.activity.length = 0;
    render(h.wrap(<ActivityScreen />));
    expect(await screen.findByText("Nothing needs you")).toBeTruthy();
  });
});
