// lightContract.ts holds copies of a few helpers of @tonightly/contracts, so that the plan page's first load does
// not carry the schemas. These tests hold every copy to its original.
import * as contracts from "@tonightly/contracts";
import { describe, expect, it } from "vitest";
import * as light from "./lightContract";

const loose = (f: unknown) => f as (...args: unknown[]) => unknown;

describe("the light copies of the contract helpers", () => {
  it("has the same words", () => {
    expect(light.ALL_GONE_LINE).toBe(contracts.ALL_GONE_LINE);
    expect(light.TABLE_STATUS_TEXT).toEqual(contracts.TABLE_STATUS_TEXT);
    expect(Object.keys(light.TABLE_STATUS_TEXT).sort()).toEqual([...contracts.TableStatus.options].sort());
  });

  it("says the same when every option is gone, for every plan", () => {
    const gone = { status: "active", mine: false };
    const lists = [[], [gone], [{ ...gone, mine: true }], [{ ...gone, target: {} }], [{ ...gone, status: "removed", mine: true }], [gone, { ...gone, target: {} }], [gone, { ...gone, status: "replaced", mine: true }]];
    let said = new Set<unknown>();
    for (const status of contracts.PlanStatus.options)
      for (const myState of contracts.MemberState.options)
        for (const myRole of contracts.MemberRole.options)
          for (const loop of [null, {}])
            for (const limit of [0, 1])
              for (const left of [0, 1])
                for (const pitches of lists) {
                  const plan = { status, myState, myRole, loop, pitchAllowance: { limit, left } };
                  const original = contracts.allGoneText(plan, pitches);
                  expect(light.allGoneText(plan, pitches)).toBe(original);
                  said = said.add(original);
                }
    // The plans above reach every answer there is: nothing, the line alone, and each of its two endings.
    expect(said.size).toBe(4);
  });

  it("counts who is coming the same way", () => {
    const member = (state: string, joinApproved: boolean, firstName: string | null) => ({ state, joinApproved, firstName });
    const members = [member("in", true, "Amina"), member("in", true, null), member("in", true, "  "), member("maybe", true, "Otieno"), member("in", false, "Wanjiru"), member("out", true, "Kip"), member("maybe", false, "Njeri")];
    const sent = { count: 45, maybe: 0, setByHand: true, names: [{ firstName: "Amina", guest: false }, { firstName: "Baraka", guest: true }] };
    for (const plan of [{ members: [] }, { members }, { members, coming: sent }]) {
      const original = loose(contracts.comingOf)(plan) as contracts.PlanComing;
      const copy = loose(light.comingOf)(plan) as contracts.PlanComing;
      expect(copy).toEqual(original);
      expect(light.comingGuests(copy)).toEqual(contracts.comingGuests(original));
      expect(light.comingText(copy)).toBe(contracts.comingText(original));
      expect(light.tableSizeOf(plan as never)).toBe(loose(contracts.tableSizeOf)(plan));
    }
    expect(light.comingText({ count: 2, maybe: 1 })).toBe(contracts.comingText({ count: 2, maybe: 1 }));
  });
});
