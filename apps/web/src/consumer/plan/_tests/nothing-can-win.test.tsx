// Time is up and no place can win: everyone reads that, why and what to do, and no lock is promised.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlanTheme } from "../kit";
import { PlanHome, preloadPlanParts } from "../PlanHome";
import { makeData, ME, PLAN, WANJIRU, world } from "./world";
import "./views";

const WHY = 'Place 1: got Passes and nobody in. Add another place with "Pitch a spot".';
const loop = (noWinner: string | null) => ({ mode: "open" as const, shape: "pick_place" as const, headCount: null, cutoff: null, lockAt: null, rsvpBy: null, lockReason: null, decidedPitchId: null, slots: [], noWinner });

async function draw(as: string, noWinner: string | null): Promise<string> {
  await preloadPlanParts();
  world.me = as;
  try {
    return renderToStaticMarkup(<PlanTheme><PlanHome planId={PLAN} initial={{ data: makeData({ as, planOver: { loop: loop(noWinner) } }) }} /></PlanTheme>);
  } finally {
    world.me = ME;
  }
}

describe("time is up and no place can win", () => {
  it("the organiser and a friend both read that, why, and what to do", async () => {
    for (const as of [ME, WANJIRU]) {
      const html = await draw(as, WHY);
      expect(html).toContain("No place can win yet");
      expect(html).toContain("Place 1: got Passes and nobody in.");
      expect(html).toContain("Add another place with");
      expect(html).not.toContain("Lock it now");
      expect(html).not.toContain("locks on its own");
      expect(html).not.toContain("Ready to decide?");
    }
  });

  it("until then the organiser can lock as before, and a friend reads nothing of it", async () => {
    expect(await draw(ME, null)).toContain("Lock it now");
    expect(await draw(WANJIRU, null)).not.toContain("No place can win yet");
  });
});
