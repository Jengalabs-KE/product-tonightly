#!/usr/bin/env node
// Screenshots of the plan pages on the v2 kit, in light and dark, at 1440 and 390 wide.
//
//   node apps/web/src/consumer/plan/dev/shots-plwplan.mjs          the six views, into .shots/plwplan/
//   node apps/web/src/consumer/plan/dev/shots-plwplan.mjs --all DIR  every state, into DIR (not for git)
//
// How it works, with no server, no API and no sign-in:
//  1. It runs _tests/pages.test.tsx, which draws each view with made-up data (the same components
//     the routes show, through their `initial` prop) and writes the HTML.
//  2. It wraps that HTML in a page that loads the app's real stylesheets in the app's order:
//     tokens, the old kit, globals.css, consumer.css, then v2.css and plan.css (the plans layout).
//  3. A headless Chromium opens each page from disk and shoots it, full page.
// The theme is set the way the app sets it (<html data-theme>), and the device is set to the
// OTHER scheme, so a shot only comes out right if the page's choice really wins over the device's.
// Not in the shots: the app's top bar, footer and tab bar (the shell is not part of the plan pages),
// and the app's web fonts (the pages fall back to the system font here).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const planDir = resolve(here, "..");
const webDir = resolve(planDir, "../../..");
const repo = resolve(webDir, "../..");
const require = createRequire(import.meta.url);

const PITCH = "x-plan-pitch-search"; // the open "Pitch a spot" sheet: shot at 390 by default
const all = process.argv.includes("--all");
const outArg = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (all && !outArg) {
  console.error("--all needs a folder to write to (keep those shots out of git).");
  process.exit(1);
}
const outDir = resolve(outArg ?? join(repo, ".shots/plwplan"));

const SHEETS = [
  "packages/tokens/src/tokens.css",
  "packages/ui-web/dist/styles.css",
  "apps/web/app/globals.css",
  "apps/web/src/consumer/consumer.css",
  "packages/ui-web/dist/v2.css",
  "apps/web/src/consumer/plan/plan.css",
].map((p) => join(repo, p));
for (const s of SHEETS) {
  if (!existsSync(s)) {
    console.error(`Missing ${s}. Build the kit first: pnpm --filter @tonightly/ui-web build`);
    process.exit(1);
  }
}

// 1. Draw the views.
const work = mkdtempSync(join(tmpdir(), "plwplan-"));
const vitest = join(dirname(require.resolve("vitest/package.json")), "vitest.mjs");
execFileSync(process.execPath, [vitest, "run", "-c", join(planDir, "vitest.config.ts"), "_tests/pages.test.tsx"], { cwd: webDir, env: { ...process.env, PLW_PAGES_DIR: work }, stdio: ["ignore", "ignore", "inherit"] });

// 2. Wrap each in the app's page.
const links = SHEETS.map((s) => `<link rel="stylesheet" href="${pathToFileURL(s).href}">`).join("");
const page = (body, theme) =>
  `<!doctype html><html lang="en" data-theme="${theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${links}</head>` +
  `<body class="tn-root"><div class="c-page"><main id="main" class="c-main">${body}</main></div></body></html>`;

// 3. Shoot.
const { chromium } = require("@playwright/test");
const local = "/opt/pw-browsers/chromium";
const browser = await chromium.launch(process.env.PLW_CHROMIUM ? { executablePath: process.env.PLW_CHROMIUM } : {}).catch(() => chromium.launch({ executablePath: local }));
mkdirSync(outDir, { recursive: true });
const names = readdirSync(work).filter((f) => f.endsWith(".html")).map((f) => f.replace(/\.html$/, "")).filter((n) => all || !n.startsWith("x-") || n === PITCH).sort();
const made = [];
try {
  for (const width of [1440, 390]) {
    for (const theme of ["light", "dark"]) {
      const context = await browser.newContext({
        viewport: { width, height: width === 1440 ? 900 : 844 },
        deviceScaleFactor: width === 390 ? 2 : 1,
        colorScheme: theme === "light" ? "dark" : "light",
        locale: "en-KE",
        timezoneId: "Africa/Nairobi",
        reducedMotion: "reduce",
      });
      const tab = await context.newPage();
      for (const name of names) {
        // By default the open "Pitch a spot" sheet is shot at phone width only.
        if (!all && name === PITCH && width !== 390) continue;
        const file = join(work, `${name}-${theme}.page.html`);
        writeFileSync(file, page(readFileSync(join(work, `${name}.html`), "utf8"), theme));
        await tab.goto(pathToFileURL(file).href, { waitUntil: "load" });
        const shot = join(outDir, `${name}-${width}-${theme}.png`);
        // A page with an open sheet is shot as the screen shows it: the sheet is fixed to the screen.
        await tab.screenshot({ path: shot, fullPage: !(await tab.locator(".sheet-wrap").count()) });
        made.push(shot);
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
console.log(`${made.length} screenshots in ${outDir}`);
