import { describe, expect, it } from "vitest";
import {
  SCENARIO_CREWS,
  SCENARIO_EXTRA_PLACE,
  SCENARIO_PLACES,
  scenarioClock,
  scenarioCrew,
  scenarioTime,
} from "../src/index.js";

describe("scenario fixtures", () => {
  it("puts the scenario day on Friday 5 Feb 2027 in Nairobi", () => {
    const t = scenarioTime("20:00");
    expect(new Date(t).toISOString()).toBe("2027-02-05T17:00:00.000Z");
    expect(new Date(t).getUTCDay()).toBe(5);
    expect(scenarioClock(t)).toBe("20:00");
    expect(scenarioClock(scenarioTime("09:30", -1))).toBe("09:30");
  });

  it("gives every person and place a unique made-up id starting with sc-", () => {
    const ids = [
      ...SCENARIO_CREWS.flatMap((c) => c.people.map((p) => p.id)),
      ...SCENARIO_PLACES.map((p) => p.placeId),
      SCENARIO_EXTRA_PLACE.placeId,
    ];
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id.startsWith("sc-")).toBe(true);
  });

  it("returns a fresh copy each time, with people marked out on request", () => {
    const a = scenarioCrew("five-friends", { out: ["sc-musa"] });
    const b = scenarioCrew("five-friends");
    a[0]!.in = false;
    expect(b[0]!.in).toBe(true);
    expect(a.find((p) => p.id === "sc-musa")!.in).toBe(false);
    expect(() => scenarioCrew("nope")).toThrow();
  });
});
