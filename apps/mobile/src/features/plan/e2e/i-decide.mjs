/**
 * "I decide" (plan/25) end to end on the REAL API, on made-up people and places: an organiser in the phone app, one
 * guest in the phone app and two on the web. Then a cancelled, a full and an old link. Light and dark, side by side.
 *
 *   TEST_DB_NAME=tonightly_idecide_app bash apps/api/scripts/test-db.sh
 *   EXPO_PUBLIC_I_DECIDE=on EXPO_PUBLIC_WEB_URL=http://127.0.0.1:5184 pnpm --filter @tonightly/mobile build:web
 *   PREVIEW_PORT=5182 PREVIEW_DB=tonightly_idecide_app pnpm --filter @tonightly/mobile preview
 *   the API on 5183 and the web app on 5184, on the same database (apps/web/app/(guest)/_e2e/i-decide.e2e.ts says how)
 *   node src/features/plan/e2e/i-decide.mjs <outDir>                               (from apps/mobile)
 *
 * CHROMIUM=<path> uses a browser that is installed already.
 * The phone's share sheet does not exist in a browser: `navigator.share` is replaced by a list, so the walk reads what
 * would have been shared. Nothing is sent to anyone.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const load = createRequire(import.meta.url);
const { chromium } = (() => { try { return load("playwright-core"); } catch { return load("playwright"); } })();
const APP = process.env.PREVIEW_URL ?? "http://127.0.0.1:5182";
const DB = process.env.PREVIEW_DB ?? "tonightly_idecide_app";
const OUT = process.argv[2] ?? "shots";
if (DB === "postgres") throw new Error("never the shared database");
const apiDir = fileURLToPath(new URL("../../../../../api", import.meta.url));

const psql = (sql) => execFileSync("docker", ["exec", "-i", "supabase_db_tonightly", "psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", DB], { input: sql });
const seed = () => JSON.parse(execFileSync("./node_modules/.bin/tsx", ["test/guests/e2e-seed-i-decide.ts"], { cwd: apiDir, env: { ...process.env, TEST_DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:54422/${DB}` }, encoding: "utf8" }).trim().split("\n").pop());

async function walk(browser, theme, s, other) {
  const problems = [];
  const dir = join(OUT, theme);
  mkdirSync(dir, { recursive: true });
  const person = async (who, session) => {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: theme });
    await ctx.addInitScript(([t, v]) => {
      window.__shared = [];
      navigator.share = async (d) => { window.__shared.push(d.text ?? d.message ?? ""); };
      localStorage.setItem("tn.theme", t);
      localStorage.setItem("tonightly.first-open-seen", "1");
      if (v && !localStorage.getItem("tonightly.session")) localStorage.setItem("tonightly.session", v);
    }, [theme, session ? JSON.stringify(session) : ""]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(12_000);
    page.on("pageerror", (e) => problems.push(`${who}: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|Release build is missing EXPO_PUBLIC_PRIVACY_URL/.test(m.text())) problems.push(`${who}: ${m.text()}`); });
    return page;
  };
  let n = 0;
  /** A picture of the step. `tall` shows a page that scrolls. */
  const look = async (page, name, tall = 0) => {
    if (tall) await page.setViewportSize({ width: 393, height: tall });
    await page.waitForTimeout(700);
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, `${name} fits the width`);
    await page.screenshot({ path: join(dir, `${String(++n).padStart(2, "0")}-${name}.png`) });
    if (tall) await page.setViewportSize({ width: 393, height: 852 });
  };
  const t = (page, id) => page.getByTestId(id).last();
  const has = async (page, text) => { await page.getByText(text).last().waitFor(); };
  /** Everything shared from this page so far, once there are `count`. */
  const shared = async (page, count) => {
    await page.waitForFunction((k) => window.__shared.length >= k, count);
    const all = await page.evaluate(() => window.__shared);
    assert.equal(all.length, count, `shared ${count} times, not ${all.length}`);
    return all[count - 1];
  };
  const linkIn = (text) => new URL(/https?:\/\/\S+$/.exec(text)[0]);

  // 1. From a place to a link. The share sheet opens by itself.
  const amani = await person("organiser", s.session);
  await amani.goto(`${APP}/place/${s.mlima}`);
  await t(amani, "ask-group").waitFor();
  await look(amani, "place-ask-the-group");
  await t(amani, "ask-group").click();
  await t(amani, "make-link").waitFor();
  await amani.getByRole("button", { name: "Another day" }).click();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date(Date.now() + 3 * 86_400_000));
  if (!(await t(amani, `day-${day}`).isVisible())) await amani.getByRole("button", { name: "Month after" }).click();
  await t(amani, `day-${day}`).click();
  await amani.getByRole("switch").click();
  await look(amani, "ask", 1100);
  await t(amani, "make-link").click();
  await t(amani, "send-card").waitFor();
  const first = await shared(amani, 1);
  assert.match(first, /^Who wants to go to Mlima Rooftop, \w{3} \d+ \w{3} at 7pm\? Say yes, no, or suggest something: http:\/\/127\.0\.0\.1:5184\/p\/[\w-]+$/);
  await look(amani, "organiser-send", 1500);
  const code = linkIn(first).pathname.split("/")[2];

  // 2. A guest in the app, no account: opens the link, says yes, types a suggestion, changes it.
  const zawadi = await person("app guest");
  await zawadi.goto(`${APP}/p/${code}`);
  await has(zawadi, "Who wants to go to Mlima Rooftop at 7pm?");
  await has(zawadi, "Amani is asking");
  await look(zawadi, "app-guest-question", 1000);
  await t(zawadi, "guest-name").fill("Zawadi");
  await t(zawadi, "say-yes").click();
  await has(zawadi, "You said yes");
  await t(zawadi, "suggest-open").click();
  await zawadi.getByRole("button", { name: "In your own words" }).click();
  await t(zawadi, "words-input").fill("Can we do it on the terrace");
  await look(zawadi, "app-guest-own-words", 1250);
  await t(zawadi, "words-send").click();
  await t(zawadi, "words-edit").click();
  await t(zawadi, "words-input").fill("Can we sit on the terrace?");
  await t(zawadi, "words-send").click();
  await zawadi.waitForFunction(() => document.querySelector("[data-testid=my-words]")?.textContent === "Can we sit on the terrace?");
  await look(zawadi, "app-guest-answered", 1100);

  // 3. Two guests on the web: no with another time, and another place with no answer yet.
  const neema = await person("web guest 1");
  await neema.goto(linkIn(first).href);
  await neema.getByRole("button", { name: "No", exact: true }).click();
  await has(neema, "You said no");
  await neema.getByRole("button", { name: "Suggest something else" }).click();
  await neema.getByLabel("Time", { exact: true }).fill("20:00");
  await neema.getByRole("button", { name: "Suggest this time" }).click();
  await has(neema, "Your suggestion is in.");
  const juma = await person("web guest 2");
  await juma.goto(linkIn(first).href);
  await juma.getByRole("button", { name: "Suggest something else" }).click();
  await juma.getByRole("button", { name: "Another place" }).click();
  await juma.getByLabel("Name of the place").fill("Pepper");
  await juma.getByRole("button", { name: "Find" }).click();
  await juma.getByRole("button", { name: "Suggest Pepper Court" }).first().click();
  await has(juma, "Your suggestion is in.");
  await look(juma, "web-guest-suggested");

  // 4. The organiser reads it all from Plans, hides the typed one, and takes 8pm with one tap.
  await amani.goto(`${APP}/plans`);
  await has(amani, "Asking");
  await look(amani, "plans");
  await amani.getByText("Asking").last().click();
  await amani.waitForFunction(() => [...document.querySelectorAll("[data-testid=in-count]")].at(-1)?.textContent === "2 are in");
  await has(amani, "Can we sit on the terrace?");
  await has(amani, "Pepper Court");
  await look(amani, "organiser-answers", 1900);
  await amani.getByRole("button", { name: "Hide" }).click();
  await has(amani, "You hid a suggestion from Zawadi.");
  await amani.getByRole("button", { name: "Show again" }).click();
  await has(amani, "Can we sit on the terrace?");
  // A full page load began a new list of what was shared.
  assert.equal(await amani.evaluate(() => window.__shared.length), 0);
  await amani.getByRole("button", { name: /^Use this: .*8pm/ }).click();
  const changed = await shared(amani, 1);
  assert.match(changed, /^New time: Mlima Rooftop, .*, 8pm\. Can you make it\? \S+\/u\/\d+$/);
  await has(amani, /1 person said yes before the time changed/);
  await look(amani, "organiser-new-time", 1900);

  // 5. The new link in the app is the same page. The old yes does not count for 8pm: they are asked again.
  // On a phone the system hands the app this address (links.ts). Here it is pasted, as someone whose phone opened a browser would.
  await zawadi.goto(`${APP}/plans`);
  await t(zawadi, "open-link").click();
  await t(zawadi, "open-link-input").fill(changed);
  await look(zawadi, "open-a-plan-link");
  await t(zawadi, "open-link-go").click();
  await has(zawadi, "The time changed after you answered. Can you make it?");
  await look(zawadi, "app-guest-asked-again", 1100);
  await t(zawadi, "say-yes").click();
  await has(zawadi, "You said yes");
  await neema.goto(linkIn(changed).href);
  await neema.getByRole("button", { name: "Yes" }).click();
  await has(neema, "3 are in.");

  // 6. "It's on", and the update is ready to send.
  await amani.reload();
  await amani.waitForFunction(() => [...document.querySelectorAll("[data-testid=in-count]")].at(-1)?.textContent === "3 are in");
  await t(amani, "its-on").click();
  assert.match(await shared(amani, 1), /^It's on: Mlima Rooftop, .*, 8pm\. 3 are in\. \S+\/u\/\d+$/);
  await look(amani, "organiser-its-on", 1900);
  await zawadi.reload();
  await has(zawadi, "It's on: Mlima Rooftop at 8pm");
  await t(zawadi, "forget").waitFor();
  assert.equal(await zawadi.getByTestId("suggest-open").count(), 0, "no suggesting once it's on");
  await look(zawadi, "app-guest-on", 1500);
  await juma.reload();
  await juma.getByRole("button", { name: "Yes" }).click();
  await has(juma, "4 are in.");

  // 7. A full link: a new guest in the app cannot say yes, and still can say no.
  psql(`update public.plans set max_members = 4 where link_code = '${code}';`);
  const late = await person("late guest");
  await late.goto(`${APP}/p/${code}`);
  await t(late, "is-full").waitFor();
  assert.equal(await t(late, "say-yes").getAttribute("aria-disabled"), "true");
  await look(late, "link-full");
  psql(`update public.plans set max_members = 40 where link_code = '${code}';`);

  // 8. Called off: the app's page says so, on the first link too. Then it is brought back.
  await t(amani, "call-off").click();
  await t(amani, "confirm-yes").waitFor();
  await look(amani, "call-off");
  await t(amani, "confirm-yes").click();
  assert.match(await shared(amani, 2), /^It's off: Mlima Rooftop/);
  await look(amani, "organiser-off", 1500);
  await zawadi.goto(`${APP}/p/${code}`);
  await has(zawadi, "Amani called it off. There's nothing left to answer.");
  assert.equal(await zawadi.getByTestId("say-yes").count(), 0);
  await look(zawadi, "link-cancelled");
  await t(amani, "bring-back").click();
  assert.match(await shared(amani, 3), /^It's back on: Mlima Rooftop/);

  // 9. An old link: the plan's day has gone, and then the link itself.
  psql(`update public.plans set plan_date = plan_date - 4, proposed_window = tstzrange(lower(proposed_window) - interval '4 days', upper(proposed_window) - interval '4 days', '[)'),
          agreed_window = case when agreed_window is not null then tstzrange(lower(agreed_window) - interval '4 days', upper(agreed_window) - interval '4 days', '[)') end where link_code = '${code}';`);
  await late.goto(`${APP}/p/${code}`);
  await t(late, "is-over").waitFor();
  await look(late, "link-over");
  psql(`update public.plans set link_code = 'x' || substr(md5(random()::text), 1, 11) where link_code = '${code}';`);
  await late.goto(`${APP}/p/${code}`);
  await has(late, "This link has expired");
  await look(late, "link-old");

  // 10. Signed in, on someone else's new plan: a suggestion is a guest's, then the place moves to the account.
  const made = await fetch(`${APP}/api/plans/i-decide`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${s.session.accessToken}` }, body: JSON.stringify({ placeId: s.mlima, when: { day, time: "19:00" }, showName: true }) });
  const { plan } = await made.json();
  assert.equal(made.status, 201);
  psql(`update public.users set first_name = 'Baraka' where id = '${other.session.user.id}';`);
  const baraka = await person("signed-in guest", { ...other.session, user: { ...other.session.user, firstName: "Baraka" } });
  await baraka.goto(`${APP}/p/${plan.linkCode}`);
  await has(baraka, /You're signed in as Baraka, so your answer counts as you/);
  await t(baraka, "suggest-open").click();
  await baraka.getByRole("button", { name: "8:30pm" }).click();
  await look(baraka, "signed-in-suggest", 1500);
  await t(baraka, "suggest-time").click();
  await t(baraka, "claim").waitFor();
  await look(baraka, "signed-in-suggested", 1300);
  await t(baraka, "claim").click();
  await baraka.waitForURL(`**/plan/${plan.id}`);
  await t(baraka, "leave").waitFor();
  assert.equal(await baraka.getByTestId("its-on").count(), 0);
  await baraka.getByRole("button", { name: "I'm in", exact: true }).click();
  await baraka.waitForFunction(() => [...document.querySelectorAll("[data-testid=in-count]")].at(-1)?.textContent === "2 are in");
  await look(baraka, "member-home", 1300);
  await baraka.goto(`${APP}/p/${plan.linkCode}`);
  await baraka.waitForURL(`**/plan/${plan.id}`);

  assert.deepEqual(problems, []);
  return n;
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
try {
  const themes = (process.env.THEMES ?? "light,dark").split(",");
  const seeds = themes.map(() => seed());
  const others = themes.map(() => seed());
  const done = await Promise.allSettled(themes.map((theme, i) => walk(browser, theme, seeds[i], others[i])));
  done.forEach((r, i) => console.log(themes[i], r.status === "fulfilled" ? `ok, ${r.value} pictures` : r.reason));
  if (done.some((r) => r.status === "rejected")) process.exitCode = 1;
} finally {
  await browser.close();
}
