import { expect, test } from "@playwright/test";
import { buildWorld, personId } from "@tonightly/fixtures";
import { nav, signIn } from "../support.ts";

/**
 * Flow F-11, admin verification (docs/product/11; steps from tests/e2e/flows.ts):
 *   1. The queue sorts by urgency: events in the next 48 hours first
 *   2. An item shows the source on the left and fields on the right, evidence highlighted
 *   3. Approve, edit, merge or reject with a reason
 *   4. Posters that ask for payment to a personal number, show children or look like a private
 *      party are queued, never auto-published
 *   5. Takedowns show a visible 24-hour countdown
 *   6. Each staff role sees only its screens; a member is refused
 * Plus the B21 done line: every admin action is logged.
 */
test.describe.configure({ mode: "serial" });

test("1. the queue puts events in the next 48 hours first", async ({ page }) => {
  await signIn(page, "curator");
  await expect(page.getByTestId("who")).toContainText("curator");
  await page.goto("/queue");
  const flags = await page.getByTestId("queue-row").evaluateAll((rows) => rows.map((r) => r.getAttribute("data-urgent")));
  expect(flags.length).toBeGreaterThanOrEqual(60);
  const firstCalm = flags.indexOf("0");
  expect(firstCalm).toBeGreaterThan(0);
  expect(flags.slice(firstCalm)).not.toContain("1");
});

test("2. an item shows the source on the left and the fields on the right, evidence highlighted", async ({ page }) => {
  await signIn(page, "curator");
  await page.goto("/queue");
  await page.getByTestId("start").click();
  const bench = page.getByTestId("queue-bench");
  await expect(bench).toBeVisible();
  const source = page.getByRole("region", { name: "Source" });
  const fields = page.getByRole("region", { name: "Fields" });
  const sb = await source.boundingBox();
  const fb = await fields.boundingBox();
  expect(sb && fb && sb.x < fb.x).toBe(true);
  await expect(source.locator("mark[data-field]").first()).toBeVisible();
  const field = await source.locator("mark[data-field]").first().getAttribute("data-field");
  await fields.locator(`tr[data-field="${field}"]`).hover();
  await expect(source.locator(`mark[data-field="${field}"]`).first()).toHaveClass(/active/);
  await expect(page.getByTestId("urgent")).toBeVisible();
});

test("3. approve, edit, merge and reject with a reason, from the keyboard", async ({ page }) => {
  await signIn(page, "curator");
  await page.goto("/queue");
  await page.getByTestId("start").click();
  const bench = page.getByTestId("queue-bench");

  const step = async (keys: () => Promise<void>) => {
    await expect(bench).toHaveAttribute("data-ready", "1");
    const before = await bench.getAttribute("data-item");
    await keys();
    await expect(bench).not.toHaveAttribute("data-item", before ?? "");
    return before!;
  };

  // Approve.
  const approved = await step(() => page.keyboard.press("a"));

  // Edit, then save and publish.
  const edited = await step(async () => {
    await page.keyboard.press("e");
    const title = page.getByLabel("Edit title");
    await title.fill("Corrected title (e2e)");
    await page.keyboard.press("Control+Enter");
  });

  // Reject with a preset reason.
  const rejected = await step(async () => {
    await page.keyboard.press("r");
    await page.getByTestId("reason").fill("Wrong or unclear date");
    await page.keyboard.press("Control+Enter");
  });

  // Merge: find an item that has a possible duplicate.
  await page.goto("/queue");
  const dupRow = page.getByTestId("queue-row").filter({ hasText: /./ });
  let merged: string | null = null;
  for (const href of await dupRow.locator("a").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")))) {
    if (!href?.startsWith("/queue/")) continue;
    await page.goto(href);
    if (await page.getByText("Possible duplicate").isVisible()) {
      merged = await step(async () => {
        await page.keyboard.press("m");
        await page.keyboard.press("Control+Enter");
      });
      break;
    }
  }
  expect(merged).not.toBeNull();

  for (const [id, decision] of [[approved, "published"], [edited, "published with changes"], [rejected, "rejected"], [merged!, "merged"]] as const) {
    await page.goto(`/queue/${id}`);
    await expect(page.getByText(`Decided: ${decision}`, { exact: true })).toBeVisible();
  }

  // A reject without a reason is refused.
  const decidedPath = new URL(page.url()).pathname;
  await page.getByRole("link", { name: /Next open item/ }).click();
  await page.waitForURL((u) => u.pathname !== decidedPath);
  await expect(page.getByTestId("actions")).toBeVisible();
  await expect(page.getByTestId("queue-bench")).toHaveAttribute("data-ready", "1");
  await page.keyboard.press("r");
  await expect(page.getByTestId("confirm-decision")).toBeDisabled();
});

