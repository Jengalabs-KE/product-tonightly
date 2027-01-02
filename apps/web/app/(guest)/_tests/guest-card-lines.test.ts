// cardLines.ts holds lines of the guest page apart from the schemas. Every page says the same words: there is one of each.
import { describe, expect, it } from "vitest";
import * as light from "../_lib/guest/cardLines";
import * as present from "../_lib/guest/present";

it("the guest page takes them from the same place", () => {
  expect([present.heroTitle, present.closesLine, present.guestStage]).toEqual([light.heroTitle, light.closesLine, light.guestStage]);
});

describe("the two lines the Plans and Activity pages show", () => {
  it("titles an opened plan as the guest page does", () => {
    const windows = [null, { start: "2026-12-04T17:00:00Z", end: "2026-12-04T20:00:00Z" }, { start: "2026-12-04T21:30:00Z", end: "2026-12-04T23:00:00Z" }];
    const said = new Set<string>();
    for (const title of ["Dinner", "  Dinner  ", "  ", null])
      for (const window of windows)
        for (const date of ["2026-12-05", null]) {
          const card = { title, window, date, organiser: "Amani" };
          expect(light.heroTitle(card)).toBe(present.heroTitle(card));
          said.add(light.heroTitle(card));
        }
    expect([...said]).toEqual(expect.arrayContaining(["Dinner, Friday 8pm", "Sat 5 Dec", "A plan", "Dinner"]));
  });

  it("says when picks close as the guest page does", () => {
    const now = Date.parse("2026-12-04T08:00:00Z");
    for (const cutoff of [null, "2026-12-04T15:00:00Z", "2026-12-05T15:00:00Z", "2026-12-09T15:00:00Z", "2026-12-04T08:00:00Z", "2026-12-04T07:00:00Z"])
      expect(light.closesLine({ cutoff }, now)).toBe(present.closesLine({ cutoff }, now));
    expect(light.closesLine({ cutoff: "2026-12-04T15:00:00Z" }, now)).toBe("Picks close at 6pm");
  });
});
