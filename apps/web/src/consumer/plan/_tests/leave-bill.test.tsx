// pf37a: the leave sheet tells the person who paid an unsettled bill that leaving closes it.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { SquareUpView } from "@tonightly/contracts";
import { ME, PLAN, WANJIRU } from "./world";

vi.mock("../../session/SessionProvider", () => ({ useSession: () => ({ api: { call: async () => ({ squareUp: null }) } }) }));
import { LeaveBillNote, leavingClosesBill } from "../LeaveBillNote";

const su = (over: Partial<SquareUpView> = {}) => ({ id: "s", planId: PLAN, collectorId: ME, status: "open", ...over }) as SquareUpView;

describe("leaving with an open bill", () => {
  it("only for the person who paid, while it is open", () => {
    expect(leavingClosesBill(su(), ME)).toBe(true);
    expect(leavingClosesBill(su(), WANJIRU)).toBe(false);
    expect(leavingClosesBill(su({ status: "settled" }), ME)).toBe(false);
    expect(leavingClosesBill(su({ collectorId: null, payerGone: true }), ME)).toBe(false);
    expect(leavingClosesBill(null, ME)).toBe(false);
  });
  it("says what closes, and nothing otherwise", () => {
    expect(renderToStaticMarkup(<LeaveBillNote planId={PLAN} meId={ME} initial />)).toContain("If you leave, its Square up closes");
    expect(renderToStaticMarkup(<LeaveBillNote planId={PLAN} meId={ME} />)).toBe("");
  });
});
