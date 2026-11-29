// Screenshots of the gallery (one per story, light and dark side by side) into gallery/shots.
// Uses the machine's Playwright; serves gallery/dist on port 5182 for the run and stops it after.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? "playwright");
const port = 5182;
const server = spawn(process.execPath, [resolve(pkg, "scripts/serve.mjs")], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
const out = resolve(pkg, "gallery/shots");
mkdirSync(out, { recursive: true });
try {
  await new Promise((r) => setTimeout(r, 600));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" }).catch(() => page.goto(`http://127.0.0.1:${port}/`));
  await page.evaluate(() => document.fonts?.ready);
  const ids = await page.$$eval(".g-story", (els) => els.map((e) => e.id));
  for (const id of ids) {
    await page.locator(`#${id}`).screenshot({ path: resolve(out, `${id}.png`), animations: "disabled" });
  }
  await browser.close();
  console.log(`Wrote ${ids.length} shots to gallery/shots`);
} finally {
  server.kill();
}
