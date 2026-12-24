// The party invite on the real API: details, sign-in, RSVP with answers and the 18+ check, the
// address hidden until the host accepts, then shown. A made-up host creates the party through the API,
// so use a throwaway database. Start the API and the web app with PARTIES=on.
//
//   node "app/(guest)/_e2e/party.mjs" --web http://127.0.0.1:5189 --api http://127.0.0.1:5188 --log <api log> --out <folder>
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { lastCode } from "./sms.mjs";
import { shooter } from "./shots.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]);
    return acc;
  }, []),
);
const WEB = args.web ?? "http://127.0.0.1:5189";
const OUT = args.out ?? "guest-shots";
const API = args.api ?? "http://127.0.0.1:5188";
mkdirSync(OUT, { recursive: true });

async function api(method, path, body, token) {
  const res = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(json)}`);
  return json;
}

// The host: a made-up member on a number in the reserved fake range, and their 18+ party with approval on.
const hostPhone = `+254000${String(100000 + Math.floor(Math.random() * 99999)).slice(-6)}`;
const deviceId = `party-${hostPhone.slice(-6)}`;
await api("POST", "/auth/otp/start", { phone: hostPhone, deviceId });
await new Promise((r) => setTimeout(r, 300));
const { accessToken: hostToken } = await api("POST", "/auth/otp/verify", { phone: hostPhone, code: lastCode(args.log), deviceId, platform: "ios" });
await api("PATCH", "/me", { firstName: "Kevin" }, hostToken);
const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
const party = await api("POST", "/parties", {
  title: "Kevin's birthday", type: "birthday", planDate: day, window: { start: `${day}T16:30:00.000Z`, end: `${day}T22:30:00.000Z` },
  address: "House 3, Fixture Court (made up)", questions: ["Any food we should know about?"],
  plusOnesAllowed: 1, adultsOnly: true, approvalNeeded: true,
}, hostToken);
const CODE = party.host.linkCode;
const planId = party.party.planId;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 393, height: 851 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "en-KE", timezoneId: "Africa/Nairobi" });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const shoot = shooter(page, OUT, args["no-shots"] !== "1");

await page.goto(`${WEB}/party/${CODE}`);
await page.getByRole("heading", { name: "RSVP with your number" }).waitFor();
const addressBefore = await page.getByText("Fixture Court").count();
await shoot("p1-invite");

await page.getByLabel("First name").fill("Imani");
await page.getByLabel("Phone (for a one-time code)").fill(`+254000${String(100000 + Math.floor(Math.random() * 99999)).slice(-6)}`);
await page.getByRole("button", { name: "Send code" }).click();
await page.getByLabel("6-digit code").waitFor();
await page.waitForTimeout(300);
await page.getByLabel("6-digit code").fill(lastCode(args.log));

await page.getByRole("heading", { name: "Are you coming?" }).waitFor({ timeout: 30000 });
await page.getByRole("button", { name: "Going" }).click();
await page.getByRole("button", { name: "Me + 1" }).click();
await page.getByLabel("Any food we should know about?").fill("No pork, please");
// Without the 18+ box the RSVP is refused on the page.
await page.getByRole("button", { name: "Send RSVP" }).click();
const ageBlocked = await page.getByText("Confirm you're 18 or over").count();
await page.getByLabel("I'm 18 or over").check();
const ageErrorCleared = (await page.getByText("Confirm you're 18 or over").count()) === 0;
await shoot("p2-rsvp");
await page.getByRole("button", { name: "Send RSVP" }).click();

await page.getByText("Going + 1").waitFor();
const addressWhilePending = await page.getByText("Fixture Court").count();
await shoot("p3-pending");
// The host lets them in; the page polls every 10 s.
const { guests } = await api("GET", `/parties/${planId}/guests`, undefined, hostToken);
if (guests.length !== 1) throw new Error(`expected one guest to let in, found ${guests.length}`);
await api("POST", `/parties/${planId}/guests/${guests[0].userId}/decision`, { accept: true }, hostToken);
await page.getByText("Fixture Court").first().waitFor({ timeout: 30000 });
await shoot("p4-accepted");

await browser.close();
console.log(`address hidden before RSVP: ${addressBefore === 0}; 18+ enforced: ${ageBlocked > 0}; hidden while pending: ${addressWhilePending === 0}; shown after accept: true`);
console.log(errors.length ? `console errors:\n${errors.join("\n")}` : "no console errors");
console.log(`18+ error cleared after ticking: ${ageErrorCleared}`);
const ok = addressBefore === 0 && ageBlocked > 0 && ageErrorCleared && addressWhilePending === 0;
console.log(ok ? "PASS" : "FAIL");
process.exit(ok ? 0 : 1);
