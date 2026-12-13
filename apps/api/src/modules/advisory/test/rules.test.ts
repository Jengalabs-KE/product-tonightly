import { describe, expect, it } from "vitest";
import { addDays, applyAdvisories, decide, hiddenAreaMessage, isActive, nairobiDay, noteFor, otherAreas, type Advisory } from "../rules";

/** The pure rules (ps30): days in Nairobi time, hide over warn, applying to a list. Made-up areas. */

const A = "00000000-0000-4000-8000-0000000a0001";
const B = "00000000-0000-4000-8000-0000000a0002";
const C = "00000000-0000-4000-8000-0000000a0003";

function adv(over: Partial<Advisory> = {}): Advisory {
  return {
    id: "00000000-0000-4000-8000-0000000d0001", areaId: A, areaName: "CBD", cityId: "c", citySlug: "nairobi", level: "hide",
    message: "Made-up protest march: roads closed in the area.", firstDay: "2026-12-10", lastDay: "2026-12-10", liftedAt: null, ...over,
  };
}

describe("which advisories are on", () => {
  it("is on from 00:00 on the first day to the end of the last day, Nairobi time (UTC+3), and not outside", () => {
    const a = adv({ firstDay: "2026-12-10", lastDay: "2026-12-11" });
    expect(isActive(a, new Date("2026-12-09T20:59:59Z"))).toBe(false); // 23:59:59 on the 9th in Nairobi
    expect(isActive(a, new Date("2026-12-09T21:00:00Z"))).toBe(true); // 00:00 on the 10th in Nairobi
    expect(isActive(a, new Date("2026-12-11T20:59:59Z"))).toBe(true); // 23:59:59 on the 11th
    expect(isActive(a, new Date("2026-12-11T21:00:00Z"))).toBe(false); // 00:00 on the 12th
  });

  it("a lifted advisory is off at once", () => {
    expect(isActive(adv({ liftedAt: "2026-12-10T08:00:00Z" }), new Date("2026-12-10T12:00:00Z"))).toBe(false);
  });

  it("works out the Nairobi day and adds days", () => {
    expect(nairobiDay(new Date("2026-12-31T21:30:00Z"))).toBe("2027-01-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("hide and warn", () => {
  const at = new Date("2026-12-10T16:00:00Z");

  it("hide beats warn when both apply to one area on one day", () => {
    const list = [adv({ id: "w", level: "warn", message: "Warn line for the test." }), adv({ id: "h", level: "hide" })];
    const d = decide(list, A, at);
    expect(d.action).toBe("hide");
    expect(d.action === "hide" && d.advisory.id).toBe("h");
  });

  it("hide drops the area's items; warn keeps them with the message; others are untouched", () => {
    const items = [
      { id: "p1", area: A },
      { id: "p2", area: B },
      { id: "p3", area: C },
      { id: "p4", area: null },
    ];
    const list = [adv({ areaId: A, level: "hide" }), adv({ id: "w", areaId: B, level: "warn", message: "Expect slow traffic (test)." })];
    const r = applyAdvisories(items, list, (i) => i.area, () => at);
    expect(r.hidden).toBe(1);
    expect(r.kept.map((k) => k.item.id)).toEqual(["p2", "p3", "p4"]);
    expect(r.kept[0]!.note?.message).toBe("Expect slow traffic (test).");
    expect(r.kept[1]!.note).toBeUndefined();
  });

  it("each item counts on its own day (an event on another day is not hidden)", () => {
    const items = [{ id: "e1", at: new Date("2026-12-10T17:00:00Z") }, { id: "e2", at: new Date("2026-12-12T17:00:00Z") }];
    const r = applyAdvisories(items, [adv()], () => A, (i) => i.at);
    expect(r.kept.map((k) => k.item.id)).toEqual(["e2"]);
  });

  it("a named record gets a note for any advisory in the next days, never dropped", () => {
    expect(noteFor([adv()], A, "2026-12-08", "2026-12-15")?.level).toBe("hide");
    expect(noteFor([adv()], A, "2026-12-11", "2026-12-15")).toBeUndefined();
  });
});

describe("asking by name for a hidden area", () => {
  it("says why and offers other areas that are not hidden", () => {
    const at = new Date("2026-12-10T16:00:00Z");
    const list = [adv(), adv({ id: "x", areaId: C, areaName: "Kilimani" })];
    const others = otherAreas([{ id: A, name: "CBD" }, { id: B, name: "Westlands" }, { id: C, name: "Kilimani" }], list, A, at);
    expect(others).toEqual(["Westlands"]);
    const m = hiddenAreaMessage(list[0]!, ["Westlands", "Upper Hill"]);
    expect(m).toBe("I'm leaving CBD out that day. Made-up protest march: roads closed in the area. Try Westlands or Upper Hill instead.");
  });
});
