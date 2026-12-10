/**
 * Screenshots of every B13 screen at phone size (393 × 852), light and dark, against the hub
 * preview (hub-preview.mjs on 5181). Signs in with the demo number from build-db.mts.
 *
 *   node src/features/explore/dev/shots.mjs [outDir]        (from apps/mobile; playwright-core's Chromium)
 */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.PREVIEW_URL ?? "http://127.0.0.1:5181";
const OUT = process.argv[2] ?? "src/features/explore/dev/shots";
const PHONE = "+254000000001";
// Never answered the location ask (build-db.mts), for the in-context ask shot.
const PHONE_2 = "+254000000002";
const ONLY = process.env.SHOTS_ONLY ? new Set(process.env.SHOTS_ONLY.split(",")) : null;

async function signIn(page, phone) {
  await page.goto(BASE + "/welcome");
  await page.getByTestId("continue-phone").first().click();
  await page.getByTestId("phone-input").first().fill(phone.slice(4));
  await page.getByTestId("terms-agree").first().click();
  await page.getByTestId("send-code").first().click();
  await page.waitForTimeout(800);
  const { code } = await (await page.request.get(`${BASE}/__dev/last-code?phone=${encodeURIComponent(phone)}`)).json();
  await page.getByTestId("code-input").first().fill(code);
}

/** The in-context location ask, as someone who never answered it sees it. */
async function askShot(browser, scheme) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, colorScheme: scheme, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await signIn(page, PHONE_2);
  await page.waitForTimeout(2500);
  await page.goto(BASE + "/explore?feed=right_now");
  await page.getByTestId("location-ask").first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(1200);
  if (!ONLY || ONLY.has("05-right-now-ask")) await page.screenshot({ path: join(OUT, scheme, "05-right-now-ask.png") });
  await ctx.close();
}

async function run(scheme) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, colorScheme: scheme, isMobile: true, hasTouch: true,
    geolocation: { latitude: -1.2635, longitude: 36.803 }, permissions: ["geolocation"],
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/favicon|ERR_|status of 404/.test(m.text()) && errors.push(m.text()));
  const dir = join(OUT, scheme);
  mkdirSync(dir, { recursive: true });
  const shot = async (name) => {
    if (ONLY && !ONLY.has(name)) return;
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(dir, `${name}.png`) });
  };
  const tid = (id) => page.getByTestId(id).first();
  const scroll = async (dy) => {
    await page.mouse.move(196, 500);
    await page.mouse.wheel(0, dy);
    await page.waitForTimeout(500);
  };

  // Sign in as the demo person (an existing account, so no onboarding).
  await page.goto(BASE + "/welcome");
  await tid("continue-phone").click();
  await tid("phone-input").fill(PHONE.slice(4));
  await tid("terms-agree").click();
  await tid("send-code").click();
  await page.waitForTimeout(800);
  const { code } = await (await page.request.get(`${BASE}/__dev/last-code?phone=${encodeURIComponent(PHONE)}`)).json();
  await tid("code-input").fill(code);
  await tid("tonight").waitFor({ timeout: 15000 });
  await page.waitForTimeout(2500);
  await shot("01-tonight");
  await scroll(700);
  await shot("02-tonight-strip");
  await scroll(900);
  await shot("03-tonight-for-you");
  await page.getByRole("button", { name: /^Seen/ }).first().click().catch(() => page.getByText("Seen", { exact: true }).first().click());
  await page.waitForTimeout(1500);
  await shot("04-tonight-seen");

  // Right Now (the demo person said yes to location in an earlier run, or says it now).
  await page.goto(BASE + "/explore?feed=right_now");
  await tid("feed-right_now").waitFor();
  await page.waitForTimeout(1500);
  if (await tid("consent-location-yes").isVisible().catch(() => false)) {
    await tid("consent-location-yes").click();
    await page.waitForTimeout(2500);
  }
  await shot("06-right-now");
  await askShot(browser, scheme);

  // Explore: browse, map, search, filters.
  await page.goto(BASE + "/explore");
  await tid("explore").waitFor();
  await page.waitForTimeout(2500);
  await shot("07-explore");
  await scroll(800);
  await shot("08-explore-rows");
  await page.getByText("Map", { exact: true }).first().click();
  await page.waitForTimeout(2000);
  await shot("09-explore-map");
  await page.getByText("List", { exact: true }).first().click();
  await tid("explore-search").fill("rooftop westlands");
  await page.waitForTimeout(2500);
  await shot("10-search-results");
  await page.getByRole("button", { name: /^Filters/ }).first().click();
  await page.waitForTimeout(800);
  await shot("11-filters");
  await tid("filters-apply").click();

  // Feed screens.
  for (const [n, f] of [["12", "new_this_week"], ["13", "opening_soon"], ["14", "deals"], ["15", "this_weekend"], ["16", "collections"], ["17", "business_this_month"]]) {
    await page.goto(`${BASE}/explore?feed=${f}`);
    await tid(`feed-${f}`).waitFor();
    await page.waitForTimeout(1800);
    await shot(`${n}-feed-${f}`);
  }

  // A place with a menu, Takes and allergies: the first result for a restaurant search.
  const places = await (await page.request.get(`${BASE}/api/search?q=kitchen&kinds=place&limit=20`)).json();
  let placeId = places.results[0]?.id;
  for (const r of places.results) {
    const m = await (await page.request.get(`${BASE}/api/places/${r.id}/menu`)).json();
    const t = await (await page.request.get(`${BASE}/api/places/${r.id}/takes`)).json();
    if (m.menu && t.takes?.length) {
      placeId = r.id;
      break;
    }
  }
  await page.goto(`${BASE}/place/${placeId}?from=feed`);
  await tid("place").waitFor();
  await page.waitForTimeout(2500);
  await shot("18-place");
  await scroll(600);
  await shot("19-place-overview");
  await page.getByText("Menu", { exact: true }).first().click();
  await page.waitForTimeout(1500);
  await shot("20-place-menu");
  await page.getByText("My allergies", { exact: true }).first().click().catch(() => undefined);
  await page.waitForTimeout(800);
  await shot("21-place-menu-mine");
  await page.getByText("Takes", { exact: true }).first().click();
  await page.waitForTimeout(1500);
  await shot("22-place-takes");
  await page.getByText("Events", { exact: true }).first().click();
  await page.waitForTimeout(1500);
  await shot("23-place-events");
  await tid("book").click();
  await page.waitForTimeout(800);
  await shot("24-place-book");
  await page.getByRole("button", { name: "Close" }).last().click();
  await tid("report-problem").click();
  await page.waitForTimeout(800);
  await shot("25-place-report");

  // An event tonight.
  const ev = await (await page.request.get(`${BASE}/api/feeds/events_tonight`)).json();
  const eventId = ev.items.find((i) => i.display.ticket_url)?.id ?? ev.items[0]?.id;
  await page.goto(`${BASE}/event/${eventId}?from=feed`);
  await tid("event").waitFor();
  await page.waitForTimeout(2000);
  await shot("26-event");
  await scroll(600);
  await shot("27-event-about");

  await browser.close();
  return errors;
}

for (const scheme of ["light", "dark"]) {
  const errors = await run(scheme);
  console.log(`${scheme}: done${errors.length ? `, page errors:\n  ${[...new Set(errors)].join("\n  ")}` : ", no page errors"}`);
}
