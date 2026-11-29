import { describe, expect, it } from "vitest";
import * as geo from "../src/index.js";

describe("public API", () => {
  it("exports the B11 surface", () => {
    for (const name of [
      "findArea",
      "nearestArea",
      "matchAreaName",
      "snapToArea",
      "estimateMinutes",
      "estimateTrip",
      "createOsrmProvider",
      "withFallback",
      "travelMinutesByPlace",
      "buildMapStyle",
    ]) {
      expect(typeof (geo as Record<string, unknown>)[name], name).toBe("function");
    }
    expect(typeof geo.estimatorProvider.travel).toBe("function");
    expect(geo.LAUNCH_AREAS).toHaveLength(9);
  });
});
