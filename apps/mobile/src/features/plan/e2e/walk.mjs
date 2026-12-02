/**
 * Flows F-4 and F-5 in a phone-sized browser (393 × 852) against the real API, with two more members
 * simulated through the API: the organiser starts a plan, the crew joins by keycode, everyone answers
 * the time, pitches and votes, the organiser locks, sees It's on, and books (the booking stand-in,
 * "test mode"). Saves a screenshot of every Plan screen, in light and dark.
 *
 *   PREVIEW_PORT=5182 PREVIEW_DB=tonightly_b14 pnpm --filter @tonightly/mobile preview   (see README)
 *   node src/features/plan/e2e/walk.mjs <outDir>                                         (from apps/mobile)
 *
 * Needs playwright-core's Chromium. Phone numbers are from the fake range +254 000 ... (mock SMS).
 * The organiser's first name is set straight in the private test database (onboarding asks none).
 */
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.PREVIEW_URL ?? "http://127.0.0.1:5182";
const DB = process.env.PREVIEW_DB ?? "tonightly_b14";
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

async function signIn(e164, firstName) {
  // Sign-in codes are limited per address; wait when the API says so.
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
  const { code } = await (await fetch(`${BASE}/__dev/last-code?phone=${encodeURIComponent(e164)}`)).json();
  const s = await api("/auth/otp/verify", { method: "POST", body: { phone: e164, code } });
  await api("/me", { method: "PATCH", body: { firstName }, token: s.accessToken });
  return { token: s.accessToken, id: s.user.id, name: firstName };
}

function psql(sql) {
  execFileSync("docker", ["exec", "-i", "supabase_db_tonightly", "psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", DB], { input: sql });
}

