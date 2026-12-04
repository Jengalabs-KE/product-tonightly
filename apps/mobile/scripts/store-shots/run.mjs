/**
 * Store screenshots: runs the app's web build on made-up data and saves store-size PNGs of the main
 * screens, for the iPhone 6.9 inch, iPad 13 inch and Android phone sizes, to a local folder.
 * Nothing is uploaded and nothing leaves this machine.
 *
 *   pnpm --filter @tonightly/fixtures build        # once: the made-up Nairobi
 *   pnpm --filter @tonightly/mobile build:web      # writes apps/mobile/dist
 *   pnpm --filter @tonightly/mobile store:shots    # writes apps/mobile/store-shots-out/
 *
 * One process serves the web build and answers /api from the app's in-memory test fakes (world.mjs),
 * signs in on the fake and drives Chromium through each screen by route. It stops its own server
 * when it is done and touches no other process. Options and settings: see cli.mjs.
 *
 * The run fails (exit 1) on any missing screen, wrong size or alpha channel, page error, error
 * screen, request to an address outside the local server, or on-screen text that marks an empty,
 * loading or unfinished screen (config.mjs).
 */
import { chromium } from "playwright-core";
import { mkdirSync, existsSync } from "node:fs";
import { readdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { ALLOWED_CONSOLE_ERRORS, CLOCK_ISO, ERROR_TEST_IDS, expectedFiles, fileName, findForbidden, resolveRoute, screensFor, stalePngs } from "./config.mjs";
import { parseArgs } from "./cli.mjs";
import { verifyOutputs } from "./check.mjs";
import { blockOutsideRequests } from "./net.mjs";
import { toOpaquePng } from "./png.mjs";
import { startServer } from "./server.mjs";
import { makeWorld } from "./world.mjs";

/** Where Chromium may be, after CHROMIUM_PATH and playwright-core's own download. */
const CHROMIUM_FALLBACKS = ["/opt/pw-browsers/chromium", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"];

async function launchChromium(explicit) {
  // The named one first, then playwright-core's own (undefined), then the usual places.
  const tries = [...(explicit ? [explicit] : []), undefined, ...CHROMIUM_FALLBACKS.filter((p) => existsSync(p))];
  let last;
  for (const executablePath of tries) {
    try {
      return await chromium.launch(executablePath ? { executablePath } : {});
    } catch (e) {
      last = e;
    }
  }
  throw new Error(`No Chromium found. Set CHROMIUM_PATH, or let playwright-core download one. (${last instanceof Error ? last.message.split("\n")[0] : last})`);
}

/** A locator for a testID, or for every testID with a prefix when it ends with *. */
function byTestId(page, id) {
  return id.endsWith("*") ? page.locator(`[data-testid^="${id.slice(0, -1)}"]`) : page.getByTestId(id);
}

/** The text that is actually in the picture: visible, and inside the viewport. */
function visibleText() {
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = (n.nodeValue ?? "").trim();
    const el = n.parentElement;
    if (!t || !el) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
    out.push(t);
  }
  // An input's placeholder and value are drawn too, but are not text nodes.
  for (const el of document.querySelectorAll("input, textarea")) {
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
    for (const t of [el.getAttribute("placeholder"), el.value]) if (t && t.trim()) out.push(t.trim());
  }
  return out;
}

/** Scrolls the nearest scrolling parent so this element sits near the top. False when nothing scrolls. */
function scrollNearTop(el, margin) {
  let p = el.parentElement;
  while (p && !(p.scrollHeight > p.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
  if (!p) return false;
  p.scrollTop += el.getBoundingClientRect().top - margin;
  return true;
}

/** Opens one screen, waits until it is real, checks it, and returns the picture (plain RGB PNG). */
async function capture(page, screen, route, origin) {
  await page.goto(origin + route, { waitUntil: "load" });
  await byTestId(page, screen.ready).first().waitFor({ timeout: 30000 });
  for (const id of screen.content) await byTestId(page, id).first().waitFor({ timeout: 20000 });
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  if (screen.scrollTo) {
    const scrolled = await page.getByText(screen.scrollTo.text, { exact: true }).first().evaluate(scrollNearTop, screen.scrollTo.top);
    if (!scrolled) throw new Error(`could not scroll to "${screen.scrollTo.text}": nothing on the page scrolls`);
    await page.waitForTimeout(300);
  }
  for (const id of ERROR_TEST_IDS) if (await page.getByTestId(id).count()) throw new Error(`the error screen is up (${id})`);
  if (await page.locator('[role="progressbar"], [aria-busy="true"]').count()) throw new Error("a spinner is still on screen");
  const text = (await page.evaluate(visibleText)).join(" ");
  const bad = findForbidden(text);
  if (bad) throw new Error(`the picture shows text that marks an empty, loading or unfinished screen (${bad})`);
  return toOpaquePng(await page.screenshot({ type: "png" }));
}

async function main() {
  const opts = parseArgs(process.argv.slice(2), process.env, process.cwd());
  if (!existsSync(join(process.cwd(), "app.json"))) throw new Error("run this from apps/mobile (pnpm --filter @tonightly/mobile store:shots)");
  if (!(await stat(join(opts.dist, "index.html")).catch(() => null))) throw new Error(`No web build at ${opts.dist}. Run: pnpm --filter @tonightly/mobile build:web`);
  const now = Date.parse(CLOCK_ISO);
  const files = expectedFiles({ devices: opts.devices, screens: opts.screens, dark: opts.dark });
  // A picture from an earlier run must never stand in for one that failed this time.
  for (const f of files) await rm(join(opts.out, f.path), { force: true });
  // So must a picture no screen of this run would write: it would sit in the folder that is uploaded.
  for (const d of opts.devices) {
    const names = await readdir(join(opts.out, d.id)).catch(() => []);
    for (const n of stalePngs(names, d.id, files)) await rm(join(opts.out, d.id, n), { force: true });
  }

  /** @type {{ world: ReturnType<typeof makeWorld> | null }} */
  const state = { world: null };
  const server = await startServer({ port: opts.port, dist: opts.dist, getWorld: () => state.world });
  console.log(`store shots: preview on ${server.origin} (pid ${process.pid}), made-up data only, web build ${opts.dist}`);
  const problems = [];
  let browser;
  try {
    browser = await launchChromium(opts.chromium);
    for (const device of opts.devices) {
      for (const dark of opts.dark ? [false, true] : [false]) {
        const label = `${device.id}${dark ? " (dark)" : ""}`;
        // A fresh made-up world, sign-in and plan for every device and theme: refresh tokens are single use.
        state.world = makeWorld({ now });
        const session = await state.world.signIn(`store-shots-${device.id}`);
        const ids = { plan: (await state.world.seedPlan()).planId, place: state.world.placeId, event: state.world.eventId };
        const ctx = await browser.newContext({
          viewport: device.viewport, deviceScaleFactor: device.scale, colorScheme: dark ? "dark" : "light", isMobile: true, hasTouch: true,
          reducedMotion: "reduce", timezoneId: "Africa/Nairobi", locale: "en-GB", serviceWorkers: "block",
        });
        const blocked = await blockOutsideRequests(ctx, server.origin);
        await ctx.addInitScript(({ saved }) => {
          if (!localStorage.getItem("tonightly.session")) {
            localStorage.setItem("tonightly.session", saved);
            localStorage.setItem("tonightly.first-open-seen", "1");
          }
          // expo/fetch on the web is the page's fetch taken off window; called as a method of another object it throws "Illegal invocation".
          const f = window.fetch;
          window.fetch = function (...a) { return f.apply(window, a); };
          // Same pictures every run: no animation, no blinking caret.
          addEventListener("DOMContentLoaded", () => {
            const s = document.createElement("style");
            s.textContent = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}";
            document.head.appendChild(s);
          });
        }, { saved: JSON.stringify({ refreshToken: session.refreshToken, sessionId: session.sessionId, user: session.user }) });
        const page = await ctx.newPage();
        await page.clock.setFixedTime(new Date(now));
        const errors = new Set();
        page.on("pageerror", (e) => errors.add(`page error: ${e.message}`));
        page.on("console", (m) => {
          if (m.type() === "error" && !ALLOWED_CONSOLE_ERRORS.some((re) => re.test(m.text()))) errors.add(`console error: ${m.text().slice(0, 300)}`);
        });
        for (const screen of screensFor(device, opts.screens)) {
          const file = join(opts.out, device.id, fileName(screen, dark));
          const before = errors.size;
          try {
            const png = await capture(page, screen, resolveRoute(screen.route, ids), server.origin);
            mkdirSync(dirname(file), { recursive: true });
            await writeFile(file, png);
            console.log(`  ${label}: ${screen.id} -> ${device.id}/${fileName(screen, dark)}`);
          } catch (e) {
            problems.push(`${label}: ${screen.id}: ${e instanceof Error ? e.message.split("\n")[0] : e}`);
          }
          if (errors.size > before) problems.push(`${label}: ${screen.id}: ${[...errors].slice(before).join("; ")}`);
        }
        for (const url of new Set(blocked)) problems.push(`${label}: the app tried to reach ${url}; it was blocked`);
        await ctx.close();
      }
    }
  } finally {
    await browser?.close();
    // Only the server this script started.
    await server.close();
  }
  problems.push(...(await verifyOutputs(opts.out, files)));
  if (problems.length) {
    console.error(`store shots FAILED (${problems.length}):\n  ${problems.join("\n  ")}`);
    return 1;
  }
  console.log(`store shots: ${files.length} files, all the declared size with no alpha channel, in ${opts.out}`);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
