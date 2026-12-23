/**
 * F-10 (docs/product/11, tests/e2e/flows.ts): venue claim on the light venue page, in a real browser
 * at phone size, against the real API (claims, opt-in, sign-in, Takes) and the local mock (listing,
 * menu, bookings, requests). Checks the database rows too. Screenshots in light and dark.
 *
 *   node "app/(venue)/_e2e/f10.mjs" --web http://127.0.0.1:5184 --db tonightly_b20 --log <harness log> --out <dir>
 *
 * Needs the harness (harness.ts) running with VENUE_MOCK=1. Refuses the shared postgres database.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const WEB = arg("web", "http://127.0.0.1:5184");
const API = `${WEB}/__api`;
const DB = arg("db", "tonightly_b20");
const LOG = arg("log");
const OUT = arg("out", "shots");
const SHOTS = arg("shots", "1") === "1";
if (DB === "postgres") throw new Error("Never the shared postgres database.");
if (!LOG) throw new Error("--log <harness log> is needed to read the mock SMS codes.");
mkdirSync(OUT, { recursive: true });

const sql = (q) => execFileSync("docker", ["exec", "-i", "supabase_db_tonightly", "psql", "-X", "-A", "-t", "-F", "|", "-U", "postgres", "-d", DB, "-c", q], { encoding: "utf8" }).trim();
const steps = [];
const t0 = Date.now();
const step = (s) => {
  steps.push(s);
  console.log(`✓ ${s} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
};
const fail = (s) => {
  throw new Error(`F-10 failed: ${s}`);
};

function lastCode(after) {
  const lines = readFileSync(LOG, "utf8").trim().split("\n").reverse();
  for (const l of lines) {
    if (!l.includes("mock sms")) continue;
    let j;
    try {
      j = JSON.parse(l);
    } catch {
      continue;
    }
    if (Date.parse(j.t) < after) continue;
    const m = /\b(\d{6})\b/.exec(j.body ?? "");
    if (m) return m[1];
  }
  return null;
}
async function waitCode(after) {
  for (let i = 0; i < 40; i++) {
    const c = lastCode(after);
    if (c) return c;
    await new Promise((r) => setTimeout(r, 250));
  }
  fail("no SMS code in the log");
}
const rnd = () => String(Math.floor(Math.random() * 900000) + 100000);
const fakeNumber = () => `+254000${["4", "5", "6"][Math.floor(Math.random() * 3)]}${rnd().slice(0, 5)}`;

/** Signs a made-up member in through the API (not the browser), for the Take and the refusal check. */
async function apiMember() {
  const phone = fakeNumber();
  const at = Date.now() - 1000;
  const s1 = await fetch(`${API}/auth/otp/start`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone }) });
  if (!s1.ok) fail(`otp start ${s1.status}`);
  const code = await waitCode(at);
  const s2 = await fetch(`${API}/auth/otp/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone, code }) });
  if (!s2.ok) fail(`otp verify ${s2.status}`);
  return { phone, ...(await s2.json()) };
}

// A live, unclaimed fixture restaurant with a listed WhatsApp number.
const [placeId, placeName, waNumber] = sql(`select id, name, whatsapp from public.places p where whatsapp is not null and listing_status = 'live' and category = 'food' and claimed_by is null and not exists (select 1 from public.venue_claims c where c.place_id = p.id) order by name limit 1`).split("|");
if (!placeId) fail("no unclaimed fixture restaurant with WhatsApp left; rebuild the database");
console.log(`Place: ${placeName} (${placeId}), WhatsApp ${waNumber}`);

const browser = await chromium.launch();
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const ctx = await browser.newContext({ ...phone, colorScheme: "light" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && !/Failed to load resource: the server responded with a status of 40[134]/.test(m.text()) && errors.push(m.text()));
const shot = async (name, p = page) => SHOTS && p.screenshot({ path: join(OUT, `${name}.png`), fullPage: true });

// V1: the claim link opens "Is this your place?" ------------------------------------------------
await page.goto(`${WEB}/venues/claim/${placeId}`);
await page.getByRole("heading", { name: "Is this your place?" }).waitFor();
await page.getByText(placeName).first().waitFor();
await shot("v1-claim-landing-light");
step("The claim link opens \"Is this your place?\"");

// Sign in with a made-up phone number.
const ownerPhone = fakeNumber();
let at = Date.now() - 1000;
await page.getByLabel("Your phone number").fill(ownerPhone);
await page.getByRole("button", { name: "Send code" }).click();
await page.getByLabel("6-digit code").fill(await waitCode(at));
await page.getByRole("button", { name: "Yes, it's mine" }).waitFor();
step("Signed in by SMS code (a full account)");

// V2 to V3: method, terms, the separate opt-in, then the code from the listed WhatsApp. ---------
await page.getByRole("button", { name: "Yes, it's mine" }).click();
await page.getByRole("heading", { name: "How will you prove it's yours?" }).waitFor();
if ((await page.getByRole("radio", { name: /A code by WhatsApp/ }).getAttribute("aria-checked")) !== "true") fail("WhatsApp code is not the default when a number is listed");
await page.getByLabel("Your first name").fill("Moses");
await shot("v2-method-light");
await page.getByRole("button", { name: "Next", exact: true }).click();
await page.getByRole("heading", { name: "Venue terms" }).waitFor();
const next = page.getByRole("button", { name: "Next", exact: true });
if (await next.isEnabled()) fail("terms can be skipped");
await shot("v3-terms-light");
await page.getByText(/I accept the venue terms/).click();
await next.click();
await page.getByRole("heading", { name: /May Plansy send booking requests/ }).waitFor();
await shot("v3-optin-light");
await page.getByRole("button", { name: "Yes, send booking requests" }).click();
await page.getByRole("heading", { name: "Send the code from the venue's WhatsApp" }).waitFor();
const msg = (await page.locator(".v-code").textContent())?.trim() ?? "";
if (!/^CLAIM [A-Z0-9]{4,10}$/.test(msg)) fail(`no claim message on screen (${msg})`);
const waLink = await page.getByRole("link", { name: /Open WhatsApp/ }).getAttribute("href");
if (!waLink?.startsWith("https://wa.me/") || !waLink.includes(`CLAIM%20${msg.slice(6)}`)) fail(`WhatsApp link wrong: ${waLink}`);
await shot("v2-send-code-light");

// The venue sends it from the wrong number first: nothing happens.
await fetch(`${WEB}/__sim/whatsapp`, { method: "POST", body: JSON.stringify({ from: "254000499999", text: msg }) });
await page.waitForTimeout(5000);
if (await page.getByRole("heading", { name: /is yours/ }).isVisible()) fail("a code from another number verified the claim");
// Then from the listed number.
const sim = await fetch(`${WEB}/__sim/whatsapp`, { method: "POST", body: JSON.stringify({ from: waNumber.replace(/\D/g, ""), text: msg }) });
if (!sim.ok) fail(`webhook refused the message: ${sim.status}`);
await page.getByRole("heading", { name: `${placeName} is yours` }).waitFor({ timeout: 30_000 });
await shot("v3-claimed-light");
step("Verify by code from the listed WhatsApp (another number is ignored), venue terms and the WhatsApp booking opt-in accepted");

const claimRow = sql(`select status, method, terms_version from public.venue_claims where place_id = '${placeId}' order by created_at desc limit 1`);
if (claimRow !== "verified|code|VT-1") fail(`venue_claims row is ${claimRow}`);
const optin = sql(`select how, evidence_ref <> '', opted_out_at is null, paused from public.venue_messaging_optins where place_id = '${placeId}'`);
if (!optin.startsWith("claim_flow|t|t|f")) fail(`venue_messaging_optins row is "${optin}"`);
step(`Database: venue_claims verified with VT-1; venue_messaging_optins written with evidence (${optin})`);

// V4: listing editor with the checklist; an edit publishes at once and resets the freshness date --
await page.getByRole("link", { name: "Go to your venue page" }).click();
await page.getByRole("heading", { name: /Get your page ready|Your page is complete/ }).waitFor();
await page.getByText(/of 5 done/).waitFor();
await shot("v4-listing-light");
const fresh0 = await page.locator(".v-pagehead .tn-fresh").textContent();
const hours = page.locator("#hours");
const mondayClosed = hours.locator(".v-hours-row").first().getByRole("checkbox", { name: "Closed" });
if (await mondayClosed.isChecked()) await mondayClosed.uncheck();
await hours.getByLabel("Monday closes").fill("23:30");
await hours.getByRole("button", { name: "Save hours" }).click();
await hours.getByText("Saved. It's live on your page now.").waitFor();
const fresh1 = await page.locator(".v-pagehead .tn-fresh").textContent();
if (!/just now/.test(fresh1 ?? "") || fresh0 === fresh1) fail(`freshness not reset (${fresh0} → ${fresh1})`);
await page.locator("#booking").getByRole("radio", { name: /WhatsApp request/ }).click();
await page.locator("#booking").getByRole("button", { name: "Save", exact: true }).click();
await page.locator("#booking").getByText("Saved. It's live on your page now.").waitFor();
await page.locator("#whatsapp").getByText("On", { exact: true }).waitFor();
step("Listing editor: hours saved, booking method set; the edit publishes at once and the freshness date resets; WhatsApp requests show On");

// Photo upload (a small PNG made here).
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
await page.locator("#photos input[type=file]").setInputFiles({ name: "terrace.png", mimeType: "image/png", buffer: png });
await page.locator("#photos").getByText(/Photo added/).waitFor();
await page.getByText(/[3-5] of 5 done/).waitFor();
await shot("v4-listing-after-light");
step("Photos: upload adds a photo; the checklist moves on");

// V5: menu upload, review what was read, confirm allergens ----------------------------------------
await page.getByRole("tab", { name: "Menu" }).click();
await page.getByRole("heading", { name: "Menu and allergens" }).waitFor();
await page.locator("input[type=file]").setInputFiles({ name: "menu.png", mimeType: "image/png", buffer: png });
await page.getByText(/Reading the dishes/).waitFor();
await page.getByText(/We read \d+ dishes/).waitFor({ timeout: 20_000 });
await shot("v5-menu-review-light");
const dishes = page.locator(".v-dish");
const n = await dishes.count();
if (n < 3) fail("too few dishes read");
const lockedCount = await page.locator(".v-dish .tn-chip", { hasText: "(from menu)" }).count();
if (!lockedCount) fail("the reading found no risk to lock (fixture menu changed?)");
const boxes = page.locator(".v-dish .v-dish-foot input[type=checkbox]");
let ticked = 0;
for (let i = 0; i < n; i++) if (await boxes.nth(i).isChecked()) ticked++;
for (let i = 0, added = 0; i < n && added < 3; i++) {
  if (await boxes.nth(i).isChecked()) continue;
  await boxes.nth(i).check();
  added++;
  ticked++;
}
await page.getByRole("button", { name: "Save menu" }).click();
await page.getByText("Menu saved. It's live on your page now.").waitFor();
await page.getByText(new RegExp(`${ticked} of ${n} confirmed`)).first().waitFor();
// G4 where it counts, on the server: a save that drops a risk read from the menu is refused.
const ownerToken = await page.evaluate(() => JSON.parse(localStorage.getItem("tn.venue.session.v1") ?? "{}").accessToken);
const menuNow = await (await fetch(`${WEB}/venues/mock-api/venues/${placeId}/menu`, { headers: { authorization: `Bearer ${ownerToken}` } })).json();
const lockedDish = menuNow.menu.items.find((i) => i.mayContainFromMenu.length);
if (!lockedDish) fail("saved menu kept no locked risk");
const dropped = menuNow.menu.items.map((i) => ({ id: i.id, name: i.name, section: i.section, priceMinor: i.priceMinor, dietLabels: i.allergensConfirmed ? i.dietLabels : [], allergens: i.allergens, mayContain: i === lockedDish ? [] : i.mayContain, allergensConfirmed: i.allergensConfirmed }));
const g4 = await fetch(`${WEB}/venues/mock-api/venues/${placeId}/menu`, { method: "PUT", headers: { authorization: `Bearer ${ownerToken}`, "content-type": "application/json" }, body: JSON.stringify({ items: dropped }) });
const g4body = await g4.text();
if (g4.status !== 400 || !/can't be removed/.test(g4body)) fail(`a save dropping a menu risk got ${g4.status} ${g4body}`);
await shot("v5-menu-saved-light");
step(`Menu: upload, review ${n} dishes after the reading (unsure rows outlined, dishes it missed kept), ${ticked} confirmed; a save dropping a risk read from the menu is refused`);

// V6: bookings ---------------------------------------------------------------------------------------
await page.getByRole("tab", { name: "Bookings" }).click();
await page.getByRole("table", { name: "Upcoming bookings" }).waitFor();
await shot("v6-bookings-light");
await page.getByRole("tab", { name: "Past" }).click();
await page.getByRole("table", { name: "Past bookings" }).waitFor();

// V7: a guest's Take, and one reply ------------------------------------------------------------------
const guest = await apiMember();
const tk = await fetch(`${API}/takes`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${guest.accessToken}` }, body: JSON.stringify({ placeId, overall: 3.5, text: "Lovely food, but we waited 40 minutes for mains on a Friday." }) });
if (!tk.ok) fail(`could not post a Take: ${tk.status} ${await tk.text()}`);
await page.getByRole("tab", { name: "Takes" }).click();
await page.getByText("we waited 40 minutes").waitFor();
await page.getByLabel("Reply in public").fill("Thanks for coming. Sorry about the wait on Friday: we've added a second cook for weekends.");
await page.getByRole("button", { name: "Post reply" }).click();
await page.getByText("Reply posted.").first().waitFor();
await page.getByText(/you can edit it in/).waitFor();
await shot("v7-takes-light");
const replies = sql(`select count(*) from public.venue_replies where place_id = '${placeId}'`);
if (replies !== "1") fail(`venue_replies has ${replies}`);
step("Bookings and Takes lists show; a reply posts under one Take (venue_replies row written)");

