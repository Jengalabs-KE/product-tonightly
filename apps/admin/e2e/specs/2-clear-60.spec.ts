import { expect, test } from "@playwright/test";
import { signIn } from "../support.ts";

/**
 * B21 done line: "a curator can clear 60 fixture items in an hour". An hour for 60 items is a
 * minute each; the console must not be what slows the curator down. This walks the curator
 * through 60 items from the keyboard (approve, or reject the risky ones with a preset reason),
 * and checks the console's own time per item leaves the curator well over 50 seconds to read.
 */
const RISKY = ["payment_to_personal_number", "children", "private_party_like", "age_18_imagery", "free_at_new_venue", "paid_business_event_unknown_organiser"];

test("a curator clears 60 queue items from the keyboard, well inside an hour", async ({ page }) => {
  test.setTimeout(15 * 60_000);
  await signIn(page, "curator");
  await page.goto("/queue");
  const open = await page.getByTestId("queue-row").count();
  expect(open, "the demo queue has at least 60 open items (run the seed)").toBeGreaterThanOrEqual(60);
  await page.getByTestId("start").click();
  const bench = page.getByTestId("queue-bench");
  const started = Date.now();
  const perItem: number[] = [];
  let approved = 0;
  let rejected = 0;

  for (let i = 0; i < 60; i++) {
    await expect(bench).toHaveAttribute("data-ready", "1");
    const t0 = Date.now();
    const current = await bench.getAttribute("data-item");
    const reasons = await page.locator("[data-reason]").evaluateAll((els) => els.map((e) => e.getAttribute("data-reason")));
    if (reasons.some((r) => r && RISKY.includes(r))) {
      await page.keyboard.press("r");
      await page.keyboard.press("6"); // "Not suitable (children or explicit content)"
      await expect(page.getByTestId("reason")).toHaveValue(/Not suitable/);
      await page.keyboard.press("Control+Enter");
      rejected++;
    } else {
      await page.keyboard.press("a");
      approved++;
    }
    // Wait until the decision is saved and the next item (or the empty queue) is on screen.
    await page.waitForURL((u) => u.pathname !== `/queue/${current}`, { timeout: 15_000 });
    if (i < 59) await expect(bench).not.toHaveAttribute("data-item", current ?? "", { timeout: 15_000 });
    perItem.push(Date.now() - t0);
  }

  const total = Date.now() - started;
  const worst = Math.max(...perItem);
  const median = [...perItem].sort((a, b) => a - b)[30]!;
  console.log(`60 items: ${approved} approved, ${rejected} rejected; console time ${(total / 1000).toFixed(1)} s in all, median ${median} ms, worst ${worst} ms per item.`);
  // The console's share of an hour for 60 items: under 10 seconds an item leaves 50 to read.
  expect(median).toBeLessThan(10_000);
  expect(total).toBeLessThan(10 * 60_000);

  // All 60 are decided and logged.
  await page.goto("/queue");
  expect(await page.getByTestId("queue-row").count()).toBe(open - 60);
});
