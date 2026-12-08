/**
 * Walks every B17 screen in a phone-sized browser (393 × 852) against preview-b17.mjs on 5186, in
 * light and dark, saving a screenshot of each: Me (Takes, Spots, Lists, About), Seen, a Take with
 * comments, a profile, people, Crews, Takes on a place, the composer (stars, tags, details, voice
 * draft, photo), Activity with a notice and its appeal, every Settings page, report and block, and
 * account deletion to the end (the account is gone and the phone is signed out).
 *
 *   node src/features/me/dev/walk-b17.mjs <outDir>      (from apps/mobile; NODE_PATH=../../node_modules)
 */
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.env.PREVIEW_URL ?? "http://127.0.0.1:5186";
const OUT = process.argv[2] ?? "shots";
const PHOTO = fileURLToPath(new URL("../../../../assets/icon.png", import.meta.url));
const phoneFor = (i) => `0000${String((Date.now() / 1000) % 100000 | 0).padStart(5, "0")}${i}`.slice(-9);

async function run(scheme, idx) {
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, colorScheme: scheme, isMobile: true, hasTouch: true, permissions: ["microphone"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  const dir = join(OUT, scheme);
  mkdirSync(dir, { recursive: true });
  let n = 0;
  const shot = async (name, full = false) => {
    await page.waitForTimeout(450);
    await page.screenshot({ path: join(dir, `${String(++n).padStart(2, "0")}-${name}.png`), fullPage: full });
  };
  const tid = (id) => page.getByTestId(id).first();
  const go = async (path, id) => {
    await page.goto(BASE + path);
    if (id) await tid(id).waitFor({ timeout: 15000 });
    await page.waitForTimeout(500);
  };
  const role = (r, name) => page.getByRole(r, { name }).first();
  // Hold a button with a real touch (the page runs as a phone), for "hold to talk".
  const cdp = await ctx.newCDPSession(page);
  const hold = async (loc, ms) => {
    await loc.scrollIntoViewIfNeeded();
    const b = await loc.boundingBox();
    const pt = [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt });
    await page.waitForTimeout(ms);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };

  // Sign up a fresh made-up account (fake +254 000 range) and skip through onboarding.
  await page.goto(BASE + "/");
  await tid("welcome").waitFor({ timeout: 15000 }).catch(async () => {
    await tid("first-open").waitFor();
    await page.getByRole("button").first().click();
  });
  await tid("continue-phone").click();
  const local = phoneFor(idx);
  await tid("phone-input").fill(local);
  await tid("send-code").click();
  await tid("code-input").waitFor();
  const { code } = await (await fetch(`${BASE}/__dev/last-code?phone=${encodeURIComponent(`+254${local}`)}`)).json();
  await tid("code-input").fill(code);
  await tid("persona").waitFor();
  await tid("persona-young_professional").click();
  await tid("persona").getByTestId("next").click();
  await tid("sen-skip").click();
  await tid("night").getByTestId("next").click();
  await tid("consent-location-yes").click();
  await tid("consent-personalisation-yes").click();
  await tid("finish").click();
  await tid("tonight").waitFor();
  const userId = await page.evaluate(() => JSON.parse(localStorage.getItem("tonightly.session") ?? "{}").user?.id);
  const seeded = await (await fetch(`${BASE}/__dev/seed-user?id=${userId}`, { method: "POST" })).json();

  // Me ------------------------------------------------------------------------------------------
  await go("/me", "me-name");
  await page.waitForTimeout(800);
  await shot("me-takes");
  await role("tab", "Spots").click();
  await shot("me-spots");
  await role("tab", "Lists").click();
  await shot("me-lists");
  await page.getByRole("button", { name: "Move to a list" }).first().click();
  await shot("me-move-to-list");
  await tid("list-name").fill("Birthday ideas");
  await tid("list-save").click();
  await page.waitForTimeout(500);
  await role("tab", "About").click();
  await shot("me-about");

  // Seen, a Take, a profile, people, crews ----------------------------------------------------
  await go("/seen", "seen");
  await page.waitForTimeout(800);
  await shot("seen");
  await shot("seen-full", true);
  await page.locator('[data-testid^="take-open-"]').first().click();
  await tid("take-view").waitFor();
  await page.waitForTimeout(700);
  await shot("take-with-comments");
  await page.getByRole("button", { name: "More" }).click();
  await shot("take-menu-other");
  await tid("take-report").click();
  await page.getByRole("button", { name: "Fake, or paid for" }).click();
  await shot("report-sheet");
  await tid("report-send").click();
  await tid("report-sent").waitFor();
  await shot("report-sent");
  await page.getByRole("button", { name: "Done" }).click();

  await go("/seen?view=people&list=following", "people-following");
  await shot("people-following");
  await page.locator('[data-testid^="person-"]').first().click();
  await tid("user-profile").waitFor();
  await page.waitForTimeout(800);
  await shot("user-profile");
  await page.getByRole("button", { name: "More" }).click();
  await tid("user-block").click();
  await shot("block-ask");
  await tid("block-confirm").click();
  await page.waitForTimeout(600);
  await shot("blocked");

  await go("/seen?view=crews", "crews");
  await shot("crews");
  await page.locator('[data-testid^="crew-"]').first().click();
  await page.waitForTimeout(600);
  await shot("crew-sheet");

  // Takes on a place and the composer ----------------------------------------------------------
  const placeId = await page.evaluate(async () => {
    const r = await fetch("/api/places?q=bizari&limit=1");
    const j = await r.json();
    return j.places?.[0]?.id ?? null;
  });
  const pid = placeId ?? (await (await fetch(`${BASE}/api/places?limit=1`)).json()).places[0].id;
  await go(`/seen?view=takes&kind=place&id=${pid}`, "place-takes");
  await page.waitForTimeout(600);
  await shot("place-takes-network");
  await role("tab", "Everyone").click();
  await page.waitForTimeout(600);
  await shot("place-takes-everyone");

  await go(`/seen?view=write&kind=place&id=${pid}`, "take-composer");
  await page.waitForTimeout(700);
  await shot("composer-empty");
  await tid("star-4.5").click();
  await page.getByRole("button", { name: /Live band|Rooftop|Good for groups|Great value/i }).first().click().catch(() => undefined);
  await tid("details-toggle").click();
  await page.waitForTimeout(400);
  await shot("composer-stars-details");
  // Voice: the C-MIC ask first, then a held recording becomes Tilly's draft beside the transcript.
  await hold(tid("voice"), 150);
  await tid("ask-microphone").waitFor();
  await tid("ask-microphone").scrollIntoViewIfNeeded();
  await shot("composer-mic-ask");
  await tid("ask-microphone-yes").click();
  await tid("voice").waitFor();
  const holding = hold(tid("voice"), 2600);
  await page.waitForTimeout(1800);
  await shot("composer-recording");
  await holding;
  await tid("transcript").waitFor({ timeout: 15000 }).catch(() => undefined);
  await tid("transcript").scrollIntoViewIfNeeded().catch(() => undefined);
  await shot("composer-voice-draft");
  const chooser = page.waitForEvent("filechooser", { timeout: 5000 }).catch(() => null);
  await tid("add-photos").click();
  const fc = await chooser;
  if (fc) await fc.setFiles(PHOTO);
  await page.waitForTimeout(2500);
  await tid("add-photos").scrollIntoViewIfNeeded().catch(() => undefined);
  await shot("composer-photo");
  await shot("composer-full", true);
  await tid("post-take").click();
  await tid("take-view").waitFor({ timeout: 15000 });
  await page.waitForTimeout(800);
  await shot("posted-take");
  await page.getByRole("button", { name: "More" }).click();
  await shot("take-menu-mine");
  await page.keyboard.press("Escape");

  // Activity --------------------------------------------------------------------------------------
  await go("/activity", "activity");
  await page.waitForTimeout(800);
  await shot("activity");
  await page.locator('[data-testid^="appeal-"]').first().click();
  await tid("appeal-text").fill("The number is the restaurant's public booking line, not a person's.");
  await shot("appeal-sheet");
  await tid("appeal-send").click();
  await page.waitForTimeout(800);
  await shot("activity-appealed");

  // Settings ------------------------------------------------------------------------------------
  for (const [path, id] of [["/settings", "settings"], ["/settings?page=account", "settings-account-page"], ["/settings?page=interests", "settings-interests-page"],
    ["/settings?page=notifications", "settings-notifications-page"], ["/settings?page=language", "settings-language-page"], ["/settings?page=privacy", "settings-privacy-page"],
    ["/settings?page=permissions", "settings-permissions-page"], ["/settings?page=food", "settings-food-page"], ["/settings?page=blocked", "settings-blocked-page"],
    ["/settings?page=sessions", "settings-sessions-page"], ["/settings?page=data", "settings-data-page"]]) {
    await go(path, id);
    await page.waitForTimeout(700);
    await shot(path.replace(/^\/settings\??(page=)?/, "settings-").replace(/-$/, ""));
  }
  await go("/settings", "settings");
  await shot("settings-full", true);
  await go("/settings?page=permissions", "settings-permissions-page");
  await tid("perm-location-off").click();
  await page.waitForTimeout(700);
  await shot("permissions-location-off");
  await tid("perm-microphone-off").click().catch(() => undefined);
  await go("/settings?page=data", "settings-data-page");
  const download = page.waitForEvent("download", { timeout: 15000 }).catch(() => null);
  await tid("export-download").click();
  const zip = await download;
  // The browser download is enough; the file holds a made-up account's data and is never kept.
  await zip?.delete().catch(() => undefined);
  await page.waitForTimeout(800);
  await shot("data-export-ready");

  // Delete the account, to the end ---------------------------------------------------------------
  await go("/settings?page=delete", "settings-delete-page");
  await shot("delete");
  await tid("delete-start").click();
  await tid("delete-word").fill("DELETE");
  await shot("delete-confirm");
  await tid("delete-confirm").click();
  await tid("account-deleted").waitFor({ timeout: 15000 });
  await shot("deleted");
  const after = await page.evaluate(() => localStorage.getItem("tonightly.session"));
  const apiAfter = await page.evaluate(async () => (await fetch("/api/me")).status);
  await browser.close();
  return { scheme, seeded, errors, signedOutOnPhone: after === null, meAfterDelete: apiAfter, shots: n };
}

const results = [];
for (const [i, s] of ["light", "dark"].entries()) results.push(await run(s, i));
writeFileSync(join(OUT, "walk.json"), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