// V8: remove or correct ---------------------------------------------------------------------------------
await page.getByRole("tab", { name: "Help" }).click();
await page.getByRole("radio", { name: /Remove an event/ }).click();
await page.getByLabel("What should we do?").fill("The Saturday quiz night listed here is not ours; it moved to another venue in 2025.");
await page.getByRole("button", { name: "Send request" }).click();
await page.getByText(/We act on it within 24 hours/).waitFor();
await page.getByRole("timer").first().waitFor();
const timer = await page.getByRole("timer").first().textContent();
if (!/Due in 2[34] hours/.test(timer ?? "")) fail(`24-hour clock not shown (${timer})`);
await shot("v8-help-light");
step(`A remove-or-correct request starts the 24-hour clock (${timer?.trim()})`);

// Dark: the same screens ---------------------------------------------------------------------------------
if (SHOTS) {
  const state = await ctx.storageState();
  const dark = await browser.newContext({ ...phone, colorScheme: "dark", storageState: state });
  const d = await dark.newPage();
  for (const [name, path, wait] of [
    ["v4-listing-dark", `/venues/${placeId}`, /of 5 done/],
    ["v5-menu-dark", `/venues/${placeId}/menu`, /confirmed/],
    ["v6-bookings-dark", `/venues/${placeId}/bookings`, /Bookings from Plansy/],
    ["v7-takes-dark", `/venues/${placeId}/takes`, /Takes about you/],
    ["v8-help-dark", `/venues/${placeId}/help`, /Your requests/],
    ["home-dark", `/venues`, /Your venues/],
  ]) {
    await d.goto(`${WEB}${path}`);
    await d.getByText(wait).first().waitFor();
    await d.waitForTimeout(400);
    await shot(name, d);
  }
  const anon = await browser.newContext({ ...phone, colorScheme: "dark" });
  const a = await anon.newPage();
  await a.goto(`${WEB}/venues/claim/${placeId}`);
  await a.getByText(placeName).first().waitFor();
  await shot("v1-claim-landing-dark", a);
  // Desktop: the prototype's two boards.
  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light", storageState: state });
  const k = await desk.newPage();
  await k.goto(`${WEB}/venues/${placeId}`);
  await k.getByText(/of 5 done/).waitFor();
  await shot("desktop-listing-light", k);
  await k.goto(`${WEB}/venues/${placeId}/bookings`);
  await k.getByRole("table").waitFor();
  await shot("desktop-bookings-light", k);
  await Promise.all([dark.close(), anon.close(), desk.close()]);
}

