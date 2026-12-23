// The links in notification templates must open a screen on the phone. This runs the real template
// URL through the phone's own link reader (apps/mobile/src/shell/links.ts, which imports nothing).
import { describe, expect, it } from "vitest";
import { pathFromLink } from "../../../apps/mobile/src/shell/links";
import { render } from "../src/templates";
import { zoned } from "../src/time";

const PLAN_ID = "00000000-0000-4000-8000-000000000001";

describe("the phone opens what the template links to", () => {
  it("a friend got home safe opens the plan's night page", () => {
    const { url } = render({
      type: "night_home_safe",
      payload: { firstName: "Baraka" },
      now: zoned("2027-02-06", "00:40", "Africa/Nairobi"),
      tz: "Africa/Nairobi",
      recipientIsOrganiser: false,
      place: null,
      event: null,
      crew: null,
      personFirstName: null,
      plan: {
        id: PLAN_ID, kind: "plan", title: null, occasion: "dinner", start: null, deadline: null,
        placeName: null, organiserFirstName: null, inCount: 2, votedCount: 0, partySize: null, ask: "vote" as const, canAddPlaces: true,
      },
    });
    expect(pathFromLink(url)).toBe(`/plan/${PLAN_ID}/directions`);
  });

  it("a friend asking 'Home safe?' opens the home-safe screen, where 'I'm home' is one tap", () => {
    const { url } = render({
      type: "night_home_safe_ask",
      payload: { firstName: "Baraka" },
      now: zoned("2027-02-06", "00:40", "Africa/Nairobi"),
      tz: "Africa/Nairobi",
      recipientIsOrganiser: false,
      place: null,
      event: null,
      crew: null,
      personFirstName: null,
      plan: {
        id: PLAN_ID, kind: "plan", title: null, occasion: "dinner", start: null, deadline: null,
        placeName: null, organiserFirstName: null, inCount: 2, votedCount: 0, partySize: null, ask: "vote" as const, canAddPlaces: true,
      },
    });
    expect(pathFromLink(url)).toBe(`/plan/${PLAN_ID}/home-safe`);
  });
});
