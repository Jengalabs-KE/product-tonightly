// Walk 4, M5: the place closes after the decision. The plan page says so to everyone, first thing.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlanHome, preloadPlanParts } from "../PlanHome";
import { ME, OTIENO, PLAN, makeData, makePlace, makePlan, makeResult, world } from "./world";

await preloadPlanParts();
const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

function draw(placeStatus: string, over: { as?: string; status?: "locked" | "booked" } = {}) {
  world.me = over.as ?? ME;
  const data = makeData({ as: over.as, planOver: { status: over.status ?? "locked", agreedWindow: makePlan().proposedWindow, deadline: null }, result: makeResult() });
  data.pitches = data.pitches.map((p) => ({ ...p, target: p.target && { ...p.target, placeStatus } }));
  return text(renderToStaticMarkup(<PlanHome planId={PLAN} initial={{ data, decided: { place: makePlace() } }} />));
}

describe("a place that closed after the decision", () => {
  it.each([["closed_temporarily", "closed for now"], ["closed_permanently", "closed for good"]])("%s: says so, and no longer \"It's on\"", (status, word) => {
    const out = draw(status);
    expect(out).toContain(`This place is ${word}`);
    expect(out).toContain(`We have Saffron Yard as ${word}.`);
    expect(out).not.toContain("It's on");
    // A place that is shut takes no table.
    expect(out).not.toContain("Book the table");
  });

  it("the headline is not in the colour of good news", () => {
    const kicker = (status: string) => {
      world.me = ME;
      const data = makeData({ planOver: { status: "locked", agreedWindow: makePlan().proposedWindow, deadline: null }, result: makeResult() });
      data.pitches = data.pitches.map((p) => ({ ...p, target: p.target && { ...p.target, placeStatus: status } }));
      return renderToStaticMarkup(<PlanHome planId={PLAN} initial={{ data, decided: { place: makePlace() } }} />).match(/class="([^"]*plw-itson-kicker[^"]*)"/)![1]!;
    };
    expect(kicker("closed_permanently")).toContain("plw-itson-off");
    expect(kicker("open")).not.toContain("plw-itson-off");
  });

  it("a friend is told to check with the organiser; the organiser to check with the place", () => {
    expect(draw("closed_permanently", { as: OTIENO })).toMatch(/Check with \w+ before you go/);
    expect(draw("closed_permanently")).toContain("Check with them, then tell your friends.");
  });

  it("a booked plan says it too", () => {
    expect(draw("closed_temporarily", { status: "booked" })).toContain("We have Saffron Yard as closed for now.");
  });

  it.each(["open", "unverified"])("%s: nothing is said", (status) => {
    const out = draw(status);
    expect(out).toContain("It's on");
    expect(out).not.toMatch(/closed for/);
  });
});
