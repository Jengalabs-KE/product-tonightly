// Screenshot a page in headless Chromium after it settles, and print console errors.
// Usage: [COLOR_SCHEME=dark] node scripts/page-check.mjs <url> <out.png> [width] [height] [waitSelector]
import { chromium } from "playwright-core";

const [url, out, w = "1400", h = "900", waitFor] = process.argv.slice(2);
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({
  viewport: { width: Number(w), height: Number(h) },
  colorScheme: process.env.COLOR_SCHEME === "dark" ? "dark" : "light",
});
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(url, { waitUntil: "load", timeout: 60000 });
if (waitFor) await page.waitForSelector(waitFor, { timeout: 60000 });
await page.waitForTimeout(6000);
await page.screenshot({ path: out });
console.log(errors.length ? `console errors:\n${errors.join("\n")}` : "no console errors");
await browser.close();
