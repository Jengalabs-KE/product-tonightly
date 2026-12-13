/**
 * Scroll smoothness on a low-end phone profile, measured on the web build (a stand-in until the
 * Mac device check): 360 × 640, CPU slowed 4× and 6× (the network is not slowed: each page load
 * re-downloads the whole web bundle, B12's size note). Scrolls Tonight, a feed list and a
 * carousel, and counts frames with requestAnimationFrame.
 *
 *   node src/features/explore/dev/perf.mjs        (from apps/mobile, hub preview running on 5181)
 */
import { chromium } from "playwright-core";

const BASE = process.env.PREVIEW_URL ?? "http://127.0.0.1:5181";
const PHONE = "+254000000001";

async function measure(page, label, act) {
  await page.evaluate(() => {
    window.__frames = [];
    const tick = (t) => {
      window.__frames.push(t);
      if (window.__frames.length < 100000) window.__raf = requestAnimationFrame(tick);
    };
    window.__raf = requestAnimationFrame(tick);
  });
  await act();
  const f = await page.evaluate(() => {
    cancelAnimationFrame(window.__raf);
    return window.__frames;
  });
  const gaps = f.slice(1).map((t, i) => t - f[i]);
  const secs = (f[f.length - 1] - f[0]) / 1000;
  const fps = gaps.length / secs;
  const long = gaps.filter((g) => g > 50).length;
  const p95 = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length * 0.95)] ?? 0;
  return { label, fps: Math.round(fps), p95FrameMs: Math.round(p95), framesOver50ms: long, seconds: Math.round(secs * 10) / 10 };
}

async function scrollFor(page, x, y, dy, steps) {
  await page.mouse.move(x, y);
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, dy);
    await page.waitForTimeout(60);
  }
}

const browser = await chromium.launch();
// Sign in once (sign-in codes are rate-limited per number) and reuse the session.
const signIn = await browser.newContext({ viewport: { width: 360, height: 640 } });
{
  const p = await signIn.newPage();
  await p.goto(BASE + "/welcome");
  await p.getByTestId("continue-phone").click();
  await p.getByTestId("phone-input").fill(PHONE.slice(4));
  await p.getByTestId("terms-agree").click();
  await p.getByTestId("send-code").click();
  await p.waitForTimeout(1000);
  const { code } = await (await p.request.get(`${BASE}/__dev/last-code?phone=${encodeURIComponent(PHONE)}`)).json();
  await p.getByTestId("code-input").fill(code);
  await p.getByTestId("tonight").waitFor({ timeout: 15000 });
}
const session = await signIn.storageState();
await signIn.close();
const results = [];
for (const rate of [4, 6]) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: session });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await page.goto(BASE + "/tonight");
  await page.getByTestId("tonight").waitFor({ timeout: 30000 });
  await page.waitForTimeout(2500);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate });
  results.push({ cpu: `${rate}x`, ...(await measure(page, "Tonight: scroll down", () => scrollFor(page, 180, 400, 120, 40))) });
  await page.goto(`${BASE}/explore?feed=new_this_week`, { timeout: 90000 });
  await page.getByTestId("feed-new_this_week").waitFor({ timeout: 90000 });
  await page.waitForTimeout(3000);
  results.push({ cpu: `${rate}x`, ...(await measure(page, "Feed list: scroll down", () => scrollFor(page, 180, 400, 150, 40))) });
  await page.goto(`${BASE}/explore`, { timeout: 90000 });
  await page.getByTestId("explore").waitFor({ timeout: 90000 });
  await page.waitForTimeout(4000);
  const rowBox = await page.getByTestId("row-events_tonight").boundingBox();
  if (rowBox) {
    results.push({ cpu: `${rate}x`, ...(await measure(page, "Carousel: swipe sideways", async () => {
      await page.mouse.move(180, rowBox.y + 200);
      for (let i = 0; i < 30; i++) {
        await page.mouse.wheel(120, 0);
        await page.waitForTimeout(60);
      }
    })) });
  }
  await ctx.close();
}
await browser.close();
console.table(results);
