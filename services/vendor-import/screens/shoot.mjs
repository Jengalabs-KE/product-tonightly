// Screenshots of place pages at phone size, light and dark, for the purge drill.
//   node shoot.mjs <outDir> <label> <slug>=<placeId> ...   (run from apps/web so playwright resolves)
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(process.cwd() + "/package.json");
const { chromium } = require("@playwright/test");
const [outDir, label, ...pairs] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
for (const scheme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, colorScheme: scheme });
  const page = await ctx.newPage();
  for (const pair of pairs) {
    const [name, id] = pair.split("=");
    const res = await page.goto(`http://127.0.0.1:5188/places/${id}`, { waitUntil: "networkidle", timeout: 120000 });
    await page.waitForTimeout(800);
    const file = `${outDir}/${label}-${name}-${scheme}.png`;
    await page.screenshot({ path: file, fullPage: false });
    const h1 = await page.locator("h1").first().textContent().catch(() => null);
    console.log(JSON.stringify({ file, status: res?.status(), h1 }));
  }
  await ctx.close();
}
await browser.close();
