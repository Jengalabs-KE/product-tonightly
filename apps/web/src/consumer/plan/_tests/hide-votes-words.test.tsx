// GD-10: counts come after your own vote, the organiser's too, so the "Hide votes" notes must not
// promise them sooner.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlanTheme } from "../kit";
import { HideVotes } from "../PlanSections";
import { makePlan } from "./world";
import "./views";

const draw = (hideVotes: boolean) => {
  const plan = makePlan();
  return renderToStaticMarkup(<PlanTheme><HideVotes plan={{ ...plan, settings: { ...plan.settings, hideVotes } }} onChange={() => {}} /></PlanTheme>).replace(/&#x27;/g, "'");
};

describe("the hide-votes notes", () => {
  it("off: people see the counts once they've voted", () => {
    expect(draw(false)).toContain("Off: people see the counts once they've voted.");
  });
  it("on: the organiser sees them once they've voted", () => {
    expect(draw(true)).toContain("On: the crew sees no counts until the vote closes. You see them once you've voted.");
  });
});
