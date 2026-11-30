// The guest flow end to end in a real browser, on a slow phone network, with screenshots.
//
//   node "app/(guest)/_e2e/flow.mjs" --web http://127.0.0.1:5189 --api http://127.0.0.1:5188 \
//        --db tonightly_b19 --log <api log> --out <folder> [--no-throttle] [--no-shots]
//
// What it proves (plan/04 B19 "Done"):
// - the first load of the plan link, counted in bytes on the wire, is under 300 KB;
// - on a throttled 3G-like network (400 ms latency, 400 kbit/s, as tests/e2e/web/support/test.ts)
//   a guest goes from the link to "all voted" in under 60 seconds;
// - the Plan locks when everyone has voted, and "It's on" plus the one-time app prompt show.
// Screenshots: every state at phone (393 wide) and desktop (1440 wide), light and dark.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { lastCode } from "./sms.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]);
    return acc;
  }, []),
);
const WEB = args.web ?? "http://127.0.0.1:5189";
const OUT = args.out ?? "guest-shots";
const SHOTS = args["no-shots"] !== "1";
const THROTTLE = args["no-throttle"] !== "1";
const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(OUT, { recursive: true });

const seed = JSON.parse(
  execFileSync(process.execPath, [join(here, "seed.mjs"), "--api", args.api, "--db", args.db, "--log", args.log]).toString().trim().split("\n").pop(),
);
console.log(`plan ${seed.planId} link /p/${seed.linkCode}`);

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 393, height: 851 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: "en-KE",
  timezoneId: "Africa/Nairobi",
  colorScheme: "light",
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

const cdp = await context.newCDPSession(page);
await cdp.send("Network.enable");
let bytes = 0;
cdp.on("Network.loadingFinished", (e) => (bytes += e.encodedDataLength));
if (THROTTLE)
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: (400 * 1024) / 8, uploadThroughput: (400 * 1024) / 8 });

const VARIANTS = [
  { name: "phone-light", w: 393, h: 851, scheme: "light" },
  { name: "phone-dark", w: 393, h: 851, scheme: "dark" },
  { name: "desktop-light", w: 1440, h: 900, scheme: "light" },
  { name: "desktop-dark", w: 1440, h: 900, scheme: "dark" },
];
async function shoot(step, { fullPage = true } = {}) {
  if (!SHOTS) return;
  for (const v of VARIANTS) {
    await page.setViewportSize({ width: v.w, height: v.h });
    await page.emulateMedia({ colorScheme: v.scheme, reducedMotion: "reduce" });
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(OUT, `${step}-${v.name}.png`), fullPage });
  }
  await page.setViewportSize({ width: 393, height: 851 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
}

const t0 = Date.now();
let shotTime = 0;
const timed = async (fn) => {
  const s = Date.now();
  await fn();
  shotTime += Date.now() - s;
};

// W1: the link.
await page.goto(`${WEB}/p/${seed.linkCode}`, { waitUntil: "load" });
await page.getByRole("button", { name: "Send code" }).waitFor();
await page.waitForLoadState("networkidle");
const firstLoad = bytes;
console.log(`first load: ${(firstLoad / 1024).toFixed(1)} KB on the wire`);
await timed(() => shoot("w1-invite"));

await page.getByLabel("First name").fill("Imani");
const guestPhone = `+254000${String(100000 + Math.floor(Math.random() * 99999)).slice(-6)}`;
await page.getByLabel("Phone (for a one-time code)").fill(guestPhone);
await page.getByRole("button", { name: "Send code" }).click();

// W2: the code.
await page.getByLabel("6-digit code").waitFor();
await timed(() => shoot("w2-code", { fullPage: false }));
await page.waitForTimeout(300);
await page.getByLabel("6-digit code").fill(lastCode(args.log));

// W3: the plan home.
await page.getByRole("heading", { name: "Vote on the spots" }).waitFor({ timeout: 30000 }).catch(async (e) => {
  await page.screenshot({ path: join(OUT, "failed.png"), fullPage: true });
  console.log(errors.join("\n"));
  throw e;
});
await page.getByRole("radiogroup").first().waitFor();
await timed(() => shoot("w3-home"));

// Swipe mode, the private needs form and pitch search, for the pictures.
if (SHOTS) {
  await page.getByRole("tab", { name: "Swipe" }).click();
  await timed(() => shoot("w3-swipe"));
  await page.getByRole("tab", { name: "List" }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Up to KSh 2,500" }).click();
  await page.getByRole("button", { name: "No clubs" }).click();
  await timed(() => shoot("w3-needs"));
  await page.getByRole("button", { name: "Save privately" }).click();
  await page.getByText("Saved. Only you can see it.").waitFor();
  await page.getByPlaceholder("Search places in Nairobi").fill("Grill");
  await page.getByRole("list", { name: "Places" }).waitFor({ timeout: 20000 });
  await timed(() => shoot("w3-pitch-search"));
  await page.getByPlaceholder("Search places in Nairobi").fill("");
}

const groups = page.getByRole("radiogroup");
const n = await groups.count();
const picks = ["In", "Maybe", "Pass"];
for (let i = 0; i < n; i++) {
  await groups.nth(i).getByRole("radio", { name: picks[i % 3] }).click();
  await page.waitForTimeout(50);
}
await page.getByText("All voted. Saved.").waitFor({ timeout: 30000 });
const userSeconds = (Date.now() - t0 - shotTime) / 1000;
console.log(`link to all voted: ${userSeconds.toFixed(1)} s (throttled: ${THROTTLE})`);
await timed(() => shoot("w3-voted"));

// The rest is checks and pictures, without throttling.
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

// W4 and "It's on": the organiser votes too, so everyone has voted and the worker locks the Plan.
// The page polls every 15 s.
for (const [i, id] of seed.pitchIds.entries()) {
  const res = await fetch(`${args.api}/plans/${seed.planId}/pitches/${id}/vote`, {
    method: "PUT",
    headers: { "content-type": "application/json", authorization: `Bearer ${seed.organiserToken}` },
    body: JSON.stringify({ value: i === 0 ? "love" : "maybe" }),
  });
  if (!res.ok) throw new Error(`organiser vote failed: ${res.status}`);
}
await page.getByText("It's on").first().waitFor({ timeout: 60000 });
await page.waitForTimeout(1200);
const prompt = await page.getByRole("heading", { name: "Next time, plan it yourself" }).count();
console.log(`get-the-app prompt shown: ${prompt === 1}`);
await timed(() => shoot("w4-its-on"));
await page.reload();
await page.getByText("It's on").first().waitFor();
const promptAgain = await page.getByRole("heading", { name: "Next time, plan it yourself" }).count();
console.log(`prompt shown again after reload: ${promptAgain > 0}`);

// An unknown link.
await page.goto(`${WEB}/p/ZZZZZZZZ`);
await page.getByRole("heading", { name: "This link has expired" }).waitFor();
await timed(() => shoot("x-expired", { fullPage: false }));

await browser.close();
console.log(errors.length ? `console errors:\n${errors.join("\n")}` : "no console errors");
const ok = firstLoad < 300 * 1024 && userSeconds < 60 && prompt === 1 && promptAgain === 0;
console.log(ok ? "PASS" : "FAIL");
process.exit(ok ? 0 : 1);
