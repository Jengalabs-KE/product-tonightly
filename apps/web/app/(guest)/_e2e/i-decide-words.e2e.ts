/**
 * "I decide" (plan/25), in your own words, in a browser on the REAL API: a guest types a suggestion, edits
 * it and deletes it; the organiser hides one, removes one, reports one, and changes the plan by their own
 * tap. At phone and laptop size, in light and dark. Made-up people and places.
 * Set up and run as in i-decide.e2e.ts, with `i-decide-words` in place of `i-decide`.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { apiDir, DB_URL } from "./real-api.playwright.config";

type Seed = { mlima: string; pepper: string; session: object };
const seed = (): Seed =>
  JSON.parse(execFileSync("./node_modules/.bin/tsx", ["test/guests/e2e-seed-i-decide.ts"], { cwd: apiDir, env: { ...process.env, TEST_DATABASE_URL: DB_URL }, encoding: "utf8" }).trim().split("\n").pop()!) as Seed;
const HOSTILE = "<script>alert(1)</script> https://evil.example/pay +254 700 000 000";

for (const theme of ["light", "dark"] as const) {
  test(`typed suggestions, ${theme}`, async ({ browser }, info) => {
    test.setTimeout(120_000);
    const s = seed();
    const problems: string[] = [];
    const outside: string[] = [];
    let n = 0;
    const person = async (b: Browser, session?: object): Promise<Page> => {
      const ctx = await b.newContext({ ...info.project.use, colorScheme: theme });
      await ctx.addInitScript(([t, v]) => { localStorage.setItem("tn.theme", t!); if (v && !localStorage.getItem("tn.session.v1")) localStorage.setItem("tn.session.v1", v); }, [theme, session ? JSON.stringify(session) : ""] as const);
      const page = await ctx.newPage();
      page.setDefaultTimeout(10_000);
      page.on("pageerror", (e) => problems.push(e.message));
      page.on("dialog", (d) => { problems.push(`dialog: ${d.message()}`); void d.dismiss(); });
      page.on("request", (r) => { if (/evil\.example/.test(r.url())) outside.push(r.url()); });
      return page;
    };
    const look = async (page: Page, name: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} fits`).toBeLessThanOrEqual(0);
      if (!process.env.SHOTS) return;
      // Sheets slide in: wait until nothing moves. A sheet is on the screen, so it is not a whole-page picture.
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
      const sheet = await page.getByRole("dialog").count();
      const dir = join(process.env.SHOTS, `${info.project.name}-${theme}`);
      mkdirSync(dir, { recursive: true });
      await page.screenshot({ path: join(dir, `${String(++n).padStart(2, "0")}-${name}.png`), fullPage: sheet === 0 });
    };

    // The organiser asks.
    const amani = await person(browser, s.session);
    await amani.goto(`/plans/ask?placeId=${s.mlima}`);
    await amani.getByRole("button", { name: "Tomorrow" }).click();
    await amani.getByRole("button", { name: "Make the link" }).click();
    const link = new URL(/https?:\/\/\S+$/.exec(await amani.getByTestId("send-text").innerText())![0]).pathname;
    await amani.keyboard.press("Escape");

    /** A guest opens the box; the note about who sees it is there before anything is typed. */
    const write = async (page: Page, text: string) => {
      await page.getByRole("button", { name: /^Suggest something else/ }).click();
      await page.getByRole("button", { name: "In your own words" }).click();
      await expect(page.getByText("Please do not add phone numbers or private details.")).toBeVisible();
      await page.getByRole("textbox", { name: /own words/ }).fill(text);
    };
    const mine = (page: Page) => page.getByTestId("my-words");

    // 1. Neema says no, types a suggestion, edits it.
    const neema = await person(browser);
    await neema.goto(link);
    await neema.getByRole("button", { name: "No", exact: true }).click();
    await expect(neema.getByText("You said no")).toBeVisible();
    await write(neema, "a".repeat(141));
    await expect(neema.getByText("1 too many")).toBeVisible();
    await expect(neema.getByRole("button", { name: "Send my suggestion" })).toBeDisabled();
    await neema.getByRole("textbox", { name: /own words/ }).fill("Could we eat first?");
    await expect(neema.getByText("19 of 140")).toBeVisible();
    await look(neema, "guest-types");
    await neema.getByRole("button", { name: "Send my suggestion" }).click();
    await expect(mine(neema)).toHaveText("Could we eat first?");
    await look(neema, "guest-sent");
    await neema.getByRole("button", { name: "Edit" }).click();
    await neema.getByRole("textbox", { name: /own words/ }).fill("Could we eat first? Say 8:30");
    await neema.getByRole("button", { name: "Save the change" }).click();
    await expect(mine(neema)).toHaveText("Could we eat first? Say 8:30");

    // Two more, one of them hostile and one to be removed.
    const [baraka, juma] = [await person(browser), await person(browser)];
    await baraka.goto(link);
    await write(baraka, HOSTILE);
    await baraka.getByRole("button", { name: "Send my suggestion" }).click();
    await expect(mine(baraka)).toHaveText(HOSTILE);
    await expect(baraka.getByTestId("suggest").locator("a")).toHaveCount(0);
    await juma.goto(link);
    await write(juma, "Somewhere with parking");
    await juma.getByRole("button", { name: "Send my suggestion" }).click();
    await expect(mine(juma)).toHaveText("Somewhere with parking");
    await expect(juma.locator("body")).not.toContainText("eat first");

    // Everything kept about Neema is on their own page, with what they typed.
    await neema.goto(`${link}/my-data`);
    await expect(neema.getByText("Could we eat first? Say 8:30")).toBeVisible();
    await expect(neema.getByText(/If the organiser reported something you typed/)).toBeVisible();
    await look(neema, "guest-my-data");

    // 2. The organiser reads them. Nothing about the plan has changed.
    // By its plain address: ?send=ask opens the send sheet again on a reload.
    await amani.goto(new URL(amani.url()).pathname);
    const list = amani.getByTestId("own-words");
    await expect(list.getByText("Could we eat first? Say 8:30")).toBeVisible();
    await expect(list.getByText(HOSTILE)).toBeVisible();
    await expect(list.locator("a")).toHaveCount(0);
    await expect(amani.getByRole("heading", { level: 1 })).toHaveText("Who wants to go to Mlima Rooftop at 7pm?");
    await expect(amani.getByTestId("in-count")).toHaveText("1 is in");
    await look(amani, "organiser-reads");
    const row = (text: string) => list.getByRole("listitem").filter({ hasText: text });

    // Hide, and show again.
    await row("eat first").getByRole("button", { name: "Hide" }).click();
    await expect(list.getByText("eat first")).toHaveCount(0);
    await look(amani, "organiser-hid-one");
    await list.getByRole("button", { name: "Show again" }).click();
    await expect(list.getByText("Could we eat first? Say 8:30")).toBeVisible();
    // Report the hostile one: gone from both pages.
    await row("evil.example").getByRole("button", { name: "Report" }).click();
    await amani.getByRole("button", { name: "Spam" }).click();
    await look(amani, "organiser-reports");
    await amani.getByRole("dialog").getByRole("button", { name: "Report", exact: true }).click();
    await expect(amani.getByText("Reported. It is off this plan, and our safety desk has a copy.")).toBeVisible();
    await expect(list.getByText("evil.example")).toHaveCount(0);
    await baraka.reload();
    await expect(baraka.getByTestId("suggest")).toBeVisible();
    await expect(mine(baraka)).toHaveCount(0);
    // Remove Juma's.
    await row("parking").getByRole("button", { name: "Remove" }).click();
    await look(amani, "organiser-removes");
    await amani.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
    await expect(amani.getByText("Removed for good.")).toBeVisible();

    // 3. The organiser changes the time by their own tap: the form opens as the plan stands, not as the text says.
    await row("eat first").getByRole("button", { name: "Change the time" }).click();
    await expect(amani.getByLabel("Time", { exact: true })).toHaveValue("19:00");
    await amani.getByLabel("Time", { exact: true }).scrollIntoViewIfNeeded();
    await look(amani, "organiser-change-time");
    await amani.getByLabel("Time", { exact: true }).fill("20:30");
    await amani.getByRole("button", { name: "Save the new time" }).click();
    await expect(amani.getByRole("dialog", { name: "Tell your group" })).toBeVisible();
    expect(await amani.getByTestId("send-text").innerText()).not.toContain("eat first");
    await amani.keyboard.press("Escape");
    await expect(amani.getByRole("heading", { level: 1 })).toHaveText("Who wants to go to Mlima Rooftop at 8:30pm?");
    // And the place.
    await row("eat first").getByRole("button", { name: "Change the place" }).click();
    await expect(amani.getByLabel("Which place?")).toHaveValue("");
    await amani.getByLabel("Which place?").fill("Pepper");
    await amani.getByRole("button", { name: "Search", exact: true }).click();
    await expect(amani.getByRole("button", { name: "Change to Pepper Court" }).first()).toBeVisible();
    await look(amani, "organiser-change-place");
    await amani.getByRole("button", { name: "Change to Pepper Court" }).first().click();
    await expect(amani.getByRole("dialog", { name: "Tell your group" })).toBeVisible();
    await amani.keyboard.press("Escape");
    await expect(amani.getByRole("heading", { level: 1 })).toHaveText("Who wants to go to Pepper Court at 8:30pm?");

    // 4. It's on: suggestions close, and Neema, who said no, can still delete theirs.
    await amani.getByRole("button", { name: "It's on" }).click();
    await expect(amani.getByRole("dialog", { name: "Tell your group" })).toBeVisible();
    await neema.goto(link);
    await expect(neema.getByRole("heading", { level: 1 })).toHaveText("It's on: Pepper Court at 8:30pm");
    await expect(neema.getByRole("button", { name: /Suggest something/ })).toHaveCount(0);
    await look(neema, "guest-on-can-delete");
    await neema.getByRole("button", { name: "Delete my suggestion" }).click();
    await expect(neema.getByTestId("own-words")).toHaveCount(0);
    await amani.reload();
    await expect(amani.getByRole("heading", { level: 1 })).toHaveText("It's on: Pepper Court at 8:30pm");
    await expect(amani.getByTestId("own-words")).toHaveCount(0);

    expect(outside).toEqual([]);
    expect(problems).toEqual([]);
  });
}
