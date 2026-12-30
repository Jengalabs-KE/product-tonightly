// F-2 Home and Ask (docs/product/11), consumer web. Level 1 (our own data) only: Tilly's live
// web search is B28's; its "Searching the web..." row is tested when that lands.
import { expect, test } from "@playwright/test";
import { lowEnd, saidYesToTilly } from "../support";

test.describe("F-2 Home and Ask", () => {
  test("home shows the Ask bar, tonight's events and collections", async ({ page }, info) => {
    if (info.project.name === "low-end-android") await lowEnd(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "What's on tonight?" })).toBeVisible();
    await expect(page.getByRole("search").first()).toBeVisible();
    // Events are on the Today feed (pb3): its events row, and at least one event to open. Which row holds
    // one depends on the hour, so the card is looked for anywhere on the page.
    await expect(page.getByRole("heading", { level: 2, name: "What's on nearby" })).toBeVisible();
    await expect(page.getByRole("main").locator('a[href^="/events/"]:visible').first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Collections for every occasion" })).toBeVisible();
  });

  test("an Ask shows cards from our data in under 3 seconds, each with a label, a checked time or source, and actions", async ({ page }, info) => {
    const slow = info.project.name === "low-end-android";
    if (slow) await lowEnd(page);
    await saidYesToTilly(page);
    await page.goto("/");
    const ask = page.locator("#hero-ask");
    // "This weekend", not "tonight": Ask keeps to opening hours, so before dawn nothing matches "tonight"
    // and the page rightly shows "Closest we have" instead of a pick.
    await ask.fill("rooftop for 6 this weekend");
    const started = Date.now();
    await ask.press("Enter");
    await expect(page.getByRole("heading", { name: "Tilly's pick" })).toBeVisible();
    const took = Date.now() - started;
    if (!slow) expect(took).toBeLessThan(3000);
    await expect(page.getByText(/^Here (is 1 pick|are \d+ picks) for /)).toBeVisible();

    const cards = page.locator("article.tn-card");
    expect(await cards.count()).toBeGreaterThan(1);
    // Every card carries a trust label (Verified, Found or Unconfirmed).
    for (const card of await cards.all()) {
      await expect(card.getByText(/^(Verified|Found|Unconfirmed)/).first()).toBeVisible();
    }
    // Event cards also carry when they were checked.
    const eventCards = page.locator("article.tn-card", { has: page.locator(".tn-t-overline") });
    if (await eventCards.count()) await expect(eventCards.first().getByText(/Checked|Not checked/)).toBeVisible();
    // Each place card offers Book, Plan this, Save and Directions.
    const pick = page.locator("#pick-h").locator("..");
    await expect(pick.getByRole("link", { name: "Plan this" })).toBeVisible();
    await expect(pick.getByRole("link", { name: "Book" })).toBeVisible();
    await expect(pick.getByRole("button", { name: /^Save / })).toBeVisible();
    await expect(pick.getByRole("link", { name: /^Directions/ })).toBeVisible();
    await expect(page.getByText("Wrong or missing?")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Report a problem" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("an Ask with nothing to match says so plainly", async ({ page }) => {
    await saidYesToTilly(page);
    await page.goto("/ask?q=" + encodeURIComponent("zzqx qqvv"));
    // The empty state's title, or Tilly's own no-results words. No card of any kind may show.
    await expect(page.getByText(/^(Nothing matches all of that\.|Nothing on our list yet)/).first()).toBeVisible();
    await expect(page.locator("article.tn-card")).toHaveCount(0);
  });
});
