// Screenshots of the native gallery's web preview (one per story, light and dark) into gallery/shots.
// Uses the machine's Playwright; serves gallery/dist on port 5183 for the run and stops it after.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? "playwright");
const port = 5183;
const server = spawn(process.execPath, [resolve(pkg, "scripts/serve.mjs")], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
const out = resolve(pkg, "gallery/shots");
mkdirSync(out, { recursive: true });
try {
  await new Promise((r) => setTimeout(r, 600));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/?static`, { waitUntil: "networkidle" }).catch(() => undefined);
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForTimeout(300);
  // Story sections carry nativeID = story id; skip any other element with an id.
  const ids = await page.$$eval("[id]", (els) => els.filter((e) => e.id !== "root" && e.getBoundingClientRect().width > 0 && e.querySelector('[data-testid^="story-"]')).map((e) => e.id));
  // Clip from the full page: the live badge loops, so element "stable" waits never settle.
  for (const id of ids) {
    const box = await page.$eval(`[id="${id}"]`, (e) => { const r = e.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; });
    await page.screenshot({ path: resolve(out, `${id}.png`), fullPage: true, clip: box, animations: "disabled" });
  }
  await browser.close();
  if (errors.length) console.error("Page errors:\n" + errors.join("\n"));
  console.log(`Wrote ${ids.length} shots to gallery/shots`);
} finally {
  server.kill();
}