test("4. risky posters wait for a person and are never published on their own", async ({ page }) => {
  await signIn(page, "curator");
  for (const reason of ["payment_to_personal_number", "children", "private_party_like"]) {
    await page.goto(`/queue?reason=${reason}`);
    const rows = page.getByTestId("queue-row");
    await expect(rows.first()).toBeVisible();
    await rows.first().locator("a").first().click();
    await expect(page.getByTestId("always-human")).toContainText("Never published automatically");
    await expect(page.locator(`[data-reason="${reason}"]`)).toBeVisible();
    const title = (await page.getByRole("heading", { level: 1 }).textContent())!;
    await page.goto(`/events?q=${encodeURIComponent(title)}&listing=live`);
    await expect(page.getByText("No events match.")).toBeVisible();
  }
});

test("5. takedowns show a visible 24-hour countdown", async ({ page }) => {
  await signIn(page, "curator");
  await page.goto("/takedowns");
  const rows = page.getByTestId("takedown-row");
  await expect(rows).toHaveCount(4);
  const clocks = page.getByTestId("takedown-clock");
  await expect(clocks.first()).toHaveText(/Overdue by|left/);
  await expect(page.getByTestId("takedown-row").filter({ hasText: "Legal notice" }).getByTestId("takedown-clock")).toContainText("tell the founder now");
  await expect(page.getByTestId("takedown-row").filter({ hasText: "Wrong phone number" }).getByTestId("takedown-clock")).toContainText("Overdue");
  // Hide first on the verified venue's request: the clock stops at "hidden", the listing leaves the app.
  await page.getByTestId("takedown-row").filter({ hasText: "Please remove an old event" }).getByRole("link").click();
  await page.waitForURL(/\/takedowns\/[0-9a-f-]{36}/);
  await expect(page.getByTestId("takedown-clock")).toContainText("left");
  await page.getByTestId("takedown-act").getByLabel("Action").selectOption("hide");
  await page.getByTestId("takedown-act").getByRole("button", { name: "Hide now" }).click();
  await expect(page.getByTestId("takedown-act").getByRole("status")).toHaveText("Done.");
  await expect(page.locator(".badge", { hasText: "hidden" }).first()).toBeVisible();
  // Nothing is chosen for the next press.
  await expect(page.getByTestId("takedown-act").getByLabel("Action")).toHaveValue("");
});

test("5b. a wrong listing is swapped while the request stays open; Remove asks for a reason and a yes", async ({ page }) => {
  await signIn(page, "curator");
  await page.goto("/takedowns");
  await page.getByTestId("takedown-row").filter({ hasText: "Stop reading our page" }).getByRole("link").click();
  await page.waitForURL(/\/takedowns\/[0-9a-f-]{36}/);
  const url = page.url();
  const picker = page.getByTestId("target-picker");
  const act = page.getByTestId("takedown-act");
  const find = async (name: string) => {
    await page.goto(`${url}?q=${encodeURIComponent(name)}`);
    await picker.locator("label", { hasText: name }).first().getByRole("checkbox").check();
  };
  await find("Baobab Bakery");
  await page.getByTestId("save-targets").click();
  await expect(picker).toContainText("Listings saved.");
  await act.getByLabel("Action").selectOption("hide");
  await act.getByRole("button", { name: "Hide now" }).click();
  await expect(act.getByRole("status")).toHaveText("Done.");

  await find("Acacia Oven");
  await picker.locator("label", { hasText: "Baobab Bakery" }).getByRole("checkbox").uncheck();
  await page.getByTestId("save-targets").click();
  await expect(picker).toContainText("The one you took off is shown again.");
  await page.goto(url);
  await expect(picker).toContainText("Acacia Oven (hidden)");
  await expect(picker).not.toContainText("Baobab Bakery");

  // Nothing chosen: nothing sent. Remove without a reason: nothing sent. A "no" to the question: nothing sent.
  await act.getByRole("button", { name: "Confirm" }).click();
  await act.getByLabel("Action").selectOption("remove");
  await act.getByRole("button", { name: "Remove for good" }).click();
  await act.getByLabel(/^Reason/).fill("The venue asked us to");
  page.once("dialog", (d) => void d.dismiss());
  await act.getByRole("button", { name: "Remove for good" }).click();
  await page.reload();
  await expect(picker).toContainText("Acacia Oven (hidden)");

  await act.getByLabel("Action").selectOption("remove");
  await act.getByLabel(/^Reason/).fill("The venue asked us to");
  await page.screenshot({ path: test.info().outputPath("remove.png"), fullPage: true });
  page.once("dialog", (d) => void d.accept());
  await act.getByRole("button", { name: "Remove for good" }).click();
  await expect(page.getByText("removed: The venue asked us to")).toBeVisible();
});

