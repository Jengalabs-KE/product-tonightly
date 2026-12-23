/**
 * The guest plan page `/p/<code>` in a browser against the REAL API and a real database.
 * (`guest-v2.spec.ts` beside it runs on the local mock; this file does not.)
 *
 * How to run it, from the repo root (the local database stack must be up):
 *   1. A database with every migration, used by nothing else:
 *        TEST_DB_NAME=tonightly_guest_e2e bash apps/api/scripts/test-db.sh
 *   2. Build what the two servers need:
 *        pnpm --filter "@tonightly/api^..." build
 *        pnpm --filter @tonightly/web build
 *   3. From apps/web:
 *        npx playwright test -c "app/(guest)/_e2e/real-api.playwright.config.ts"
 * Settings (all optional): GUEST_REAL_DB_URL (the database of step 1), GUEST_REAL_API_PORT (5183),
 * GUEST_REAL_WEB_PORT (5184), PW_CHROMIUM (path to a Chromium). Ports 5180 to 5189 only.
 *
 * The seed (`apps/api/test/guests/e2e-seed.ts`) makes two new made-up plans on every run, through
 * the API's own handlers: one Simple, one Open, each with two live options and one withdrawn one,
 * and one RSVP plan, which is locked from the start.
 * The link codes exist only in that database, so a page that shows them is talking to the real API.
 */
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { API, apiDir, DB_URL } from "./real-api.playwright.config";

type Seed = {
  simple: { code: string; planId: string };
  open: { code: string; planId: string };
  rsvp: { code: string; planId: string; status: string };
  live: [string, string];
  withdrawn: string;
  organiser: string;
  area: string;
};
type ApiCard = { planId: string; you: { firstName: string; state: string } | null; options: { name: string; mine: string | null; picked: boolean }[] };

let seed: Seed;

test.beforeAll(() => {
  const out = execFileSync("./node_modules/.bin/tsx", ["test/guests/e2e-seed.ts"], {
    cwd: apiDir,
    env: { ...process.env, TEST_DATABASE_URL: DB_URL },
    encoding: "utf8",
  });
  seed = JSON.parse(out.trim().split("\n").pop()!) as Seed;
});

/** What the API itself holds for this browser's guest: read with the token from the page's cookie. */
async function apiCard(context: BrowserContext, code: string): Promise<ApiCard> {
  const cookie = (await context.cookies()).find((c) => c.name === `pgt_${code}`);
  expect(cookie, "the guest token cookie").toBeTruthy();
  expect(cookie!.httpOnly).toBe(true);
  const res = await fetch(`${API}/guest/plans/${code}`, { headers: { "x-guest-token": cookie!.value } });
  expect(res.status).toBe(200);
  return (await res.json()) as ApiCard;
}

const byName = <K extends "mine" | "picked">(card: ApiCard, key: K): Record<string, ApiCard["options"][number][K]> =>
  Object.fromEntries(card.options.map((o) => [o.name, o[key]]));

const noOldPage =async (page: Page) => {
  // Not the outage message and not the earlier phone-and-code page.
  await expect(page.getByTestId("msg-unavailable")).toHaveCount(0);
  await expect(page.getByLabel(/phone/i)).toHaveCount(0);
};

/** A tap is marked before it is saved: leaving while the page still says "Saving" can lose it. */
async function reloadOnceSaved(page: Page) {
  await expect(page.getByText("Saving your answer…")).toHaveCount(0);
  await page.reload();
}

