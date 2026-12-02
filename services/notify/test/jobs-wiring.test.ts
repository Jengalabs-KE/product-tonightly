import { describe, expect, it, vi } from "vitest";

const calls: string[] = [];
vi.mock("../src/producers/index", () => ({
  produceThursdayNudge: async () => (calls.push("nudge"), { queued: 3, skipped: {} }),
  produceSavedPlaceAlerts: async () => (calls.push("saved"), { queued: 2, skipped: {} }),
}));
vi.mock("../src/producers", () => ({
  produceReminders: async () => 0,
  produceReviewNudges: async () => 0,
  produceOpeningSoon: async () => (calls.push("opening"), 1),
  produceNewNearYou: async () => (calls.push("near"), 4),
  produceThursdayIdeas: async () => (calls.push("OLD_ideas"), 9),
  produceFavouritePlaceEvents: async () => (calls.push("OLD_fav"), 9),
  produceAlerts: async () => (calls.push("OLD_alerts"), {}),
}));

import { createNotifyJobs } from "../src/jobs";
import * as pkg from "../src/index";

const jobs = () =>
  createNotifyJobs({
    db: { service: async (_u: unknown, fn: (tx: unknown) => unknown) => fn({}) } as never,
    notifier: { config: async () => ({}) } as never,
  });

describe("jobs call the new producers", () => {
  it("notify.thursday_ideas runs the organiser nudge, not the old every-member producer", async () => {
    calls.length = 0;
    expect(await jobs()["notify.thursday_ideas"]!(null)).toEqual({ queued: 3 });
    expect(calls).toEqual(["nudge"]);
  });
  it("notify.alerts runs saved-place alerts, not the old producer", async () => {
    calls.length = 0;
    expect(await jobs()["notify.alerts"]!(null)).toEqual({ favourite_place_event: 2, opening_soon: 1, new_near_you: 4 });
    expect(calls).toEqual(["saved", "opening", "near"]);
  });
  it("the package exports the new producers", () => {
    expect(typeof pkg.produceThursdayNudge).toBe("function");
    expect(typeof pkg.produceSavedPlaceAlerts).toBe("function");
  });
});
