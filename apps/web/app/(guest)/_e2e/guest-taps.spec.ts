/** Quick taps on the built page, against the local made-up plans. See playwright.config.ts for how to run. */
import { expect, test, type Page } from "@playwright/test";

const SIMPLE = "/p/FRIDINNER";
const OPEN = "/p/OPENVOTE1";
const broke = { status: 503, contentType: "application/json", body: "{}" };

/** Keeps the first save to any of `kinds` on the wire until released, then loses it. */
const holdAndLose = async (page: Page, kinds: string) => {
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  let first = true;
  await page.route(`**/guest-api/**/{${kinds}}`, async (route) => {
    if (!first) return route.continue();
    first = false;
    await held;
    await route.fulfill(broke);
  });
  return () => release();
};
const saved = (page: Page) => expect(page.getByText("Saving your answer…")).toHaveCount(0);

test.beforeEach(async ({ context }) => { await context.clearCookies(); });

test("one-tap: a lost can't says nothing once a later pick has saved", async ({ page }) => {
  await page.goto(SIMPLE);
  const release = await holdAndLose(page, "answer,vote");
  await page.getByRole("button", { name: "I can't make it" }).click();
  await page.getByRole("button", { name: /I.m in, Saffron Yard/ }).click();
  release();
  await saved(page);
  await expect(page.getByTestId("you-are-in")).toBeVisible();
  await expect(page.locator("p.pg-error")).toHaveCount(0);
});

test("one-tap: a lost pick says nothing once a later can't has saved", async ({ page }) => {
  await page.goto(SIMPLE);
  const release = await holdAndLose(page, "answer,vote");
  await page.getByRole("button", { name: /I.m in, Saffron Yard/ }).click();
  await page.getByRole("button", { name: "I can't make it" }).click();
  release();
  await saved(page);
  await expect(page.getByTestId("you-cant")).toBeVisible();
  await expect(page.locator("p.pg-error")).toHaveCount(0);
});

test("open vote: a lost can't says nothing once a later In has saved", async ({ page }) => {
  await page.goto(OPEN);
  const release = await holdAndLose(page, "answer,vote");
  await page.getByRole("button", { name: "I can't make it" }).click();
  await page.getByRole("button", { name: "In on Saffron Yard" }).click();
  release();
  await saved(page);
  await expect(page.getByTestId("coming")).toContainText("You're coming");
  await expect(page.locator("p.pg-error")).toHaveCount(0);
});

test("open vote: can't, In, then Pass tapped fast sends the In first, so the guest is not left out", async ({ page }) => {
  await page.goto(OPEN);
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  const sent: string[] = [];
  await page.route("**/guest-api/**/{answer,vote}", async (route) => {
    sent.push(route.request().postDataJSON().state ?? route.request().postDataJSON().value);
    if (sent.length === 1) await held;
    await route.continue();
  });
  await page.getByRole("button", { name: "I can't make it" }).click();
  await page.getByRole("button", { name: "In on Saffron Yard" }).click();
  await page.getByRole("button", { name: "Pass on Saffron Yard" }).click();
  release();
  await saved(page);
  expect(sent).toEqual(["out", "in", "pass"]);
  await expect(page.getByTestId("coming")).toContainText("You're coming");
  await expect(page.locator("p.pg-error")).toHaveCount(0);
});