test.describe("guest plan page on the real API", () => {
  test("the API under test is the real one and knows the seeded plans", async () => {
    const res = await fetch(`${API}/guest/plans/${seed.simple.code}`);
    expect(res.status).toBe(200);
    const card = (await res.json()) as ApiCard;
    expect(card.planId).toBe(seed.simple.planId);
    expect(card.you).toBeNull();
    // Options made in one call share a creation time, so the API's order between them is not the
    // organiser's order (it is the same for every guest and member). The checks here go by name.
    expect(card.options.map((o) => o.name).sort()).toEqual([...seed.live].sort());
  });

  test("Simple mode: a stranger sees the plan, joins with one tap, and the pick survives a reload", async ({ page, context }) => {
    const [first, second] = seed.live;
    await page.goto(`/p/${seed.simple.code}`);
    await noOldPage(page);
    await expect(page.getByText(`${seed.organiser}'s plan`)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Dinner");
    await expect(page.getByText(new RegExp(`${seed.area} · \\d+ in so far`))).toBeVisible();
    await expect(page.getByRole("heading", { name: "Which works for you?" })).toBeVisible();
    await expect(page.getByText(new RegExp(`^[AB]\\) ${first}$`))).toBeVisible();
    await expect(page.getByText(new RegExp(`^[AB]\\) ${second}$`))).toBeVisible();
    // The withdrawn option is nowhere: not on the page and not in its source.
    expect(await page.content()).not.toContain(seed.withdrawn);
    await expect(page.getByRole("listitem")).toHaveCount(2);

    // Join and pick in one tap.
    await page.getByRole("button", { name: `I'm in, ${first}` }).click();
    await expect(page.getByTestId("you-are-in")).toBeVisible();
    await expect(page.getByText(`Your pick: ${first}`)).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: `Your pick: ${first}` })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("who-in")).toContainText(seed.organiser);
    expect(byName(await apiCard(context, seed.simple.code), "picked")).toEqual({ [first]: true, [second]: false });

    await reloadOnceSaved(page);
    await expect(page.getByRole("button", { name: `Your pick: ${first}` })).toBeVisible();
    await expect(page.getByTestId("you-are-in")).toHaveCount(0);

    // Change the pick; it is kept too.
    await page.getByRole("button", { name: `I'm in, ${second}` }).click();
    await expect(page.getByRole("button", { name: `Your pick: ${second}` })).toBeVisible();
    await reloadOnceSaved(page);
    await expect(page.getByRole("button", { name: `Your pick: ${second}` })).toBeVisible();
    await expect(page.getByRole("button", { name: `I'm in, ${first}` })).toBeVisible();
    const held = await apiCard(context, seed.simple.code);
    expect(held.you?.state).toBe("in");
    expect(byName(held, "picked")).toEqual({ [first]: false, [second]: true });
    expect(await page.content()).not.toContain(seed.withdrawn);
    await noOldPage(page);
  });

  test("Simple mode: can't make it, then in again", async ({ page, context }) => {
    const [first] = seed.live;
    await page.goto(`/p/${seed.simple.code}`);
    await page.getByRole("button", { name: `I'm in, ${first}` }).click();
    await page.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "I can't make it" }).click();
    await expect(page.getByTestId("you-cant")).toBeVisible();
    await reloadOnceSaved(page);
    await expect(page.getByTestId("you-cant")).toBeVisible();
    expect((await apiCard(context, seed.simple.code)).you?.state).toBe("out");
    await page.getByRole("button", { name: `I'm in, ${first}` }).click();
    await expect(page.getByTestId("you-cant")).toHaveCount(0);
    await expect(page.getByTestId("you-are-in")).toBeVisible();
  });

  test("Open mode: In, Maybe and Pass are saved on each tap and survive a reload", async ({ page, context }) => {
    const [first, second] = seed.live;
    await page.goto(`/p/${seed.open.code}`);
    await noOldPage(page);
    await expect(page.getByRole("heading", { name: "Which places work?" })).toBeVisible();
    expect(await page.content()).not.toContain(seed.withdrawn);
    await expect(page.getByRole("listitem")).toHaveCount(2);
    // Totals are hidden until the guest has voted.
    await expect(page.getByText(/\d+ in · \d+ maybe · \d+ pass/)).toHaveCount(0);

    await page.getByRole("button", { name: `In on ${first}` }).click();
    await expect(page.getByRole("button", { name: `In on ${first}` })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("coming")).toContainText("You're coming");
    await page.getByRole("button", { name: `Maybe on ${second}` }).click();
    await expect(page.getByRole("button", { name: `Maybe on ${second}` })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(/\d+ in · \d+ maybe · \d+ pass/).first()).toBeVisible();

    await reloadOnceSaved(page);
    await expect(page.getByRole("button", { name: `In on ${first}` })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: `Maybe on ${second}` })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("coming")).toContainText("You're coming");

    // A vote is changed in place, and the change is kept.
    await page.getByRole("button", { name: `Pass on ${second}` }).click();
    await expect(page.getByRole("button", { name: `Pass on ${second}` })).toHaveAttribute("aria-pressed", "true");
    await reloadOnceSaved(page);
    await expect(page.getByRole("button", { name: `Pass on ${second}` })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: `Maybe on ${second}` })).toHaveAttribute("aria-pressed", "false");
    expect(byName(await apiCard(context, seed.open.code), "mine")).toEqual({ [first]: "in", [second]: "pass" });
    expect(await page.content()).not.toContain(seed.withdrawn);
  });

  test("Open mode: a guest who only says they are coming is kept as in", async ({ page, context }) => {
    await page.goto(`/p/${seed.open.code}`);
    await page.getByRole("button", { name: "I'm coming" }).click();
    await expect(page.getByTestId("coming")).toContainText("You're coming");
    await reloadOnceSaved(page);
    await expect(page.getByTestId("coming")).toContainText("You're coming");
    expect((await apiCard(context, seed.open.code)).you?.state).toBe("in");
  });

  test("a name typed by the guest is saved", async ({ page, context }) => {
    await page.goto(`/p/${seed.simple.code}`);
    await page.getByRole("button", { name: `I'm in, ${seed.live[0]}` }).click();
    await page.getByLabel(/Add your name/).fill("Zuri");
    await page.getByRole("button", { name: "Done" }).click();
    // The who's-coming line shows three names at most, so the check is the API's record and the
    // name question going away.
    await expect(page.getByTestId("who-in")).toBeVisible();
    await expect(page.getByLabel(/Add your name/)).toHaveCount(0);
    expect((await apiCard(context, seed.simple.code)).you?.firstName).toBe("Zuri");
    await reloadOnceSaved(page);
    await expect(page.getByTestId("who-in")).toBeVisible();
    await expect(page.getByLabel(/Add your name/)).toHaveCount(0);
  });

  test("an RSVP plan (locked from the start): a guest says in, can't, and adds a name", async ({ page, context }) => {
    await page.goto(`/p/${seed.rsvp.code}`);
    await noOldPage(page);
    await expect(page.getByRole("heading", { name: "You're invited." })).toBeVisible();
    await expect(page.getByText(seed.live[0])).toBeVisible();
    await page.getByRole("button", { name: "I'm coming" }).click();
    await expect(page.getByTestId("coming")).toContainText("You're coming");
    await expect(page.locator(".pg-error")).toHaveCount(0);
    await expect(page.getByTestId("who-in")).toContainText(seed.organiser);
    await reloadOnceSaved(page);
    await expect(page.getByTestId("coming")).toContainText("You're coming");
    expect((await apiCard(context, seed.rsvp.code)).you?.state).toBe("in");

    await page.getByLabel(/Add your name/).fill("Baraka");
    await page.getByRole("button", { name: "Save name" }).click();
    await expect(page.getByLabel(/Add your name/)).toHaveCount(0);
    expect((await apiCard(context, seed.rsvp.code)).you?.firstName).toBe("Baraka");

    await page.getByTestId("coming").getByRole("button", { name: "I can't make it" }).click();
    await expect(page.getByTestId("coming")).toContainText("You can't make it");
    await reloadOnceSaved(page);
    await expect(page.getByTestId("coming")).toContainText("You can't make it");
    expect((await apiCard(context, seed.rsvp.code)).you?.state).toBe("out");
  });

  test("an RSVP plan: a guest whose first answer is can't is kept as out", async ({ page, context }) => {
    await page.goto(`/p/${seed.rsvp.code}`);
    await page.getByRole("button", { name: "I can't make it" }).click();
    await expect(page.getByTestId("coming")).toContainText("You can't make it");
    expect((await apiCard(context, seed.rsvp.code)).you?.state).toBe("out");
  });

  test("an unknown code shows the link-gone page",async ({ page }) => {
    const res = await page.goto("/p/NoSuchLink1");
    expect(res!.status()).toBe(200);
    await expect(page.getByTestId("msg-gone")).toBeVisible();
    await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible();
    const html = await page.content();
    for (const s of [...seed.live, seed.withdrawn, seed.organiser]) expect(html).not.toContain(s);
    await noOldPage(page);
  });

  test("a wrong token shows the message and no plan data; starting again opens the plan", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: `pgt_${seed.simple.code}`, value: "gst_not-a-real-token-0000000000", url: baseURL! }]);
    await page.goto(`/p/${seed.simple.code}`);
    await expect(page.getByTestId("msg-bad_token")).toBeVisible();
    expect(await page.content()).not.toContain(seed.live[0]);
    await page.getByRole("button", { name: "Start again as a new guest" }).click();
    await expect(page.getByRole("heading", { name: "Which works for you?" })).toBeVisible();
  });
});
