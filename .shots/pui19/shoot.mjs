// Photographs the booking sheet states written by the shots block in
// apps/mobile/src/features/plan/__tests__/sheet.test.tsx. Phone size, 390 wide, light and dark.
//
//   SHOTS_HTML=/some/dir pnpm exec vitest run src/features/plan/__tests__/sheet.test.tsx -t shots   (in apps/mobile)
//   node .shots/pui19/shoot.mjs /some/dir
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const here = dirname(fileURLToPath(import.meta.url));
const from = process.argv[2];
if (!from) throw new Error("Pass the folder the test wrote the .html files to.");

const browser = await chromium.launch();
// 390 wide like a phone, and tall enough to show the whole sheet (the real one scrolls).
const page = await browser.newPage({ viewport: { width: 390, height: 1500 }, deviceScaleFactor: 2 });
for (const f of readdirSync(from).filter((x) => x.endsWith(".html"))) {
  await page.goto(`file://${join(from, f)}`);
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(here, f.replace(/\.html$/, ".png")) });
  console.log("shot", f);
}
await browser.close();
