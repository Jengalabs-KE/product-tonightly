import { expect, test } from "@playwright/test";
import pg from "pg";
import { latestCode, signIn, STAFF } from "../support.ts";

/** pxwalk14 round 1, majors 1 and 2: the two answers that did not stay on the screen. Made-up rows only. */
const DB_URL = process.env.ADMIN_TEST_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54422/postgres";

test("after a wrong code, another email gets its own code and signs in", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Work email").fill(STAFF.moderator);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await page.getByLabel("Code from the email").fill("000000");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That code is wrong or has expired." })).toBeVisible();

  await page.waitForTimeout(1_100); // the local service sends one address one email a second
  await page.getByRole("button", { name: "Send again" }).click();
  await expect(page.getByRole("status")).toContainText("an email is on its way");
  await expect(page.getByText("That code is wrong")).toHaveCount(0);

  await page.getByRole("button", { name: "Use another email" }).click();
  await page.getByLabel("Work email").fill(STAFF.curator);
  const since = Date.now();
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.getByText(`Code sent to ${STAFF.curator}.`)).toBeVisible();
  await expect(page.getByText("That code is wrong")).toHaveCount(0);
  await page.getByLabel("Code from the email").fill(await latestCode(STAFF.curator, since));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("navigation", { name: "Screens" })).toBeVisible();
});

test("the second of two people who sort a place reads so, until they go on", async ({ browser }) => {
  const db = new pg.Client({ connectionString: DB_URL });
  await db.connect();
  const { rows } = await db.query<{ id: string }>("select id from public.places where listing_status = 'live' order by id limit 2");
  const [place, other] = [rows[0]!.id, rows[1]!.id];
  const before = (await db.query("select * from public.place_kinds where place_id = any ($1)", [[place, other]])).rows;
  expect(before, "the two places are not sorted yet (a fresh local database)").toEqual([]);
  const people = await Promise.all([browser.newContext(), browser.newContext()]);
  try {
    for (const id of [place, other]) await db.query("select private.place_kind_record($1, 'review', 'model', 0.4, 'e2e', '{}', 'lounge')", [id]);
    const [first, second] = [await people[0].newPage(), await people[1].newPage()];
    await signIn(first, "curator");
    await signIn(second, "ops");
    for (const p of [first, second]) await p.goto("/categories");
    const row = (p: typeof first, id: string) => p.getByTestId("category-row").filter({ has: p.locator(`a[href="/places/${id}"]`) });

    await row(first, place).getByTestId("kind-accept").getByRole("button").click();
    await expect(first.getByTestId("kind-saved")).toBeVisible();

    const pick = row(second, place).getByTestId("kind-pick");
    await pick.getByLabel("Kind").selectOption("bar");
    await pick.getByRole("button", { name: "Save" }).click();
    const told = second.getByText("Someone else has sorted this place already.");
    await expect(told).toBeVisible();
    await second.waitForTimeout(2_000); // before, the message was gone in under a tenth of a second
    await expect(told).toBeVisible();

    // Going on: the next save refreshes the list, and the first choice stands.
    await row(second, other).getByTestId("kind-accept").getByRole("button").click();
    await expect(second.getByTestId("kind-saved")).toBeVisible();
    await expect(row(second, place)).toHaveCount(0);
    expect((await db.query("select kind from public.place_kinds where place_id = $1", [place])).rows).toEqual([{ kind: "lounge" }]);
  } finally {
    await db.query("delete from public.place_kinds where place_id = any ($1)", [[place, other]]);
    await db.end();
    for (const p of people) await p.close();
  }
});
