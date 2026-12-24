import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { nav, signIn } from "../support.ts";

/** pwfix-staffadd: a new person, added by work email, signs in through the real email; ops then reads names in the log. */
test("the founder adds a curator by work email; they get in, and ops sees who did it", async ({ page }) => {
  const email = `zuri-${randomUUID().slice(0, 8)}@staff.tonightly.test`;

  // Before: the address opens nothing, and no account is made by asking.
  await page.goto("/sign-in");
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.getByText("an email is on its way")).toBeVisible();

  await signIn(page, "founder");
  await page.goto("/staff");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("First name").fill("Zuri");
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Add to staff" }).click();
  await expect(page.getByRole("status")).toHaveText("Done.");
  const row = page.getByRole("row").filter({ hasText: "Zuri" }).last();
  await expect(row).toContainText("curator");

  // Only the role that was given: her screens, not the Staff page.
  await signIn(page, { email });
  await expect(nav(page)).toBeVisible();
  await page.goto("/staff");
  await expect(page.getByRole("heading", { name: "Staff" })).toHaveCount(0);

  await signIn(page, "ops");
  await page.goto("/activity?action=admin.staff.add");
  await expect(page.getByTestId("activity").getByRole("row").nth(1)).toContainText("Jabari");

  // Taken off staff again: out at the next page.
  await signIn(page, "founder");
  await page.goto("/staff");
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("row").filter({ hasText: "Zuri" }).last().getByRole("button", { name: "Remove role" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Zuri" })).toHaveCount(0);
  await page.context().clearCookies();
});
