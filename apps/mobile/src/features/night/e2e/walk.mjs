/**
 * The night and Square up in a phone-sized browser (393 × 852) against the real API: the organiser
 * signs up in the browser; two friends join and vote through the API; the plan is locked and booked
 * (B14's booking stand-in, test mode) for later today; then the night card, its sheets, the
 * home-safe screen, Square up (calculator, the check before sharing, the collector's list) and the
 * plan card with the API cut off (flight mode). Saves every screen in light and dark.
 *
 *   PREVIEW_PORT=5182 PREVIEW_DB=tonightly_b16 pnpm --filter @tonightly/mobile preview   (see README)
 *   node src/features/night/e2e/walk.mjs <outDir>                                        (from apps/mobile)
 *
 * Phone numbers are from the fake range +254 000 ... (mock SMS). First names go through PATCH /me.
 */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.PREVIEW_URL ?? "http://127.0.0.1:5182";
const DB = process.env.PREVIEW_DB ?? "tonightly_b16";
const OUT = process.argv[2] ?? "shots";
if (DB === "postgres") throw new Error("never the shared database");

const stamp = String((Date.now() / 1000) % 100000 | 0).padStart(5, "0");
const phone = (i) => `+254000${stamp}${i % 10}`;

async function api(path, { method = "GET", body, token } = {}) {
  const r = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), "x-device-id": `walk-${stamp}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${JSON.stringify(j)}`);
  return j;
}

async function otp(e164) {
  for (let i = 0; ; i++) {
    try {
      await api("/auth/otp/start", { method: "POST", body: { phone: e164 } });
      break;
    } catch (e) {
      const wait = Number(/"retryAfterSeconds":(\d+)/.exec(String(e))?.[1] ?? 0);
      if (!wait || i > 5) throw e;
      await new Promise((r) => setTimeout(r, (wait + 1) * 1000));
    }
  }
  return (await (await fetch(`${BASE}/__dev/last-code?phone=${encodeURIComponent(e164)}`)).json()).code;
}

async function signIn(e164, firstName) {
  const code = await otp(e164);
  const s = await api("/auth/otp/verify", { method: "POST", body: { phone: e164, code } });
  await api("/me", { method: "PATCH", body: { firstName }, token: s.accessToken });
  return { token: s.accessToken, id: s.user.id, name: firstName };
}

/** "YYYY-MM-DD" and "+03:00" times for today in Nairobi. */
function nairobi(minutes) {
  const now = new Date(Date.now() + 3 * 3600_000);
  const day = now.toISOString().slice(0, 10);
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  return { day, iso: `${day}T${h}:${m}:00+03:00` };
}