async function run(scheme, idx) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, colorScheme: scheme, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  const dir = join(OUT, scheme);
  mkdirSync(dir, { recursive: true });
  let n = 0;
  const shot = async (name, full = false) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(dir, `${String(++n).padStart(2, "0")}-${name}.png`), fullPage: full });
  };
  const tid = (id) => page.getByTestId(id).first();

  // The organiser signs up in the browser and skips onboarding.
  const me = phone(idx * 3);
  await page.goto(BASE + "/");
  await tid("first-open").waitFor({ timeout: 15000 }).catch(() => undefined);
  await tid("welcome").waitFor({ timeout: 15000 });
  await tid("continue-phone").click();
  await tid("phone-input").fill(me.slice(4));
  await tid("send-code").click();
  await tid("code-input").waitFor();
  const { code } = await (await fetch(`${BASE}/__dev/last-code?phone=${encodeURIComponent(me)}`)).json();
  await tid("code-input").fill(code);
  for (let i = 0; i < 8; i++) {
    if (await tid("tonight").isVisible().catch(() => false)) break;
    if (await tid("finish").isVisible().catch(() => false)) await tid("finish").click();
    else if (await tid("onboarding-skip").isVisible().catch(() => false)) await tid("onboarding-skip").click();
    await page.waitForTimeout(600);
  }
  await tid("tonight").waitFor({ timeout: 10000 });
  psql(`update public.users set first_name = 'Amani' where id = (select id from public.users where first_name is null order by created_at desc limit 1);`);

  // Plan tab, empty.
  await page.getByRole("tab", { name: "Plan" }).click();
  await tid("plans").waitFor();
  await shot("plans-empty");

  // New plan.
  await tid("start-plan").click();
  await tid("new-plan").waitFor();
  await shot("new-plan-simple");
  // Simple mode is first (plan/12 1.0); the open vote's set-up is one tap away under "More options".
  await tid("more-options").click();
  await page.getByRole("button", { name: "Tomorrow" }).click();
  await shot("new-plan");
  await tid("pick-crew").click();
  await page.waitForTimeout(300);
  await shot("new-plan-who");
  await tid("pick-none").click();
  await tid("new-plan-next").click();

  // Invite, with the notifications ask.
  await tid("plan-members").waitFor({ timeout: 10000 });
  await tid("invite-text").waitFor();
  await tid("consent-notifications").waitFor({ timeout: 5000 }).catch(() => undefined);
  await shot("invite");
  const planId = page.url().match(/plan\/([0-9a-f-]{36})/)[1];
  const keycode = (await tid("keycode").innerText()).match(/code ((?:[A-Z] ?){6})/)[1].replace(/ /g, "");
  if (await tid("consent-notifications-no").isVisible().catch(() => false)) await tid("consent-notifications-no").click();

  // Two friends join by keycode and say the time works (one suggests later).
  const w = await signIn(phone(idx * 3 + 1), "Wanjiru");
  const o = await signIn(phone(idx * 3 + 2), "Otieno");
  for (const f of [w, o]) await api("/plans/join", { method: "POST", body: { keycode }, token: f.token });
  const plan = (await api(`/plans/${planId}`, { token: w.token })).plan;
  await api(`/plans/${planId}/availability`, { method: "PUT", body: { answer: "works" }, token: w.token });
  const later = { start: new Date(Date.parse(plan.proposedWindow.start) + 30 * 60000).toISOString(), end: plan.proposedWindow.end };
  await api(`/plans/${planId}/availability`, { method: "PUT", body: { answer: "other_time", ranges: [later] }, token: o.token });

  // Plan home.
  await page.goto(`${BASE}/plan/${planId}`);
  await tid("time-answer").waitFor({ timeout: 10000 });
  await shot("plan-home");
  await shot("plan-home-full", true);
  await tid("time-other").click();
  await page.waitForTimeout(300);
  await shot("time-other");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Close" }).last().click().catch(() => undefined);
  await tid("time-works").click();
  await page.waitForTimeout(500);
  await tid("needs").click();
  await tid("needs-form").waitFor();
  await page.getByRole("button", { name: "KSh 2,500" }).click();
  await page.getByRole("button", { name: "No clubs" }).click();
  await shot("private-needs");
  await tid("needs-save").click();
  await page.waitForTimeout(500);

  // Pitch.
  await page.goto(`${BASE}/plan/${planId}/pitch`);
  await tid("pitch-search").waitFor({ timeout: 10000 });
  await shot("pitch-empty");
  await page.getByTestId("pitch-search").locator("input").first().fill("Acacia Oven").catch(async () => tid("pitch-search").fill("Acacia Oven"));
  await page.waitForTimeout(1200);
  await shot("pitch-search");
  const pitchBtn = page.getByRole("button", { name: /^Pitch / }).first();
  await pitchBtn.click();
  await page.waitForTimeout(800);

  // Friends pitch, too.
  const places = (await api(`/places?q=Kitchen&limit=4`)).places;
  await api(`/plans/${planId}/pitches`, { method: "POST", body: { placeId: places[0].id }, token: w.token });
  await api(`/plans/${planId}/pitches`, { method: "POST", body: { placeId: places[1].id }, token: o.token });
  await page.reload();
  await tid("pitch-search").waitFor({ timeout: 10000 });
  await shot("pitch-pool");

  // Huddle: one voter so far, so the small-Plan notice instead of totals.
  await page.goto(`${BASE}/plan/${planId}/vote`);
  await tid("small-plan-notice").waitFor({ timeout: 10000 });
  await page.getByRole("radio", { name: "In" }).first().click();
  await page.waitForTimeout(600);
  await shot("huddle-small-plan");

  // The others vote on everything: totals show from 3 voters.
  // The organiser's pitch (a venue that takes WhatsApp bookings) wins, so Tilly's route shows.
  const pitches = (await api(`/plans/${planId}/pitches`, { token: w.token })).pitches;
  const others = { [w.id]: ["maybe", "pass"], [o.id]: ["pass", "maybe"] };
  for (const f of [w, o]) {
    let k = 0;
    for (const p of pitches) {
      const value = p.target?.name === "Acacia Oven" ? "in" : others[f.id][k++ % 2];
      await api(`/plans/${planId}/pitches/${p.id}/vote`, { method: "PUT", body: { value }, token: f.token });
    }
  }
  await page.reload();
  await tid("tally").waitFor({ timeout: 15000 });
  await shot("huddle-totals");
  await page.getByRole("button", { name: "Swipe through" }).click();
  await page.waitForTimeout(500);
  await shot("huddle-swipe");
  await page.getByRole("button", { name: "Show as a list" }).click();

  // Who's coming.
  await page.goto(`${BASE}/plan/${planId}/members`);
  await tid("plan-members").waitFor();
  await page.waitForTimeout(600);
  await shot("whos-coming");

  // Lock, deciding, It's on.
  await page.goto(`${BASE}/plan/${planId}/vote`);
  await tid("lock-now").click();
  await page.waitForTimeout(300);
  await shot("lock-sheet");
  await tid("lock-confirm").click();
  await tid("deciding").waitFor({ timeout: 10000 });
  await shot("deciding");
  await tid("winner").waitFor({ timeout: 15000 });
  await page.waitForTimeout(1200);
  await shot("its-on");
  await shot("its-on-full", true);

  // Booking: the sheet, the tracker, then the venue's answer (test mode).
  await tid("book-tilly").click();
  await tid("plan-booking").waitFor();
  await page.waitForTimeout(800);
  await shot("before-i-book");
  await shot("before-i-book-full", true);
  if (await tid("send-request").isVisible().catch(() => false)) {
    await tid("send-request").click();
    await tid("preview-links").waitFor();
    await page.waitForTimeout(3000);
    await shot("waiting");
    if (scheme === "light") {
      await page.getByRole("button", { name: "Confirmed" }).click();
      await tid("booked").waitFor();
      await shot("booked");
    } else {
      await page.getByRole("button", { name: "Other time" }).click();
      await page.waitForTimeout(400);
      await shot("other-time");
      await page.getByRole("button", { name: "No, find another way" }).click();
      await tid("replan").waitFor();
      await shot("replan");
    }
  }
  await browser.close();
  return { scheme, planId, errors };
}

const results = [];
for (const [i, s] of ["light", "dark"].entries()) results.push(await run(s, i + 1));
for (const r of results) console.log(`${r.scheme}: plan ${r.planId}; console errors: ${r.errors.length ? r.errors.join(" | ") : "none"}`);
