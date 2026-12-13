import { describe, expect, it } from "vitest";
import { placeChecked } from "../components/cards";

/** ps25: the place page says "Checked <date>" or "Not checked yet" (docs/product/23). */
const now = new Date("2026-12-09T18:00:00Z");

describe("placeChecked", () => {
  it("says Checked <date> for a check by a person, in Nairobi's time zone", () => {
    // 22:30 UTC on 4 Dec is 01:30 on 5 Dec in Nairobi.
    expect(placeChecked({ lastVerified: "2026-12-04T22:30:00Z", lastSeen: "2026-12-08T10:00:00Z" }, now)).toEqual({ text: "Checked 5 Dec 2026", stale: false });
  });
  it("is stale after 30 days", () => {
    expect(placeChecked({ lastVerified: "2026-10-01T10:00:00Z", lastSeen: null }, now)).toEqual({ text: "Checked 1 Oct 2026", stale: true });
  });
  it("never calls a source's last listing a check", () => {
    const f = placeChecked({ lastVerified: null, lastSeen: "2026-12-01T10:00:00Z" }, now);
    expect(f.text).toBe("Not checked yet · seen in a source 1 Dec 2026");
    expect(f.text.startsWith("Checked")).toBe(false);
  });
  it("says Not checked yet when there is nothing", () => {
    expect(placeChecked({ lastVerified: null, lastSeen: null }, now)).toEqual({ text: "Not checked yet", stale: true });
  });
  it("takes the city's own time zone", () => {
    expect(placeChecked({ lastVerified: "2026-12-04T22:30:00Z", lastSeen: null }, now, "UTC").text).toBe("Checked 4 Dec 2026");
  });
});
