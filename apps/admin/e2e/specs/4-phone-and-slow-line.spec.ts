import { expect, test } from "@playwright/test";
import { signIn } from "../support.ts";

/**
 * pwalk14, N7, N12, N14, N35 and N36, in a browser: every screen fits a phone, a slow line shows that
 * something is coming, "e" starts typing, and hours and a wrong phone number are answered in words.
 */
test.describe.configure({ mode: "serial" });

const SCREENS = [
  "/", "/queue", "/trending", "/editorial", "/categories", "/places?q=a", "/events", "/events/series", "/claims", "/moderation", "/takedowns", "/agents",
  "/advisories", "/bookings", "/quality", "/quality/sources", "/cost", "/sources", "/weekly", "/activity", "/testers", "/staff", "/collections",
];

test("every screen fits a phone 390 wide, with its buttons on it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "founder");
  const wide: string[] = [];
  const look = async (path: string) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    // Past the right edge: the page itself, or a button that no scrolling box holds.
    const over = await page.evaluate(() => {
      const outside = [...document.querySelectorAll("button, .button")].filter((b) => !b.closest("table, .table-scroll") && b.getBoundingClientRect().right > 391);
      return { width: document.documentElement.scrollWidth, buttons: outside.length };
    });
    if (over.width > 390 || over.buttons) wide.push(`${path}: ${over.width} wide, ${over.buttons} buttons off it`);
  };
  for (const path of SCREENS) await look(path);
  // And one of each page about a single thing.
  for (const [list, start] of [["/queue", "/queue/"], ["/places?q=a", "/places/"], ["/events", "/events/"], ["/takedowns", "/takedowns/"], ["/claims", "/claims/"]] as const) {
    await page.goto(list);
    const hrefs = await page.locator("main table a").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
    const one = hrefs.find((h) => h.startsWith(start) && !h.includes("series"));
    if (one) await look(one);
  }
  expect(wide).toEqual([]);
});

test("a click on a slow line shows that the page is coming, and the sign goes when it is here", async ({ page }) => {
  await signIn(page, "curator");
  await page.goto("/queue");
  await page.route(/\/places(\?|$)/, async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await expect(page.getByTestId("loading")).toHaveCount(0);
  await page.locator('a[data-screen="places"]').click();
  await expect(page.getByTestId("loading")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Places" })).toBeVisible();
  await expect(page.getByTestId("loading")).toHaveCount(0);
});

test("e starts typing in the first box of a queue item", async ({ page }) => {
  await signIn(page, "curator");
  await page.goto("/queue");
  await page.getByTestId("start").click();
  await expect(page.getByTestId("queue-bench")).toHaveAttribute("data-ready", "1");
  // The first box holds the name (an event's title). The boxes come with the key, so read it as shown before.
  const before = await page.locator('table.fields tr:is([data-field="name"], [data-field="title"]) td > span').first().innerText();
  await page.keyboard.press("e");
  const first = page.locator("table.fields input").first();
  await expect(first).toBeFocused();
  await expect(first).toHaveValue(before);
});

test("a wrong phone number is refused in words; hours typed as lines are saved", async ({ page }) => {
  await signIn(page, "curator");
  await page.goto("/places?q=a&listing=live");
  await page.locator("main table a").first().click();
  const form = page.getByTestId("place-edit");
  await form.getByLabel("Phone (business)").fill("abc");
  await form.getByRole("button", { name: "Save corrections" }).click();
  await expect(form.getByRole("alert")).toHaveText("Phone: give a phone number, such as +254 700 000000.");
  await form.getByLabel("Phone (business)").fill("");
  await form.getByLabel("Opening hours").fill("Mon-Thu 09:00-17:00\nFri-Sat 12:00-15:00, 18:00-02:00\nSun closed");
  await form.getByRole("button", { name: "Save corrections" }).click();
  await expect(form.getByRole("status")).toHaveText("Done.");
  await page.reload();
  await expect(page.getByTestId("place-edit").getByLabel("Opening hours")).toHaveAttribute("placeholder", /Fri 12:00-15:00, 18:00-02:00\nSat/);
  await expect(page.getByText("Changed: opening hours").first()).toBeVisible();
});

test("after a code is asked for, another email can be used", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Work email").fill("nobody@staff.tonightly.test");
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.getByRole("button", { name: "Send again" })).toBeVisible();
  await page.getByRole("button", { name: "Use another email" }).click();
  await expect(page.getByLabel("Work email")).toBeVisible();
});
