// pf22: "Report a problem", "Claim this page" and "Get tickets" on the place and event pages, against
// the real API on the made-up Nairobi. Runs light on the desktop and dark on the low-end phone.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync, statSync } from "node:fs";
import { API, fakePhone, fixtures, lowEnd } from "../support";
import { API_LOG } from "../playwright.config";

const places = () => fixtures().places.filter((p) => p.listing_status === "live" && p.status === "open" && p.category === "food");

/** The newest code in the mock SMS lines written since `from` (read from the message, not the number). */
function codeSince(from: number): string {
  for (const line of readFileSync(API_LOG).subarray(from).toString("utf8").split("\n").reverse()) {
    if (!line.includes('"mock sms"')) continue;
    try {
      const m = /\b(\d{6})\b/.exec((JSON.parse(line) as { body?: string }).body ?? "");
      if (m) return m[1]!;
    } catch {
      // a line still being written
    }
  }
  return "";
}

/** Signs in with a new fake number on the real screen; the mock SMS provider logs the code locally. */
async function signInAsMember(page: Page, next: string) {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
  // A slow phone takes a while: typing before the page's scripts are ready is lost.
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Mobile number").fill(fakePhone());
  const from = statSync(API_LOG).size;
  await page.getByRole("button", { name: "Send code" }).click();
  let code = "";
  await expect.poll(() => (code = codeSince(from)), { timeout: 15_000 }).not.toBe("");
  await page.getByLabel("Six-digit code").fill(code);
  await page.getByRole("button", { name: "Sign in" }).click();
  // A new account is now signed in; the profile questions that follow are not what this tests.
  await expect(page.getByRole("heading", { name: "What should friends call you?" })).toBeVisible();
}

async function openPlace(page: Page, id: string) {
  await page.goto(`/places/${id}`);
  await page.waitForLoadState("networkidle");
}

test.describe("report, claim and tickets", () => {
  test.beforeEach(async ({ page }, info) => {
    if (info.project.name === "low-end-android") await lowEnd(page);
  });

  test("signed out: both sheets ask for sign-in and offer nothing to send", async ({ page }) => {
    await openPlace(page, places()[1]!.id as string);
    await page.getByRole("button", { name: "Report a problem" }).click();
    const report = page.getByRole("dialog", { name: /Something wrong with/ });
    await expect(report.getByText("Sign in to report a problem")).toBeVisible();
    await expect(report.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", /\/sign-in\?next=%2Fplaces%2F/);
    await expect(report.getByRole("button", { name: "Send report" })).toHaveCount(0);
    await report.getByRole("button", { name: "Not now" }).click();

    await page.getByRole("button", { name: /Claim this page/ }).click();
    const claim = page.getByRole("dialog", { name: /^Claim / });
    await expect(claim.getByText("Sign in with your own phone number")).toBeVisible();
    await expect(claim.getByRole("button", { name: "Send request" })).toHaveCount(0);
  });

  test("a member reports a problem once; a second try says we have it", async ({ page }, info) => {
    const id = places()[info.project.name === "desktop" ? 2 : 3]!.id as string;
    await signInAsMember(page, `/places/${id}`);
    await openPlace(page, id);
    for (const words of ["Thanks. A person on our team checks every report.", "We already have your report on this page."]) {
      await page.getByRole("button", { name: "Report a problem" }).click();
      const sheet = page.getByRole("dialog", { name: /Something wrong with/ });
      await expect(sheet.getByRole("button", { name: "Send report" })).toBeDisabled();
      await sheet.getByRole("button", { name: "Wrong opening hours" }).click();
      await sheet.getByRole("button", { name: "Send report" }).click();
      await expect(sheet.getByText(words)).toBeVisible();
      await sheet.getByRole("button", { name: "Close" }).last().click();
      // The sheet slides away; opened again before it has gone, it turns round with the same words on it.
      await expect(sheet).toHaveCount(0);
    }
  });

  test("a member asks to claim a page: a bad link can't be sent, and the answer promises no access", async ({ page }, info) => {
    const id = places()[info.project.name === "desktop" ? 4 : 5]!.id as string;
    await signInAsMember(page, `/places/${id}`);
    await openPlace(page, id);
    await page.getByRole("button", { name: /Claim this page/ }).click();
    const sheet = page.getByRole("dialog", { name: /^Claim / });
    const send = sheet.getByRole("button", { name: "Send request" });
    await sheet.getByLabel("Website or social page of the place").fill("localhost");
    await expect(sheet.getByText("That doesn't look like a web address.")).toBeVisible();
    await sheet.getByLabel("I accept the venue terms").click();
    await expect(send).toBeDisabled();
    await sheet.getByLabel("Website or social page of the place").fill("saffron.example.com/about");
    await send.click();
    await expect(sheet.getByText("Request received. A person checks it before anything changes.")).toBeVisible();
    // Still not claimed: the page offers it as before.
    await page.reload();
    await expect(page.getByRole("button", { name: /Claim this page/ })).toBeVisible();
  });

  test("an event with a real ticket link opens the organiser's page; the report sheet knows it is an event", async ({ page, request }) => {
    const list = (await (await request.get(`${API}/events?limit=50`)).json()) as { events: { id: string; status: string; startsAt: string }[] };
    let event: { id: string; ticketUrl: string } | null = null;
    for (const e of list.events.filter((x) => x.status === "scheduled" && Date.parse(x.startsAt) > Date.now() + 3600_000)) {
      const full = ((await (await request.get(`${API}/events/${e.id}`)).json()) as { event: { id: string; ticketUrl: string | null } }).event;
      if (full.ticketUrl) {
        event = { id: full.id, ticketUrl: full.ticketUrl };
        break;
      }
    }
    expect(event, "the test data has an upcoming event with a ticket link").not.toBeNull();
    await page.goto(`/events/${event!.id}`);
    await page.waitForLoadState("networkidle");
    const tickets = page.getByRole("link", { name: "Get tickets" });
    await expect(tickets).toHaveAttribute("href", new URL(event!.ticketUrl).toString());
    await expect(tickets).toHaveAttribute("target", "_blank");
    await page.getByRole("button", { name: "Report a problem" }).click();
    await expect(page.getByRole("dialog", { name: /Something wrong with/ }).getByText("Sign in to report a problem")).toBeVisible();
  });
});
