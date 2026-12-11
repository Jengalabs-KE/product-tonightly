// A pitch whose place, event or thing to do has gone comes back with no target: no vote is offered on it.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlanTheme } from "../kit";
import { PlanHome } from "../PlanHome";
import { makeData, PLAN } from "./world";
import "./views";

describe("a gone pitch", () => {
  const [a, b] = makeData().pitches;
  const pitches = [{ ...a!, target: null }, b!];
  const draw = (mode: "list" | "swipe") =>
    renderToStaticMarkup(<PlanTheme><PlanHome planId={PLAN} initial={{ data: makeData({ pitches, votes: new Map() }), pitches: { mode } }} /></PlanTheme>);

  it("has no vote buttons in the list, and the other pitch keeps its own", () => {
    const html = draw("list");
    expect(html).toContain("No longer listed");
    expect(html).not.toContain('aria-label="Your vote for No longer listed"');
    expect(html).toContain(`aria-label="Your vote for ${b!.target!.name}"`);
  });

  it("is not on the swipe stack", () => {
    const html = draw("swipe");
    expect(html).toContain(b!.target!.name);
    expect(html).not.toContain("No longer listed");
  });
});
