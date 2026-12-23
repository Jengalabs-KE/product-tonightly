// pt4: the decided plan at a made-up venue carries its label; at a real one in the friends' test it says that
// booking isn't available and offers no way to book. Made-up plan and places.
import { MADE_UP_VENUE, TEST_NO_BOOKING } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { text } from "./views";
import { makeData, makePlace, makeResult, PITCH_A } from "./world";
import { Decided } from "../Decided";

vi.mock("../../session/SessionProvider", () => ({ useSession: () => ({ api: {} }), errorText: String }));

const draw = (over: Record<string, unknown>) => {
  const data = makeData({ planOver: { status: "locked", deadline: null }, result: makeResult({ winningPitchId: PITCH_A }) });
  return text(renderToStaticMarkup(<Decided data={data} onChange={() => undefined} initial={{ place: makePlace(over) }} />));
};

describe("the decided plan", () => {
  it("labels a made-up venue, and lets the organiser book it", () => {
    expect(draw({ name: "Test Rooftop (demo)" })).toContain(MADE_UP_VENUE);
    const plain = draw({ name: "Test Grill" });
    expect(plain).not.toContain(MADE_UP_VENUE);
    expect(plain).toContain("Book the table");
  });
  it("says booking isn't available at a real one", () => {
    const html = draw({ name: "Test Grill", bookingNote: TEST_NO_BOOKING });
    expect(html).toContain(TEST_NO_BOOKING);
    expect(html).not.toContain("Booked it? Save it here");
    expect(html).not.toContain("Book the table");
  });
});
