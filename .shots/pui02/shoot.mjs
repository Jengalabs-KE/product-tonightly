// Screenshots for row pui02 (web shell): /, /explore and /plans at 1440 and 390, light and dark, plus
// shots with keyboard focus on the nav (the ring must show). Same settings as
// apps/web/src/consumer/e2e/shots.mjs, which draws the phone at 393 and cannot be given a browser path.
// Usage, with the web app running on 5180:  node .shots/pui02/shoot.mjs [out-dir]
// SHOT_CHROMIUM=<path to a Chromium> when the pinned Playwright browser is not installed.
// SHOT_FULL=1 takes the whole page instead of the first screen.
// On `next dev` the framework's own corner badge is hidden (it sits on the first phone tab); nothing of ours is.
import { chromium } from "playwright-core";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const out = process.argv[2] ?? dirname(fileURLToPath(import.meta.url));
const base = process.env.TONIGHTLY_WEB_URL ?? "http://127.0.0.1:5180";
const PAGES = [["home", "/"], ["explore", "/explore"], ["plans", "/plans"]];
const SIZES = { 1440: { width: 1440, height: 900 }, 390: { width: 390, height: 844 } };
const wait = Number(process.env.SHOT_WAIT ?? 400);

const browser = await chromium.launch(process.env.SHOT_CHROMIUM ? { executablePath: process.env.SHOT_CHROMIUM } : {});

async function open(width, theme) {
  const phone = width === "390";
  const ctx = await browser.newContext({
    viewport: SIZES[width], deviceScaleFactor: phone ? 2 : 1, colorScheme: theme, isMobile: phone, hasTouch: phone,
    timezoneId: "Africa/Nairobi", locale: "en-KE",
  });
  await ctx.addInitScript(() => {
    const hide = () => document.head?.appendChild(Object.assign(document.createElement("style"), { textContent: "nextjs-portal { display: none !important; }" }));
    if (document.head) hide();
    else document.addEventListener("DOMContentLoaded", hide);
  });
  return { ctx, page: await ctx.newPage() };
}

async function shoot(page, name) {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: process.env.SHOT_FULL === "1" });
  console.log(`${name}.png`);
}

for (const width of Object.keys(SIZES)) {
  for (const theme of ["light", "dark"]) {
    const { ctx, page } = await open(width, theme);
    for (const [name, path] of PAGES) {
      await page.goto(base + path, { waitUntil: "networkidle" });
      await shoot(page, `${name}-${width}-${theme}`);
    }
    await ctx.close();
  }
}

// Keyboard focus: press Tab from the top of the page until the wanted nav item has the focus.
async function tabTo(page, navLabel, itemName) {
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    const found = await page.evaluate(
      ([nav, item]) => {
        const el = document.activeElement;
        return Boolean(el && el.closest(`nav[aria-label="${nav}"]`) && el.textContent.trim().startsWith(item) && el.matches(":focus-visible"));
      },
      [navLabel, itemName],
    );
    if (found) return true;
  }
  return false;
}

const FOCUS = [
  ["1440", "light", "Main", "Explore", "focus-link-1440-light"],
  ["1440", "dark", "Main", "Explore", "focus-link-1440-dark"],
  ["1440", "light", "Main", "Ask Tilly", "focus-ask-tilly-1440-light"],
  ["1440", "dark", "Main", "Ask Tilly", "focus-ask-tilly-1440-dark"],
  ["390", "light", "Sections", "Plans", "focus-tab-390-light"],
  ["390", "dark", "Sections", "Plans", "focus-tab-390-dark"],
];
for (const [width, theme, nav, item, name] of FOCUS) {
  const { ctx, page } = await open(width, theme);
  await page.goto(base + "/", { waitUntil: "networkidle" });
  if (await tabTo(page, nav, item)) await shoot(page, name);
  else console.log(`${name}: no "${item}" item took keyboard focus in the "${nav}" nav`);
  await ctx.close();
}
await browser.close();
