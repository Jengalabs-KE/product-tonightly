import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { signIn } from "./support.ts";
import { DB, FRESH_VENUES, STALE_VENUE, UNCHECKED_VENUE } from "./collections-setup.ts";

/**
 * The curator's publish flow, from a cold start:
 *   1. the founder loads the 12 collections' rules from collections.toml
 *   2. the curator starts "New this month" and tries venues: an unchecked one and a stale one are
 *      refused with their reason, checked ones go in only with each by-hand rule ticked
 *   3. with 4 of at least 5 venues, Publish stays off and says why; with 5 it publishes
 *   4. a role without the curator role cannot open the screen; the curator unpublishes with a reason
 * and, after each write, the database shows the publish date and the audit rows.
 */
test.describe.configure({ mode: "serial" });

const SLUG = "new-this-month";

async function sql<T = Record<string, unknown>>(text: string, values: unknown[] = []): Promise<T[]> {
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  try {
    return (await c.query(text, values)).rows as T[];
  } finally {
    await c.end();
  }
}

async function openCollection(page: Page) {
  await page.goto("/collections");
  await page.getByTestId("collection-row").and(page.locator(`[data-slug="${SLUG}"]`)).getByRole("link").first().click();
<<<<<<< HEAD
  // The first visit compiles the page in `pnpm dev`; on a busy server that takes longer than 5 s.
  await expect(page.getByTestId("collection-title")).toBeVisible({ timeout: 45_000 });
=======
  await expect(page.getByTestId("collection-title")).toBeVisible();
>>>>>>> origin/main
}

async function search(page: Page, text: string) {
  await page.getByLabel("Search by name").fill(text);
  await page.getByRole("button", { name: "Search" }).click();
  await page.waitForURL(/q=/);
}

async function addFresh(page: Page, name: string) {
  await search(page, name);
  const row = page.getByTestId("candidate").filter({ hasText: name });
  await expect(row).toHaveAttribute("data-eligible", "1");
  await row.locator("summary").click();
  const boxes = row.locator('input[name="confirmed"]');
  const n = await boxes.count();
  for (let i = 0; i < n; i++) await boxes.nth(i).check();
  await row.getByRole("button", { name: "Add", exact: true }).click();
  // The venue leaves the candidates and shows up in the list once the page has refreshed.
  await expect(page.getByTestId("member").filter({ hasText: name })).toBeVisible();
}

test("1. the founder loads the rules of the 12 collections", async ({ page }) => {
  await signIn(page, "founder");
  await page.goto("/collections");
  page.once("dialog", (d) => void d.accept());
<<<<<<< HEAD
  const clickedAt = new Date(Date.now() - 2_000);
  await page.getByTestId("load-rules").getByRole("button").click();
  await expect(page.getByTestId("collection-row")).toHaveCount(12);
  await expect(page.getByTestId("collection-row").and(page.locator(`[data-slug="${SLUG}"]`))).toContainText("New this month");
  // The 12 rows can already be on screen from an earlier load, so wait for this click's audit row.
  await expect
    .poll(async () => (await sql(`select 1 from public.audit_log where action = 'admin.collection.define' and created_at > $1`, [clickedAt])).length, { timeout: 15_000 })
    .toBeGreaterThan(0);
=======
  await page.getByTestId("load-rules").getByRole("button").click();
  await expect(page.getByTestId("collection-row")).toHaveCount(12);
  await expect(page.getByTestId("collection-row").and(page.locator(`[data-slug="${SLUG}"]`))).toContainText("New this month");
  const log = await sql(`select 1 from public.audit_log where action = 'admin.collection.define' and created_at > now() - interval '5 minutes'`);
  expect(log.length).toBeGreaterThan(0);
>>>>>>> origin/main
});

