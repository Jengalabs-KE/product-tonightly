// The organiser's line while an age answer is missing for an 18+ place: shown as the API sends it, on an open plan only.
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { PlanTheme } from "../kit";
import { PlanHome } from "../PlanHome";
import { makeData, PLAN } from "./world";
import "./views";

const LINE = "An age answer is missing.";
const draw = (ageLine: string | null, status: "voting" | "locked" = "voting") =>
  renderToStaticMarkup(<PlanTheme><PlanHome planId={PLAN} initial={{ data: makeData({ planOver: { status, loop: {
    mode: "open", shape: "pick_place", headCount: null, cutoff: null, lockAt: null, rsvpBy: null, lockReason: null, decidedPitchId: null, slots: [], ageLine,
  } } }) }} /></PlanTheme>);

it("shows the line on an open plan, and nothing without one or after the lock", () => {
  expect(draw(LINE)).toContain(LINE);
  expect(draw(null)).not.toContain("age-line");
  expect(draw(LINE, "locked")).not.toContain(LINE);
});
