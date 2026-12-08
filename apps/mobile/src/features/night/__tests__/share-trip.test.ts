import { describe, expect, it } from "vitest";
import { shareTripMessage } from "../logic/homeSafe";

/**
 * "Share my trip" (T42): leaving the venue now, will say when home. Names the place being left, and
 * never carries a home address, a pin, a map link or any location.
 */
describe("share my trip", () => {
  it("names the venue being left and says they'll message when home", () => {
    expect(shareTripMessage("Saffron Yard", "Amani")).toBe("Amani here: I'm leaving Saffron Yard now and heading home. I'll message you when I'm home. Sent from Plansy.");
  });

  it("reads right without a venue or a name", () => {
    expect(shareTripMessage(null, null)).toBe("I'm leaving now and heading home. I'll message you when I'm home. Sent from Plansy.");
    expect(shareTripMessage("   ", null)).toBe("I'm leaving now and heading home. I'll message you when I'm home. Sent from Plansy.");
  });

  it("carries no address, no pin and no link, with or without a venue", () => {
    for (const t of [shareTripMessage("Saffron Yard", "Amani"), shareTripMessage(null, "Amani"), shareTripMessage(null, null)]) {
      expect(t).not.toMatch(/https?:|maps|www\.|-?\d+\.\d{3,}/i);
      expect(t).not.toMatch(/location|address|Mpaka|Westlands/i);
    }
  });

  it("keeps the venue name on one short line", () => {
    const t = shareTripMessage("Saffron\nYard ".repeat(30), null);
    expect(t).not.toContain("\n");
    expect(t.length).toBeLessThan(200);
  });
});
