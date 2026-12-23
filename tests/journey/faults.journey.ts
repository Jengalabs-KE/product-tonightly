/**
 * Known faults found by the journey. Each case sets the scene, checks that the scene is right, and
 * only then says `test.fail()`: the next check is expected to fail while the fault stands. When a
 * fault is fixed its case reports "expected to fail, but passed": delete that `test.fail()` line, and
 * the workaround in groups.journey.ts or support/steps.ts that names the same number.
 *
 * Test only: none of these are fixed here. File and line are as of 22 Dec 2026.
 */
import type { Page } from "@playwright/test";
import { goingCount } from "./support/db";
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

/** Records the booking by the message route, so the "Did they say yes?" card is on the page. */
async function recordBooking(page: Page, planId: string): Promise<void> {
  await page.goto(`/plans/${planId}/booking`);
  await page.getByRole("button", { name: "Message the venue" }).click();
  await expect(page.getByText(/say yes\?/)).toBeVisible();
}

test("KNOWN FAULT F1: after sign-up the chosen place is lost (apps/web/src/consumer/session/RequireSignIn.tsx:35)", async ({ crowd }) => {
  const person = await crowd.account("Wanjiru");
  await askAndPick(person.page, "acacia", true);
  await createAccount(person);
  await person.page.waitForLoadState("networkidle");
  test.fail(true, "F1: the account ask remembers the page before the one the person is on");
  await expect(person.page).toHaveURL(/\/plans\/new\?placeId=/, SOON);
});

test("KNOWN FAULT F3: the decided plan does not count browser guests (apps/web/src/consumer/plan/Decided.tsx:144)", async ({ crowd }) => {
  const { organiser } = await decidedPlan(crowd);
  const decided = organiser.page.locator(".plw-itson");
  await expect(decided).toContainText("coming");
  test.fail(true, "F3: two guests are coming and the plan says \"1 coming\" and \"a table for 1\"");
  await expect(decided).toContainText("3 coming", SOON);
});

test("KNOWN FAULT F3: the table size offered leaves out browser guests (apps/web/src/consumer/plan/SelfBooking.tsx:67)", async ({ crowd }) => {
  const { organiser, plan } = await decidedPlan(crowd);
  await organiser.page.goto(`/plans/${plan.id}/booking`);
  const howMany = organiser.page.getByLabel("How many");
  await expect(howMany).not.toHaveValue("");
  test.fail(true, "F3: the venue would be asked for a table for 1 when 3 are coming");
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

test("KNOWN FAULT F4: \"Message the venue\" opens no message (apps/web/src/consumer/plan/SelfBooking.tsx:135)", async ({ crowd }) => {
  const { organiser, plan } = await decidedPlan(crowd);
  await recordBooking(organiser.page, plan.id);
  test.fail(true, "F4: the booking is recorded but no WhatsApp message to the venue is opened or linked");
  await expect
    .poll(async () => crowd.external.some((u) => u.startsWith("https://wa.me/")) || (await organiser.page.locator('a[href*="wa.me/"]').count()) > 0, SOON)
    .toBe(true);
});

test("KNOWN FAULT F5: a booking for one says \"1 people\" (apps/web/src/consumer/plan/SelfBooking.tsx:142)", async ({ crowd }) => {
  const organiser = await signedIn(await crowd.account("Wanjiru"));
  const id = await makePlan(organiser, "Table for one", "simple", ["acacia", "baobab"]);
  await lockNow(organiser.page, id);
  await recordBooking(organiser.page, id);
  await expect(organiser.page.getByText(/Ref /).first()).toBeVisible();
  test.fail(true, "F5: \"1 people\" should read \"1 person\"");
  await expect(organiser.page.getByText(/\b1 people\b/)).toHaveCount(0, SOON);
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

test("KNOWN FAULT F7: locking a full tie says the organiser \"picks\", and never asks them (apps/api/src/modules/plans/loop.ts:431)", async ({ crowd }) => {
  const organiser = await signedIn(await crowd.account("Wanjiru"));
  const id = await makePlan(organiser, "Dead heat", "open", ["acacia", "baobab"]);
  await organiser.page.goto(`/plans/${id}`);
  await memberVote(organiser.page, "acacia", "In");
  await memberVote(organiser.page, "baobab", "In");
  await lockNow(organiser.page, id);
  const decided = organiser.page.locator(".plw-itson");
  await expect(decided).toContainText(FULL_TIE);
  test.fail(true, "F7: the plan is already locked on the first place while the line still says \"Wanjiru picks.\"");
  await expect(decided).not.toContainText("Wanjiru picks.", SOON);
});

test("KNOWN FAULT F8: the web's New plan has no \"Simply decide\" (apps/web/src/consumer/plan/NewPlan.tsx:103)", async ({ crowd }) => {
  const organiser = await signedIn(await crowd.account("Wanjiru"));
  await organiser.page.goto("/plans/new");
  await expect(organiser.page.getByRole("button", { name: "Start the plan" })).toBeVisible();
  test.fail(true, "F8: decision 36 makes Simple mode the default; the web always sends mode \"open\"");
  await expect(organiser.page.getByText(/Simply decide|More options/).first()).toBeVisible(SOON);
});

test("KNOWN FAULT F9: the decided card says why it won twice (apps/api/src/modules/plans/loop.ts:381)", async ({ crowd }) => {
  const { organiser } = await decidedPlan(crowd);
  const line = organiser.page.locator(".plw-itson").getByText("Journey Acacia won. 3 of 3 picked it.");
  await expect(line.first()).toBeVisible();
  test.fail(true, "F9: the same line is stored as the summary and as the only reason, and the card shows both");
  await expect(line).toHaveCount(1, SOON);
});
