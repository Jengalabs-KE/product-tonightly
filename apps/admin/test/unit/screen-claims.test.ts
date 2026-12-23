/** What the console says (docs/quality/SCREEN-CLAIMS-2026-12-22.md, U66 and U67): only what happens. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STALE_LIMITS } from "@tonightly/contracts";

const file = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("the console claims only what happens", () => {
  it("asks staff to tell the founder: no alert is sent (U66)", () => {
    const clock = file("../../src/components/Countdown.tsx");
    expect(clock).toContain("tell the founder now");
    expect(clock).not.toContain("founder alerted");
  });
  it("prints the age limit of the shared rule, not its own (U67)", () => {
    const page = file("../../app/(console)/quality/page.tsx");
    expect(page).toContain("STALE_LIMITS.placeMs / 86_400_000} days");
    expect(page).not.toMatch(/older than (30|60|90)/);
    expect(STALE_LIMITS.placeMs / 86_400_000).toBe(7);
  });
});
