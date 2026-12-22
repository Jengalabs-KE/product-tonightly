import { expect, test, type Page } from "@playwright/test";

/**
 * Someone with no account finds their plans again (plan/24 row PF27). Guest plans come from the local mock
 * (made-up); a plan started here is kept in the browser only, so no API is needed.
 */
const SIMPLE = "/p/FRIDINNER";

const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

test("a guest comes back later and finds the plan in Plans and Activity; another link never lists it; they can remove it", async ({ page }) => {
  await page.goto(SIMPLE);
  await page.getByRole("button", { name: /I.m in, Saffron Yard/ }).click();
  await expect(page.getByTestId("you-are-in")).toBeVisible();

  // Another day: the app is opened at its front door, not from the message.
  await page.goto("/plans");
  const rows = page.getByTestId("link-plans");
  await expect(rows.getByRole("link", { name: /Dinner, Friday 8pm/ })).toBeVisible();
  await noSideScroll(page);
  await page.goto("/activity");
  await expect(page.getByTestId("link-plans")).toContainText("Dinner, Friday 8pm");
  await expect(page.getByTestId("link-plans")).toContainText(/Voting is open|Vote closed/); // the mock's cutoff moves with the date
  await noSideScroll(page);
  await page.getByRole("link", { name: /Dinner, Friday 8pm/ }).click();
  await expect(page).toHaveURL(new RegExp(`${SIMPLE}$`));
  await expect(page.getByRole("button", { name: "Your pick: Saffron Yard" })).toBeVisible();

  // A different link shows nothing about this one.
  await page.goto("/p/OPENVOTE1");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.content()).not.toContain("FRIDINNER");

  await page.goto("/plans");
  await page.getByRole("button", { name: "Remove Dinner, Friday 8pm" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Dinner, Friday 8pm" })).toHaveCount(0);
  await expect.poll(async () => (await page.context().cookies()).some((c) => c.name === "pgt_FRIDINNER")).toBe(false);
  await page.reload();
  await expect(page.getByTestId("link-plans")).not.toContainText("Dinner, Friday 8pm");
});

test("someone with no account keeps a plan in the browser, finds it after a reload, and removes it", async ({ page }) => {
  await page.goto("/plans/new");
  await page.getByRole("button", { name: "Keep the plan in this browser" }).click();
  await expect(page.getByText("No account yet: this plan stays in this browser.")).toBeVisible();
  await page.getByRole("button", { name: "Tomorrow" }).click();
  await page.getByLabel("Name it (optional)").fill("Made-up Friday");
  await page.getByRole("button", { name: "Keep it in this browser" }).click();
  await expect(page).toHaveURL(/\/plans$/);
  await page.reload();
  await expect(page.getByTestId("kept-plans")).toContainText("Made-up Friday");
  await noSideScroll(page);
  await page.goto("/me");
  await expect(page.getByTestId("no-account-me")).toContainText("Made-up Friday");
  await page.goto("/plans");
  await page.getByRole("button", { name: "Remove Made-up Friday" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByTestId("kept-plans")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "No plans in this browser" })).toBeVisible();
});
