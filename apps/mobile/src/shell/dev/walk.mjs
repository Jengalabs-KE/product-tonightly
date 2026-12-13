/**
 * Walks first open → sign-in → onboarding → Tonight in a phone-sized browser against the preview
 * server (preview-server.mjs on 5181), in light and dark, saving a screenshot of every screen and
 * timing the run. A "human" run adds think time per tap and types at phone speed, to check the
 * 60-second goal (plan/04 B12) as a person would meet it.
 *
 *   node src/shell/dev/walk.mjs [outDir]          (from apps/mobile; needs playwright-core's Chromium)
 *   WALK_MODE=human node src/shell/dev/walk.mjs   (timing only, no screenshots)
 */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.PREVIEW_URL ?? "http://127.0.0.1:5181";
const OUT = process.argv[2] ?? "shots";
const MODE = process.env.WALK_MODE ?? "shots";
const human = MODE === "human";
const THINK = human ? Number(process.env.WALK_THINK_MS ?? 1500) : 0;
const TYPE_DELAY = human ? 120 : 0;
// A fresh number in the fake range each run, so the API's per-number limits never trip.
const phoneFor = (i) => `0000${String((Date.now() / 1000) % 100000 | 0).padStart(5, "0")}${i}`.slice(-9);

async function run(scheme, idx) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, colorScheme: scheme, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const dir = join(OUT, scheme);
  if (!human) mkdirSync(dir, { recursive: true });
  let n = 0;
  const shot = async (name) => {
    if (human) return;
    await page.waitForTimeout(350);
    await page.screenshot({ path: join(dir, `${String(++n).padStart(2, "0")}-${name}.png`) });
  };
  const tid = (id) => page.getByTestId(id).first();
  const think = () => (THINK ? page.waitForTimeout(THINK) : Promise.resolve());
  const tap = async (loc) => {
    await think();
    await loc.click();
  };

  let returning = null;
  let afterBack = null;
  const t0 = Date.now();
  await page.goto(BASE + "/");
  await tid("first-open").waitFor();
  await shot("first-open");
  await tid("welcome").waitFor({ timeout: 10000 });
  await shot("welcome");
  await tap(tid("continue-phone"));
  await tid("phone-input").waitFor();
  const local = phoneFor(idx);
  await think();
  await tid("phone-input").pressSequentially(local, { delay: TYPE_DELAY });
  await shot("phone");
  await tap(tid("terms-agree"));
  await tap(tid("send-code"));
  const firstCodeAt = Date.now();
  await tid("code-input").waitFor();
  await shot("code");
  const e164 = `+254${local}`;
  const { code } = await (await fetch(`${BASE}/__dev/last-code?phone=${encodeURIComponent(e164)}`)).json();
  if (!code) throw new Error("no code from the mock SMS");
  await think();
  await tid("code-input").pressSequentially(code, { delay: TYPE_DELAY });
  await tid("persona").waitFor();
  await shot("persona-empty");
  await tap(tid("persona-young_professional"));
  await shot("persona");
  await tap(tid("persona").getByTestId("next"));
  await tid("diet").waitFor();
  await shot("diet-empty");
  await tap(page.getByRole("button", { name: "Halal" }));
  await tap(tid("allergen-Peanuts"));
  await shot("diet-picked");
  await tap(tid("sen-consent"));
  await shot("diet-agreed");
  await tap(tid("sen-save"));
  await tid("night").waitFor();
  await shot("night-empty");
  await tap(page.getByRole("button", { name: "KSh 1,000 – 2,500" }));
  await tap(page.getByRole("button", { name: "Westlands" }));
  await tap(page.getByRole("button", { name: "Rooftops" }));
  await shot("night");
  await tap(tid("night").getByTestId("next"));
  await tid("asks").waitFor();
  await shot("asks");
  await tap(tid("consent-location-yes"));
  await tid("consent-location-yes").waitFor({ state: "detached" });
  await tap(tid("consent-contacts-no"));
  await tid("consent-contacts-no").waitFor({ state: "detached" });
  await tap(tid("consent-personalisation-yes"));
  await tid("consent-personalisation-yes").waitFor({ state: "detached" });
  await shot("asks-answered");
  await tap(tid("finish"));
  await tid("tonight").waitFor();
  const seconds = (Date.now() - t0) / 1000;
  await shot("tonight");
  if (!human) {
    for (const t of ["Explore", "Plan", "Activity", "Me"]) {
      await page.getByRole("tab", { name: t }).click();
      await page.waitForTimeout(300);
      await shot(`tab-${t.toLowerCase()}`);
    }
    // Sign out and back in from Me as a returning account: lands on Tonight, nothing of sign-in behind it.
    await tid("me").getByTestId("sign-out").click();
    await tid("me").getByTestId("sign-in").waitFor();
    await shot("me-signed-out");
    await tid("me").getByTestId("sign-in").click();
    await tid("continue-phone").click();
    await tid("phone-input").pressSequentially(local);
    // The API allows one code per number every 30 seconds.
    await page.waitForTimeout(Math.max(0, 31_000 - (Date.now() - firstCodeAt)));
    await tid("terms-agree").click();
    await tid("phone").getByTestId("send-code").click();
    await tid("code-input").waitFor();
    await page.waitForTimeout(500);
    const again = (await (await fetch(`${BASE}/__dev/last-code?phone=${encodeURIComponent(e164)}`)).json()).code;
    await tid("code-input").pressSequentially(again);
    await page.getByRole("tab", { name: "Tonight" }).waitFor();
    await page.waitForTimeout(400);
    returning = await page.evaluate(() => location.pathname);
    await page.goBack();
    await page.waitForTimeout(600);
    afterBack = await page.evaluate(() => location.pathname);
    await page.goto(BASE + "/plan/00000000-0000-4000-8000-000000000001/vote");
    await tid("stub-B14").waitFor({ timeout: 15000 });
    await shot("deep-link-stub");
    await page.goto(BASE + "/nowhere");
    await tid("not-found").waitFor({ timeout: 15000 });
    await shot("not-found");
  }
  await browser.close();
  return { scheme, seconds, errors, returning, afterBack };
}

const results = [];
const schemes = human ? ["light"] : ["light", "dark"];
for (const [i, s] of schemes.entries()) results.push(await run(s, i));
for (const r of results) {
  console.log(`${r.scheme}: first open to Tonight in ${r.seconds.toFixed(1)} s (${MODE})${r.errors.length ? `; page errors: ${r.errors.join(" | ")}` : ""}`);
  if (r.returning) console.log(`  signed back in from Me: landed on ${r.returning}; browser Back then showed ${r.afterBack}`);
}
