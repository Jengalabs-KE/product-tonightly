// Screenshots of consumer pages at phone and desktop width, light and dark, for the design check.
// Usage: node src/consumer/e2e/shots.mjs <out-dir> <path> [path...]   (web app on TONIGHTLY_WEB_URL or 5180)
// Optional: SHOT_SESSION=<file with a stored session JSON> to view pages signed in.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const [out, ...paths] = process.argv.slice(2);
const base = process.env.TONIGHTLY_WEB_URL ?? "http://127.0.0.1:5180";
const session = process.env.SHOT_SESSION ? readFileSync(process.env.SHOT_SESSION, "utf8") : null;
const sizes = (process.env.SHOT_SIZES ?? "phone,desktop").split(",");
const themes = (process.env.SHOT_THEMES ?? "light,dark").split(",");
const browser = await chromium.launch();
for (const size of sizes) {
  for (const theme of themes) {
    const ctx = await browser.newContext({
      viewport: size === "phone" ? { width: 393, height: 852 } : { width: 1440, height: 900 },
      deviceScaleFactor: size === "phone" ? 2 : 1,
      colorScheme: theme,
      isMobile: size === "phone",
      hasTouch: size === "phone",
      timezoneId: "Africa/Nairobi",
      locale: "en-KE",
    });
    if (session) await ctx.addInitScript((s) => localStorage.setItem("tn.session.v1", s), session);
    const page = await ctx.newPage();
    for (const p of paths) {
      await page.goto(base + p, { waitUntil: "networkidle" });
      await page.waitForTimeout(Number(process.env.SHOT_WAIT ?? 400));
      const name = `${p.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "home"}-${size}-${theme}.png`;
      await page.screenshot({ path: `${out}/${name}`, fullPage: process.env.SHOT_FULL !== "0" });
      console.log(name);
    }
    await ctx.close();
  }
}
await browser.close();
