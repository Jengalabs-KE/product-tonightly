// The party invite on the local mock: details, sign-in, RSVP with answers and the 18+ check, the
// address hidden until the host accepts, then shown. Needs the web app started with GUEST_PARTY_MOCK=1.
//
//   node "app/(guest)/_e2e/party.mjs" --web http://127.0.0.1:5189 --log <api log> --out <folder> [--code WRD7DAC6]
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
const CODE = args.code ?? "WRD7DAC6"; // the fixture party "Kevin's birthday"
mkdirSync(OUT, { recursive: true });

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
await page.getByText("Fixture Court").first().waitFor({ timeout: 30000 });
await shoot("p4-accepted");

await browser.close();
console.log(`address hidden before RSVP: ${addressBefore === 0}; 18+ enforced: ${ageBlocked > 0}; hidden while pending: ${addressWhilePending === 0}; shown after accept: true`);
console.log(errors.length ? `console errors:\n${errors.join("\n")}` : "no console errors");
console.log(`18+ error cleared after ticking: ${ageErrorCleared}`);
const ok = addressBefore === 0 && ageBlocked > 0 && ageErrorCleared && addressWhilePending === 0;
console.log(ok ? "PASS" : "FAIL");
process.exit(ok ? 0 : 1);
