// When every option has been removed or hidden, the plan page says so and points to a new pitch.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlanTheme } from "../kit";
import { PlanHome } from "../PlanHome";
import { makeData, PLAN } from "./world";
import "./views";

describe("every option is no longer listed", () => {
  const gone = makeData().pitches.map((p) => ({ ...p, target: null, mine: false }));
  const draw = (mode: "list" | "swipe", pitches: ReturnType<typeof makeData>["pitches"] = gone) =>
    renderToStaticMarkup(<PlanTheme><PlanHome planId={PLAN} initial={{ data: makeData({ pitches, votes: new Map() }), pitches: { mode } }} /></PlanTheme>);

  it("says so, points to a new pitch, and offers no vote or lock", () => {
    for (const mode of ["list", "swipe"] as const) {
      const html = draw(mode);
      expect(html).toContain("These options are no longer listed.");
      expect(html).toContain("Nothing to lock");
      expect(html).not.toContain("Lock it now");
      expect(html).not.toContain('aria-label="Your vote for');
    }
  });

  it("says nothing while one option is still listed", () => {
    const html = draw("list", [gone[0]!, makeData().pitches[1]!]);
    expect(html).not.toContain("These options are no longer listed.");
    expect(html).not.toContain("Nothing to lock");
  });
});
