/** T31: a Take tags up to 3 dishes; the same dish in other letters is one dish; edits send only a change. */
import { describe, expect, it } from "vitest";
import * as takesContract from "../../../../../api/src/modules/takes/contract";
import { PLACE, take } from "../../me/__tests__/b17Fake";
import { cleanDish, createBody, EMPTY, fromTake, MAX_DISH_CHARS, toggleDish, updateBody } from "../model";

describe("dish tags in the composer (T31)", () => {
  it("cleans a typed dish and caps its length", () => {
    expect(cleanDish("  mbuzi   choma ")).toBe("mbuzi choma");
    expect(cleanDish("x".repeat(80))).toHaveLength(MAX_DISH_CHARS);
    expect(cleanDish("   ")).toBe("");
  });

  it("toggles, treats other letters as the same dish, and stops at 3", () => {
    let l = toggleDish([], "Mbuzi choma");
    l = toggleDish(l, "dawa");
    expect(toggleDish(l, "MBUZI CHOMA")).toEqual(["dawa"]);
    l = toggleDish(l, "Chips masala");
    expect(toggleDish(l, "Tusker")).toEqual(l);
    expect(toggleDish(l, "  ")).toEqual(l);
  });

  it("sends dishes only when there are some, and the Takes contract accepts them", () => {
    expect(createBody({ ...EMPTY, overall: 4 }, { kind: "place", id: PLACE })).not.toHaveProperty("dishes");
    const body = createBody({ ...EMPTY, overall: 4, dishes: ["Mbuzi choma"] }, { kind: "place", id: PLACE });
    expect(body).toMatchObject({ dishes: ["Mbuzi choma"] });
    expect(takesContract.CreateTakeBody.safeParse(body).success).toBe(true);
  });

  it("an edit fills from the Take and sends dishes only when they changed", () => {
    const t = take({ id: "00000000-0000-4000-8000-0000000000c1", dishes: ["Dawa"] });
    const d = fromTake(t);
    expect(d.dishes).toEqual(["Dawa"]);
    expect(updateBody(d, t)).toBeNull();
    const out = updateBody({ ...d, dishes: [] }, t);
    expect(out).toEqual({ dishes: [] });
    expect(takesContract.UpdateTakeBody.safeParse(out).success).toBe(true);
  });
});
