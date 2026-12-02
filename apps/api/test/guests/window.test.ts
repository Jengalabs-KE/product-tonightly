import { describe, expect, it } from "vitest";
import { windowOf } from "../../src/modules/guests/routes";

describe("windowOf", () => {
  it("turns a Postgres range into ISO times", () => {
    expect(windowOf('["2026-12-05 16:30:00+00","2026-12-05 19:00:00+00")')).toEqual({ start: "2026-12-05T16:30:00.000Z", end: "2026-12-05T19:00:00.000Z" });
    expect(windowOf(null)).toBeNull();
    expect(windowOf("empty")).toBeNull();
  });
});
