/**
 * "I decide" (plan/25), the whole flow in a browser on the REAL API: an organiser and three guests, at
 * phone and laptop size, in light and dark. Made-up people and places.
 *
 * Set up as in guest-real.e2e.ts, with the web app built for the API under test:
 *   TEST_DB_NAME=tonightly_idecide_e2e bash apps/api/scripts/test-db.sh
 *   NEXT_PUBLIC_TONIGHTLY_API_URL=http://127.0.0.1:5183 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:5184 pnpm --filter @tonightly/web build
 *   (apps/web) GUEST_REAL_DB_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_idecide_e2e \
 *     pnpm exec playwright test -c "app/(guest)/_e2e/real-api.playwright.config.ts" i-decide --trace off
 * SHOTS=<folder> saves a picture of each step.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { apiDir, DB_URL } from "./real-api.playwright.config";

type Seed = { mlima: string; pepper: string; session: object };
const seed = (): Seed =>
  JSON.parse(execFileSync("./node_modules/.bin/tsx", ["test/guests/e2e-seed-i-decide.ts"], { cwd: apiDir, env: { ...process.env, TEST_DATABASE_URL: DB_URL }, encoding: "utf8" }).trim().split("\n").pop()!) as Seed;

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date(Date.now() + 3 * 86_400_000));

for (const theme of ["light", "dark"] as const) {
  test(`an organiser and three guests, ${theme}`, async ({ browser }, info) => {
    test.setTimeout(120_000);
    const s = seed();
    const problems: string[] = [];
    let n = 0;
    const person = async (b: Browser, session?: object): Promise<Page> => {
      const ctx = await b.newContext({ ...info.project.use, colorScheme: theme, permissions: ["clipboard-read", "clipboard-write"] });
      await ctx.addInitScript(([t, v]) => { localStorage.setItem("tn.theme", t!); if (v && !localStorage.getItem("tn.session.v1")) localStorage.setItem("tn.session.v1", v); }, [theme, session ? JSON.stringify(session) : ""] as const);
      const page = await ctx.newPage();
      page.on("pageerror", (e) => problems.push(e.message));
      page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push(m.text()); });
      return page;
    };
    /** Nothing sticks out sideways; and a picture of the step, when asked for. */
    const look = async (page: Page, name: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} fits`).toBeLessThanOrEqual(0);
      if (!process.env.SHOTS) return;
      const dir = join(process.env.SHOTS, `${info.project.name}-${theme}`);
      mkdirSync(dir, { recursive: true });
      await page.screenshot({ path: join(dir, `${String(++n).padStart(2, "0")}-${name}.png`), fullPage: true });
    };
    const message = (page: Page) => page.getByTestId("send-text").innerText();
    const linkIn = (text: string) => new URL(/https?:\/\/\S+$/.exec(text)![0]).pathname;
    /** What a chat app reads: the title and the picture behind the link. */
    const preview = async (page: Page, path: string) => {
      const html = await (await page.request.get(path)).text();
      const meta = (p: string) => new RegExp(`<meta property="${p}" content="([^"]*)"`).exec(html)?.[1]?.replace(/&#x27;/g, "'").replace(/&amp;/g, "&") ?? "";
      const img = await page.request.get(new URL(meta("og:image")).pathname + new URL(meta("og:image")).search);
      expect(img.headers()["content-type"]).toBe("image/png");
      const png = await img.body();
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
      expect(png.byteLength).toBeLessThan(100 * 1024);
      return { title: meta("og:title"), url: new URL(meta("og:url")).pathname, image: new URL(meta("og:image")).pathname };
    };

    // 1. From the place page to a link.
    const amani = await person(browser, s.session);
    await amani.goto(`/places/${s.mlima}`);
    await amani.getByRole("link", { name: "Ask the group" }).filter({ visible: true }).first().click();
    await expect(amani.getByRole("heading", { name: "Mlima Rooftop" })).toBeVisible();
    await amani.getByRole("button", { name: "Another day" }).click();
    await amani.getByLabel("Date", { exact: true }).fill(DAY);
    await amani.getByRole("switch", { name: "Show my first name on the link" }).click();
    await look(amani, "ask");
    await amani.getByRole("button", { name: "Make the link" }).click();

    // 2. The send sheet opens by itself.
    await expect(amani.getByRole("dialog", { name: "Send it to your group" })).toBeVisible();
    const first = await message(amani);
    expect(first).toMatch(/^Who wants to go to Mlima Rooftop, \w{3} \d+ \w{3} at 7pm\? Say yes, no, or suggest something: http:\/\/127\.0\.0\.1:5184\/p\/[\w-]+$/);
    expect(await amani.getByRole("link", { name: "Open WhatsApp" }).getAttribute("href")).toBe(`https://wa.me/?text=${encodeURIComponent(first)}`);
    await look(amani, "send-ask");
    await amani.getByRole("button", { name: "Copy", exact: true }).click();
    expect(await amani.evaluate(() => navigator.clipboard.readText())).toBe(first);
    await amani.keyboard.press("Escape");
    const link = linkIn(first);
    const asked = await preview(amani, link);
    expect(asked.title).toBe("Who wants to go to Mlima Rooftop at 7pm?");

    // 3. Three guests, no account: yes, no with another time, and another place with no answer yet.
    const [baraka, neema, juma] = [await person(browser), await person(browser), await person(browser)];
    await baraka.goto(link);
    await expect(baraka.getByRole("heading", { level: 1 })).toHaveText("Who wants to go to Mlima Rooftop at 7pm?");
    await expect(baraka.getByText("Amani is asking")).toBeVisible();
    await look(baraka, "guest-question");
    await baraka.getByRole("button", { name: "Yes" }).click();
    await expect(baraka.getByText("You said yes")).toBeVisible();
    await expect(baraka.getByText("2 are in.")).toBeVisible();
    await baraka.getByLabel(/Add your name/).fill("Baraka");
    await baraka.getByRole("button", { name: "Save name" }).click();
    await expect(baraka.getByTestId("who-in")).toContainText("Baraka");
    await look(baraka, "guest-yes");

    await neema.goto(link);
    await neema.getByRole("button", { name: "No", exact: true }).click();
    await expect(neema.getByText("You said no")).toBeVisible();
    await expect(neema.getByTestId("who-in")).toHaveCount(0);
    await neema.getByRole("button", { name: "Suggest something else" }).click();
    await neema.getByLabel("Time", { exact: true }).fill("20:00");
    await look(neema, "guest-suggest-time");
    await neema.getByRole("button", { name: "Suggest this time" }).click();
    await expect(neema.getByText("Your suggestion is in.")).toBeVisible();
    await look(neema, "guest-suggested");

    await juma.goto(link);
    await juma.getByRole("button", { name: "Suggest something else" }).click();
    await juma.getByRole("button", { name: "Another place" }).click();
    await juma.getByLabel("Name of the place").fill("Pepper");
    await juma.getByRole("button", { name: "Find" }).click();
    await look(juma, "guest-suggest-place");
    await juma.getByRole("button", { name: "Suggest Pepper Court" }).first().click();
    await expect(juma.getByTestId("suggest")).toContainText("Pepper Court");
    await expect(juma.getByText("Are you in?")).toBeVisible();

    // 4. The organiser reads the answers and takes one suggestion.
    await amani.goto("/plans");
    await expect(amani.getByText("Asking").first()).toBeVisible();
    await amani.locator("a.plw-rowlink").first().click();
    await expect(amani.getByTestId("in-count")).toHaveText("2 are in");
    await expect(amani.getByTestId("answers")).toContainText("Baraka");
    await expect(amani.getByText("Pepper Court")).toBeVisible();
    await look(amani, "organiser-answers");
    await amani.getByRole("button", { name: /^Use this: .*8pm/ }).click();
    await expect(amani.getByRole("dialog", { name: "Tell your group" })).toBeVisible();
    const changed = await message(amani);
    expect(changed).toMatch(/^New time: Mlima Rooftop, .*, 8pm\. Can you make it\? \S+\/u\/\d+$/);
    await look(amani, "send-new-time");
    await amani.keyboard.press("Escape");
    await expect(amani.getByText("1 person said yes before the time changed")).toBeVisible();
    await look(amani, "organiser-changed");

    // Baraka's page still shows 7pm: a tap there does not count for 8pm, and the page says why.
    await baraka.getByRole("button", { name: "No", exact: true }).click();
    await expect(baraka.getByRole("alert").filter({ hasText: "changed" })).toBeVisible();
    await expect(baraka.getByRole("heading", { level: 1 })).toHaveText("Who wants to go to Mlima Rooftop at 8pm?");
    await expect(baraka.getByText("The time changed after you answered. Can you make it?")).toBeVisible();
    await look(baraka, "guest-asked-again");
    await baraka.getByRole("button", { name: "Yes" }).click();
    await expect(baraka.getByText("2 are in.")).toBeVisible();
    await neema.goto(linkIn(changed));
    await neema.getByRole("button", { name: "Yes" }).click();
    await expect(neema.getByText("3 are in.")).toBeVisible();

    // 5. "It's on": the sheet opens with the update, at its own address with its own picture.
    await amani.reload();
    await expect(amani.getByTestId("in-count")).toHaveText("3 are in");
    await amani.getByRole("button", { name: "It's on" }).click();
    await expect(amani.getByRole("dialog", { name: "Tell your group" })).toBeVisible();
    const on = await message(amani);
    expect(on).toMatch(/^It's on: Mlima Rooftop, .*, 8pm\. 3 are in\. \S+\/u\/\d+$/);
    await look(amani, "send-its-on");
    await amani.keyboard.press("Escape");
    await look(amani, "organiser-on");
    const update = await preview(amani, linkIn(on));
    expect(update).toMatchObject({ title: "It's on: Mlima Rooftop at 8pm", url: linkIn(on) });
    expect(new Set([asked.image, update.image, (await preview(amani, linkIn(changed))).image]).size).toBe(3);
    await juma.goto(linkIn(on));
    await expect(juma.getByRole("heading", { level: 1 })).toHaveText("It's on: Mlima Rooftop at 8pm");
    await expect(juma.getByRole("button", { name: /Suggest/ })).toHaveCount(0);
    await look(juma, "guest-on");
    await juma.getByRole("button", { name: "Yes" }).click();
    await expect(juma.getByText("4 are in.")).toBeVisible();

    // 6. Called off: the same page says so for everyone, on the old link and the new.
    await amani.getByRole("button", { name: "Call it off" }).click();
    await look(amani, "call-off");
    await amani.getByRole("dialog").getByRole("button", { name: "Call it off" }).click();
    await expect(amani.getByTestId("send-text")).toContainText("It's off: Mlima Rooftop");
    await amani.keyboard.press("Escape");
    await look(amani, "organiser-off");
    await baraka.goto(link);
    await expect(baraka.getByText("Amani called it off.")).toBeVisible();
    await expect(baraka.getByRole("button", { name: "Yes" })).toHaveCount(0);
    await look(baraka, "guest-off");
    expect((await preview(amani, link)).title).toBe("It's off: Mlima Rooftop at 8pm");
    await amani.getByRole("button", { name: "Bring it back" }).click();
    await expect(amani.getByTestId("send-text")).toContainText("It's back on: Mlima Rooftop");

    expect(problems).toEqual([]);
  });
}