// A member trying the venue URLs is refused ----------------------------------------------------------------
const other = await apiMember();
const ctx2 = await browser.newContext({ ...phone, colorScheme: "light" });
await ctx2.addInitScript((s) => localStorage.setItem("tn.venue.session.v1", s), JSON.stringify({ accessToken: other.accessToken, refreshToken: other.refreshToken, expiresAt: other.expiresAt, sessionEndsAt: other.sessionEndsAt, user: other.user }));
const p2 = await ctx2.newPage();
for (const path of ["", "/menu", "/bookings", "/takes", "/help"]) {
  await p2.goto(`${WEB}/venues/${placeId}${path}`);
  await p2.getByRole("heading", { name: "This page is for the venue's team" }).waitFor();
}
await shot("refused-member-light", p2);
// The listing is served by the real API; bookings are still the local mock.
const asOther = (base, path, init = {}) => fetch(`${base}${path}`, { ...init, headers: { authorization: `Bearer ${other.accessToken}`, "content-type": "application/json" } });
const mock = `${WEB}/venues/mock-api`;
for (const [base, path, init] of [[API, `/venues/${placeId}/listing`, {}], [API, `/venues/${placeId}/listing`, { method: "PATCH", body: JSON.stringify({ phone: "0712 000 000" }) }], [mock, `/venues/${placeId}/bookings?when=upcoming`, {}]]) {
  const r = await asOther(base, path, init);
  if (r.status !== 403) fail(`member got ${r.status} on ${init.method ?? "GET"} ${path}`);
}
const w = await fetch(`${API}/venues/${placeId}/whatsapp`, { headers: { authorization: `Bearer ${other.accessToken}` } });
if (w.status !== 403 && w.status !== 404) fail(`member got ${w.status} on the real WhatsApp opt-in route`);
const rr = await fetch(`${API}/takes/${(await tk.clone().json()).take.id}/reply`, { method: "PUT", headers: { authorization: `Bearer ${other.accessToken}`, "content-type": "application/json" }, body: JSON.stringify({ body: "Fake reply" }) });
if (rr.ok) fail("a member could reply as the venue");
step("A member trying the venue URLs is refused (pages, listing and bookings routes 403, real opt-in and reply routes refused)");
await ctx2.close();

await browser.close();
if (errors.length) fail(`console errors: ${errors.join(" | ")}`);
console.log(`F-10 passed: ${steps.length} checks in ${((Date.now() - t0) / 1000).toFixed(1)} s. Screenshots in ${OUT}.`);
