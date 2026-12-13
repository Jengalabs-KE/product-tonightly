// Render the Plansy v2 brand SVGs (brand/v2/logo/) to the PNGs the mobile app needs:
// app icon (light and dark), Android adaptive icon layers, splash mark (light and dark) and favicon.
// Usage: node scripts/render-icons.mjs   (needs a Chromium for playwright-core; set CHROMIUM_PATH if it is not found)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const root = join(import.meta.dirname, "..");
const logo = (f) => readFileSync(join(root, "brand/v2/logo", f), "utf8");
const out = (f) => join(root, "apps/mobile/assets", f);
const fit = (svg) => svg.replace("<svg", '<svg width="100%" height="100%"');

// Android adaptive icon (LOGO.md): the Cobalt gradient as the background layer, the white glyph as the
// foreground at about 52% of the canvas height. The mark's viewBox is 64 × 90, so 52% of height is 0.52 × 1024.
const GRADIENT_BG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4F7DFF"/><stop offset="1" stop-color="#1E4FE6"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#bg)"/></svg>`;
const mark = logo("plansy-mark-mono-white.svg");
const MARK_H = Math.round(1024 * 0.52);
const MARK_W = Math.round((MARK_H * 64) / 90);

// kind "svg": the SVG fills the square. kind "layer": a smaller SVG centred on a transparent square.
const jobs = [
  // iOS and the store icon: full bleed, square corners, no transparency.
  { svg: logo("plansy-icon.svg"), size: 1024, file: "icon.png" },
  { svg: logo("plansy-icon-dark.svg"), size: 1024, file: "icon-dark.png" },
  { svg: GRADIENT_BG, size: 1024, file: "adaptive-icon-background.png" },
  { svg: mark, size: 1024, file: "adaptive-icon-foreground.png", transparent: true, inner: { w: MARK_W, h: MARK_H } },
  // Splash: the mark alone (shown at 120 pt), no tagline baked in. The light splash is Cobalt, where
  // LOGO.md allows the white mark only.
  { svg: mark, size: 512, file: "splash-icon.png", transparent: true, inner: { w: 341, h: 480 } },
  { svg: logo("plansy-mark-dark.svg"), size: 480, file: "splash-icon-dark.png", transparent: true, inner: { w: 336, h: 480 } },
  // Browser tab icon for the Expo web build.
  { svg: logo("plansy-icon-rounded.svg"), size: 48, file: "favicon.png", transparent: true },
];

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
for (const j of jobs) {
  const page = await browser.newPage({ viewport: { width: j.size, height: j.size } });
  const body = j.inner
    ? `<div style="width:${j.size}px;height:${j.size}px;display:flex;align-items:center;justify-content:center"><div style="width:${j.inner.w}px;height:${j.inner.h}px">${fit(j.svg)}</div></div>`
    : `<div style="width:${j.size}px;height:${j.size}px">${fit(j.svg)}</div>`;
  await page.setContent(`<html><body style="margin:0;background:transparent">${body}</body></html>`);
  await page.screenshot({ path: out(j.file), omitBackground: Boolean(j.transparent) });
  await page.close();
  console.log("wrote", j.file, `${j.size}x${j.size}`);
}
await browser.close();
