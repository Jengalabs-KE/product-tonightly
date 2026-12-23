/**
 * Walks the Ask and Tilly chat screens in a phone-sized browser (393 × 852) against the preview server
 * with the fixture Tilly, in light and dark, and saves a screenshot of each screen. Also the flow F-6
 * check on the web: ask → results (level 1, then the web) → follow-up → chat → voice → poster.
 *
 *   EXPO_PUBLIC_PREVIEW_BUILD=1 EXPO_PUBLIC_TILLY=fixture npx expo export --platform web --output-dir dist     (from apps/mobile)
 *   PREVIEW_PORT=5183 PREVIEW_DB=<own db> pnpm preview
 *   PREVIEW_URL=http://127.0.0.1:5183 node src/features/ask/dev/walk.mjs [outDir]
 */
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const BASE = process.env.PREVIEW_URL ?? "http://127.0.0.1:5183";
const OUT = process.argv[2] ?? "src/features/ask/dev/shots";
const ONLY = process.env.WALK_ONLY; // "light" or "dark"
const phoneFor = (i) => `0001${String((Date.now() / 1000) % 10000 | 0).padStart(4, "0")}${i}`.slice(-9);

function today() {
  return new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
}

async function run(scheme, idx) {
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, colorScheme: scheme, isMobile: true, hasTouch: true, permissions: ["microphone"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|favicon/.test(m.text()) && errors.push(m.text()));
  const dir = join(OUT, scheme);
  mkdirSync(dir, { recursive: true });
  let n = 0;
  const shot = async (name, full = false) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(dir, `${String(++n).padStart(2, "0")}-${name}.png`), fullPage: full });
  };
  const tid = (id) => page.getByTestId(id).first();
  const checks = [];
  const check = (name, ok) => checks.push({ name, ok: Boolean(ok) });

  // 1. Signed out: the empty Ask screen.
  await page.goto(BASE + "/ask");
  await tid("ask-empty").waitFor({ timeout: 20000 });
  await shot("ask-empty");
  check("empty screen shows 5 of 5 live searches", (await tid("quota-line").textContent()).includes("5 of 5"));

  // 2. An Ask from the Ask bar: level 1 at once, then the "Searching the web" row, then the answer.
  await page.goto(BASE + "/ask?q=" + encodeURIComponent("Rooftop for 6 on Friday, halal, under 2k"));
  await tid("searching-web").waitFor({ timeout: 10000 });
  check("level 1 cards show before the web search ends", await page.locator('[data-testid^="option-"]').count() > 0);
  await shot("ask-streaming-web");
  await tid("turn-done").waitFor({ timeout: 10000 });
  await shot("ask-results");
  check("pick card says My pick", await page.getByText("My pick").count() > 0);
  check("a live find is labelled, never Verified", await page.getByText("Unconfirmed").count() + (await page.getByText(/^Found/).count()) > 0);
  await page.getByTestId("wrong-or-missing").scrollIntoViewIfNeeded();
  await shot("ask-results-bottom");
  check("4 of 5 live searches left after one web search", (await tid("quota-line").textContent()).includes("4 of 5"));

  // 3. "Wrong or missing? Tell us".
  await tid("wrong-or-missing").click();
  await tid("feedback-form").waitFor();
  await tid("feedback-note").fill("Salsa at Kanzi on Thursdays");
  await shot("feedback");
  await tid("feedback-send").click();
  await tid("feedback-sent").waitFor();
  await page.getByRole("button", { name: "Done" }).click();

  // 4. A follow-up chip turns it into a chat with Tilly.
  await page.getByRole("button", { name: "Tomorrow instead" }).click();
  await page.locator('[data-testid="turn-done"]').nth(1).waitFor({ timeout: 10000 });
  await shot("chat-follow-up");
  check("chat header shows Tilly", await page.getByText("Your going-out concierge").count() > 0);

  // 5. Off-topic.
  await tid("ask-input").fill("what's the weather tomorrow");
  await page.keyboard.press("Enter");
  await page.getByText("I help with going out").waitFor({ timeout: 10000 });
  await shot("chat-off-topic");

  // 6. Tilly chat opened on its own, with the prototype's request.
  await page.goto(BASE + "/ask?chat=1");
  await tid("ask-empty").waitFor();
  await tid("ask-input").fill("Something fun on Saturday with my sister. She's vegan, nothing too loud, Kilimani-ish");
  await page.keyboard.press("Enter");
  await tid("turn-done").waitFor({ timeout: 10000 });
  await shot("chat-vegan");

  // 7. Voice: our C-MIC ask first, then the browser's microphone, then hold to talk.
  await page.goto(BASE + "/ask");
  await tid("ask-empty").waitFor();
  await page.getByRole("button", { name: "Ask by voice" }).click();
  await tid("mic-consent").waitFor();
  await shot("voice-consent");
  check("C-MIC words shown", await page.getByText("Hold to talk for up to 60 seconds. Plansy turns your voice note").count() > 0);
  await tid("consent-microphone-yes").click();
  const hold = tid("voice-hold");
  await hold.waitFor({ timeout: 10000 });
  await shot("voice-ready");
  const box = await hold.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1800);
  await shot("voice-recording");
  await page.mouse.up();
  await tid("turn-done").waitFor({ timeout: 10000 });
  await shot("voice-answer");
  // Asked once: the next voice Ask goes straight to talking.
  await page.getByRole("button", { name: "Ask by voice" }).click();
  await hold.waitFor({ timeout: 10000 });
  check("C-MIC is asked only once", (await page.getByTestId("mic-consent").count()) === 0);
  await page.getByRole("button", { name: "Close" }).last().click();

  // 8. Caps: today's 5 live web searches used (founder decision 18), then the 20 a day.
  await page.evaluate((day) => localStorage.setItem("tonightly.ask.caps.device", JSON.stringify({ day, asks: 6, live: 5 })), today());
  await page.goto(BASE + "/ask?q=" + encodeURIComponent("Rooftop for 6 on Friday, halal, under 2k"));
  await tid("turn-done").waitFor({ timeout: 10000 });
  check("live limit note shown", await page.getByText("You have used today’s live web searches").count() > 0);
  check("no web search row after the cap", (await page.getByTestId("searching-web").count()) === 0);
  await shot("caps-live-used");
  await page.evaluate((day) => localStorage.setItem("tonightly.ask.caps.device", JSON.stringify({ day, asks: 20, live: 5 })), today());
  await page.goto(BASE + "/ask?q=" + encodeURIComponent("brunch on Sunday"));
  await page.getByText("today’s limit of finder requests").waitFor({ timeout: 10000 });
  await shot("caps-asks-used");
  await page.evaluate(() => localStorage.removeItem("tonightly.ask.caps.device"));

  // 9. Signed out, the poster sheet asks you to sign in.
  await page.goto(BASE + "/ask?poster=1");
  await tid("poster-sign-in").waitFor({ timeout: 10000 });
  await shot("poster-signed-out");

  // 10. Sign in (fake-range number, mock SMS), then send a poster.
  await page.goto(BASE + "/welcome");
  await tid("continue-phone").click();
  const local = phoneFor(idx);
  await tid("phone-input").pressSequentially(local);
  await tid("terms-agree").click();
  await tid("send-code").click();
  await tid("code-input").waitFor();
  const { code } = await (await fetch(`${BASE}/__dev/last-code?phone=${encodeURIComponent(`+254${local}`)}`)).json();
  await tid("code-input").pressSequentially(code);
  await tid("persona").waitFor({ timeout: 15000 });
  await page.goto(BASE + "/ask?poster=1");
  await tid("poster-choose").waitFor({ timeout: 15000 });
  await shot("poster-choose");
  const file = join(tmpdir(), "amapiano-friday.png");
  copyFileSync("assets/icon.png", file);
  const chooser = page.waitForEvent("filechooser");
  await tid("poster-choose").click();
  await (await chooser).setFiles(file);
  await tid("poster-review").waitFor({ timeout: 10000 });
  await shot("poster-review");
  check("poster read: title filled", (await tid("poster-title").inputValue()).includes("Amapiano"));
  await page.getByRole("switch", { name: /I made this/ }).click();
  await page.getByTestId("poster-send").scrollIntoViewIfNeeded();
  await shot("poster-review-bottom");
  await tid("poster-send").click();
  await tid("poster-sent").waitFor({ timeout: 10000 });
  await shot("poster-sent");

  await browser.close();
  return { scheme, errors, checks };
}

const results = [];
for (const [i, s] of (ONLY ? [ONLY] : ["light", "dark"]).entries()) results.push(await run(s, i));
writeFileSync(join(OUT, "walk.json"), JSON.stringify(results, null, 2));
for (const r of results) {
  console.log(`${r.scheme}: ${r.checks.filter((c) => c.ok).length}/${r.checks.length} checks, ${r.errors.length} console errors`);
  for (const c of r.checks.filter((c) => !c.ok)) console.log(`  FAILED: ${c.name}`);
  for (const e of r.errors.slice(0, 5)) console.log(`  error: ${e}`);
}
