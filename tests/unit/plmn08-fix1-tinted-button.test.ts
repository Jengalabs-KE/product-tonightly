// plmn08 fix1: TintedButton follows System rule 3 (disabled: surface-2 fill, muted label, no press feedback;
// pressed: scale and 0.85 opacity over the 120 ms press time). Read from the source, as the stand-in is a phone view.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync(new URL("../../apps/mobile/src/shell/standIns.tsx", import.meta.url), "utf8");

describe("TintedButton, System rule 3", () => {
  it("disabled uses the surface-2 fill and the muted label, not a faded tint", () => {
    expect(src).toContain('disabled ? c["surface-2"] : c.secondary');
    expect(src).toContain('disabled ? c["text-muted"] : c["on-secondary"]');
    expect(src).not.toMatch(/disabled \? 0\.4/);
  });
  it("gives no press feedback when disabled, and dims to 0.85 over the press time when enabled", () => {
    expect(src).toContain("const PRESS_OPACITY = 0.85");
    expect(src).toContain("!disabled && pressed ? PRESS_OPACITY : 1");
    expect(src).toContain("!disabled && pressed ? PRESS_SCALE : 1");
    expect(src).toContain("transitionDuration: MOTION.press");
  });
});
