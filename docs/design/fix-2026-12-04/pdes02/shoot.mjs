// Shoots a page at several sizes with headless Chromium and prints title + icon links.
// Usage: CHROMIUM_PATH=<chrome> node shoot.mjs <url> <outdir> <prefix> <web|phone>
// Run from a folder where `playwright-core` resolves (e.g. the repo root).
import { chromium } from "playwright-core";

const [url, outdir, prefix, kind] = process.argv.slice(2);
const sets =
  kind === "web"
    ? [
        ["1440x900", 1440, 900, "light"],
        ["1440x900", 1440, 900, "dark"],
        ["393x852", 393, 852, "light"],
        ["393x852", 393, 852, "dark"],
        ["390x844", 390, 844, "light"],
        ["320x640", 320, 640, "light"],
      ]
    : [
        ["393x852", 393, 852, "light"],
        ["393x852", 393, 852, "dark"],
        ["320x640", 320, 640, "light"],
      ];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
});
for (const [label, w, h, scheme] of sets) {
  const page = await browser.newPage({
    viewport: { width: w, height: h },
    colorScheme: scheme,
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForTimeout(5000);
  const out = `${outdir}/${prefix}-${label}-${scheme}.png`;
  await page.screenshot({ path: out });
  const title = await page.title();
  const icons = await page.$$eval("link[rel~=icon],link[rel=apple-touch-icon],link[rel=manifest]", (els) =>
    els.map((e) => `${e.rel} ${e.getAttribute("href")}`),
  );
  console.log(out, "| title:", JSON.stringify(title), "| links:", icons.join("; "), "|", errors.length ? `errors: ${errors.join(" // ")}` : "no console errors");
  await page.close();
}
await browser.close();
