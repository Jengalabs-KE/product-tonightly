import { describe, expect, it } from "vitest";
import { Plan, PlanComing, comingGuests, comingOf, comingText, tableSizeOf } from "../src";

const m = (firstName: string | null, state: string, joinApproved = true) => ({ firstName, state, joinApproved });
const coming = (over: Partial<PlanComing> = {}): PlanComing => ({ count: 3, maybe: 1, setByHand: false, names: [{ firstName: "Wanjiru", guest: false }, { firstName: "Akinyi", guest: true }], ...over });

describe("who is coming, as the screens read it", () => {
  it("takes the server's count and never adds the members again", () => {
    const plan = { coming: coming(), members: [m("Wanjiru", "in"), m("Otieno", "maybe")] };
    expect(comingOf(plan)).toEqual(coming());
    expect(comingGuests(comingOf(plan))).toEqual(["Akinyi"]);
    expect(comingText(comingOf(plan))).toBe("3 coming · 1 maybe");
    expect(tableSizeOf(plan)).toBe(3);
  });

  it("counts the members when an older server sends no count: maybe apart, and not the invited, the out or the unapproved", () => {
    const plan = { members: [m("Wanjiru", "in"), m(null, "in"), m("Otieno", "maybe"), m("Zuri", "out"), m("Imani", "invited"), m("Baraka", "in", false)] };
    expect(comingOf(plan)).toEqual({ count: 2, maybe: 1, setByHand: false, names: [{ firstName: "Wanjiru", guest: false }, { firstName: "Friend", guest: false }] });
    expect(Plan.shape.coming.safeParse(undefined).success).toBe(true);
  });

  it("asks for a table of 1 to 40", () => {
    expect(tableSizeOf({ coming: coming({ count: 0 }), members: [] })).toBe(1);
    expect(tableSizeOf({ coming: coming({ count: 55 }), members: [] })).toBe(40);
  });

  it("says no maybe when there is none", () => expect(comingText({ count: 1, maybe: 0 })).toBe("1 coming"));

  it("keeps nothing but a first name about a person", () => {
    const parsed = PlanComing.parse({ ...coming(), names: [{ firstName: "Akinyi", guest: true, phone: "+254700000001", guestId: "x", token: "y" }] });
    expect(parsed.names).toEqual([{ firstName: "Akinyi", guest: true }]);
  });
});