const EXPECTED: Record<string, string[]> = {
  curator: ["home", "queue", "trending", "editorial", "categories", "places", "events", "claims", "takedowns", "quality", "sources"],
  moderator: ["home", "moderation"],
  ops: ["home", "queue", "trending", "categories", "places", "events", "claims", "takedowns", "agents", "advisories", "bookings", "quality", "cost", "sources", "weekly", "activity"],
  founder: ["home", "queue", "trending", "editorial", "categories", "places", "events", "claims", "moderation", "takedowns", "agents", "advisories", "bookings", "quality", "cost", "sources", "weekly", "activity", "testers", "staff"],
};
const PATHS: Record<string, string> = {
  queue: "/queue", trending: "/trending", editorial: "/editorial", categories: "/categories", places: "/places", events: "/events",
  claims: "/claims", moderation: "/moderation", takedowns: "/takedowns", agents: "/agents", advisories: "/advisories", bookings: "/bookings",
  quality: "/quality", cost: "/cost", sources: "/sources", weekly: "/weekly", activity: "/activity", testers: "/testers", staff: "/staff",
};

for (const role of ["curator", "moderator", "ops", "founder"] as const) {
  test(`6. ${role} sees only their screens, and the others are not there`, async ({ page }) => {
    await signIn(page, role);
    const shown = await nav(page).locator("a[data-screen]").evaluateAll((as) => as.map((a) => a.getAttribute("data-screen")));
    expect(shown).toEqual(EXPECTED[role]);
    for (const [screen, path] of Object.entries(PATHS)) {
      const res = await page.goto(path);
      if (EXPECTED[role]!.includes(screen)) {
        expect(res?.status(), `${role} opens ${path}`).toBe(200);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      } else {
        expect(res?.status(), `${role} is kept out of ${path}`).toBe(404);
        await expect(page.getByText("your role cannot open it")).toBeVisible();
      }
    }
  });
}

test("6. a member without a staff role is refused", async ({ page }) => {
  await signIn(page, "member");
  await page.goto("/");
  await expect(page).toHaveURL(/\/refused/);
  await expect(page.getByTestId("refused")).toContainText("no staff role");
  const res = await page.goto("/queue");
  await expect(page).toHaveURL(/\/refused/);
  expect(res?.status()).toBe(200);
  await expect(page.getByTestId("queue-table")).toHaveCount(0);
});

test("every admin action above is in the activity log, with who did it", async ({ page }) => {
  await signIn(page, "founder");
  await page.goto("/activity?action=admin.");
  const log = page.getByTestId("activity");
  for (const action of ["admin.queue.decide", "admin.takedown.hide"]) {
    await expect(log.locator("tr", { hasText: action }).first()).toBeVisible();
  }
  await expect(log.locator("tr", { hasText: "admin.queue.decide" }).first()).toContainText("Rehema");
});

test("no sensitive profile data is shown: no person's phone, email, date of birth or allergies on any screen", async ({ page }) => {
  const world = buildWorld();
  const keys = ["rehema", "tom", "wairimu", "jabari", "amani", "wanjiru", "otieno", "achieng"];
  const people = keys.map((k) => world.tables.users.find((u) => u.id === personId(k))!);
  const secrets = people.flatMap((p) => {
    const s = world.tables.user_sensitive.find((x) => x.user_id === p.id);
    return [p.phone, p.phone.replace(/^\+254/, "0"), `${p.fixture_key}@staff.tonightly.test`, s?.date_of_birth ?? "", ...(s?.allergies ?? [])].filter((x) => x.length > 3);
  });
  await signIn(page, "founder");
  const leaks: string[] = [];
  const pages = ["/", ...Object.values(PATHS), "/staff", "/moderation", "/claims", "/bookings"];
  for (const path of pages) {
    await page.goto(path);
    const text = await page.locator("main").innerText();
    for (const s of secrets) if (text.includes(s)) leaks.push(`${path}: ${s}`);
  }
  expect(leaks).toEqual([]);
});
