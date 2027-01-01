// A guest's decided card says why it won once (journey fault F9), also for results already stored with
// the line as both the summary and the only reason. All data is made up.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PITCH_A, makeData, makeResult } from "@/src/consumer/plan/_tests/world";
import { ItsOn } from "../_components/plan/ItsOn";
import { ItsOn as LinkItsOn } from "../_components/guest/GuestApp";
import type { GuestCard } from "../_lib/guest/contract";

const LINE = "Saffron Yard won. 3 of 3 picked it.";

describe("why it won", () => {
  it("is said once", () => {
    const data = makeData({ planOver: { status: "locked", deadline: null }, result: makeResult({ winningPitchId: PITCH_A, summary: LINE, reasons: [LINE] }) });
    const html = renderToStaticMarkup(<ItsOn data={{ ...data, needs: null, availability: null, resultFailed: false } as never} planId={data.plan.id} />);
    expect(html.split(LINE).length - 1).toBe(1);
  });
});

// The card carries no word on how the plan locked, and the timer or a co-organiser may have done it.
describe("the link page on a locked plan", () => {
  // Before its day.
  beforeAll(() => { vi.setSystemTime(new Date("2026-12-04T12:00:00Z")); });
  afterAll(() => { vi.useRealTimers(); });
  const page = (organiser: string | null) => {
    const card: GuestCard = {
      planId: "p", status: "locked", mode: "open", shape: "pick_place", title: "Dinner", area: "Westlands", date: "2026-12-25", window: null, cutoff: null,
      organiser, inCount: 2, options: [], winner: null, you: null, names: null, plusGuests: 0,
    };
    const noop = () => {};
    return renderToStaticMarkup(<LinkItsOn code="ABC" card={card} busy={null} error={null} name="" setName={noop} onAnswer={noop} onSaveName={noop} />);
  };

  it("does not say the organiser locked it", () => {
    expect(page("Wanjiru")).toContain("Wanjiru&#x27;s plan is decided.");
    expect(page("Wanjiru")).not.toContain("locked the plan");
    expect(page(null)).toContain("The organiser&#x27;s plan is decided.");
  });
});
