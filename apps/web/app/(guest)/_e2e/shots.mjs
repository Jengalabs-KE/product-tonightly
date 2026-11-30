import { join } from "node:path";

/** Screens at phone and desktop width, light and dark. */
export const VARIANTS = [
  { name: "phone-light", w: 393, h: 851, scheme: "light" },
  { name: "phone-dark", w: 393, h: 851, scheme: "dark" },
  { name: "desktop-light", w: 1440, h: 900, scheme: "light" },
  { name: "desktop-dark", w: 1440, h: 900, scheme: "dark" },
];

export function shooter(page, out, enabled = true) {
  return async function shoot(step, { fullPage = true } = {}) {
    if (!enabled) return;
    for (const v of VARIANTS) {
      await page.setViewportSize({ width: v.w, height: v.h });
      await page.emulateMedia({ colorScheme: v.scheme, reducedMotion: "reduce" });
      await page.waitForTimeout(150);
      await page.screenshot({ path: join(out, `${step}-${v.name}.png`), fullPage });
    }
    await page.setViewportSize({ width: 393, height: 851 });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  };
}
