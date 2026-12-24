import { describe, expect, it } from "vitest";
import { partiesOn } from "../src/parties-switch";

describe("PARTIES, the one setting for parties", () => {
  it("is off when not set, in every environment", () => {
    for (const TONIGHTLY_ENV of [undefined, "local", "test", "staging", "production"]) expect(partiesOn({ TONIGHTLY_ENV })).toBe(false);
  });
  it("only the exact word turns it on", () => {
    expect(partiesOn({ PARTIES: "on" })).toBe(true);
    expect(partiesOn({ PARTIES: " on " })).toBe(true);
    for (const v of ["", "off", "ON", "true", "1", "no"]) expect(partiesOn({ PARTIES: v }), v).toBe(false);
  });
});
