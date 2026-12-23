// The views the screenshot script shoots (dev/shots-plwplan.mjs). The script runs this file with
// PLW_PAGES_DIR set; each view's HTML is then written there, for a real browser to open. In a
// normal test run nothing is written: the test only checks that every view to shoot can be drawn.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { draw, VIEWS } from "./views";

/** File name of the shot -> the view it shows. The first six are the ones the brief asks for. */
export const SHOTS: Record<string, string> = {
  "plans-list": "plans-list",
  "plans-empty": "plans-empty",
  "new-plan": "new-plan",
  "plan-voting": "plan-voting",
  "plan-itson": "plan-itson",
  "square-up": "square-up-shares",
  // More states, shot only with --all (kept out of git).
  "x-plan-voting-member": "plan-voting-member",
  "x-plan-no-pitches": "plan-no-pitches",
  "x-plan-swipe": "plan-swipe",
  "x-plan-pitch-search": "plan-pitch-search",
  "x-plan-deciding": "plan-deciding",
  "x-plan-itson-confirm": "plan-itson-confirm",
  "x-plan-no-winner": "plan-no-winner",
  "x-plan-cancelled": "plan-cancelled",
  "x-plan-call-off": "plan-call-off",
  "x-plan-missing": "plan-missing",
  "x-plan-error": "plan-error",
  "x-square-up-before": "square-up-custom",
  "x-booking-start": "booking-start",
  "x-booking-opened": "booking-opened",
  "x-booking-no-number": "booking-no-number",
  "x-booking-made-up": "booking-made-up",
  "x-booking-asked": "booking-asked",
};

describe("pages for the screenshot script", () => {
  it("every view to shoot exists and draws", () => {
    const out = process.env.PLW_PAGES_DIR;
    if (out) mkdirSync(out, { recursive: true });
    for (const [file, view] of Object.entries(SHOTS)) {
      expect(VIEWS[view], view).toBeTruthy();
      const html = draw(view);
      expect(html).toContain('class="p2 p2-system plw-root"');
      if (out) writeFileSync(join(out, `${file}.html`), html);
    }
  });
});