async function run(scheme, idx) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, colorScheme: scheme, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource|net::ERR_FAILED/.test(m.text()) && errors.push(m.text()));
  const dir = join(OUT, scheme);
  mkdirSync(dir, { recursive: true });
  let n = 0;
  const shot = async (name, full = false) => {
    await page.waitForTimeout(450);
    await page.screenshot({ path: join(dir, `${String(++n).padStart(2, "0")}-${name}.png`), fullPage: full });
  };
  const tid = (id) => page.getByTestId(id).first();
  const closeSheet = async () => {
    await page.getByRole("button", { name: "Close" }).last().click().catch(() => undefined);
    await page.waitForTimeout(300);
  };
  /** Client-side navigation, so B14's in-memory booking stand-in survives. */
  const go = async (path) => {
    await page.evaluate((p) => {
      window.history.pushState({}, "", p);
      window.dispatchEvent(new PopStateEvent("popstate", { state: {} }));
    }, path);
    await page.waitForTimeout(800);
  };

  // The organiser signs up in the browser and skips onboarding.
  const me = phone(idx * 3);
  await page.goto(BASE + "/");
  await tid("welcome").waitFor({ timeout: 20000 });
  await tid("continue-phone").click();
  await tid("phone-input").fill(me.slice(4));
  await tid("terms-agree").click();
  await tid("send-code").click();
  await tid("code-input").waitFor();
  const { code } = await (await fetch(`${BASE}/__dev/last-code?phone=${encodeURIComponent(me)}`)).json();
  // The browser keeps only the refresh token; take the access token from the sign-in answer.
  let token = null;
  page.on("response", async (r) => {
    if (!/\/auth\/otp\/verify$/.test(r.url())) return;
    token = (await r.json().catch(() => ({}))).accessToken ?? token;
  });
  await tid("code-input").fill(code);
  for (let i = 0; i < 8; i++) {
    if (await tid("tonight").isVisible().catch(() => false)) break;
    if (await tid("finish").isVisible().catch(() => false)) await tid("finish").click();
    else if (await tid("onboarding-skip").isVisible().catch(() => false)) await tid("onboarding-skip").click();
    await page.waitForTimeout(600);
  }
  await tid("tonight").waitFor({ timeout: 10000 });
  if (!token) throw new Error("no access token from the sign-in");
  await api("/me", { method: "PATCH", body: { firstName: "Amani" }, token });

  // A dinner later today (the night is "soon"), with two friends.
  const start = nairobi(17 * 60 + 30);
  const end = nairobi(21 * 60);
  const plan = (await api("/plans", { method: "POST", token, body: { occasion: "dinner", planDate: start.day, proposedWindow: { start: start.iso, end: end.iso } } })).plan;
  const w = await signIn(phone(idx * 3 + 1), "Wanjiru");
  const o = await signIn(phone(idx * 3 + 2), "Otieno");
  for (const f of [w, o]) await api("/plans/join", { method: "POST", body: { keycode: plan.keycode }, token: f.token });
  // Three places, all voted In, so one that is open at that hour wins (the engine checks hours).
  const places = [...(await api(`/places?q=Kitchen&limit=3`)).places, ...(await api(`/places?q=Bar&limit=3`)).places];
  const pitches = [];
  for (const [i, pl] of places.slice(0, 3).entries()) {
    const by = [token, w.token, o.token][i];
    pitches.push((await api(`/plans/${plan.id}/pitches`, { method: "POST", token: by, body: { placeId: pl.id } })).pitch);
  }
  for (const p of pitches) for (const t of [token, w.token, o.token]) await api(`/plans/${plan.id}/pitches/${p.id}/vote`, { method: "PUT", body: { value: "in" }, token: t });
  await api(`/plans/${plan.id}/lock`, { method: "POST", token, body: {} }).catch(async () => api(`/plans/${plan.id}/lock`, { method: "POST", token }));

  // Book it in the app (test mode), then open the night card without reloading.
  await page.goto(`${BASE}/plan/${plan.id}/result`);
  await tid("winner").waitFor({ timeout: 20000 }).catch(async (e) => {
    await page.screenshot({ path: join(dir, "debug-result.png") });
    console.log("DEBUG", (await page.locator("body").innerText()).slice(0, 800));
    throw e;
  });
  await tid("book-tilly").click();
  await tid("plan-booking").waitFor();
  if (await tid("send-request").isVisible().catch(() => false)) {
    await tid("send-request").click();
    await tid("preview-links").waitFor();
    await page.getByRole("button", { name: "Confirmed" }).click();
    await tid("booked").waitFor();
  }
  await go(`/plan/${plan.id}/directions`);
  await tid("night-card").waitFor({ timeout: 15000 });
  await page.waitForTimeout(800);
  await shot("night-card");
  await shot("night-card-full", true);
  await tid("act-directions").click();
  await shot("directions-sheet");
  await closeSheet();
  await tid("act-ride").click();
  await shot("ride-sheet");
  await closeSheet();
  await tid("open-share").click();
  await shot("share-sheet");
  await closeSheet();

  // Home safe: a trusted contact (made-up number) and the check turned on.
  await go(`/plan/${plan.id}/home-safe`);
  await tid("contact-form").waitFor({ timeout: 10000 });
  await shot("home-safe");
  await page.getByTestId("contact-name").locator("input").first().fill("Mum").catch(() => tid("contact-name").fill("Mum"));
  await page.getByTestId("contact-phone").locator("input").first().fill("0000 000 123").catch(() => tid("contact-phone").fill("0000 000 123"));
  await tid("contact-save").click();
  await page.getByRole("switch", { name: "Ask if I got home" }).click();
  await page.waitForTimeout(500);
  await shot("home-safe-on");
  await shot("home-safe-on-full", true);

  // Square up: the calculator, the check before sharing, the collector's list.
  await go(`/plan/${plan.id}/square-up`);
  await tid("bill-total").waitFor({ timeout: 10000 });
  await shot("square-up-empty");
  await page.getByTestId("bill-total").locator("input").first().fill("11,680").catch(() => tid("bill-total").fill("11,680"));
  await page.getByText("10%", { exact: true }).click();
  await page.getByTestId("pay-number").locator("input").first().fill("0000 000 456").catch(() => tid("pay-number").fill("0000 000 456"));
  await page.getByRole("switch", { name: "Post this number in the plan chat" }).click();
  await shot("square-up-filled");
  await shot("square-up-filled-full", true);
  await tid("review-split").click();
  await tid("confirm-split").waitFor();
  await shot("square-up-before-share");
  await tid("share-split").click();
  await tid("collector-head").waitFor({ timeout: 10000 });
  await shot("square-up-collector");
  await tid(`share-${w.id}`).click();
  await tid("share-actions").waitFor();
  await shot("square-up-row");
  await tid("confirm-received").click();
  await page.waitForTimeout(500);
  await shot("square-up-one-paid");

  // Flight mode: the app restarts with no answer from the API.
  await page.route("**/api/**", (r) => r.abort());
  await page.goto(`${BASE}/plan/${plan.id}/directions`);
  await tid("saved-copy").waitFor({ timeout: 20000 });
  await shot("night-card-offline");
  await page.unroute("**/api/**");

  const chat = (await api(`/plans/${plan.id}/messages`, { token: w.token })).messages.map((m) => m.body);
  await browser.close();
  return { scheme, planId: plan.id, errors, chat };
}

const results = [];
for (const [i, s] of ["light", "dark"].entries()) results.push(await run(s, i + 1));
for (const r of results) console.log(`${r.scheme}: plan ${r.planId}; chat: ${JSON.stringify(r.chat)}; console errors: ${r.errors.length ? r.errors.join(" | ") : "none"}`);