test("2. the curator starts the collection; unchecked and stale venues are refused with their reason", async ({ page }) => {
  await signIn(page, "curator");
  await page.goto("/collections");
  const row = page.getByTestId("collection-row").and(page.locator(`[data-slug="${SLUG}"]`));
  await expect(row).toContainText("Not started");
  await row.getByRole("button", { name: "Start" }).click();
  await expect(row).toContainText("Not published");
  await openCollection(page);
  await expect(page.getByTestId("state")).toHaveText("Not published");

  await search(page, UNCHECKED_VENUE);
  const unchecked = page.getByTestId("candidate").filter({ hasText: UNCHECKED_VENUE });
  await expect(unchecked).toHaveAttribute("data-eligible", "0");
  await expect(unchecked.getByTestId("refusal")).toContainText("no person has checked it yet");

  await search(page, STALE_VENUE);
  const stale = page.getByTestId("candidate").filter({ hasText: STALE_VENUE });
  await expect(stale).toHaveAttribute("data-eligible", "0");
  await expect(stale.getByTestId("refusal")).toContainText("this collection needs a check within 14 days");
});

test("3. a checked venue goes in only with every by-hand rule ticked; below the minimum, Publish stays off", async ({ page }) => {
  await signIn(page, "curator");
  await openCollection(page);
  await search(page, FRESH_VENUES[0]!);
  const first = page.getByTestId("candidate").filter({ hasText: FRESH_VENUES[0]! });
  await first.locator("summary").click();
  await first.getByRole("button", { name: "Add", exact: true }).click();
  await expect(first.getByRole("alert")).toContainText("confirm each rule you checked by hand");

  await addFresh(page, FRESH_VENUES[0]!);
  for (const name of FRESH_VENUES.slice(1, 4)) await addFresh(page, name);
  await page.goto(page.url().split("?")[0]!);
  await expect(page.getByTestId("count")).toContainText("4 of 5–12");
  await expect(page.getByTestId("blockers")).toContainText("4 of at least 5 venues");
  await expect(page.getByTestId("publish").getByRole("button", { name: "Publish" })).toBeDisabled();
  const rows = await sql(`select published, published_at from public.curated_collections where slug = $1`, [SLUG]);
  expect(rows[0]).toMatchObject({ published: false, published_at: null });
});

test("4. at five venues the curator publishes: the date is written, the audit row is there", async ({ page }) => {
  await signIn(page, "curator");
  await openCollection(page);
  await addFresh(page, FRESH_VENUES[4]!);
  await page.goto(page.url().split("?")[0]!);
  await expect(page.getByTestId("count")).toContainText("5 of 5–12");
  await expect(page.getByTestId("preview")).toContainText("Draft: not shown to anyone yet");
  const publish = page.getByTestId("publish").getByRole("button", { name: "Publish" });
  await expect(publish).toBeEnabled();
  await publish.click();
  await expect(page.getByTestId("state")).toContainText("Live since");
  await expect(page.getByTestId("preview")).toContainText("Live");

  const row = (await sql<{ published: boolean; published_at: string; id: string }>(`select id, published, published_at from public.curated_collections where slug = $1`, [SLUG]))[0]!;
  expect(row.published).toBe(true);
  expect(Date.now() - new Date(row.published_at).getTime()).toBeLessThan(5 * 60_000);
  const audit = await sql(`select detail from public.audit_log where action = 'admin.collection.publish' and target_id = $1`, [row.id]);
  expect(audit).toHaveLength(1);
});

test("5. staff without the curator role cannot open the screen; the curator unpublishes with a reason", async ({ page }) => {
  for (const who of ["ops", "moderator"] as const) {
    await signIn(page, who);
    const res = await page.goto("/collections");
    expect(res?.status(), `${who} gets no collections screen`).toBe(404);
  }
  await signIn(page, "curator");
  await openCollection(page);
  await page.getByLabel("Reason", { exact: true }).fill("Checking the unpublish button");
  await page.getByRole("button", { name: "Unpublish" }).click();
  await expect(page.getByTestId("state")).toHaveText("Not published");
  const row = (await sql<{ published: boolean; published_at: string | null; id: string }>(`select id, published, published_at from public.curated_collections where slug = $1`, [SLUG]))[0]!;
  expect(row).toMatchObject({ published: false, published_at: null });
  const audit = await sql<{ detail: { reason: string } }>(`select detail from public.audit_log where action = 'admin.collection.unpublish' and target_id = $1`, [row.id]);
  expect(audit).toHaveLength(1);
  expect(audit[0]!.detail.reason).toBe("Checking the unpublish button");
});
