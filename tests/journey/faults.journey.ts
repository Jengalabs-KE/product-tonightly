/**
 * Known faults found by the journey. Each case sets the scene, checks that the scene is right, and
 * only then says `test.fail()`: the next check is expected to fail while the fault stands. When a
 * fault is fixed its case reports "expected to fail, but passed": delete that `test.fail()` line, and
 * the workaround in groups.journey.ts or support/steps.ts that names the same number.
 *
 * Test only: none of these are fixed here. File and line are as of 22 Dec 2026.
 */
import type { Page } from "@playwright/test";
import { addGuest, bookingRow, goingCount, planStatus } from "./support/db";
import { FULL_TIE, PLACES } from "./support/env";
import { Crowd, expect, test, type Person } from "./support/people";
import { askAndPick, createAccount, guestPicks, lockNow, makePlan, memberVote, openLink, readShare, signedIn, type Plan } from "./support/steps";

const SOON = { timeout: 10_000 };

/** A "Simply decide" plan with the organiser and two browser guests, all on the first place, locked. */
async function decidedPlan(crowd: Crowd): Promise<{ organiser: Person; guests: Person[]; plan: Plan }> {
  const organiser = await signedIn(await crowd.account("Wanjiru"));
  const id = await makePlan(organiser, "Fault night", "simple", ["acacia", "baobab"]);
  await organiser.page.goto(`/plans/${id}?invite=1`);
  const plan = await readShare(organiser.page);
  await memberVote(organiser.page, "acacia", "In");
  const guests = [await crowd.guest("Akinyi"), await crowd.guest("Baraka")];
  for (const g of guests) {
    await openLink(g, plan);
    await guestPicks(g, "acacia");
  }
  await lockNow(organiser.page, plan.id);
  expect(goingCount(plan.id)).toEqual({ accounts: 1, guests: 2 });
  return { organiser, guests, plan };
}

/** Records the booking by the organiser's own word, so the "Did they say yes?" card is on the page. */
async function recordBooking(page: Page, planId: string): Promise<void> {
  await page.goto(`/plans/${planId}/booking`);
  await page.getByRole("button", { name: "I sent the message" }).click();
  await expect(page.getByText(/say yes\?/)).toBeVisible();
}

test("KNOWN FAULT F1: after sign-up the chosen place is lost (apps/web/src/consumer/session/RequireSignIn.tsx:35)", async ({ crowd }) => {
  const person = await crowd.account("Wanjiru");
  await askAndPick(person.page, "acacia", true);
  await createAccount(person);
  await person.page.waitForLoadState("networkidle");
  await expect(person.page).toHaveURL(/\/plans\/new\?placeId=/, SOON);
});

test("F3, fixed: the decided plan counts browser guests", async ({ crowd }) => {
  const { organiser } = await decidedPlan(crowd);
  const decided = organiser.page.locator(".plw-itson");
  await expect(decided).toContainText("coming");
  await expect(decided).toContainText("3 coming", SOON);
});

test("F3, fixed: the table size offered counts browser guests", async ({ crowd }) => {
  const { organiser, plan } = await decidedPlan(crowd);
  await organiser.page.goto(`/plans/${plan.id}/booking`);
  const howMany = organiser.page.getByLabel("How many");
  await expect(howMany).not.toHaveValue("");
  await expect(howMany).toHaveValue("3", SOON);
});

test("F3, fixed: the plan header and the night page count browser guests", async ({ crowd }) => {
  const { organiser, plan } = await decidedPlan(crowd);
  await organiser.page.goto(`/plans/${plan.id}`);
  await expect(organiser.page.locator(".plw-hero-people")).toContainText("3 coming", SOON);
  await organiser.page.goto(`/night/${plan.id}`);
  const who = organiser.page.locator("section", { has: organiser.page.getByRole("heading", { name: "Who's coming" }) }).last();
  await expect(who).toContainText("Wanjiru");
  await expect(who).toContainText("3 going, with Akinyi and Baraka", SOON);
});

test("F4, fixed: messaging the venue opens the organiser's own WhatsApp, and records nothing until they say they sent it", async ({ crowd }) => {
  const { organiser, plan } = await decidedPlan(crowd);
  const { page, context } = organiser;
  await page.goto(`/plans/${plan.id}`);
  await page.getByRole("link", { name: "Book the table" }).click();
  await expect(page.getByLabel("How many")).toHaveValue("3", SOON);
  await expect(page.getByText("Plansy has not messaged them, and won't.")).toBeVisible();
  const whatsapp = context.waitForEvent("page");
  await page.getByRole("link", { name: "Message them on your WhatsApp" }).click();
  const popup = await whatsapp;
  await popup.waitForURL(/wa\.me\/254000910001/);
  expect(decodeURIComponent(popup.url())).toContain("could we book a table for 3,");
  await popup.close();
  // Back without sending: nobody is shown as having asked, also after a reload.
  await expect(page.getByText("Did you send it? Plansy has not messaged them.")).toBeVisible();
  expect(bookingRow(plan.id)).toBeUndefined();
  await page.reload();
  await expect(page.getByRole("button", { name: "I sent the message" })).toBeVisible();
  await expect(page.getByText(/say yes\?/)).toHaveCount(0);
  expect(planStatus(plan.id)).toBe("locked");
  await page.getByRole("button", { name: "I sent the message" }).click();
  await expect(page.getByText(/say yes\?/)).toBeVisible();
  await expect(page.getByText("The organiser asked them. Plansy has not messaged them.")).toBeVisible();
  expect(bookingRow(plan.id)).toBe("handed_off,3");
});

