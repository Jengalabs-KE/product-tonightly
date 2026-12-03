import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../support.ts";

/**
 * Screenshots of the main screens at 1440 px, for the design look-over: `pnpm shots`.
 * Both projects (light and dark) run; files are named `<nn>-<screen>-<project>.jpg`.
 * Needs the preview on port 5186 and the demo rows from `pnpm seed` (made-up data only).
 * Also checks that the queue filter row is not clipped or overlapped at 1440 px.
 */
const DIR = resolve(process.env.SHOTS_DIR ?? "./shots");

async function shot(page: Page, project: string, name: string, fullPage = true) {
  mkdirSync(DIR, { recursive: true });
  await page.waitForLoadState("networkidle");
  // The preview may be a dev server: keep its badge out of the picture.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.screenshot({ path: resolve(DIR, `${name}-${project}.jpg`), type: "jpeg", quality: 82, fullPage });
}

test.describe.configure({ mode: "serial" });

test("sign-in screen, signed out", async ({ page }, info) => {
  await page.context().clearCookies();
  await page.goto("/sign-in");
  await expect(page.getByLabel("Work email")).toBeVisible();
  await shot(page, info.project.name, "06-sign-in");
});

test("founder: Today, queue, places, events, sources, agents", async ({ page }, info) => {
  await signIn(page, "founder");
  const project = info.project.name;

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();
  await shot(page, project, "01-today");

  await page.goto("/queue");
  await expect(page.getByTestId("queue-table")).toBeVisible();
  // First screen only: the queue has 70 rows, and the part to look at is the top and the filter row.
  await shot(page, project, "02-queue", false);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await shot(page, project, "02b-queue-bottom", false);

  await page.goto("/places");
  await expect(page.getByRole("heading", { name: "Places", level: 1 })).toBeVisible();
  await shot(page, project, "03-places");

  await page.goto("/events");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await shot(page, project, "04-events");

  await page.goto("/sources");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await shot(page, project, "05-sources");

  await page.goto("/agents");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await shot(page, project, "07-agents");
});

test("a limited role (moderator): Today shows only its own groups", async ({ page }, info) => {
  await signIn(page, "moderator");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();
  await shot(page, info.project.name, "08-today-moderator");
});

test("queue filter row at 1440: whole Mine label, clear of the Filter button", async ({ page }) => {
  await signIn(page, "curator");
  await page.goto("/queue");
  const label = page.locator('label[for="mine"]');
  const box = page.locator("#mine");
  const filter = page.getByRole("button", { name: "Filter" });
  await expect(label).toBeVisible();
  await expect(filter).toBeVisible();

  // The label text is not cut off.
  const fits = await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
  expect(fits).toBe(true);

  const l = (await label.boundingBox())!;
  const c = (await box.boundingBox())!;
  const f = (await filter.boundingBox())!;
  const overlap = (a: typeof l, b: typeof l) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  expect(overlap(l, f)).toBe(false);
  expect(overlap(c, f)).toBe(false);
  expect(overlap(l, c)).toBe(false);

  // Label and checkbox read as one control: side by side, close together, same line.
  const gap = Math.max(l.x - (c.x + c.width), c.x - (l.x + l.width));
  expect(gap).toBeLessThan(16);
  expect(Math.abs(l.y + l.height / 2 - (c.y + c.height / 2))).toBeLessThan(10);

  // The whole filter row stays inside the main column at 1440.
  const form = (await page.locator("form.inline-form").first().boundingBox())!;
  expect(f.x + f.width).toBeLessThanOrEqual(form.x + form.width + 1);
});
