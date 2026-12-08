import { mkdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../support.ts";

/**
 * Screenshots of the main screens at 1440, 1280 and 390 px, for the design look-over: `pnpm shots`.
 * Every project (width and theme) runs; files are named `<nn>-<screen>-<width>-<theme>.jpg`.
 * Needs the preview on port 5186 and the demo rows from `pnpm seed` (made-up data only).
 * Also checks the queue filter row: one line at 1440, a clean wrap at 1280 and below.
 */
const DIR = resolve(process.env.SHOTS_DIR ?? "../../docs/design/fix-2026-12-04/pdes12");

async function shot(page: Page, project: string, name: string, fullPage = true) {
  mkdirSync(DIR, { recursive: true });
  await page.waitForLoadState("networkidle");
  // The preview may be a dev server: keep its badge out of the picture.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  const file = resolve(DIR, `${name}-${project}.jpg`);
  await page.screenshot({ path: file, type: "jpeg", quality: 70, fullPage });
  // Each picture stays under 150 KB; the server run fails here if one is larger.
  expect(statSync(file).size, `${file} is over 150 KB`).toBeLessThan(150 * 1024);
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

test("queue: an empty queue and a full queue", async ({ page }, info) => {
  await signIn(page, "curator");
  const project = info.project.name;
  await page.goto("/queue?category=no-such-category-zz");
  await expect(page.getByTestId("queue-table")).toBeVisible();
  await expect(page.getByTestId("queue-row")).toHaveCount(0);
  await shot(page, project, "09-queue-empty", false);

  await page.goto("/queue");
  await expect(page.getByTestId("queue-table")).toBeVisible();
  expect(await page.getByTestId("queue-row").count()).toBeGreaterThanOrEqual(50);
  await shot(page, project, "10-queue-full");
});

test("queue bench: the field table shows its marks on fields with evidence", async ({ page }, info) => {
  await signIn(page, "curator");
  await page.goto("/queue");
  await expect(page.getByTestId("queue-table")).toBeVisible();
  const hrefs = await page.locator('[data-testid="queue-row"] a[href^="/queue/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
  expect(hrefs.length).toBeGreaterThan(0);
  // Open items until one has evidence on a field, so the "●" mark is in the picture.
  let found = false;
  for (const href of hrefs.slice(0, 20)) {
    await page.goto(href);
    await expect(page.getByTestId("fields")).toBeVisible();
    if ((await page.locator('[data-testid="fields"] tr.has-evidence').count()) > 0) {
      found = true;
      break;
    }
  }
  expect(found, "a queue item with evidence on a field").toBe(true);
  // The table is styled: full width, muted label column, and the mark after a label with evidence.
  const table = page.getByTestId("fields");
  expect(await table.evaluate((el) => el.getBoundingClientRect().width > 200)).toBe(true);
  const mark = await page.locator('[data-testid="fields"] tr.has-evidence td:first-child').first().evaluate((el) => getComputedStyle(el, "::after").content);
  expect(mark).toContain("●");
  await shot(page, info.project.name, "11-queue-bench");
});

test("queue filter row: one line at 1440, a clean wrap at 1280, nothing clipped or overlapping", async ({ page }) => {
  await signIn(page, "curator");
  await page.goto("/queue");
  const width = page.viewportSize()!.width;
  const form = page.locator("form.toolbar").first();
  const label = page.locator('label[for="mine"]');
  await expect(label).toBeVisible();
  // The label text is not cut off.
  expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);

  const controls = await form.locator("select, input:not([type=hidden]), button").all();
  const boxes: { x: number; y: number; width: number; height: number }[] = [];
  for (const c of controls) boxes.push((await c.boundingBox())!);
  const f = (await form.boundingBox())!;
  const overlap = (a: (typeof boxes)[0], b: (typeof boxes)[0]) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
  for (let i = 0; i < boxes.length; i++) {
    // Nothing leaves the row on the right.
    expect(boxes[i]!.x + boxes[i]!.width).toBeLessThanOrEqual(f.x + f.width + 1);
    for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i]!, boxes[j]!)).toBe(false);
  }
  // No sideways scroll.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

  const rows = new Set(boxes.map((b) => Math.round((b.y + b.height / 2) / 10)));
  if (width >= 1440) expect(rows.size).toBe(1);
  else if (width >= 1000) expect(rows.size).toBeLessThanOrEqual(2);
});