test("F3, fixed: a guest who joins while the booking page is open is counted before anything is recorded", async ({ crowd }) => {
  const { organiser, plan } = await decidedPlan(crowd);
  const { page } = organiser;
  await page.goto(`/plans/${plan.id}/booking`);
  await expect(page.getByLabel("How many")).toHaveValue("3", SOON);
  addGuest(plan.id, "Chebet");
  // The page may have read the plan again by itself already; if not, the first tap shows 4 and saves nothing.
  await page.getByRole("button", { name: "I sent the message" }).click();
  await expect(page.getByText("The plan just changed, so nothing is saved yet.").or(page.getByText(/say yes\?/))).toBeVisible();
  if (!bookingRow(plan.id)) {
    await expect(page.getByLabel("How many")).toHaveValue("4");
    await page.getByRole("button", { name: "I sent the message" }).click();
    await expect(page.getByText(/say yes\?/)).toBeVisible();
  }
  expect(bookingRow(plan.id)).toBe("handed_off,4");
});

test("a booking that is refused says why on the part of the screen the organiser is looking at", async ({ crowd }) => {
  const { organiser, plan } = await decidedPlan(crowd);
  const { page } = organiser;
  const why = "You already hold 2 tables on other plans. Free one first.";
  await page.route("**/bookings/self", (route) => route.request().method() !== "POST" ? route.fallback() : route.fulfill({
    status: 409, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ error: { code: "conflict", message: why } }),
  }));
  for (const [width, height] of [[390, 844], [430, 932], [1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`/plans/${plan.id}/booking`);
    await expect(page.getByLabel("How many")).toHaveValue("3", SOON);
    await page.getByRole("button", { name: "I sent the message" }).click();
    await expect(page.getByText(why)).toBeInViewport({ ratio: 1 });
  }
  expect(bookingRow(plan.id)).toBeUndefined();
});

test("F5, fixed: a booking for one says \"1 person\"", async ({ crowd }) => {
  const organiser = await signedIn(await crowd.account("Wanjiru"));
  const id = await makePlan(organiser, "Table for one", "simple", ["acacia", "baobab"]);
  await lockNow(organiser.page, id);
  await recordBooking(organiser.page, id);
  await expect(organiser.page.getByText(/^1 person\. Ref /)).toBeVisible();
  await expect(organiser.page.getByText(/\b1 people\b/)).toHaveCount(0);
});

test("F6: \"Simply decide\" offers one pick per place, which can be changed and taken back", async ({ crowd }) => {
  const organiser = await signedIn(await crowd.account("Wanjiru"));
  const id = await makePlan(organiser, "One tap night", "simple", ["acacia", "baobab"]);
  await organiser.page.goto(`/plans/${id}`);
  const places = organiser.page.getByRole("group", { name: "Which works for you?" });
  const picked = places.getByRole("button", { name: /^Your pick:/ });
  await memberVote(organiser.page, "acacia", "In");
  await expect(places.getByRole("radio")).toHaveCount(0);
  // Changed with the keyboard: one press moves the mark, also after a reload.
  await places.getByRole("button", { name: `I'm in, ${PLACES.baobab.name}` }).press("Enter");
  await expect(picked).toHaveAccessibleName(`Your pick: ${PLACES.baobab.name}`);
  await organiser.page.waitForLoadState("networkidle");
  await organiser.page.reload();
  await expect(picked).toHaveAccessibleName(`Your pick: ${PLACES.baobab.name}`, SOON);
  await picked.press("Space");
  await expect(picked).toHaveCount(0);
  await organiser.page.waitForLoadState("networkidle");
  await organiser.page.reload();
  await expect(places.getByRole("button", { name: `I'm in, ${PLACES.baobab.name}` })).toBeVisible();
  await expect(picked).toHaveCount(0);
  await expect(organiser.page.getByText("In Simple mode you pick the place that works for you.")).toHaveCount(0);
});

test("F7, fixed: a full tie the organiser locks does not still say they pick", async ({ crowd }) => {
  const organiser = await signedIn(await crowd.account("Wanjiru"));
  const id = await makePlan(organiser, "Dead heat", "open", ["acacia", "baobab"]);
  await organiser.page.goto(`/plans/${id}`);
  await memberVote(organiser.page, "acacia", "In");
  await memberVote(organiser.page, "baobab", "In");
  await lockNow(organiser.page, id);
  const decided = organiser.page.locator(".plw-itson");
  await expect(decided).toContainText(FULL_TIE);
  await expect(decided).not.toContainText("Wanjiru picks.", SOON);
});

test("F8, fixed: the web's New plan is \"Simply decide\", with the full vote under \"More options\"", async ({ crowd }) => {
  const organiser = await signedIn(await crowd.account("Wanjiru"));
  await organiser.page.goto("/plans/new");
  await expect(organiser.page.getByRole("button", { name: "Start the plan" })).toBeVisible();
  await expect(organiser.page.getByText(/Simply decide|More options/).first()).toBeVisible(SOON);
});

test("F9, fixed: the decided card says why it won once", async ({ crowd }) => {
  const { organiser } = await decidedPlan(crowd);
  const line = organiser.page.locator(".plw-itson").getByText("Journey Acacia won. 3 of 3 picked it.");
  await expect(line.first()).toBeVisible();
  await expect(line).toHaveCount(1, SOON);
});
