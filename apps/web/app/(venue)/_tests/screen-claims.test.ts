/** What venue pages and the privacy page say (docs/quality/SCREEN-CLAIMS-2026-12-22.md, U56, U60, U61). */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STALE_LIMITS } from "@tonightly/contracts";
import { NOT_OPEN, opensSoonLine } from "../_lib/errors";

const file = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("venue pages and privacy say only what happens", () => {
  it("tells venues the same age limit guests see (U56)", () => {
    const listing = file("../_components/listing/ListingPage.tsx");
    expect(listing).toContain(`Guests see hours as old after ${STALE_LIMITS.placeMs / 86_400_000} days.`);
    expect(listing).not.toContain("once a month");
  });
  it("offers only the edits that exist (U61)", () => {
    for (const path of ["../_components/VenueHome.tsx", "../_components/claim/ClaimFlow.tsx"]) {
      expect(file(path)).not.toMatch(/hours, menu, photos and allergy info/);
      expect(file(path)).toContain("Menu, photos and allergy info come next.");
    }
  });
  it("names the sources of place data, with none bought (U60)", () => {
    const privacy = file("../../(consumer)/privacy/page.tsx");
    expect(privacy).not.toContain("data we buy");
    expect(privacy).toContain("open map data, public pages, venues and Takes");
  });
});

// pwfix36 (p13n2): the verb agrees, and everything that works is named.
describe("a part that is not open yet", () => {
  it("has a plural verb for a plural thing", () => {
    expect(opensSoonLine("Menu upload and allergens")).toBe("Menu upload and allergens open soon.");
    expect(opensSoonLine("Remove-or-correct requests")).toBe("Remove-or-correct requests open soon.");
    expect(opensSoonLine("The bookings list")).toBe("The bookings list opens soon.");
    expect(opensSoonLine("Editing your hours, contact, photos and menu")).toBe("Editing your hours, contact, photos and menu opens soon.");
  });
  it("names what works now", () => {
    expect(NOT_OPEN).toBe("This part of the venue page opens soon. Your claim, hours, contact details and Takes work now.");
  });
});
