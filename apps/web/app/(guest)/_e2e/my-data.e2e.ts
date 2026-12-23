/**
 * pfgdel: a guest with only a link sees and deletes their data, in a browser on the REAL API, at phone and
 * laptop size, in light and dark. Made-up people and places. Set up as in guest-real.e2e.ts, then:
 *   (apps/web) npx playwright test -c "app/(guest)/_e2e/real-api.playwright.config.ts" my-data
 * SHOTS=<folder> saves a picture of each step.
 */
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { API, apiDir, DB_URL } from "./real-api.playwright.config";

const seedCode = (): string =>
  (JSON.parse(execFileSync("./node_modules/.bin/tsx", ["test/guests/e2e-seed.ts"], { cwd: apiDir, env: { ...process.env, TEST_DATABASE_URL: DB_URL }, encoding: "utf8" })
    .trim().split("\n").pop()!) as { open: { code: string } }).open.code;

for (const theme of ["light", "dark"] as const) {
  test(`a guest sees and deletes their data, ${theme}`, async ({ browser }, info) => {
    const code = seedCode();
    const problems: string[] = [];
    let n = 0;
    const person = async (): Promise<BrowserContext> => {
      const ctx = await browser.newContext({ ...info.project.use, colorScheme: theme });
      await ctx.addInitScript((t) => { if (location.protocol.startsWith("http")) localStorage.setItem("tn.theme", t); }, theme); // a blank tab has no storage
      ctx.on("page", (page) => page.on("pageerror", (e) => problems.push(e.message)));
      return ctx;
    };
    const look = async (page: Page, name: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} fits`).toBeLessThanOrEqual(0);
      if (!process.env.SHOTS) return;
      const dir = join(process.env.SHOTS, `${info.project.name}-${theme}`);
      mkdirSync(dir, { recursive: true });
      await page.screenshot({ path: join(dir, `${++n}-${name}.png`), fullPage: true });
    };
    const token = async (c: BrowserContext) => (await c.cookies()).find((k) => k.name === `pgt_${code}`)?.value;
    const joinAs = async (c: BrowserContext, firstName: string) => expect((await c.request.post(`/guest-api/${code}/join`, { data: { firstName } })).ok()).toBe(true);
    const inCount = async (c: BrowserContext) => ((await (await c.request.get(`/guest-api/${code}`)).json()) as { card: { inCount: number } }).card.inCount;

    const [zuri, other, stranger] = [await person(), await person(), await person()];
    await joinAs(zuri, "Zuri");
    await joinAs(other, "Baraka");
    const card = ((await (await zuri.request.get(`/guest-api/${code}`)).json()) as { card: { options: { pitchId: string }[] } }).card;
    await zuri.request.put(`/guest-api/${code}/vote`, { data: { pitchId: card.options[0]!.pitchId, value: "in" } });
    await zuri.request.put(`/guest-api/${code}/vote`, { data: { pitchId: card.options[1]!.pitchId, value: "pass" } });
    const needs = await fetch(`${API}/guest/plans/${code}/limits`, {
      method: "PUT", headers: { "content-type": "application/json", "x-guest-token": (await token(zuri))! },
      body: JSON.stringify({ diet: ["halal"], allergies: ["nuts"], maxSpendMinor: 250000, currency: "KES", consent: true }),
    });
    expect(needs.status).toBe(200);
    const before = await inCount(other);

    // Someone else with the link sees nothing and has nothing to tap.
    const theirs = await stranger.newPage();
    await theirs.goto(`/p/${code}/my-data`);
    await expect(theirs.getByRole("heading", { name: "Nothing of yours to show here" })).toBeVisible();
    await expect(theirs.getByRole("button")).toHaveCount(0);
    await look(theirs, "someone-else");

    const page = await zuri.newPage();
    const second = await zuri.newPage();
    await second.goto(`/p/${code}/my-data`);
    await page.goto(`/p/${code}/my-data`);
    const list = page.getByTestId("my-data");
    await expect(list).toBeVisible();
    for (const w of ["Zuri", "You're in", "Food: Halal", "Allergies: Nuts", "KSh 2,500", "What goes", "What stays", "This can't be undone."]) await expect(list).toContainText(w);
    await look(page, "my-data");
    await page.getByRole("button", { name: "Delete my data" }).click();
    await expect(page.getByRole("heading", { name: "Delete your data for good?" })).toBeFocused();
    await look(page, "sure");
    await page.getByRole("button", { name: "Keep it" }).click();
    await page.getByRole("button", { name: "Delete my data" }).click();
    await page.getByRole("button", { name: "Yes, delete my data" }).click();
    await expect(page.getByRole("heading", { name: "Your data is deleted." })).toBeVisible();
    await look(page, "deleted");
    expect(await token(zuri)).toBeUndefined();

    // The same person's other tab: a second delete does no harm.
    await second.getByRole("button", { name: "Delete my data" }).click();
    await second.getByRole("button", { name: "Yes, delete my data" }).click();
    await expect(second.getByRole("heading", { name: "Nothing of yours to show here" })).toBeVisible();

    // The plan goes on, one person fewer; the link opens for Zuri as for anyone new.
    expect(await inCount(other)).toBe(before - 1);
    await page.goto(`/p/${code}`);
    await expect(page.locator("body")).not.toContainText("Zuri");
    expect(problems).toEqual([]);
    for (const c of [zuri, other, stranger]) await c.close();
  });
}
