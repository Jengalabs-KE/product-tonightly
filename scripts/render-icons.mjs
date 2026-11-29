// Render the brand SVGs to the PNGs Expo needs (app icon, splash, favicon).
// Usage: node scripts/render-icons.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const root = join(import.meta.dirname, "..");
const logo = (f) => readFileSync(join(root, "brand/logo", f), "utf8");
const out = (f) => join(root, "apps/mobile/assets", f);

const jobs = [
  { svg: logo("tonightly-icon.svg"), size: 1024, file: "icon.png" },
  { svg: logo("tonightly-mark.svg"), size: 512, file: "splash-icon.png", transparent: true },
  { svg: logo("tonightly-icon-rounded.svg"), size: 48, file: "favicon.png", transparent: true },
];

const browser = await chromium.launch();
for (const j of jobs) {
  const page = await browser.newPage({ viewport: { width: j.size, height: j.size } });
  const html = `<html><body style="margin:0;background:transparent">
    <div style="width:${j.size}px;height:${j.size}px">${j.svg.replace("<svg", '<svg width="100%" height="100%"')}</div>
  </body></html>`;
  await page.setContent(html);
  await page.screenshot({ path: out(j.file), omitBackground: Boolean(j.transparent) });
  await page.close();
  console.log("wrote", j.file);
}
await browser.close();
