// A guest's decided card says why it won once (journey fault F9), also for results already stored with
// the line as both the summary and the only reason. All data is made up.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PITCH_A, makeData, makeResult } from "@/src/consumer/plan/_tests/world";
import { ItsOn } from "../_components/plan/ItsOn";

const LINE = "Saffron Yard won. 3 of 3 picked it.";

describe("why it won", () => {
  it("is said once", () => {
    const data = makeData({ planOver: { status: "locked", deadline: null }, result: makeResult({ winningPitchId: PITCH_A, summary: LINE, reasons: [LINE] }) });
    const html = renderToStaticMarkup(<ItsOn data={{ ...data, needs: null, availability: null, resultFailed: false } as never} planId={data.plan.id} />);
    expect(html.split(LINE).length - 1).toBe(1);
  });
});
